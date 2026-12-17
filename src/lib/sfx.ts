/**
 * Bruitages synthétisés en Web Audio API — joués uniquement sur le PC hôte (TV).
 * Aucun fichier audio : tout est généré (oscillateurs + bruit filtré), donc rien à
 * télécharger et ça fonctionne hors ligne.
 *
 * Les navigateurs bloquent l'audio tant que l'utilisateur n'a pas interagi :
 * le contexte est déverrouillé au premier clic / à la première touche (cf. installUnlock).
 */

export type SfxName =
  | 'join' | 'start' | 'tick' | 'tickUrgent' | 'submit' | 'whoosh' | 'drumroll' | 'reveal' | 'fanfare' | 'pop' | 'pause';

type Listener = (unlocked: boolean) => void;

class SfxEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private listeners = new Set<Listener>();
  private lastPlayed: Partial<Record<SfxName, number>> = {};
  volume = 0.7;

  get unlocked() {
    return this.ctx?.state === 'running';
  }

  /** Crée / relance le contexte audio (doit être appelé pendant un geste utilisateur). */
  unlock() {
    if (typeof window === 'undefined') return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      // Léger compresseur : niveau homogène sur les enceintes de la TV.
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.master.connect(comp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.ctx.addEventListener('statechange', () => this.emit());
    }
    if (this.ctx.state !== 'running') this.ctx.resume().then(() => this.emit()).catch(() => {});
    this.emit();
  }

  subscribe(l: Listener) {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  }

  private emit() {
    for (const l of this.listeners) l(this.unlocked);
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  /** Joue un bruitage. `gain` multiplie le volume (ex. 0.4 pendant un extrait musical). */
  play(name: SfxName, opts: { gain?: number; duration?: number } = {}) {
    const ctx = this.ctx;
    if (!ctx || !this.master || ctx.state !== 'running') return;
    // Anti-rafale : un même son au plus toutes les 60 ms (120 ms pour les réactions).
    const nowMs = performance.now();
    const minGap = name === 'pop' ? 120 : 60;
    if (nowMs - (this.lastPlayed[name] ?? 0) < minGap) return;
    this.lastPlayed[name] = nowMs;

    const out = ctx.createGain();
    out.gain.value = opts.gain ?? 1;
    out.connect(this.master);
    const t = ctx.currentTime + 0.01;
    const g = SOUNDS[name];
    g(ctx, out, t, this.noise!, opts.duration);
  }
}

/* ------------------------------------------------------------------ */
/* Briques de synthèse                                                 */
/* ------------------------------------------------------------------ */

type Synth = (ctx: AudioContext, out: AudioNode, t: number, noise: AudioBuffer, duration?: number) => void;

function tone(ctx: AudioContext, out: AudioNode, t: number, freq: number, dur: number, opts: {
  type?: OscillatorType; gain?: number; attack?: number; glideTo?: number; detune?: number;
} = {}) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (opts.glideTo) osc.frequency.exponentialRampToValueAtTime(opts.glideTo, t + dur);
  if (opts.detune) osc.detune.value = opts.detune;
  const peak = opts.gain ?? 0.3;
  const attack = opts.attack ?? 0.005;
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(peak, t + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(env).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** Cloche : fondamentale + partiels inharmoniques. */
function bell(ctx: AudioContext, out: AudioNode, t: number, freq: number, dur = 1.2, gain = 0.18) {
  tone(ctx, out, t, freq, dur, { type: 'sine', gain });
  tone(ctx, out, t, freq * 2.76, dur * 0.5, { type: 'sine', gain: gain * 0.35 });
  tone(ctx, out, t, freq * 5.4, dur * 0.25, { type: 'sine', gain: gain * 0.15 });
}

function noiseHit(ctx: AudioContext, out: AudioNode, t: number, noise: AudioBuffer, dur: number, opts: {
  type?: BiquadFilterType; freq?: number; freqTo?: number; gain?: number; q?: number; attack?: number;
} = {}) {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = opts.type ?? 'bandpass';
  filter.frequency.setValueAtTime(opts.freq ?? 2000, t);
  if (opts.freqTo) filter.frequency.exponentialRampToValueAtTime(opts.freqTo, t + dur);
  filter.Q.value = opts.q ?? 1;
  const env = ctx.createGain();
  const peak = opts.gain ?? 0.3;
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(peak, t + (opts.attack ?? 0.004));
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(env).connect(out);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.05);
}

const NOTE = (semitonesFromA4: number) => 440 * 2 ** (semitonesFromA4 / 12);
const C5 = NOTE(3), E5 = NOTE(7), G5 = NOTE(10), C6 = NOTE(15), E6 = NOTE(19), G6 = NOTE(22), B5 = NOTE(14);

