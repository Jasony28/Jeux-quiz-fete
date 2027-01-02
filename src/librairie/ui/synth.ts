/** Console de mixage : un canal par famille de sons, un volume général et un garde-fou contre la saturation. */
export type Bus = 'fx' | 'voice' | 'music' | 'air';
/** Réglages du joueur, de 0 à 1. */
export interface Levels { volume: number; fx: number; voice: number; music: number; air: number; mute: boolean }
export type Wave = OscillatorType;
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/**
 * Gain de chaque canal, curseur à fond. Réglés en mesurant le volume ressenti avec les curseurs de départ :
 * la caisse et les clients devant, la radio 9 dB derrière, la rue encore plus loin.
 */
const FULL: Record<Bus, number> = { fx: 1.55, voice: 3.3, music: 1.5, air: 2.8 };
const BUSES = Object.keys(FULL) as Bus[];
/** L'oreille entend en logarithme : au carré, le milieu du curseur sonne vraiment « à moitié ». */
const curve = (x: number) => x * x;

export class Synth {
  readonly ctx: AudioContext;
  private readonly out: GainNode;
  private readonly bus = {} as Record<Bus, GainNode>;
  readonly hiss: AudioBuffer;

  constructor() {
    const ctx = (this.ctx = new AudioContext());
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    // Dix bruits en même temps ne doivent jamais grésiller.
    const guard = ctx.createDynamicsCompressor();
    guard.threshold.value = -12;
    guard.knee.value = 10;
    guard.ratio.value = 10;
    guard.attack.value = 0.004;
    guard.release.value = 0.16;
    // Et s'il reste une pointe, elle s'arrondit au lieu de claquer.
    const round = ctx.createWaveShaper();
    round.curve = Float32Array.from({ length: 2049 }, (_, i) => { const x = (i / 1024 - 1) * 2; const a = Math.abs(x); return Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)); });
    const half = ctx.createGain();
    half.gain.value = 0.5;
    this.out.connect(guard).connect(half).connect(round).connect(ctx.destination);
    for (const b of BUSES) { const g = ctx.createGain(); g.gain.value = 0; g.connect(this.out); this.bus[b] = g; }

    this.hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  input(b: Bus): GainNode { return this.bus[b]; }
  setLevels(l: Levels) {
    const t = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(l.mute ? 0 : curve(l.volume), t, 0.02);
    for (const b of BUSES) this.bus[b].gain.setTargetAtTime(curve(l[b]) * FULL[b], t, 0.02);
  }
  dispose() { void this.ctx.close().catch(() => {}); }

  /** Enveloppe : monte vite, redescend doucement. */
  env(t: number, d: number, g: number, to: AudioNode, attack = 0.004): GainNode {
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(g, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.01, d));
    gain.connect(to);
    return gain;
  }
  tone(to: AudioNode, f: number, t: number, d: number, g: number, type: Wave = 'sine', slide?: number, attack?: number) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d);
    o.connect(this.env(t, d, g, to, attack));
    o.start(t);
    o.stop(t + d + 0.05);
  }
  noise(to: AudioNode, t: number, d: number, g: number, f: number, q = 0.8, type: BiquadFilterType = 'bandpass', slide?: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.hiss;
    src.loop = true;
    const filter = this.filter(type, f, q);
    filter.frequency.setValueAtTime(f, t);
    if (slide) filter.frequency.exponentialRampToValueAtTime(slide, t + d);
    src.connect(filter).connect(this.env(t, d, g, to));
    src.start(t, Math.random() * 1.5);
    src.stop(t + d + 0.05);
  }
  filter(type: BiquadFilterType, frequency: number, q: number): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    return f;
  }
  /** Souffle continu : pluie, rumeur de la rue, brouhaha du magasin. */
  wind(type: BiquadFilterType, frequency: number, q: number): { gain: GainNode; filter: BiquadFilterNode } {
    const src = this.ctx.createBufferSource();
    src.buffer = this.hiss;
    src.loop = true;
    const filter = this.filter(type, frequency, q);
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.bus.air);
    src.start(0, Math.random() * 1.5);
    return { gain, filter };
  }
}
