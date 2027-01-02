/** Sons du jeu : bruitages placés dans l'espace, voix des clients, ambiance et radio. */
import type { WeatherId } from '../data/calendar';
import { type Kit, NOISES, type Sound, TRIM } from './noises';
import { Radio } from './radio';
import { type Bus, type Levels, Synth } from './synth';

export interface Ear { x: number; z: number; yaw: number; indoor: boolean }
/** Ce qui se passe autour : temps, heure, mois et monde dans le magasin (0 à 1). */
export interface Scene { weather: WeatherId; minute: number; month: number; crowd: number; /** Bruit de la fontaine, 0 à 1. */ water: number }
type Wind = ReturnType<Synth['wind']>;

/** Nouvelles pour lesquelles la radio se fait toute petite. */
const LOUD_NEWS = new Set<Sound>(['niveau', 'trophee', 'alerte', 'vol', 'evenement', 'jour', 'ouvre', 'ferme', 'apprend', 'piano']);

export class Sounds {
  private synth: Synth | null = null;
  private radio!: Radio;
  private rain!: Wind;
  private street!: Wind;
  private chatter!: Wind;
  private water!: Wind;
  private levels: Levels = { volume: 0.8, fx: 0.8, voice: 0.7, music: 0.5, air: 0.6, mute: false };
  /** Où sont les oreilles : position et direction du regard. */
  private ear: Ear = { x: 0, z: 0, yaw: 0, indoor: true };
  private scene: Scene = { weather: 'nuages', minute: 420, month: 1, crowd: 0, water: 0 };
  private paused = false;
  private nextBird = 0;
  private nextMurmur = 0;
  private lastVoice = 0;
  private hour = -1;

  /** À appeler au premier clic : les navigateurs interdisent le son avant. */
  unlock() {
    if (this.synth) { if (this.synth.ctx.state === 'suspended' && !this.paused) void this.synth.ctx.resume(); return; }
    try { this.synth = new Synth(); } catch { return; }
    this.rain = this.synth.wind('lowpass', 5200, 0.2);
    this.street = this.synth.wind('lowpass', 420, 0.3);
    this.chatter = this.synth.wind('bandpass', 430, 1.1);
    this.water = this.synth.wind('bandpass', 1500, 0.5);
    this.radio = new Radio(this.synth);
    this.setLevels(this.levels);
  }
  setLevels(l: Levels) {
    const { volume, fx, voice, music, air, mute } = l;
    this.levels = { volume, fx, voice, music, air, mute };
    this.synth?.setLevels(this.levels);
  }
  /** Pause du jeu ou onglet caché. */
  mute(on: boolean) {
    if (this.paused === on) return;
    this.paused = on;
    if (this.synth) void (on ? this.synth.ctx.suspend() : this.synth.ctx.resume());
  }
  dispose() { this.synth?.dispose(); this.synth = null; }
  private get silent() { return !this.synth || this.paused || this.levels.mute || this.levels.volume <= 0; }

  /** Entrée d'un canal, au centre ou placée dans l'espace ; `null` si c'est trop loin pour l'entendre. */
  private place(bus: Bus, gain: number, x?: number, z?: number, hear = 0.1): AudioNode | null {
    const { ctx } = this.synth!;
    const level = ctx.createGain();
    level.connect(this.synth!.input(bus));
    if (x === undefined || z === undefined) { level.gain.value = gain; return level; }
    const [dx, dz] = [x - this.ear.x, z - this.ear.z];
    const d = Math.hypot(dx, dz);
    const near = 1 / (1 + Math.max(0, d - 1) * 0.28);
    if (near < hear) return null;
    level.gain.value = gain * near;
    const pan = ctx.createStereoPanner();
    // À droite du regard : (−cos, sin).
    pan.pan.value = d < 0.4 ? 0 : Math.max(-0.75, Math.min(0.75, ((-dx * Math.cos(this.ear.yaw) + dz * Math.sin(this.ear.yaw)) / d) * 0.75));
    pan.connect(level);
    return pan;
  }

  play(kind: Sound, at?: { x?: number; z?: number }, soft = 1) {
    if (this.silent) return;
    const synth = this.synth!;
    const to = this.place('fx', TRIM[kind] * soft, at?.x, at?.z);
    if (!to) return;
    const t = synth.ctx.currentTime + 0.005;
    const kit: Kit = {
      r: Math.random(), indoor: this.ear.indoor,
      tone: (f, when, d, g, type, slide) => synth.tone(to, f, t + when, d, g, type, slide),
      noise: (when, d, g, f, q, type, slide) => synth.noise(to, t + when, d, g, f, q, type, slide),
    };
    if (LOUD_NEWS.has(kind)) this.radio.duck(1.4);
    NOISES[kind](kit);
  }
  /** Morceau suivant ; donne son nom. */
  skipTune(): string {
    if (!this.synth) return '';
    this.play('jukebox');
    return this.radio.skip(this.scene.month, Math.random);
  }

