/**
 * Gestionnaire de sons unique (singleton) — PC Hôte uniquement.
 *
 * - Bruitages synthétisés en direct avec la Web Audio API (aucun fichier à charger).
 * - Les navigateurs bloquent le son tant que l'utilisateur n'a pas interagi :
 *   `unlock()` crée / relance l'AudioContext (`resume()` s'il est `suspended`).
 *   Il est appelé par le bouton « Activer le son » et automatiquement au premier clic / touche.
 * - Mute (touche M) et volume global persistants (localStorage), appliqués à la fois
 *   aux bruitages et aux lecteurs <audio> enregistrés (extraits du Quiz Musique).
 * - Anti-saturation : délai minimal entre deux occurrences d'un même son et
 *   un seul roulement de tambour à la fois.
 */

export type SfxName =
  | 'submit' // un joueur a validé ✓
  | 'tick' // tic-tac des 10 dernières secondes
  | 'tickUrgent' // tic-tac des 3 dernières secondes
  | 'drumroll' // suspense avant la révélation
  | 'correct' // bonne réponse
  | 'wrong' // personne n'a trouvé
  | 'chambrage' // raté sur sa propre génération
  | 'reveal' // révélation d'un vote
  | 'emoji' // réaction emoji
  | 'fanfare'; // fin de partie / podium

export interface SoundState {
  /** AudioContext créé et en état `running`. */
  unlocked: boolean;
  muted: boolean;
  /** Volume global 0 → 1. */
  volume: number;
  /** Musique d'ambiance (lobby, menu, pause repas) activée. */
  ambient: boolean;
}

/** Délai minimal (ms) entre deux occurrences d'un même son. */
const MIN_GAP: Record<SfxName, number> = {
  submit: 90,
  tick: 450,
  tickUrgent: 450,
  drumroll: 800,
  correct: 600,
  wrong: 600,
  chambrage: 1500,
  reveal: 600,
  emoji: 110,
  fanfare: 4000,
};

const MUTE_KEY = 'gsn_sound_muted';
const VOLUME_KEY = 'gsn_sound_volume';
const AMBIENT_KEY = 'gsn_sound_ambient';

/* Musique d'ambiance : « Jingle Bells » (J. Pierpont, 1857, domaine public), en clochettes douces. */
const BPM = 112;
type Step = [semitonesFromA4: number | null, beats: number];
const MELODY: Step[] = [
  [7, 1], [7, 1], [7, 2], [7, 1], [7, 1], [7, 2], [7, 1], [10, 1], [3, 1.5], [5, 0.5], [7, 4],
  [8, 1], [8, 1], [8, 1.5], [8, 0.5], [8, 1], [7, 1], [7, 1], [7, 0.5], [7, 0.5], [7, 1], [5, 1], [5, 1], [7, 1], [5, 2], [10, 2],
  [7, 1], [7, 1], [7, 2], [7, 1], [7, 1], [7, 2], [7, 1], [10, 1], [3, 1.5], [5, 0.5], [7, 4],
  [8, 1], [8, 1], [8, 1], [8, 1], [8, 1], [7, 1], [7, 1], [7, 0.5], [7, 0.5], [10, 1], [10, 1], [8, 1], [5, 1], [3, 4],
  [null, 4],
];
/** Basse : une note par mesure (4 temps). */
const BASS = [-21, -21, -16, -21, -16, -21, -19, -14, -21, -21, -16, -21, -16, -21, -14, -21, null];

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* quota / navigation privée : sans gravité */
  }
}

type AudioContextCtor = typeof AudioContext;

class SoundManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private lastPlayed = new Map<SfxName, number>();
  private drum: { gain: GainNode; sources: AudioScheduledSourceNode[] } | null = null;
  private media = new Set<HTMLMediaElement>();
  private listeners = new Set<() => void>();
  private gestureInstalled = false;
  private state: SoundState;

  constructor() {
    const v = Number(readStorage(VOLUME_KEY));
    this.state = {
      unlocked: false,
      muted: readStorage(MUTE_KEY) === '1',
      volume: Number.isFinite(v) && readStorage(VOLUME_KEY) !== null ? Math.min(1, Math.max(0, v)) : 0.8,
      ambient: readStorage(AMBIENT_KEY) !== '0',
    };
  }

  /* ---- Abonnement (useSyncExternalStore) ------------------------- */

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };

  getState = (): SoundState => this.state;

  private setState(patch: Partial<SoundState>) {
    const next = { ...this.state, ...patch };
    if (
      next.unlocked === this.state.unlocked && next.muted === this.state.muted &&
      next.volume === this.state.volume && next.ambient === this.state.ambient
    ) return;
    this.state = next;
    this.applyOutput();
    this.syncAmbient();
    for (const l of this.listeners) l();
  }

  /* ---- Déblocage ------------------------------------------------- */

  /** Déblocage automatique au premier geste de l'utilisateur (à appeler une fois sur l'écran Hôte). */
  installAutoUnlock() {
    if (this.gestureInstalled || typeof window === 'undefined') return;
    this.gestureInstalled = true;
    const onGesture = () => {
      void this.unlock().then((ok) => {
        if (ok) {
          window.removeEventListener('pointerdown', onGesture, true);
          window.removeEventListener('keydown', onGesture, true);
          window.removeEventListener('touchend', onGesture, true);
        }
      });
    };
    window.addEventListener('pointerdown', onGesture, true);
    window.addEventListener('keydown', onGesture, true);
    window.addEventListener('touchend', onGesture, true);
  }

  /** Crée / relance l'AudioContext. Renvoie true si le son est disponible. */
  async unlock(): Promise<boolean> {
    try {
      if (!this.ctx) {
        const w = window as Window & { webkitAudioContext?: AudioContextCtor };
        const Ctor: AudioContextCtor | undefined = window.AudioContext ?? w.webkitAudioContext;
        if (!Ctor) return false;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
        this.ctx.onstatechange = () => this.setState({ unlocked: this.ctx?.state === 'running' });
        this.applyOutput();
      }
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      // Tampon silencieux : nécessaire sur certains navigateurs (Safari) pour vraiment débloquer.
      const silent = this.ctx.createBufferSource();
      silent.buffer = this.ctx.createBuffer(1, 1, 22050);
      silent.connect(this.ctx.destination);
      silent.start();
      const ok = this.ctx.state === 'running';
      this.setState({ unlocked: ok });
      return ok;
    } catch {
      return false;
    }
  }

  /* ---- Mute & volume --------------------------------------------- */

  setMuted(muted: boolean) {
    writeStorage(MUTE_KEY, muted ? '1' : '0');
    if (muted) this.stop('drumroll');
    this.setState({ muted });
  }

  toggleMute() {
    this.setMuted(!this.state.muted);
  }

  setVolume(volume: number) {
    const v = Math.min(1, Math.max(0, volume));
    writeStorage(VOLUME_KEY, String(v));
    this.setState({ volume: v });
  }

  /* ---- Musique d'ambiance --------------------------------------- */

  private ambientWanted = false;
  private ambientTimer: ReturnType<typeof setInterval> | null = null;
  private ambientBus: GainNode | null = null;
  private ambientCursor = { step: 0, at: 0, beat: 0 };

  setAmbientEnabled(on: boolean) {
    writeStorage(AMBIENT_KEY, on ? '1' : '0');
    this.setState({ ambient: on });
  }

  /** L'écran courant souhaite une musique d'ambiance (lobby, menu, pause repas). */
  setAmbientWanted(wanted: boolean) {
    this.ambientWanted = wanted;
    this.syncAmbient();
  }

  private syncAmbient() {
    const play = this.ambientWanted && this.state.ambient && this.state.unlocked && !this.state.muted;
    if (play && !this.ambientTimer) this.startAmbient();
    if (!play && this.ambientTimer) this.stopAmbient();
  }

  private startAmbient() {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, ctx.currentTime);
    bus.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 1.5);
    bus.connect(this.master);
    this.ambientBus = bus;
    this.ambientCursor = { step: 0, at: ctx.currentTime + 0.2, beat: 0 };
    const beat = 60 / BPM;
    const schedule = () => {
      // Planification avec 0,5 s d'avance (pas de décalage même si le minuteur est irrégulier).
      const c = this.ambientCursor;
      while (c.at < ctx.currentTime + 0.5) {
        const [note, beats] = MELODY[c.step];
        if (note !== null) bell(ctx, bus, c.at, NOTE(note), beats * beat);
        if (c.beat % 4 === 0) {
          const b = BASS[Math.floor(c.beat / 4) % BASS.length];
          if (b !== null && b !== undefined) tone(ctx, bus, c.at, NOTE(b), 4 * beat * 0.9, { type: 'triangle', gain: 0.07, attack: 0.02 });
        }
        c.at += beats * beat;
        c.beat += beats;
        c.step = (c.step + 1) % MELODY.length;
        if (c.step === 0) c.beat = 0;
      }
    };
    schedule();
    this.ambientTimer = setInterval(schedule, 150);
  }

  private stopAmbient() {
    if (this.ambientTimer) clearInterval(this.ambientTimer);
    this.ambientTimer = null;
    const bus = this.ambientBus;
    this.ambientBus = null;
    if (bus && this.ctx) {
      const t = this.ctx.currentTime;
      bus.gain.cancelScheduledValues(t);
      bus.gain.setValueAtTime(bus.gain.value, t);
      bus.gain.linearRampToValueAtTime(0, t + 0.6);
      setTimeout(() => bus.disconnect(), 800);
    }
  }

  /** Lecteur <audio> soumis au mute et au volume global. Renvoie la fonction de désinscription. */
  registerMedia(el: HTMLMediaElement) {
    this.media.add(el);
    this.applyMedia(el);
    return () => {
      this.media.delete(el);
    };
  }

  private applyMedia(el: HTMLMediaElement) {
    el.muted = this.state.muted;
    el.volume = this.state.volume;
  }

  private applyOutput() {
    if (this.master && this.ctx) {
      const target = this.state.muted ? 0 : this.state.volume;
      // Coupure immédiate (pas de fondu) quand on mute.
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setValueAtTime(target, this.ctx.currentTime);
    }
    for (const el of this.media) this.applyMedia(el);
  }

  /* ---- Lecture ---------------------------------------------------- */

  play(name: SfxName) {
    const ctx = this.ctx;
    const out = this.master;
    if (!ctx || !out || ctx.state !== 'running' || this.state.muted) return;
    const nowMs = performance.now();
    if (nowMs - (this.lastPlayed.get(name) ?? -Infinity) < MIN_GAP[name]) return;
    this.lastPlayed.set(name, nowMs);
    try {
      SYNTHS[name](this, ctx, out, ctx.currentTime + 0.01);
    } catch {
      /* un bruitage raté ne doit jamais bloquer le jeu */
    }
  }

  stop(name: 'drumroll') {
    if (name !== 'drumroll' || !this.drum || !this.ctx) return;
    const { gain, sources } = this.drum;
    this.drum = null;
    const t = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + 0.08);
    for (const s of sources) {
      try {
        s.stop(t + 0.1);
      } catch {
        /* déjà arrêté */
      }
    }
    setTimeout(() => gain.disconnect(), 200);
  }

  /** @internal */
  startDrum(gain: GainNode, sources: AudioScheduledSourceNode[]) {
    this.stop('drumroll');
    this.drum = { gain, sources };
  }

  /** @internal */
  noise(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuffer || this.noiseBuffer.sampleRate !== ctx.sampleRate) {
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }
    return this.noiseBuffer;
  }
}

