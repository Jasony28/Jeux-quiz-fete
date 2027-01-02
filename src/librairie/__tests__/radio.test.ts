import { describe, expect, it } from 'vitest';
import { seeded } from '../sim/rng';
import { type Tune, TUNES, nextTune } from '../ui/tunes';

/** Notes de l'accord joué pendant une mesure. */
const harmony = (t: Tune, bar: number) => new Set(t.chords.filter((n) => Math.floor(n.at / t.bar) === bar).concat(t.bass.filter((n) => n.at === bar * t.bar)).map((n) => n.midi % 12));

describe('Radio du magasin', () => {
  it.each(TUNES.map((t) => [t.name, t] as const))('« %s » remplit exactement ses mesures', (_name, t) => {
    const end = Math.max(...t.melody.map((n) => n.at + n.len));
    expect(end).toBeLessThanOrEqual(t.length);
    expect(end).toBeGreaterThan(t.length - t.bar);
    // Une note ne déborde jamais sur la mesure suivante : sinon le chant et l'accompagnement se décalent.
    expect(t.melody.filter((n) => Math.floor(n.at / t.bar) !== Math.floor((n.at + n.len - 0.01) / t.bar))).toEqual([]);
    for (const n of [...t.melody, ...t.bass, ...t.chords]) { expect(n.midi).toBeGreaterThan(30); expect(n.midi).toBeLessThan(94); }
  });
  it.each(TUNES.map((t) => [t.name, t] as const))('« %s » sonne juste sur les premiers temps', (_name, t) => {
    const bars = t.length / t.bar;
    let inside = 0;
    let heard = 0;
    for (let b = 0; b < bars; b++) {
      const first = t.melody.find((n) => n.at === b * t.bar);
      if (!first) continue;
      heard++;
      if (harmony(t, b).has(first.midi % 12)) inside++;
    }
    expect(inside / heard).toBeGreaterThan(0.6);
  });
  it('ne rejoue pas un air entendu il y a peu, et garde les grelots pour décembre', () => {
    const rnd = seeded('radio');
    const recent: Tune[] = [];
    for (let i = 0; i < 60; i++) {
      const next = nextTune(recent, 5, rnd);
      expect(recent.slice(-3)).not.toContain(next);
      expect(next.months).toBeUndefined();
      recent.push(next);
    }
    expect(new Set(recent).size).toBe(TUNES.filter((t) => !t.months).length);
    expect(Array.from({ length: 80 }, () => nextTune([], 12, rnd)).some((t) => t.months)).toBe(true);
  });
});
