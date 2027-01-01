/** Sons du jeu, fabriqués dans le navigateur : aucun fichier à télécharger. */
import type { WeatherId } from '../data/calendar';
import type { EventKind } from '../sim/types';
import { type Note, type Tune, nextTune } from './tunes';

export type Sound = EventKind | 'pas' | 'touche' | 'piece' | 'erreur' | 'ronron' | 'ouvrir' | 'fermer' | 'choix' | 'valide';
type Wave = OscillatorType;
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
/** Niveau général, réglé en mesurant chaque son : les courants montent vers −14 dB, les plus lourds vers −6 dB. */
const LEVEL = 2.3;

export class Sounds {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private fx!: GainNode;
  private radio!: GainNode;
  private rain!: { gain: GainNode; filter: BiquadFilterNode };
  private hum!: GainNode;
  private hiss!: AudioBuffer;
  private volume = 0.8;
  private music = 0.5;
  /** Où sont les oreilles : position et direction du regard. */
  private ear = { x: 0, z: 0, yaw: 0, indoor: true };
  private weather: WeatherId = 'nuages';
  private muted = false;

  private tune: Tune | null = null;
  private tuneAt = 0;
  private cursor = 0;
  private nextBird = 0;
  private lastVoice = 0;

  /** À appeler au premier clic : les navigateurs interdisent le son avant. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !this.muted) void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const { ctx } = this;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 6;
    this.out.connect(limiter).connect(ctx.destination);
    this.fx = ctx.createGain();
    this.fx.connect(this.out);

    this.hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // Petite radio posée sur le comptoir : ni graves, ni aigus.
    this.radio = ctx.createGain();
    this.radio.gain.value = 0;
    const low = ctx.createBiquadFilter();
    low.type = 'highpass';
    low.frequency.value = 190;
    const high = ctx.createBiquadFilter();
    high.type = 'lowpass';
    high.frequency.value = 2600;
    this.radio.connect(low).connect(high).connect(this.out);

    const loop = (type: BiquadFilterType, frequency: number, q: number) => {
      const src = ctx.createBufferSource();
      src.buffer = this.hiss;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.out);
      src.start();
      return { gain, filter };
    };
    this.rain = loop('lowpass', 5200, 0.2);
    this.hum = loop('lowpass', 150, 0.4).gain;
    this.tuneAt = ctx.currentTime + 2.5;
    this.setVolume(this.volume, this.music);
  }

  setVolume(volume: number, music: number) {
    this.volume = volume;
    this.music = music;
    if (this.ctx) this.out.gain.setTargetAtTime(volume * volume * LEVEL, this.ctx.currentTime, 0.02);
  }
  /** Pause du jeu ou onglet caché. */
  mute(on: boolean) {
    if (this.muted === on) return;
    this.muted = on;
    if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume());
  }
  dispose() { void this.ctx?.close().catch(() => {}); this.ctx = null; }

  /* ---- Briques ------------------------------------------------------------ */

  private env(t: number, d: number, g: number, to: AudioNode, attack = 0.004): GainNode {
    const gain = this.ctx!.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(g, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.01, d));
    gain.connect(to);
    return gain;
  }
  private tone(f: number, t: number, d: number, g: number, type: Wave = 'sine', slide?: number, to: AudioNode = this.bus) {
    const o = this.ctx!.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d);
    o.connect(this.env(t, d, g, to));
    o.start(t);
    o.stop(t + d + 0.05);
  }
  private noise(t: number, d: number, g: number, f: number, q = 0.8, type: BiquadFilterType = 'bandpass', slide?: number) {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.hiss;
    src.loop = true;
    const filter = this.ctx!.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(f, t);
    if (slide) filter.frequency.exponentialRampToValueAtTime(slide, t + d);
    filter.Q.value = q;
    src.connect(filter).connect(this.env(t, d, g, this.bus));
    src.start(t, Math.random() * 1.5);
    src.stop(t + d + 0.05);
  }
  /** Sortie du son en cours : au centre, ou placée dans l'espace. */
  private bus!: AudioNode;
  private place(x?: number, z?: number): number {
    this.bus = this.fx;
    if (x === undefined || z === undefined) return 1;
    const [dx, dz] = [x - this.ear.x, z - this.ear.z];
    const d = Math.hypot(dx, dz);
    const pan = this.ctx!.createStereoPanner();
    // À droite du regard : (−cos, sin).
    pan.pan.value = d < 0.4 ? 0 : Math.max(-0.75, Math.min(0.75, ((-dx * Math.cos(this.ear.yaw) + dz * Math.sin(this.ear.yaw)) / d) * 0.75));
    const gain = this.ctx!.createGain();
    gain.gain.value = 1 / (1 + Math.max(0, d - 1) * 0.28);
    pan.connect(gain).connect(this.fx);
    this.bus = pan;
    return gain.gain.value;
  }

  /* ---- Bruitages ---------------------------------------------------------- */

  play(kind: Sound, at?: { x?: number; z?: number }) {
    if (!this.ctx || this.muted || this.volume <= 0) return;
    if (this.place(at?.x, at?.z) < 0.1) return;
    const t = this.ctx.currentTime + 0.005;
    const r = Math.random();
    const bell = (f: number, when: number, g = 0.16, d = 0.9) => { this.tone(f, when, d, g); this.tone(f * 2.76, when, d * 0.5, g * 0.35); this.tone(f * 5.4, when, d * 0.22, g * 0.16); };
    const notes = (list: number[], step: number, g = 0.14, type: Wave = 'triangle', d = 0.28) => list.forEach((m, i) => this.tone(hz(m), t + i * step, d + (i === list.length - 1 ? 0.25 : 0), g, type));
    switch (kind) {
      case 'cloche': bell(1480, t, 0.1, 0.7); bell(1245, t + 0.13, 0.08, 0.9); break;
      case 'bip': this.tone(1870, t, 0.085, 0.05, 'square'); this.tone(1870, t, 0.1, 0.08); break;
      case 'encaisse': this.noise(t, 0.05, 0.25, 2600, 1.2); bell(2093, t + 0.05, 0.13, 0.6); bell(2637, t + 0.13, 0.13, 0.9); this.noise(t + 0.2, 0.12, 0.16, 900, 0.7); break;
      case 'pose': this.noise(t, 0.05, 0.3, 900 + r * 500, 1.1); this.tone(190 + r * 50, t, 0.06, 0.16, 'sine', 90); break;
      case 'prend': this.noise(t, 0.14, 0.42, 500, 0.9, 'bandpass', 1700); break;
      case 'lache': this.tone(105, t, 0.16, 0.36, 'sine', 48); this.noise(t, 0.1, 0.32, 420, 0.7); break;
      case 'recycle': for (let i = 0; i < 5; i++) this.noise(t + i * 0.055 + Math.random() * 0.02, 0.07, 0.24 - i * 0.03, 1300 + Math.random() * 1500, 1.4); this.tone(130, t + 0.3, 0.2, 0.4, 'sine', 55); break;
      case 'camion':
        for (const [d, l] of [[0, 0.11], [0.19, 0.24]]) { this.tone(392, t + d, l, 0.07, 'sawtooth'); this.tone(494, t + d, l, 0.07, 'sawtooth'); }
        this.noise(t + 0.5, 1.3, 0.2, 170, 0.8, 'lowpass');
        break;
      case 'niveau': notes([67, 72, 76, 79, 84], 0.1, 0.17); notes([60, 64, 67, 72, 76], 0.1, 0.08, 'sine', 0.5); break;
      case 'objectif': notes([72, 76, 81], 0.085, 0.14); break;
      case 'bravo': notes([72, 79], 0.1, 0.14); break;
      case 'info': this.tone(880, t, 0.1, 0.07); break;
      case 'alerte': this.tone(208, t, 0.2, 0.14, 'square', 196); this.tone(208, t + 0.25, 0.3, 0.14, 'square', 165); break;
      case 'chat': this.tone(620, t, 0.07, 0.13, 'sine', 930); break;
      case 'ouvre': bell(1318, t, 0.1); notes([67, 71, 74, 79], 0.12, 0.12); break;
      case 'ferme': notes([79, 74, 71, 67], 0.15, 0.12); break;
      case 'achat': [0, 0.06, 0.13].forEach((d, i) => bell(2400 + i * 380, t + d, 0.06, 0.25)); break;
      case 'vol': for (let i = 0; i < 4; i++) this.tone(i % 2 ? 720 : 960, t + i * 0.13, 0.12, 0.11, 'sawtooth'); break;
      case 'attrape': this.tone(2200, t, 0.1, 0.12, 'sine', 2900); this.tone(2900, t + 0.1, 0.22, 0.12, 'sine', 2300); notes([67, 72, 76], 0.09, 0.13); break;
      case 'frites': this.noise(t, 1.1, 0.13, 5200, 0.6, 'highpass'); for (let i = 0; i < 7; i++) this.noise(t + 0.15 + Math.random() * 0.8, 0.03, 0.22, 2600 + Math.random() * 2600, 2.5); break;
      case 'meuble': this.tone(120, t, 0.14, 0.34, 'sine', 60); this.noise(t, 0.08, 0.26, 620, 1); this.tone(140, t + 0.14, 0.12, 0.3, 'sine', 70); break;
      case 'jour': this.noise(t, 0.35, 0.2, 1800, 0.5, 'bandpass', 4200); notes([60, 64, 67, 72], 0.14, 0.1); break;
      case 'pas': this.noise(t, 0.07, this.ear.indoor ? 0.2 : 0.26, (this.ear.indoor ? 520 : 330) + r * 180, 1.3); break;
      case 'touche': this.tone(1120 + r * 40, t, 0.045, 0.07, 'triangle'); break;
      case 'piece': bell(3100 + r * 700, t, 0.07, 0.3); break;
      case 'erreur': this.tone(196, t, 0.13, 0.15, 'triangle', 155); break;
      case 'ronron': for (let i = 0; i < 26; i++) this.noise(t + i * 0.046, 0.036, 0.5 * Math.sin((i / 26) * Math.PI), 130, 2, 'lowpass'); break;
      case 'ouvrir': this.noise(t, 0.12, 0.24, 1200, 0.8, 'bandpass', 3200); break;
      case 'fermer': this.noise(t, 0.11, 0.19, 3000, 0.8, 'bandpass', 1100); break;
      case 'choix': this.tone(700, t, 0.05, 0.08, 'triangle'); break;
      case 'valide': notes([76, 81], 0.06, 0.09); break;
    }
  }

  /** Petit charabia d'un client qui parle ; `pitch` : 1 = adulte, plus haut pour un enfant. */
  voice(seed: number, pitch: number, syllables: number, at: { x: number; z: number }) {
    if (!this.ctx || this.muted || this.ctx.currentTime - this.lastVoice < 0.5) return;
    if (this.place(at.x, at.z) < 0.34) return;
    this.lastVoice = this.ctx.currentTime;
    const base = (130 + (seed % 7) * 15) * pitch;
    const t = this.ctx.currentTime + 0.02;
    for (let i = 0; i < Math.min(7, syllables); i++) {
      const at0 = t + i * 0.105;
      const f = base * (1 + Math.sin(seed * 3.7 + i * 2.1) * 0.16);
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, at0);
      o.frequency.linearRampToValueAtTime(f * (i % 2 ? 0.9 : 1.1), at0 + 0.09);
      const mouth = this.ctx.createBiquadFilter();
      mouth.type = 'bandpass';
      mouth.Q.value = 2.4;
      mouth.frequency.setValueAtTime(420, at0);
      mouth.frequency.linearRampToValueAtTime(620 + ((seed + i * 5) % 5) * 190, at0 + 0.04);
      o.connect(mouth).connect(this.env(at0, 0.095, 0.15, this.bus, 0.014));
      o.start(at0);
      o.stop(at0 + 0.12);
    }
  }

  /* ---- Ambiance ----------------------------------------------------------- */

  /** À chaque image : oreilles du joueur, pluie, oiseaux et radio. */
  listen(ear: { x: number; z: number; yaw: number; indoor: boolean }, weather: WeatherId, minute: number, rnd = Math.random) {
    this.ear = ear;
    this.weather = weather;
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const wet = { pluie: 0.05, drache: 0.13 }[this.weather as 'pluie' | 'drache'] ?? 0;
    this.rain.gain.gain.setTargetAtTime(wet * (ear.indoor ? 0.5 : 1), t, 0.25);
    this.rain.filter.frequency.setTargetAtTime(ear.indoor ? 900 : 5200, t, 0.2);
    this.hum.gain.setTargetAtTime(ear.indoor ? 0.03 : 0.09, t, 0.3);
    // La radio s'entend surtout dans le magasin.
    this.radio.gain.setTargetAtTime(this.music * this.music * 1.7 * (ear.indoor ? (ear.z < 0 ? 0.35 : 1) : 0.16), t, 0.3);
    if (this.music > 0) this.playRadio(t, rnd);
    if (!ear.indoor && weather === 'soleil' && minute < 11 * 60 && t > this.nextBird) {
      this.nextBird = t + 1.5 + rnd() * 5;
      this.bus = this.fx;
      const f = 2600 + rnd() * 1400;
      for (let i = 0; i < 2 + rnd() * 3; i++) this.tone(f, t + i * 0.11, 0.08, 0.022, 'sine', f * (rnd() > 0.5 ? 1.3 : 0.8));
    }
  }

  /** Programme les notes des prochaines fractions de seconde. */
  private playRadio(now: number, rnd: () => number) {
    if (now < this.tuneAt - 0.5) return;
    if (!this.tune) { this.tune = nextTune(null, rnd); this.cursor = 0; }
    const { tune } = this;
    // Après un long arrêt, on ne rattrape pas les notes manquées.
    const from = Math.max(this.cursor, (now - this.tuneAt) / tune.step);
    const to = (now + 0.45 - this.tuneAt) / tune.step;
    const each = (list: Note[], cb: (n: Note, t: number) => void) => { for (const n of list) if (n.at >= from && n.at < to) cb(n, this.tuneAt + n.at * tune.step); };
    each(tune.melody, (n, t) => this.reed(hz(n.midi), Math.max(now, t), n.len * tune.step, 0.085));
    each(tune.bass, (n, t) => this.tone(hz(n.midi + 12), Math.max(now, t), n.len * tune.step * 1.3, 0.16, 'triangle', undefined, this.radio));
    each(tune.chords, (n, t) => this.tone(hz(n.midi), Math.max(now, t), 0.16, 0.035, 'triangle', undefined, this.radio));
    this.cursor = to;
    if (to >= tune.length) {
      const last = this.tune;
      this.tune = nextTune(last, rnd);
      this.tuneAt = this.tuneAt + last.length * last.step + 14 + rnd() * 22;
      this.cursor = 0;
    }
  }
  /** Accordéon : deux anches légèrement désaccordées. */
  private reed(f: number, t: number, d: number, g: number) {
    const gain = this.ctx!.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(g, t + 0.035);
    gain.gain.setValueAtTime(g, t + Math.max(0.04, d - 0.05));
    gain.gain.linearRampToValueAtTime(0.0001, t + d + 0.03);
    const soft = this.ctx!.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = Math.min(2400, f * 3.2);
    soft.connect(gain).connect(this.radio);
    for (const cents of [-7, 7]) {
      const o = this.ctx!.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = cents;
      o.connect(soft);
      o.start(t);
      o.stop(t + d + 0.06);
    }
  }
}