/* ------------------------------------------------------------------ */
/* Synthèse                                                            */
/* ------------------------------------------------------------------ */

type Synth = (sm: SoundManager, ctx: AudioContext, out: AudioNode, t: number) => void;

/** Note simple avec enveloppe attaque / déclin exponentiel. */
function tone(
  ctx: AudioContext, out: AudioNode, t: number, freq: number, dur: number,
  { type = 'sine', gain = 0.3, to, attack = 0.005, filter }: { type?: OscillatorType; gain?: number; to?: number; attack?: number; filter?: number } = {},
) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node: AudioNode = osc;
  if (filter) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = filter;
    osc.connect(f);
    node = f;
  }
  node.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.02);
  return osc;
}

function noiseHit(sm: SoundManager, ctx: AudioContext, out: AudioNode, t: number, dur: number, gain: number, freq = 1800) {
  const src = ctx.createBufferSource();
  src.buffer = sm.noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 0.8;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.01);
  return src;
}

const NOTE = (semitonesFromA4: number) => 440 * 2 ** (semitonesFromA4 / 12);

/** Clochette : fondamentale + partiel aigu qui s'éteint vite. */
function bell(ctx: AudioContext, out: AudioNode, t: number, freq: number, dur: number) {
  const d = Math.min(1.2, Math.max(0.35, dur));
  tone(ctx, out, t, freq, d, { gain: 0.12 });
  tone(ctx, out, t, freq * 2.76, d * 0.35, { gain: 0.035 });
}
const C5 = NOTE(3), E5 = NOTE(7), G5 = NOTE(10), C6 = NOTE(15), A5 = NOTE(12), F5 = NOTE(8);

