import { useSyncExternalStore } from 'react';
import { NARRATOR_LINES, type NarratorLineKey } from '../../config/narratorLines';
import type { PublicQuestion } from '../../types';
import { soundManager } from '../../utils/soundManager';
import { NARRATOR_AUDIO } from './audioManifest';

/**
 * Narrateur vocal façon présentateur télé — EXCLUSIVEMENT sur le PC Hôte.
 * Ce module n'est importé que par l'écran /host (jamais par /play).
 *
 * - Voix : Web Speech API (window.speechSynthesis), voix françaises du système.
 * - Surcouche MP3 facultative déclarée dans audioManifest.ts.
 * - File d'attente simple (speak / stop / skip), erreurs silencieuses,
 *   délai de secours si l'événement de fin n'arrive jamais.
 * - Muet si le son est coupé (touche M) ; interrupteur dédié (touche N).
 */

export interface NarratorSettings {
  enabled: boolean;
  /** Voix choisie (voiceURI) ; null = meilleure voix française détectée. */
  voiceURI: string | null;
  rate: number;
  /** Lire les questions à voix haute. */
  readQuestions: boolean;
  /** Attendre la fin de la lecture avant de lancer le chrono (10 s max). */
  waitForReading: boolean;
}

export interface VoiceInfo {
  uri: string;
  name: string;
  lang: string;
}

export interface NarratorSnapshot {
  settings: NarratorSettings;
  voices: VoiceInfo[];
  /** Voix réellement utilisée (choisie ou présélectionnée). */
  activeVoice: string | null;
  supported: boolean;
  speaking: boolean;
}

export type Vars = Record<string, string | number>;
type Item = { text: string; audio?: string };

const STORAGE_KEY = 'gsn_narrator';
export const MAX_READING_MS = 10000;
/** Délai de secours minimal si la fin de lecture n'est jamais signalée. */
const SAFETY_MIN_MS = 9000;

export const DEFAULT_NARRATOR_SETTINGS: NarratorSettings = {
  enabled: true,
  voiceURI: null,
  rate: 1.05,
  readQuestions: true,
  waitForReading: true,
};

/* ------------------------------------------------------------------ */
/* Fonctions pures (testées)                                           */
/* ------------------------------------------------------------------ */

