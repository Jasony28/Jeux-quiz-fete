/** La radio du comptoir : elle joue les airs écrits dans `tunes.ts`, un instrument à la fois. */
import { type Synth, hz } from './synth';
import { type Drum, type Lead, type Note, type Tune, nextTune } from './tunes';

/** Même volume ressenti pour tous les instruments : trouvé en mesurant chaque air. */
const LOUD: Record<Lead, number> = { accordeon: 1, guitare: 1.35, flute: 0.62, orgue: 0.95, sax: 1.05, cloches: 1.4 };

export class Radio {
  private readonly synth: Synth;
  private readonly out: GainNode;
  /** Tout l'orchestre de l'air en cours. */
  private readonly band: GainNode;
  private tune: Tune | null = null;
  private recent: Tune[] = [];
  private startAt: number;
  private cursor = 0;
  private duckedUntil = 0;

  constructor(synth: Synth) {
    this.synth = synth;
    const { ctx } = synth;
    // Petit haut-parleur : ni graves, ni aigus.
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    const low = synth.filter('highpass', 180, 0.7);
    const high = synth.filter('lowpass', 3000, 0.7);
    this.out.connect(low).connect(high).connect(synth.input('music'));
    this.band = ctx.createGain();
    this.band.connect(this.out);
    this.startAt = ctx.currentTime + 2.5;
  }

  /** Baisse un instant la musique pour laisser passer une nouvelle importante. */
  duck(seconds: number) { this.duckedUntil = Math.max(this.duckedUntil, this.synth.ctx.currentTime + seconds); }
  /** Force d'écoute selon l'endroit : 1 dans le magasin. */
  update(near: number, month: number, rnd: () => number) {
    const t = this.synth.ctx.currentTime;
    const ducked = t < this.duckedUntil;
    this.out.gain.setTargetAtTime(near * (ducked ? 0.3 : 1), t, ducked ? 0.06 : 0.4);
    this.play(t, month, rnd);
  }
  /** Passe à l'air suivant et donne son nom. */
  skip(month: number, rnd: () => number): string {
    const now = this.synth.ctx.currentTime;
    // Les notes déjà programmées se taisent : on coupe et on rouvre le son.
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(0, now);
    this.choose(month, rnd);
    this.startAt = now + 0.6;
    return this.tune!.name;
  }
  private choose(month: number, rnd: () => number) {
    this.tune = nextTune(this.recent, month, rnd);
    this.recent = [...this.recent, this.tune].slice(-3);
    this.cursor = 0;
    this.band.gain.value = LOUD[this.tune.lead];
  }

  /** Programme les notes des prochaines fractions de seconde. */
  private play(now: number, month: number, rnd: () => number) {
    if (now < this.startAt - 0.5) return;
    if (!this.tune) this.choose(month, rnd);
    const tune = this.tune!;
    // Après un long arrêt, on ne rattrape pas les notes manquées.
    const from = Math.max(this.cursor, (now - this.startAt) / tune.step);
    const to = (now + 0.45 - this.startAt) / tune.step;
    const each = <N extends { at: number }>(list: N[], cb: (n: N, t: number) => void) => { for (const n of list) if (n.at >= from && n.at < to) cb(n, Math.max(now, this.startAt + n.at * tune.step)); };
    each(tune.melody, (n, t) => this.sing(tune.lead, n, t, n.len * tune.step));
    each(tune.bass, (n, t) => this.synth.tone(this.band, hz(n.midi + 12), t, n.len * tune.step * 1.3, 0.16, 'triangle'));
    each(tune.chords, (n, t) => this.synth.tone(this.band, hz(n.midi), t, 0.18, 0.035, 'triangle'));
    each(tune.drums, (n, t) => this.drum(n.k, t));
    this.cursor = to;
    if (to >= tune.length) {
      const end = this.startAt + tune.length * tune.step;
      this.choose(month, rnd);
      this.startAt = end + 12 + rnd() * 18;
    }
  }

  private drum(k: Drum, t: number) {
    const { synth, band: out } = this;
    if (k === 'caisse') synth.noise(out, t, 0.07, 0.09, 1700, 0.7);
    else if (k === 'balai') synth.noise(out, t, 0.05, 0.05, 2600, 0.8);
    else if (k === 'baguette') synth.tone(out, 1150, t, 0.03, 0.05, 'triangle');
    else synth.noise(out, t, 0.06, 0.04, 2900, 3);
  }
  private sing(lead: Lead, n: Note, t: number, d: number) {
    const { synth } = this;
    const f = hz(n.midi);
    switch (lead) {
      case 'accordeon': return this.hold(f, t, d, 0.085, 'sawtooth', [-7, 7], Math.min(2400, f * 3.2), 0.035);
      case 'sax': return this.hold(f, t, d * 0.92, 0.11, 'sawtooth', [0], Math.min(2000, f * 2.4), 0.02, 0.96);
      case 'flute': return this.hold(f, t, d * 0.95, 0.15, 'sine', [0], 3000, 0.045, 1, 5.5);
      case 'orgue': for (const [k, g] of [[1, 0.07], [2, 0.04], [3, 0.018]]) this.hold(f * k, t, d, g, 'sine', [0], 4000, 0.03, 1, 6.5); return;
      case 'guitare': synth.tone(this.band, f, t, Math.max(0.5, d * 1.4), 0.17, 'triangle'); synth.tone(this.band, f * 2, t, 0.22, 0.05); return;
      case 'cloches': for (const [k, g, l] of [[1, 0.11, 1.1], [2.76, 0.035, 0.5], [5.4, 0.012, 0.2]]) synth.tone(this.band, f * k, t, l, g); return;
    }
  }
  /** Note tenue : accordéon, saxo, flûte ou orgue, selon l'onde, le désaccord et le tremblement. */
  private hold(f: number, t: number, d: number, g: number, wave: OscillatorType, detune: number[], cut: number, attack: number, scoop = 1, tremble = 0) {
    const { ctx } = this.synth;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(g, t + attack);
    gain.gain.setValueAtTime(g, t + Math.max(attack + 0.005, d - 0.05));
    gain.gain.linearRampToValueAtTime(0.0001, t + Math.max(attack + 0.01, d) + 0.03);
    const soft = this.synth.filter('lowpass', cut, 0.7);
    soft.connect(gain).connect(this.band);
    const stop = t + d + 0.08;
    const lfo = tremble && d > 0.25 ? ctx.createOscillator() : null;
    const depth = ctx.createGain();
    if (lfo) { lfo.frequency.value = tremble; depth.gain.value = f * 0.006; lfo.connect(depth); lfo.start(t); lfo.stop(stop); }
    for (const cents of detune) {
      const o = ctx.createOscillator();
      o.type = wave;
      o.frequency.setValueAtTime(f * scoop, t);
      if (scoop !== 1) o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
      o.detune.value = cents;
      if (lfo) depth.connect(o.frequency);
      o.connect(soft);
      o.start(t);
      o.stop(stop);
    }
  }
}