const SYNTHS: Record<SfxName, Synth> = {
  submit: (_sm, ctx, out, t) => {
    tone(ctx, out, t, 880, 0.07, { gain: 0.18 });
    tone(ctx, out, t + 0.06, 1320, 0.1, { gain: 0.16 });
  },
  tick: (_sm, ctx, out, t) => {
    tone(ctx, out, t, 1100, 0.035, { type: 'square', gain: 0.07, filter: 3000 });
  },
  tickUrgent: (_sm, ctx, out, t) => {
    tone(ctx, out, t, 1500, 0.05, { type: 'square', gain: 0.1, filter: 4000 });
    tone(ctx, out, t + 0.09, 1500, 0.04, { type: 'square', gain: 0.06, filter: 4000 });
  },
  drumroll: (sm, ctx, out, t) => {
    // Roulement crescendo ~2,4 s (durée du suspense), arrêté proprement à la révélation.
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.35, t);
    bus.gain.linearRampToValueAtTime(0.9, t + 2.3);
    bus.connect(out);
    const sources: AudioScheduledSourceNode[] = [];
    const dur = 2.4;
    for (let x = 0; x < dur; x += 0.045) sources.push(noiseHit(sm, ctx, bus, t + x, 0.06, 0.25 + Math.random() * 0.1, 1200));
    sources.push(tone(ctx, bus, t, 70, dur, { type: 'triangle', gain: 0.2, attack: 0.3 }));
    sm.startDrum(bus, sources);
  },
  correct: (_sm, ctx, out, t) => {
    [C5, E5, G5, C6].forEach((f, i) => tone(ctx, out, t + i * 0.085, f, 0.35, { type: 'triangle', gain: 0.22 }));
    tone(ctx, out, t + 0.34, C6 * 2, 0.5, { gain: 0.06 });
  },
  wrong: (_sm, ctx, out, t) => {
    tone(ctx, out, t, 230, 0.22, { type: 'sawtooth', gain: 0.14, to: 190, filter: 900 });
    tone(ctx, out, t + 0.24, 170, 0.45, { type: 'sawtooth', gain: 0.14, to: 120, filter: 700 });
  },
  chambrage: (_sm, ctx, out, t) => {
    // « Wah-wah-wah-waaah » (trombone triste).
    const notes = [NOTE(-14), NOTE(-15), NOTE(-16), NOTE(-17)];
    notes.forEach((f, i) => {
      const last = i === notes.length - 1;
      const osc = tone(ctx, out, t + i * 0.38, f, last ? 1.1 : 0.36, { type: 'sawtooth', gain: 0.16, filter: 1100, attack: 0.03 });
      if (last) {
        const lfo = ctx.createOscillator();
        const depth = ctx.createGain();
        lfo.frequency.value = 6;
        depth.gain.value = 4;
        lfo.connect(depth).connect(osc.frequency);
        lfo.start(t + i * 0.38);
        lfo.stop(t + i * 0.38 + 1.15);
      }
    });
  },
  reveal: (_sm, ctx, out, t) => {
    [G5, C6, E5 * 2].forEach((f, i) => tone(ctx, out, t + i * 0.07, f, 0.4, { gain: 0.12 }));
  },
  emoji: (_sm, ctx, out, t) => {
    tone(ctx, out, t, 520 + Math.random() * 200, 0.09, { gain: 0.12, to: 1300 });
  },
  fanfare: (_sm, ctx, out, t) => {
    const seq: [number, number, number][] = [
      [C5, 0, 0.14], [C5, 0.16, 0.14], [C5, 0.32, 0.14], [G5, 0.48, 0.45], [E5, 1.0, 0.16], [G5, 1.18, 0.16],
    ];
    for (const [f, at, d] of seq) tone(ctx, out, t + at, f, d, { type: 'sawtooth', gain: 0.13, filter: 2200, attack: 0.02 });
    for (const f of [C5, E5, G5, C6]) tone(ctx, out, t + 1.38, f, 1.4, { type: 'sawtooth', gain: 0.08, filter: 2000, attack: 0.03 });
    for (const f of [F5, A5, C6]) tone(ctx, out, t + 1.38, f / 2, 1.4, { type: 'triangle', gain: 0.06 });
  },
};

export const soundManager = new SoundManager();