/** Texte lisible : sans emojis, trous « _____ » remplacés par « bip ». */
export function cleanSpeech(input: string): string {
  return input
    .replace(/_{2,}/g, ', bip, ')
    .replace(/\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]|[\u{1F3FB}-\u{1F3FF}]|\uFE0F|\u200D|\u20E3/gu, '')
    .replace(/×\s?(\d+)/g, ' fois $1')
    .replace(/\bpts\b/g, 'points')
    .replace(/\bn°\s?/gi, 'numéro ')
    .replace(/[«»"“”]/g, '')
    .replace(/\s+([,.…])/g, '$1')
    .replace(/,\s*,/g, ',')
    .replace(/^[\s,]+|[\s,]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Remplace {name}, {answer}… ; une variable absente est laissée vide. */
export function fillLine(template: string, vars: Vars = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => (vars[k] !== undefined ? String(vars[k]) : ''));
}

/** Durée de lecture estimée (ms) : ≈ 2,6 mots par seconde à vitesse 1. */
export function estimateSpeechMs(text: string, rate = 1): number {
  const words = cleanSpeech(text).split(' ').filter(Boolean).length;
  if (!words) return 0;
  return Math.round(500 + (words / 2.6 / Math.max(0.5, rate)) * 1000);
}

/** « Alice, Bob et Chloé ». */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`;
}

/** Texte lu pour une question (énoncé + paroles éventuelles). Vide si un extrait musical est joué. */
export function questionText(q: PublicQuestion): string {
  if (q.audioUrl) return '';
  const parts = [q.prompt];
  if (q.lyrics) parts.push(q.lyrics);
  return parts.join(' ');
}

/** Note la qualité d'une voix française (plus haut = plus naturelle). */
/** Voix neuronale « naturelle » (Edge : « Online (Natural) », Safari : « Premium/Améliorée », Chrome : Google). */
export function isNaturalVoice(name: string): boolean {
  return /natural|neural|online|premium|enhanced|améliorée|siri|google/i.test(name);
}

export function voiceScore(v: { name: string; lang: string; localService?: boolean }): number {
  let s = 0;
  const lang = v.lang.toLowerCase().replace('_', '-');
  if (!lang.startsWith('fr')) return -1;
  if (lang === 'fr-fr') s += 20;
  if (/natural|neural|online/i.test(v.name)) s += 50;
  if (/premium|enhanced|améliorée|siri/i.test(v.name)) s += 40;
  if (/google/i.test(v.name)) s += 30;
  if (/denise|henri|vivienne|remy|eloise|amélie|amelie|thomas|audrey|aurélie|marie/i.test(v.name)) s += 10;
  if (/compact|espeak|desktop|hortense|julie|paul/i.test(v.name) && !isNaturalVoice(v.name)) s -= 30;
  return s;
}

/* ------------------------------------------------------------------ */
/* Moteur                                                              */
/* ------------------------------------------------------------------ */

function loadSettings(): NarratorSettings {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    return { ...DEFAULT_NARRATOR_SETTINGS, ...(raw ? (JSON.parse(raw) as Partial<NarratorSettings>) : {}) };
  } catch {
    return { ...DEFAULT_NARRATOR_SETTINGS };
  }
}

class Narrator {
  private synth: SpeechSynthesis | null =
    typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  private allVoices: SpeechSynthesisVoice[] = [];
  private queue: Item[] = [];
  private token = 0;
  private busy = false;
  private safety: ReturnType<typeof setTimeout> | null = null;
  private utterance: SpeechSynthesisUtterance | null = null;
  private audio: HTMLAudioElement | null = null;
  private lastVariant = new Map<string, number>();
  private listeners = new Set<() => void>();
  private snapshot: NarratorSnapshot;

  constructor() {
    this.snapshot = { settings: loadSettings(), voices: [], activeVoice: null, supported: !!this.synth, speaking: false };
    if (this.synth) {
      this.refreshVoices();
      this.synth.addEventListener?.('voiceschanged', () => this.refreshVoices());
    }
  }

  /* ---- Store ------------------------------------------------------ */

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };
  getSnapshot = () => this.snapshot;
  private emit(patch: Partial<NarratorSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const l of this.listeners) l();
  }

  get settings() {
    return this.snapshot.settings;
  }

  setSettings(patch: Partial<NarratorSettings>) {
    const settings = { ...this.snapshot.settings, ...patch };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      /* réglage non mémorisé */
    }
    this.emit({ settings, activeVoice: this.pickVoice(settings.voiceURI)?.voiceURI ?? null });
    if (!settings.enabled) this.stop();
  }

  /** Touche N : narrateur ON/OFF (indépendant de la touche M). */
  toggle() {
    this.stop();
    const enabled = !this.settings.enabled;
    this.setSettings({ enabled });
    if (enabled) this.say('narratorOn');
  }

  private refreshVoices() {
    if (!this.synth) return;
    this.allVoices = this.synth.getVoices();
    const fr = this.allVoices
      .filter((v) => voiceScore(v) >= 0)
      .sort((a, b) => voiceScore(b) - voiceScore(a));
    this.emit({
      voices: fr.map((v) => ({ uri: v.voiceURI, name: v.name, lang: v.lang })),
      activeVoice: this.pickVoice(this.settings.voiceURI)?.voiceURI ?? null,
    });
  }

  private pickVoice(uri: string | null): SpeechSynthesisVoice | null {
    if (uri) {
      const chosen = this.allVoices.find((v) => v.voiceURI === uri);
      if (chosen) return chosen;
    }
    let best: SpeechSynthesisVoice | null = null;
    for (const v of this.allVoices) if (voiceScore(v) >= 0 && (!best || voiceScore(v) > voiceScore(best))) best = v;
    return best;
  }

  /* ---- Lecture ---------------------------------------------------- */

  /** Peut-on parler maintenant ? (activé, son non coupé, page déjà cliquée). */
  canSpeak(): boolean {
    if (!this.settings.enabled || soundManager.getSnapshot().muted) return false;
    if (!this.synth && !Object.keys(NARRATOR_AUDIO).length) return false;
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    return ua ? ua.hasBeenActive : true;
  }

  /** Tire une variante (différente de la précédente) et la remplit. */
  line(key: NarratorLineKey, vars?: Vars): Item {
    const variants = NARRATOR_LINES[key];
    const last = this.lastVariant.get(key);
    let i = Math.floor(Math.random() * variants.length);
    if (variants.length > 1 && i === last) i = (i + 1) % variants.length;
    this.lastVariant.set(key, i);
    const template = variants[i];
    const file = NARRATOR_AUDIO[`${key}.${i}`];
    return { text: fillLine(template, vars), audio: file && !/\{\w+\}/.test(template) ? file : undefined };
  }

  /** Raccourci : met une réplique dans la file. */
  say(key: NarratorLineKey, vars?: Vars) {
    this.enqueue([this.line(key, vars)]);
  }

  /** Ajoute des textes (ou répliques) à la file d'attente. */
  enqueue(items: (Item | string)[]) {
    if (!this.canSpeak()) return;
    for (const it of items) {
      const item = typeof it === 'string' ? { text: it } : it;
      const text = cleanSpeech(item.text);
      if (text || item.audio) this.queue.push({ ...item, text });
    }
    if (!this.busy) this.next(this.token);
  }

  /** Coupe immédiatement la parole et vide la file. */
  stop = () => {
    this.token++;
    this.queue = [];
    this.busy = false;
    this.clearSafety();
    try {
      this.synth?.cancel();
    } catch {
      /* ignore */
    }
    if (this.audio) {
      this.audio.pause();
      this.audio = null;
    }
    if (this.utterance) this.utterance.onend = null;
    this.utterance = null;
    if (this.snapshot.speaking) this.emit({ speaking: false });
  };

  /** Passe à la réplique suivante. */
  skip() {
    const t = ++this.token;
    this.clearSafety();
    try {
      this.synth?.cancel();
    } catch {
      /* ignore */
    }
    this.audio?.pause();
    this.audio = null;
    this.busy = false;
    this.next(t);
  }

  private clearSafety() {
    if (this.safety) clearTimeout(this.safety);
    this.safety = null;
  }

  private next(token: number) {
    if (token !== this.token) return;
    const item = this.queue.shift();
    if (!item) {
      this.busy = false;
      if (this.snapshot.speaking) this.emit({ speaking: false });
      return;
    }
    this.busy = true;
    if (!this.snapshot.speaking) this.emit({ speaking: true });
    let finished = false;
    const done = () => {
      if (finished || token !== this.token) return;
      finished = true;
      this.clearSafety();
      this.utterance = null;
      this.audio = null;
      this.next(token);
    };
    // Sécurité anti-blocage : si la fin n'est jamais signalée, on continue quand même.
    this.safety = setTimeout(done, Math.max(SAFETY_MIN_MS, estimateSpeechMs(item.text, this.settings.rate) + 2500));
    const { volume, muted } = soundManager.getSnapshot();
    const vol = muted ? 0 : volume;

    if (item.audio) {
      try {
        const a = new Audio(`${import.meta.env.BASE_URL}audio/narrator/${item.audio}`);
        a.volume = vol;
        a.onended = done;
        a.onerror = () => {
          // Fichier illisible : on retombe sur la voix du navigateur.
          if (token !== this.token) return;
          this.audio = null;
          this.speakText(item.text, vol, done);
        };
        this.audio = a;
        a.play().catch(() => a.onerror?.(new Event('error')));
        return;
      } catch {
        /* on retombe sur la voix */
      }
    }
    this.speakText(item.text, vol, done);
  }

  private speakText(text: string, volume: number, done: () => void) {
    if (!this.synth || !text) return done();
    try {
      const u = new SpeechSynthesisUtterance(text);
      const voice = this.pickVoice(this.settings.voiceURI);
      if (voice) u.voice = voice;
      u.lang = voice?.lang ?? 'fr-FR';
      u.rate = this.settings.rate;
      u.pitch = 1;
      u.volume = volume;
      u.onend = done;
      u.onerror = done;
      this.utterance = u; // garde une référence (Chrome perd sinon l'événement de fin)
      // Chrome : une file système en pause bloque tout.
      if (this.synth.paused) this.synth.resume();
      this.synth.speak(u);
    } catch {
      done();
    }
  }

  /**
   * Temps de lecture à attendre avant de lancer le chrono d'une question
   * (0 si le narrateur ne lit pas la question). Plafonné à 10 s.
   */
  readingDelayMs(q: PublicQuestion): number {
    const s = this.settings;
    if (!s.readQuestions || !s.waitForReading || !this.canSpeak() || !this.synth) return 0;
    const text = questionText(q);
    if (!text) return 0;
    // + l'annonce « Question n » qui précède.
    return Math.min(MAX_READING_MS, estimateSpeechMs(text, s.rate) + 1200);
  }
}

export const narrator = new Narrator();

export function useNarratorState(): NarratorSnapshot {
  return useSyncExternalStore(narrator.subscribe, narrator.getSnapshot, narrator.getSnapshot);
}
