/** Les airs de la radio du magasin : des mélodies originales, écrites note par note. */
import { type Rnd, pickOne } from '../sim/rng';

export interface Note { /** Début et durée, en demi-temps. */ at: number; len: number; midi: number }
export type Lead = 'accordeon' | 'guitare' | 'flute' | 'orgue' | 'sax' | 'cloches';
export type Drum = 'caisse' | 'balai' | 'baguette' | 'grelot';
export interface Tune {
  name: string;
  lead: Lead;
  /** Secondes par demi-temps. */
  step: number;
  /** Demi-temps par mesure. */
  bar: number;
  length: number;
  melody: Note[];
  bass: Note[];
  chords: Note[];
  drums: { at: number; k: Drum }[];
  /** Mois où l'on entend cet air (toute l'année sinon). */
  months?: number[];
}

const SEMITONES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midiOf(name: string): number {
  const [, letter, sharp, octave] = /^([A-G])([#b]?)(\d)$/.exec(name)!;
  return 12 * (Number(octave) + 1) + SEMITONES[letter] + (sharp === '#' ? 1 : sharp === 'b' ? -1 : 0);
}
/** « E5:2 r:1 F5:1 » → notes. */
export function melody(text: string): Note[] {
  let at = 0;
  return text.trim().split(/\s+/).flatMap((token) => {
    const [name, len] = token.split(':');
    const note = { at, len: Number(len), midi: name === 'r' ? 0 : midiOf(name) };
    at += note.len;
    return name === 'r' ? [] : [note];
  });
}
export const CHORDS: Record<string, [bass: string, ...notes: string[]]> = {
  Am: ['A2', 'E3', 'A3', 'C4'], Dm: ['D2', 'F3', 'A3', 'D4'], E7: ['E2', 'G#3', 'B3', 'D4'], C: ['C2', 'E3', 'G3', 'C4'], G7: ['G2', 'F3', 'G3', 'B3'], F: ['F2', 'F3', 'A3', 'C4'],
  Gm: ['G2', 'G3', 'Bb3', 'D4'], C7: ['C2', 'E3', 'Bb3', 'C4'], Bb: ['Bb1', 'F3', 'Bb3', 'D4'], G: ['G2', 'D3', 'G3', 'B3'],
  D7: ['D2', 'F#3', 'A3', 'C4'], Cm: ['C2', 'Eb3', 'G3', 'C4'], F7: ['F2', 'Eb3', 'A3', 'C4'], Em: ['E2', 'E3', 'G3', 'B3'], A7: ['A2', 'C#3', 'G3', 'A3'],
  Cmaj7: ['C2', 'E3', 'G3', 'B3'], Dm7: ['D2', 'F3', 'A3', 'C4'], Em7: ['E2', 'D3', 'G3', 'B3'], Fmaj7: ['F2', 'E3', 'A3', 'C4'], Fm6: ['F2', 'D3', 'Ab3', 'C4'],
};
type Style = 'valse' | 'promenade' | 'marche' | 'bossa' | 'twist' | 'slow';

/** Accompagnement : basse, accords et petite batterie, selon le genre. */
function comp(names: string, bar: number, style: Style): Pick<Tune, 'bass' | 'chords' | 'drums'> {
  const out: Pick<Tune, 'bass' | 'chords' | 'drums'> = { bass: [], chords: [], drums: [] };
  names.trim().split(/\s+/).forEach((name, i) => {
    const [root, ...notes] = CHORDS[name].map(midiOf);
    const at = i * bar;
    const fifth = root + 7 - (root > 42 ? 12 : 0);
    const bass = (k: number, len: number, midi: number) => out.bass.push({ at: at + k, len, midi });
    const chord = (beats: number[], len = 1) => { for (const b of beats) for (const midi of notes) out.chords.push({ at: at + b, len, midi }); };
    const drum = (k: Drum, beats: number[]) => { for (const b of beats) out.drums.push({ at: at + b, k }); };
    switch (style) {
      // Une mesure sur deux, la basse joue la quinte : « poum » et « pam ».
      case 'valse': bass(0, 2, i % 2 ? fifth : root); chord([2, 4]); break;
      case 'promenade': bass(0, 2, i % 2 ? fifth : root); bass(4, 2, fifth); chord([2, 6]); break;
      case 'marche': bass(0, 2, root); bass(4, 2, fifth); chord([2, 6]); drum('caisse', i % 4 === 3 ? [0, 1, 2, 3, 4, 5, 6, 7] : [0, 2, 3, 4, 6, 7]); break;
      case 'bossa': bass(0, 3, root); bass(3, 1, fifth); bass(4, 3, fifth); bass(7, 1, root); chord(i % 2 ? [2, 5] : [0, 3, 6]); drum('balai', [0, 1, 2, 3, 4, 5, 6, 7]); drum('baguette', i % 2 ? [2, 4] : [0, 3, 6]); break;
      case 'twist': {
        const third = name.includes('m') ? 3 : 4;
        [0, third, 7, 9].forEach((n, k) => bass(k * 2, 2, root + n));
        chord([2, 6]);
        drum('balai', [0, 2, 3, 4, 6, 7]);
        drum('caisse', [2, 6]);
        break;
      }
      case 'slow': bass(0, 4, root); bass(4, 3, root); [0, 1, 2, 1, 0, 1, 2, 1].forEach((n, k) => out.chords.push({ at: at + k, len: 1, midi: notes[n] + 12 })); drum('balai', [0, 2, 4, 6]); drum('baguette', [2, 6]); break;
    }
  });
  return out;
}
const tune = (name: string, lead: Lead, style: Style, step: number, parts: string[], chords: string[], months?: number[]): Tune => {
  const bar = style === 'valse' ? 6 : 8;
  const names = chords.join(' ');
  return { name, lead, step, bar, length: names.trim().split(/\s+/).length * bar, melody: melody(parts.join(' ')), ...comp(names, bar, style), ...(months ? { months } : {}) };
};

const VALSE_A = 'E5:1 D#5:1 E5:1 F5:1 E5:1 C5:1 A4:4 C5:2 F5:1 E5:1 F5:1 A5:1 F5:1 D5:1 D5:4 A4:2 B4:1 C5:1 D5:1 E5:1 D5:1 B4:1 G#4:4 B4:2 C5:2 B4:2 A4:2 A4:6';
const VALSE_B = 'E5:1 D#5:1 E5:1 F5:1 E5:1 C5:1 A4:4 C5:2 F5:1 E5:1 F5:1 A5:1 F5:1 D5:1 D5:4 A4:2 E5:1 F5:1 E5:1 D5:1 C5:1 B4:1 C5:1 D5:1 C5:1 B4:1 A4:1 G#4:1 A4:4 E4:2 A4:6';
const VALSE_C = 'G5:4 E5:2 C5:2 D5:2 E5:2 F5:4 D5:2 B4:2 C5:2 D5:2 E5:1 F5:1 E5:1 D#5:1 E5:1 G5:1 A5:4 F5:2 E5:2 D5:2 B4:2 G#4:2 B4:2 E5:2';
const VALSE = 'Am Am Dm Dm E7 E7 Am Am';

const PROMENADE_A = 'A4:2 C5:2 F5:3 E5:1 D5:2 A4:2 D5:4 Bb4:2 D5:2 G5:3 F5:1 E5:2 D5:2 C5:4 A4:2 C5:2 F5:3 G5:1 A5:2 F5:2 D5:4 Bb4:2 D5:2 C5:2 E5:2 F5:6 r:2';
const PROMENADE_B = 'D5:3 C5:1 D5:2 F5:2 C5:3 A4:1 C5:4 Bb4:3 A4:1 Bb4:2 D5:2 G4:2 Bb4:2 C5:4 D5:3 C5:1 D5:2 F5:2 C5:2 F5:2 A5:4 G5:2 F5:2 D5:2 B4:2 C5:4 E5:4';

const JAVA_A = 'D5:1 Eb5:1 D5:1 C#5:1 D5:1 G5:1 Bb5:3 A5:1 G5:2 F#5:2 A5:2 C6:2 Bb5:2 A5:4 C5:1 D5:1 C5:1 B4:1 C5:1 F#5:1 A5:3 G5:1 F#5:2 G5:2 F#5:1 G5:1 A5:1 Bb5:1 D5:6 D5:1 Eb5:1 D5:1 C#5:1 D5:1 G5:1 F5:3 Eb5:1 D5:2 Eb5:2 G5:2 C6:2 Bb5:2 Ab5:1 G5:3 Eb5:1 D5:1 C5:1 Bb4:1 A4:1 G4:1 F#4:2 A4:2 D5:2 G4:2 Bb4:2 D5:2 G5:4 r:2';
const JAVA_B = 'F5:2 D5:2 F5:2 Bb5:4 F5:2 Eb5:2 C5:2 Eb5:2 A5:4 Eb5:2 G5:1 F5:1 Eb5:1 D5:1 C5:1 Eb5:1 F5:2 A4:2 C5:2 D5:2 Bb4:2 D5:2 F5:6 F5:2 D5:2 F5:2 B5:4 G5:2 Eb5:2 D5:2 C5:2 G5:4 Eb5:2 C5:1 D5:1 Eb5:1 F5:1 G5:1 A5:1 Bb5:2 A5:2 F#5:2 G5:2 D5:2 Bb4:2 G4:4 r:2';
const JAVA = ['Gm Gm D7 D7 D7 D7 Gm Gm Gm G7 Cm Cm Cm D7 Gm Gm', 'Bb Bb F7 F7 F7 F7 Bb Bb Bb G7 Cm Cm Cm D7 Gm Gm'];

const GEANTS_A = 'G4:2 B4:1 D5:1 G5:2 D5:2 E5:2 D5:1 C5:1 B4:4 C5:2 E5:1 G5:1 E5:2 C5:2 B4:2 D5:2 B4:4 G4:2 B4:1 D5:1 G5:2 D5:2 E5:2 G5:1 F#5:1 E5:4 D5:2 F#5:2 A5:2 F#5:2 G5:2 D5:1 B4:1 G4:4';
const GEANTS_B = 'A4:2 D5:1 D5:1 F#5:2 D5:2 G5:2 F#5:1 E5:1 D5:4 A4:2 D5:1 D5:1 F#5:2 A5:2 B5:2 A5:1 G5:1 D5:4 E5:2 G5:1 G5:1 E5:2 C5:2 D5:2 G5:1 G5:1 D5:2 B4:2 C5:2 B4:1 A4:1 D5:2 F#4:2 G4:4 G5:2 r:2';
const GEANTS = ['G G C G G Em D7 G', 'D7 G D7 G C G D7 G'];

const BOSSA_A = 'G4:1 B4:1 E5:3 D5:1 B4:2 C5:1 D5:1 E5:4 r:2 F5:3 E5:1 D5:1 C5:1 A4:2 B4:1 C5:1 D5:4 r:2 G5:3 E5:1 D5:1 B4:1 G4:2 C#5:1 D5:1 E5:4 r:2';
const BOSSA_B = 'A5:3 G5:1 E5:2 C5:2 Ab5:3 G5:1 F5:2 D5:2 G5:3 F5:1 E5:2 B4:2 C#5:2 E5:2 G5:2 E5:2 F5:1 E5:1 D5:2 A4:2 C5:2 B4:1 C5:1 D5:2 F5:2 D5:2 E5:4 C5:2 G4:2 C5:6 r:2';
const BOSSA = 'Cmaj7 Cmaj7 Dm7 G7 Em7 A7';

const TWIST_A = 'A4:1 C5:1 C#5:1 E5:2 F#5:1 E5:2 r:2 E5:1 F#5:1 A5:2 F#5:1 E5:1 A4:1 C5:1 C#5:1 E5:2 F#5:1 E5:2 G5:3 F#5:1 E5:2 C#5:2 D5:1 F5:1 F#5:1 A5:2 B5:1 A5:2 r:2 A5:1 B5:1 C6:2 B5:1 A5:1 A4:1 C5:1 C#5:1 E5:2 F#5:1 E5:2 G5:3 E5:1 C#5:2 A4:2 B4:1 D5:1 E5:2 G#5:2 B5:2 A5:2 F#5:1 D5:1 F#5:2 A5:2 E5:1 C#5:1 A4:2 C#5:1 E5:1 A5:2';
const TWIST_B = 'E5:1 E5:1 r:1 E5:1 G5:2 E5:2 F#5:1 E5:1 C#5:2 A4:4 E5:1 E5:1 r:1 E5:1 G5:2 A5:2 C#6:2 A5:2 G5:2 E5:2 F#5:1 F#5:1 r:1 F#5:1 A5:2 F#5:2 G5:1 F#5:1 D5:2 A4:4 E5:1 E5:1 r:1 E5:1 G5:2 E5:2 F#5:1 E5:1 C#5:2 A4:4 G#5:3 F#5:1 E5:2 D5:2 F#5:3 E5:1 D5:2 A4:2 C#5:1 E5:1 A5:2 G5:1 E5:1 C#5:2';
const TWIST = 'A7 A7 A7 A7 D7 D7 A7 A7 E7 D7 A7';

const SLOW_A = 'G4:2 C5:2 E5:4 E5:2 D5:1 C5:1 A4:4 A4:2 C5:2 F5:4 F5:2 E5:1 D5:1 B4:4 G4:2 C5:2 E5:3 G5:1 A5:3 G5:1 E5:4';
const SLOW_B = 'A5:3 G5:1 F5:2 C5:2 G5:3 F5:1 E5:4 F5:3 E5:1 D5:2 A4:2 E5:3 D5:1 C5:4 A5:3 G5:1 F5:2 A5:2 G5:2 E5:2 C5:4 F#5:2 E5:1 D5:1 A4:2 C5:2 B4:4 D5:2 r:2';
const SLOW = 'C Am F G7 C Am';

const NOEL_A = 'C5:2 F5:2 A5:2 F5:2 Bb5:2 A5:1 G5:1 F5:4 G5:2 E5:2 C5:2 E5:2 F5:2 G5:1 A5:1 C5:4 D5:2 F5:2 A5:2 F5:2 Bb5:3 A5:1 G5:4 E5:2 G5:1 F5:1 E5:2 C5:2 F5:6 r:2';
const NOEL_B = 'D5:2 F5:1 F5:1 Bb5:2 F5:2 A5:2 G5:1 F5:1 C5:4 D5:2 F5:1 F5:1 Bb5:2 D6:2 C6:4 G5:4 A5:2 F5:2 D5:2 F5:2 G5:2 Bb5:2 D5:4 C5:2 E5:1 G5:1 Bb5:2 E5:2 F5:6 r:2';
const NOEL = ['F Bb C7 F Dm Gm C7 F', 'Bb F Bb C7 Dm Gm C7 F'];

export const TUNES: Tune[] = [
  tune('Valse du Grognon', 'accordeon', 'valse', 0.185, [VALSE_A, VALSE_B, VALSE_C, VALSE_B], [VALSE, VALSE, 'C C G7 G7 C F E7 E7', VALSE]),
  tune('Promenade à la digue', 'accordeon', 'promenade', 0.26, [PROMENADE_A, PROMENADE_B, PROMENADE_A], ['F Dm Gm C7 F Dm Gm F', 'Bb F Gm C7 Bb F G7 C7', 'F Dm Gm C7 F Dm Gm F']),
  tune('Java du dernier tram', 'accordeon', 'valse', 0.165, [JAVA_A, JAVA_B, JAVA_A], [JAVA[0], JAVA[1], JAVA[0]]),
  tune('La marche des géants', 'flute', 'marche', 0.215, [GEANTS_A, GEANTS_B, GEANTS_A, GEANTS_B, GEANTS_A], [GEANTS[0], GEANTS[1], GEANTS[0], GEANTS[1], GEANTS[0]]),
  tune('Bossa d’Ostende', 'guitare', 'bossa', 0.21, [`${BOSSA_A} F5:1 E5:1 D5:1 F5:1 A5:3 G5:1 F5:2 D5:2 B4:2 r:2`, `${BOSSA_A} F5:1 E5:1 D5:1 B4:1 G4:2 B4:2 C5:6 r:2`, BOSSA_B, `${BOSSA_A} F5:1 E5:1 D5:1 B4:1 G4:2 B4:2 C5:6 r:2`], [`${BOSSA} Dm7 G7`, `${BOSSA} G7 Cmaj7`, 'Fmaj7 Fm6 Em7 A7 Dm7 G7 Cmaj7 Cmaj7', `${BOSSA} G7 Cmaj7`]),
  tune('Twist de la Semois', 'sax', 'twist', 0.175, [TWIST_A, 'G#5:2 E5:2 B4:2 r:2', TWIST_B, 'E5:2 G#5:2 B5:2 r:2', TWIST_A, 'A4:4 r:4'], [TWIST, 'E7', TWIST, 'E7', TWIST, 'A7']),
  tune('Slow de la friterie', 'orgue', 'slow', 0.31, [`${SLOW_A} F5:2 E5:1 D5:1 C5:2 A4:2 G4:2 B4:2 D5:4`, SLOW_B, `${SLOW_A} F5:2 D5:2 B4:2 D5:2 C5:6 r:2`], [`${SLOW} F G7`, 'F C Dm C F C D7 G7', `${SLOW} G7 C`]),
  tune('Grelots sur la Grand-Place', 'cloches', 'promenade', 0.2, [NOEL_A, NOEL_B, NOEL_A], [NOEL[0], NOEL[1], NOEL[0]], [12]),
];

/** Le prochain air : jamais un des trois derniers, et les grelots seulement en décembre. */
export function nextTune(recent: readonly Tune[], month: number, rnd: Rnd): Tune {
  const ok = TUNES.filter((t) => !t.months || t.months.includes(month));
  const fresh = ok.filter((t) => !recent.slice(-3).includes(t));
  return pickOne(fresh.length ? fresh : ok, rnd);
}
