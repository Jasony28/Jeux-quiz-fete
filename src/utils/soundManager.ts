import { useSyncExternalStore } from 'react';

/**
 * Sons du PC Hôte (Web Audio API) : un seul AudioContext pour toute l'appli.
 * Tous les effets sont synthétisés (aucun fichier à charger), passent par un
 * volume général puis un compresseur (pas de saturation quand plusieurs sons
 * se superposent). Le volume et la coupure (touche M) sont mémorisés et
 * s'appliquent aussi aux extraits MP3 du Quiz Musique (voir HostAudio).
 */

export type Sfx =
  | 'submit' | 'tick' | 'tickUrgent' | 'correct' | 'wrong' | 'chambrage' | 'reaction' | 'fanfare' | 'intro' | 'whoosh' | 'reveal'
  | 'wheelTick' | 'wheelStop' | 'bet';

export type AudioState = 'running' | 'suspended' | 'unavailable';

export interface SoundSnapshot {
  muted: boolean;
  volume: number;
  state: AudioState;
  /** Le narrateur parle : effets et extraits musicaux baissés. */
  voiceDucked: boolean;
}

const MUTE_KEY = 'gsn_muted';
/** Niveau des effets / de la musique pendant que le narrateur parle. */
export const VOICE_DUCK = 0.25;
const VOLUME_KEY = 'gsn_volume';

/** Délai minimal entre deux occurrences d'un même son (ms) : évite les rafales. */
const MIN_GAP: Record<Sfx, number> = {
  submit: 90, tick: 500, tickUrgent: 500, correct: 400, wrong: 400, chambrage: 800, reaction: 140,
  fanfare: 2000, intro: 1000, whoosh: 500, reveal: 400, wheelTick: 25, wheelStop: 800, bet: 1000,
};
/** Nombre maximal de sons simultanés (hors roulement de tambour). */
const MAX_VOICES = 10;

function readStorage(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}
function writeStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* stockage indisponible : réglage non mémorisé */
  }
}

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.8);

class SoundManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private fx: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private drum: GainNode | null = null;
  private drumTimer: ReturnType<typeof setTimeout> | null = null;
  private lastPlayed = new Map<Sfx, number>();
  private voices = 0;
  private listeners = new Set<() => void>();
  private snapshot: SoundSnapshot;
  private autoUnlockInstalled = false;

  constructor() {
    const stored = readStorage(VOLUME_KEY);
    this.snapshot = {
      muted: readStorage(MUTE_KEY) === '1',
      volume: stored === null ? 0.8 : clamp01(Number(stored)),
      state: typeof window !== 'undefined' && this.AudioCtor() ? 'suspended' : 'unavailable',
      voiceDucked: false,
    };
  }

  /* ---- Store (useSyncExternalStore) ------------------------------- */

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };
  getSnapshot = () => this.snapshot;
  private emit(patch: Partial<SoundSnapshot>) {
    const next = { ...this.snapshot, ...patch };
    if (
      next.muted === this.snapshot.muted &&
      next.volume === this.snapshot.volume &&
      next.state === this.snapshot.state &&
      next.voiceDucked === this.snapshot.voiceDucked
    ) return;
    this.snapshot = next;
    for (const l of this.listeners) l();
  }

  /* ---- AudioContext ----------------------------------------------- */

  private AudioCtor(): typeof AudioContext | null {
    const g = globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    return g.AudioContext ?? g.webkitAudioContext ?? null;
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = this.AudioCtor();
    if (!Ctor) {
      this.emit({ state: 'unavailable' });
      return null;
    }
    try {
      const ctx = new Ctor();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 12;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.2;
      compressor.connect(ctx.destination);
      const master = ctx.createGain();
      master.connect(compressor);
      // Bus des effets, baissé pendant que le narrateur parle.
      const fx = ctx.createGain();
      fx.gain.value = this.snapshot.voiceDucked ? VOICE_DUCK : 1;
      fx.connect(master);
      this.ctx = ctx;
      this.master = master;
      this.fx = fx;
      this.applyGain();
      ctx.onstatechange = () => this.emit({ state: ctx.state === 'running' ? 'running' : 'suspended' });
      this.emit({ state: ctx.state === 'running' ? 'running' : 'suspended' });
      return ctx;
    } catch {
      this.emit({ state: 'unavailable' });
      return null;
    }
  }

  /** Débloque le son (à appeler dans un clic / une touche). */
  unlock = async (): Promise<AudioState> => {
    const ctx = this.ensureContext();
    if (!ctx) return 'unavailable';
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        /* le navigateur refuse encore : on réessaiera au prochain clic */
      }
    }
    const state: AudioState = ctx.state === 'running' ? 'running' : 'suspended';
    this.emit({ state });
    return state;
  };

  /** Déblocage automatique au premier clic / à la première touche. */
  installAutoUnlock() {
    if (this.autoUnlockInstalled || typeof window === 'undefined') return;
    this.autoUnlockInstalled = true;
    // Décalé d'un tour : le bouton cliqué (ex. « Démarrer la soirée ») agit d'abord,
    // avant que le déblocage ne le retire de l'écran. L'activation reste acquise.
    const handler = () => setTimeout(() => {
      this.unlock().then((s) => {
        if (s !== 'suspended') {
          window.removeEventListener('pointerdown', handler, true);
          window.removeEventListener('keydown', handler, true);
        }
      });
    }, 0);
    window.addEventListener('pointerdown', handler, true);
    window.addEventListener('keydown', handler, true);
  }

  /* ---- Volume / coupure ------------------------------------------- */

  private applyGain() {
    if (!this.ctx || !this.master) return;
    const target = this.snapshot.muted ? 0 : this.snapshot.volume;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(target, t, 0.015);
  }

  /** Baisse (narrateur qui parle) ou remonte en douceur les effets et la musique. */
  setVoiceDucked = (on: boolean) => {
    if (on === this.snapshot.voiceDucked) return;
    this.emit({ voiceDucked: on });
    if (!this.ctx || !this.fx) return;
    const t = this.ctx.currentTime;
    this.fx.gain.cancelScheduledValues(t);
    // Baisse rapide avant la voix, remontée lente après.
    this.fx.gain.setTargetAtTime(on ? VOICE_DUCK : 1, t, on ? 0.05 : 0.35);
  };

  setMuted = (muted: boolean) => {
    writeStorage(MUTE_KEY, muted ? '1' : '0');
    this.emit({ muted });
    this.applyGain();
  };
  toggleMute = () => this.setMuted(!this.snapshot.muted);

  setVolume = (volume: number) => {
    const v = clamp01(volume);
    writeStorage(VOLUME_KEY, String(v));
    this.emit({ volume: v });
    this.applyGain();
  };

  /* ---- Briques de synthèse ---------------------------------------- */

  private ready(): AudioContext | null {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.master || this.snapshot.muted) return null;
    return ctx;
  }

  private noise(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuffer) {
      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }
    return this.noiseBuffer;
  }

  private tone(ctx: AudioContext, out: AudioNode, o: {
    freq: number; at: number; dur: number; type?: OscillatorType; gain?: number; to?: number; attack?: number; vibrato?: number;
  }) {
    const t0 = ctx.currentTime + o.at;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + o.dur);
    if (o.vibrato) {
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = 6;
      depth.gain.value = o.vibrato;
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t0);
      lfo.stop(t0 + o.dur + 0.05);
    }
    const peak = o.gain ?? 0.3;
    const attack = o.attack ?? 0.008;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    osc.connect(g).connect(out);
    osc.start(t0);
    osc.stop(t0 + o.dur + 0.05);
    return osc;
  }

  private burst(ctx: AudioContext, out: AudioNode, o: { at: number; dur: number; gain: number; filter: BiquadFilterType; freq: number; q?: number; to?: number }) {
    const t0 = ctx.currentTime + o.at;
    const src = ctx.createBufferSource();
    src.buffer = this.noise(ctx);
    const f = ctx.createBiquadFilter();
    f.type = o.filter;
    f.frequency.setValueAtTime(o.freq, t0);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t0 + o.dur);
    f.Q.value = o.q ?? 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.gain, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    src.connect(f).connect(g).connect(out);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + o.dur + 0.05);
    return src;
  }

  /* ---- Effets ----------------------------------------------------- */

  play = (name: Sfx) => {
    const ctx = this.ready();
    if (!ctx) return;
    const now = performance.now();
    if (now - (this.lastPlayed.get(name) ?? -Infinity) < MIN_GAP[name]) return;
    if (this.voices >= MAX_VOICES) return;
    this.lastPlayed.set(name, now);

    // Chaque effet a son propre bus, libéré à la fin (compte des voix).
    const bus = ctx.createGain();
    bus.connect(this.fx!);
    const length = this.render(ctx, bus, name);
    this.voices++;
    setTimeout(() => {
      this.voices = Math.max(0, this.voices - 1);
      bus.disconnect();
    }, (length + 0.2) * 1000);
  };

  /** Dessine l'effet sur `out` et renvoie sa durée (s). */
  private render(ctx: AudioContext, out: AudioNode, name: Sfx): number {
    const C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5, G4 = 392;
    switch (name) {
      case 'submit': // ✓ petit « ding » de validation
        this.tone(ctx, out, { freq: 1318.5, at: 0, dur: 0.12, gain: 0.18 });
        this.tone(ctx, out, { freq: 1760, at: 0.06, dur: 0.18, gain: 0.15 });
        return 0.25;
      case 'tick': // tic-tac discret
      case 'tickUrgent': {
        const urgent = name === 'tickUrgent';
        this.burst(ctx, out, { at: 0, dur: 0.04, gain: urgent ? 0.35 : 0.2, filter: 'bandpass', freq: urgent ? 2600 : 1800, q: 6 });
        this.tone(ctx, out, { freq: urgent ? 1400 : 1000, at: 0, dur: 0.05, type: 'square', gain: urgent ? 0.08 : 0.04 });
        return 0.08;
      }
      case 'correct': // arpège montant joyeux
        [C5, E5, G5, C6].forEach((f, i) => this.tone(ctx, out, { freq: f, at: i * 0.09, dur: 0.35, type: 'triangle', gain: 0.22 }));
        return 0.7;
      case 'reveal': // « ta-da » (votes, réponses libres)
        this.tone(ctx, out, { freq: G4, at: 0, dur: 0.15, type: 'triangle', gain: 0.2 });
        [C5, E5, G5].forEach((f) => this.tone(ctx, out, { freq: f, at: 0.15, dur: 0.6, type: 'triangle', gain: 0.14 }));
        return 0.8;
      case 'wrong': // buzzer grave
        this.tone(ctx, out, { freq: 220, at: 0, dur: 0.22, type: 'sawtooth', gain: 0.12, to: 180 });
        this.tone(ctx, out, { freq: 160, at: 0.24, dur: 0.4, type: 'sawtooth', gain: 0.12, to: 110 });
        return 0.7;
      case 'chambrage': // « wah wah wah wahhh » contre-génération
        [392, 370, 349.2].forEach((f, i) => this.tone(ctx, out, { freq: f, at: i * 0.32, dur: 0.3, type: 'sawtooth', gain: 0.08, attack: 0.04 }));
        this.tone(ctx, out, { freq: 329.6, at: 0.96, dur: 0.9, type: 'sawtooth', gain: 0.08, attack: 0.04, vibrato: 7, to: 311 });
        return 1.9;
      case 'wheelTick': // cliquetis de la roue (languette sur un picot)
        this.burst(ctx, out, { at: 0, dur: 0.025, gain: 0.3, filter: 'highpass', freq: 3000 });
        this.tone(ctx, out, { freq: 1800, at: 0, dur: 0.02, type: 'square', gain: 0.03 });
        return 0.04;
      case 'wheelStop': // la roue s'arrête : « ding ding »
        this.tone(ctx, out, { freq: 1568, at: 0, dur: 0.5, gain: 0.18 });
        this.tone(ctx, out, { freq: 2093, at: 0.15, dur: 0.8, gain: 0.15 });
        return 1;
      case 'bet': // ambiance « tout ou rien » : grondement montant
        this.tone(ctx, out, { freq: 55, at: 0, dur: 1.4, type: 'sawtooth', gain: 0.12, to: 110, attack: 0.3 });
        this.burst(ctx, out, { at: 0, dur: 1.4, gain: 0.08, filter: 'lowpass', freq: 300, to: 1200 });
        [C5, G5].forEach((f, i) => this.tone(ctx, out, { freq: f, at: 1.2 + i * 0.12, dur: 0.5, type: 'triangle', gain: 0.15 }));
        return 1.9;
      case 'reaction': // petit « pop » emoji
        this.tone(ctx, out, { freq: 500, at: 0, dur: 0.09, gain: 0.12, to: 1100 });
        return 0.12;
      case 'intro': // clochettes de Noël
        [E5, E5, E5, E5, E5, E5, E5, G5, C5, 587.33, E5].forEach((f, i) => {
          const at = [0, 0.15, 0.3, 0.6, 0.75, 0.9, 1.2, 1.35, 1.5, 1.65, 1.8][i];
          this.tone(ctx, out, { freq: f, at, dur: 0.35, gain: 0.12 });
          this.tone(ctx, out, { freq: f * 2.76, at, dur: 0.2, gain: 0.03 });
        });
        return 2.3;
      case 'whoosh': // transition classement
        this.burst(ctx, out, { at: 0, dur: 0.6, gain: 0.25, filter: 'bandpass', freq: 400, to: 3500, q: 2 });
        return 0.7;
      case 'fanfare': // fin de partie / podium
        [[G4, 0], [C5, 0.18], [E5, 0.36], [G5, 0.54]].forEach(([f, at]) => this.tone(ctx, out, { freq: f, at, dur: 0.2, type: 'square', gain: 0.07 }));
        [C5, E5, G5, C6].forEach((f) => this.tone(ctx, out, { freq: f, at: 0.75, dur: 1.4, type: 'triangle', gain: 0.13 }));
        [G5, C6].forEach((f) => this.tone(ctx, out, { freq: f, at: 0.75, dur: 1.4, type: 'square', gain: 0.04 }));
        this.burst(ctx, out, { at: 0.75, dur: 1.2, gain: 0.12, filter: 'highpass', freq: 6000 });
        return 2.3;
    }
  }

  /** Roulement de tambour pendant le suspense (s'arrête seul ou via stopDrumroll). */
  startDrumroll = (durationMs: number) => {
    this.stopDrumroll();
    const ctx = this.ready();
    if (!ctx) return;
    const dur = Math.max(0.3, Math.min(10, durationMs / 1000));
    const bus = ctx.createGain();
    bus.connect(this.fx!);
    const t0 = ctx.currentTime;
    bus.gain.setValueAtTime(0.35, t0);
    bus.gain.linearRampToValueAtTime(1, t0 + dur);
    const step = 0.05;
    for (let at = 0; at < dur - 0.05; at += step) {
      this.burst(ctx, bus, { at: at + Math.random() * 0.006, dur: 0.07, gain: 0.22, filter: 'bandpass', freq: 180 + Math.random() * 40, q: 1.2 });
    }
    // Coup de cymbale final.
    this.burst(ctx, bus, { at: dur, dur: 1.1, gain: 0.25, filter: 'highpass', freq: 5000 });
    this.drum = bus;
    this.drumTimer = setTimeout(() => this.releaseDrum(bus), (dur + 1.4) * 1000);
  };

  stopDrumroll = () => {
    if (this.drum && this.ctx) {
      const t = this.ctx.currentTime;
      this.drum.gain.cancelScheduledValues(t);
      this.drum.gain.setTargetAtTime(0, t, 0.03);
      const bus = this.drum;
      setTimeout(() => this.releaseDrum(bus), 200);
    }
    this.drum = null;
    if (this.drumTimer) clearTimeout(this.drumTimer);
    this.drumTimer = null;
  };

  private releaseDrum(bus: GainNode) {
    try {
      bus.disconnect();
    } catch {
      /* déjà déconnecté */
    }
    if (this.drum === bus) this.drum = null;
  }
}

export const soundManager = new SoundManager();

/** État du son (coupé, volume, AudioContext) pour l'interface. */
export function useSound(): SoundSnapshot {
  return useSyncExternalStore(soundManager.subscribe, soundManager.getSnapshot, soundManager.getSnapshot);
}