  /** Petit charabia d'un client qui parle ; `pitch` : 1 = adulte, plus haut pour un enfant. */
  voice(seed: number, pitch: number, syllables: number, at: { x: number; z: number }) {
    if (this.silent) return;
    const { ctx } = this.synth!;
    if (ctx.currentTime - this.lastVoice < 0.5) return;
    const to = this.place('voice', 1, at.x, at.z, 0.34);
    if (!to) return;
    this.lastVoice = ctx.currentTime;
    const base = (130 + (seed % 7) * 15) * pitch;
    const t = ctx.currentTime + 0.02;
    for (let i = 0; i < Math.min(7, syllables); i++) {
      const at0 = t + i * 0.105;
      const f = base * (1 + Math.sin(seed * 3.7 + i * 2.1) * 0.16);
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, at0);
      o.frequency.linearRampToValueAtTime(f * (i % 2 ? 0.9 : 1.1), at0 + 0.09);
      const mouth = this.synth!.filter('bandpass', 420, 2.4);
      mouth.frequency.setValueAtTime(420, at0);
      mouth.frequency.linearRampToValueAtTime(620 + ((seed + i * 5) % 5) * 190, at0 + 0.04);
      o.connect(mouth).connect(this.synth!.env(at0, 0.095, 0.65, to, 0.014));
      o.start(at0);
      o.stop(at0 + 0.12);
    }
  }

  /** À chaque image : oreilles du joueur, pluie, rumeur, oiseaux, carillon et radio. */
  listen(ear: Ear, scene: Scene, rnd = Math.random) {
    this.ear = ear;
    this.scene = scene;
    if (!this.synth || this.paused) return;
    const { ctx } = this.synth;
    const t = ctx.currentTime;
    const { weather, minute } = scene;
    const wet = { pluie: 0.05, drache: 0.095 }[weather as 'pluie' | 'drache'] ?? 0;
    // Dedans, elle tambourine sur la vitrine : plus sourde.
    this.rain.gain.gain.setTargetAtTime(wet * (ear.indoor ? 1.5 : 1), t, 0.25);
    this.rain.filter.frequency.setTargetAtTime(ear.indoor ? 900 : 5200, t, 0.2);
    this.street.gain.gain.setTargetAtTime(ear.indoor ? 0.045 : 0.12, t, 0.3);
    this.water.gain.gain.setTargetAtTime(scene.water * 0.09, t, 0.25);
    // Brouhaha : il ondule, comme de vraies conversations.
    if (t > this.nextMurmur) {
      this.nextMurmur = t + 0.12 + rnd() * 0.22;
      this.chatter.gain.gain.setTargetAtTime((ear.indoor ? 0.09 : 0.02) * scene.crowd * (0.35 + rnd() * 0.9), t, 0.09);
      this.chatter.filter.frequency.setTargetAtTime(330 + rnd() * 320, t, 0.1);
    }
    // La radio s'entend surtout dans le magasin.
    if (this.levels.music > 0) this.radio.update(ear.indoor ? (ear.z < 0 ? 0.35 : 1) : 0.16, scene.month, rnd);
    if (!ear.indoor && weather === 'soleil' && minute < 11 * 60 && t > this.nextBird) {
      this.nextBird = t + 1.5 + rnd() * 5;
      const f = 2600 + rnd() * 1400;
      for (let i = 0; i < 2 + rnd() * 3; i++) this.synth.tone(this.synth.input('air'), f, t + i * 0.11, 0.08, 0.022, 'sine', f * (rnd() > 0.5 ? 1.3 : 0.8));
    }
    // Le carillon du beffroi, au loin : trois fois par jour.
    const hour = Math.floor(minute / 60);
    if (hour !== this.hour) { const was = this.hour; this.hour = hour; if (was >= 0 && [8, 12, 17].includes(hour)) this.carillon(t, ear.indoor); }
  }
  private carillon(t: number, indoor: boolean) {
    const synth = this.synth!;
    const to = synth.filter('lowpass', indoor ? 1100 : 3200, 0.5);
    to.connect(synth.input('air'));
    [76, 72, 74, 67, 67, 74, 76, 72].forEach((m, i) => {
      const f = 440 * 2 ** ((m - 69) / 12);
      for (const [k, g, d] of [[1, 0.036, 2.2], [1.2, 0.014, 1.2], [2, 0.016, 1.1], [3, 0.007, 0.6]]) synth.tone(to, f * k, t + 0.2 + i * 0.42, d, g);
    });
  }
}
