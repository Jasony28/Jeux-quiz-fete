import { useSyncExternalStore } from 'react';
import { NARRATOR_LINES, type NarratorLineKey } from '../../config/narratorLines';
import { THEME_LINES, fitsTheme } from '../../config/themes';
import { currentTheme, tx } from '../../lib/theme';
import type { PublicQuestion } from '../../types';
import { soundManager } from '../../utils/soundManager';
import { NARRATOR_AUDIO } from './audioManifest';
import { PIPER_VOICE_URI, piperSupported, piperVoice, type PiperStatus } from './piperVoice';
import { PREMIUM_VOICE_URI, premiumVoice, type PremiumStatus } from './premiumVoice';

/**
 * Narrateur vocal façon présentateur télé — EXCLUSIVEMENT sur le PC Hôte.
 * Ce module n'est importé que par l'écran /host (jamais par /play).
 *
 * - Voix : « Fred » (ElevenLabs, via la fonction Firebase, voir premiumVoice.ts) par défaut,
 *   puis voix naturelle intégrée (Piper, voir piperVoice.ts),
 *   sinon Web Speech API (window.speechSynthesis), voix françaises du système.
 * - Surcouche MP3 facultative déclarée dans audioManifest.ts.
 * - File d'attente simple (speak / stop / skip), erreurs silencieuses,
 *   délai de secours si l'événement de fin n'arrive jamais.
 * - Muet si le son est coupé (touche M) ; interrupteur dédié (touche N).
 */

export interface NarratorSettings {
  enabled: boolean;
  /** Voix choisie (voiceURI) ; null = automatique (voix naturelle du jeu, sinon meilleure voix du système). */
  voiceURI: string | null;
  rate: number;
  /** Lire les questions à voix haute. */
  readQuestions: boolean;
  /**
   * Ce que dit le narrateur (économie de crédits ElevenLabs) :
   * - 'questions' : uniquement l'énoncé des questions, rien d'autre ;
   * - 'mixed' : Fred lit les questions, la voix gratuite dit le reste (annonces, vannes…) ;
   * - 'all' : Fred dit tout.
   */
  scope: NarratorScope;
  /** Attendre la fin de la lecture avant de lancer le chrono (10 s max). */
  waitForReading: boolean;
  /** Grand Bêtisier : lire chaque réponse (phrase complétée) pendant le défilé. */
  readAnswers: boolean;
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
  /** État de la voix naturelle intégrée (téléchargement unique). */
  piper: { status: PiperStatus; progress: number };
  /** État de la voix premium (Fred, ElevenLabs). */
  premium: PremiumStatus;
}

export type Vars = Record<string, string | number>;
export type NarratorScope = 'questions' | 'mixed' | 'all';
/** `question` : énoncé d'une question ; `force` : toujours dit (bouton « Tester la voix »). */
type Item = { text: string; audio?: string; question?: boolean; force?: boolean };

const STORAGE_KEY = 'gsn_narrator';
export const MAX_READING_MS = 10000;
/** Délai de secours minimal si la fin de lecture n'est jamais signalée. */
const SAFETY_MIN_MS = 9000;
/** Attente maximale de la voix naturelle quand elle est encore en chargement. */
const PIPER_WAIT_MS = 8000;