const SOUNDS: Record<SfxName, Synth> = {
  /** Joueur qui rejoint : « ding-ding » de clochettes. */
  join: (ctx, out, t) => {
    bell(ctx, out, t, E6, 0.9, 0.16);
    bell(ctx, out, t + 0.11, B5 * 2, 1.1, 0.14);
  },
  /** Nouvelle question : petit motif ascendant. */
  start: (ctx, out, t) => {
    [C5, E5, G5].forEach((f, i) => tone(ctx, out, t + i * 0.07, f, 0.22, { type: 'triangle', gain: 0.16 }));
    bell(ctx, out, t + 0.21, C6, 0.8, 0.12);
  },
  /** Seconde qui passe (10 dernières secondes). */
  tick: (ctx, out, t) => {
    tone(ctx, out, t, 1050, 0.05, { type: 'square', gain: 0.05 });
  },
  /** 5 dernières secondes : plus aigu, plus présent. */
  tickUrgent: (ctx, out, t) => {
    tone(ctx, out, t, 1480, 0.07, { type: 'square', gain: 0.075 });
    tone(ctx, out, t, 740, 0.07, { type: 'sine', gain: 0.08 });
  },
  /** Un joueur a répondu : goutte discrète. */
  submit: (ctx, out, t) => {
    tone(ctx, out, t, 880, 0.12, { type: 'sine', gain: 0.1, glideTo: 1320 });
  },
  /** Bannière d'intro : souffle filtré. */
  whoosh: (ctx, out, t, noise) => {
    noiseHit(ctx, out, t, noise, 0.7, { type: 'bandpass', freq: 400, freqTo: 4500, gain: 0.22, q: 0.8, attack: 0.25 });
    bell(ctx, out, t + 0.45, G6, 1.2, 0.08);
  },
  /** Roulement de tambour (verdict) avec crescendo. */
  drumroll: (ctx, out, t, noise, duration = 2.4) => {
    const hits = Math.floor(duration * 22);
    for (let i = 0; i < hits; i++) {
      const at = t + i / 22;
      const level = 0.05 + 0.2 * (i / hits);
      noiseHit(ctx, out, at, noise, 0.07, { type: 'bandpass', freq: 900 + Math.random() * 300, gain: level, q: 1.4 });
      tone(ctx, out, at, 120 + Math.random() * 10, 0.06, { type: 'sine', gain: level * 0.6 });
    }
  },
  /** Révélation : accord cuivré + cymbale. */
  reveal: (ctx, out, t, noise) => {
    for (const f of [C5, E5, G5, C6]) {
      tone(ctx, out, t, f, 0.9, { type: 'sawtooth', gain: 0.06, attack: 0.02, detune: (Math.random() - 0.5) * 12 });
      tone(ctx, out, t, f, 0.9, { type: 'triangle', gain: 0.08, attack: 0.02 });
    }
    noiseHit(ctx, out, t, noise, 1.4, { type: 'highpass', freq: 6000, gain: 0.16 });
    tone(ctx, out, t, 65, 0.4, { type: 'sine', gain: 0.35, glideTo: 45 });
  },
  /** Podium / classement : fanfare. */
  fanfare: (ctx, out, t, noise) => {
    const seq = [C5, C5, C5, G5, E5, C6];
    const times = [0, 0.12, 0.24, 0.4, 0.62, 0.84];
    seq.forEach((f, i) => {
      const dur = i === seq.length - 1 ? 1.3 : 0.2;
      tone(ctx, out, t + times[i], f, dur, { type: 'sawtooth', gain: 0.07, attack: 0.015 });
      tone(ctx, out, t + times[i], f * 2, dur, { type: 'triangle', gain: 0.05, attack: 0.015 });
    });
    for (const f of [E6, G6]) tone(ctx, out, t + 0.84, f, 1.3, { type: 'triangle', gain: 0.05, attack: 0.02 });
    noiseHit(ctx, out, t + 0.84, noise, 1.5, { type: 'highpass', freq: 7000, gain: 0.14 });
  },
  /** Réaction emoji : « pop ». */
  pop: (ctx, out, t) => {
    tone(ctx, out, t, 620 + Math.random() * 180, 0.09, { type: 'sine', gain: 0.09, glideTo: 220 });
  },
  /** Pause repas : deux notes descendantes. */
  pause: (ctx, out, t) => {
    bell(ctx, out, t, G5, 0.7, 0.12);
    bell(ctx, out, t + 0.16, C5, 1, 0.12);
  },
};

export const sfx = new SfxEngine();

/** Déverrouille l'audio au premier geste (clic, touche, toucher). */
export function installUnlock() {
  if (typeof window === 'undefined') return () => {};
  const go = () => sfx.unlock();
  const evts = ['pointerdown', 'keydown', 'touchstart'] as const;
  for (const e of evts) window.addEventListener(e, go, { passive: true });
  return () => { for (const e of evts) window.removeEventListener(e, go); };
}