export const DEFAULT_NARRATOR_SETTINGS: NarratorSettings = {
  enabled: true,
  voiceURI: null,
  rate: 1.05,
  readQuestions: true,
  scope: 'questions',
  waitForReading: true,
  readAnswers: true,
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
  /** Variantes restantes par moment (tirage sans remise : pas de répétition avant d'avoir tout entendu). */
  private bags = new Map<string, number[]>();
  private lastVariant = new Map<string, number>();
  private listeners = new Set<() => void>();
  private snapshot: NarratorSnapshot;

  constructor() {
    this.snapshot = {
      settings: loadSettings(),
      voices: [],
      activeVoice: null,
      supported: !!this.synth || piperSupported(),
      speaking: false,
      piper: { status: piperVoice.status, progress: piperVoice.progress },
      premium: premiumVoice.status,
    };
    premiumVoice.onChange(() => this.emit({ premium: premiumVoice.status, activeVoice: this.activeVoiceUri() }));
    piperVoice.onChange(() =>
      this.emit({ piper: { status: piperVoice.status, progress: piperVoice.progress }, activeVoice: this.activeVoiceUri() }),
    );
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
    // La musique et les effets baissent pendant que le narrateur parle.
    if (patch.speaking !== undefined) soundManager.setVoiceDucked(patch.speaking);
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
    this.emit({ settings, activeVoice: this.activeVoiceUri() });
    if (!settings.enabled) this.stop();
    else this.warmup();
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
      activeVoice: this.activeVoiceUri(),
    });
  }

  /** La voix naturelle du jeu est-elle demandée (et utilisable) ? */
  private wantsPiper(): boolean {
    const uri = this.settings.voiceURI;
    return (uri === null || uri === PIPER_VOICE_URI || uri === PREMIUM_VOICE_URI) && piperSupported() && piperVoice.status !== 'error';
  }

  /** Voix premium (Fred) demandée et utilisable ? (sinon repli sur la voix naturelle intégrée). */
  private wantsPremium(): boolean {
    const uri = this.settings.voiceURI;
    return (uri === null || uri === PREMIUM_VOICE_URI) && premiumVoice.available();
  }

  /** Cette réplique est-elle pour Fred ? (en mode 'mixed', seulement les questions et le test). */
  private premiumFor(item: Item): boolean {
    if (!this.wantsPremium()) return false;
    return this.settings.scope !== 'mixed' || !!item.question || !!item.force;
  }

  /** « Tester la voix » : toujours dit, quel que soit le mode. */
  sayTest() {
    this.enqueue([{ ...this.line('test'), force: true }]);
  }

  /** Code de la partie (exigé par le serveur de la voix premium). */
  setRoom(code: string | null) {
    premiumVoice.setRoom(code);
    this.emit({ activeVoice: this.activeVoiceUri() });
  }

  private piperReady(): boolean {
    return this.wantsPiper() && piperVoice.status === 'ready';
  }

  private activeVoiceUri(): string | null {
    if (this.wantsPremium()) return PREMIUM_VOICE_URI;
    if (this.wantsPiper()) return PIPER_VOICE_URI;
    return this.pickVoice(this.settings.voiceURI)?.voiceURI ?? null;
  }

  /** Prépare la voix naturelle en arrière-plan (téléchargement unique, puis cache du navigateur). */
  warmup() {
    if (this.settings.enabled && this.wantsPiper()) piperVoice.load().catch(() => {});
  }

  private pickVoice(uri: string | null): SpeechSynthesisVoice | null {
    if (uri) {
      const chosen = uri === PIPER_VOICE_URI || uri === PREMIUM_VOICE_URI ? undefined : this.allVoices.find((v) => v.voiceURI === uri);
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
    if (!this.synth && !piperSupported() && !Object.keys(NARRATOR_AUDIO).length) return false;
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    return ua ? ua.hasBeenActive : true;
  }

  /** Tire une variante (différente de la précédente) et la remplit. */
  line(key: NarratorLineKey, vars?: Vars): Item {
    const theme = currentTheme();
    // Hors Noël : les répliques de Noël sont écartées, celles du thème s'ajoutent.
    const base = NARRATOR_LINES[key].map((text, n) => ({ text: tx(text), file: tx(text) === text ? NARRATOR_AUDIO[`${key}.${n}`] : undefined }));
    const fitting = [...base.filter((v) => fitsTheme(v.text, theme)), ...(THEME_LINES[theme]?.[key] ?? []).map((text) => ({ text, file: undefined }))];
    const variants = fitting.length ? fitting : base;
    const { text: template, file } = variants[this.draw(`${theme}:${key}`, variants.length)];
    return { text: fillLine(template, vars), audio: file && !/\{\w+\}/.test(template) ? file : undefined };
  }

  /** Tire un numéro de variante sans remise ; le sac se remplit quand il est vide (jamais deux fois de suite la même). */
  private draw(key: string, count: number): number {
    let bag = this.bags.get(key);
    if (!bag?.length) {
      bag = Array.from({ length: count }, (_, k) => k);
      for (let k = bag.length - 1; k > 0; k--) {
        const j = Math.floor(Math.random() * (k + 1));
        [bag[k], bag[j]] = [bag[j], bag[k]];
      }
      const last = this.lastVariant.get(key);
      if (count > 1 && bag[bag.length - 1] === last) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
      this.bags.set(key, bag);
    }
    const i = bag.pop()!;
    this.lastVariant.set(key, i);
    return i;
  }

  /** Raccourci : met une réplique dans la file. */
  say(key: NarratorLineKey, vars?: Vars) {
    this.enqueue([this.line(key, vars)]);
  }

  /** Ajoute des textes (ou répliques) à la file d'attente. */
  enqueue(items: (Item | string)[]) {
    if (!this.canSpeak()) return;
    for (const it of items) {
      const item: Item = typeof it === 'string' ? { text: it } : it;
      // Mode « questions seulement » : annonces, vannes et commentaires sont ignorés.
      if (this.settings.scope === 'questions' && !item.question && !item.force) continue;
      const text = cleanSpeech(item.text);
      if (text || item.audio) this.queue.push({ ...item, text });
      // Voix naturelle : on prépare l'audio pendant que la réplique précédente est lue.
      if (text && !item.audio) {
        if (this.premiumFor(item)) premiumVoice.synthesize(text, this.settings.rate).catch(() => {});
        else if (this.piperReady()) piperVoice.synthesize(text, this.settings.rate).catch(() => {});
      }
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
    if (item.text && this.premiumFor(item)) {
      this.speakBlob(premiumVoice.synthesize(item.text, this.settings.rate), item.text, vol, done, token, () =>
        this.speakLocal(item, vol, done, token),
      );
      return;
    }
    this.speakLocal(item, vol, done, token);
  }

  /** Voix naturelle intégrée (attendue quelques secondes si elle charge), sinon voix du système. */
  private speakLocal(item: Item, vol: number, done: () => void, token: number) {
    if (item.text && this.wantsPiper() && piperVoice.status === 'loading') {
      // Voix naturelle en cours de chargement (souvent 1-2 s depuis le cache) : on l'attend un peu.
      this.clearSafety();
      const waited = Promise.race([piperVoice.load(), new Promise((r) => setTimeout(r, PIPER_WAIT_MS))]);
      waited
        .catch(() => {})
        .then(() => {
          if (token !== this.token) return;
          if (this.piperReady()) this.speakPiper(item.text, vol, done, token);
          else {
            this.safety = setTimeout(done, Math.max(SAFETY_MIN_MS, estimateSpeechMs(item.text, this.settings.rate) + 2500));
            this.speakText(item.text, vol, done);
          }
        });
      return;
    }
    if (this.piperReady() && item.text) this.speakPiper(item.text, vol, done, token);
    else this.speakText(item.text, vol, done);
  }

  /** Lecture avec la voix naturelle intégrée ; repli sur la voix du système en cas d'échec. */
  private speakPiper(text: string, volume: number, done: () => void, token: number) {
    this.speakBlob(piperVoice.synthesize(text, this.settings.rate), text, volume, done, token, () =>
      this.speakText(text, volume, done),
    );
  }

  /** Joue un audio synthétisé (voix premium ou intégrée) ; `fallback` si la synthèse échoue. */
  private speakBlob(job: Promise<Blob>, text: string, volume: number, done: () => void, token: number, fallback: () => void) {
    // La synthèse prend un peu de temps : le délai de secours ne démarre qu'une fois l'audio prêt.
    this.clearSafety();
    this.safety = setTimeout(done, 20000);
    const rate = this.settings.rate;
    job
      .then((blob) => {
        if (token !== this.token) return;
        const url = URL.createObjectURL(blob);
        const a = new Audio(url);
        a.volume = volume;
        const end = () => {
          URL.revokeObjectURL(url);
          done();
        };
        a.onended = end;
        a.onerror = end;
        this.audio = a;
        this.clearSafety();
        this.safety = setTimeout(end, Math.max(SAFETY_MIN_MS, estimateSpeechMs(text, rate) * 2 + 2500));
        return a.play();
      })
      .catch((e) => {
        if (token !== this.token) return;
        console.warn('[narrateur] voix en échec, repli', e);
        this.audio = null;
        this.clearSafety();
        this.safety = setTimeout(done, Math.max(SAFETY_MIN_MS, estimateSpeechMs(text, rate) + 2500));
        fallback();
      });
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
  /** Le narrateur lira-t-il les réponses du Bêtisier ? (défilé plus lent) */
  readsAnswers(): boolean {
    const s = this.settings;
    return s.readAnswers !== false && this.canSpeak() && (!!this.synth || this.piperReady() || this.wantsPremium());
  }

  readingDelayMs(q: PublicQuestion): number {
    const s = this.settings;
    if (!s.readQuestions || !s.waitForReading || !this.canSpeak() || (!this.synth && !this.piperReady() && !this.wantsPremium())) return 0;
    const text = questionText(q);
    if (!text) return 0;
    // + l'annonce « Question n » qui précède.
    // + le temps de synthèse de la voix naturelle.
    return Math.min(MAX_READING_MS, estimateSpeechMs(text, s.rate) + (this.piperReady() || this.wantsPremium() ? 2000 : 1200));
  }
}

export const narrator = new Narrator();

export function useNarratorState(): NarratorSnapshot {
  return useSyncExternalStore(narrator.subscribe, narrator.getSnapshot, narrator.getSnapshot);
}
