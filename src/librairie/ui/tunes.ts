/** Les airs de la radio du magasin : deux mélodies originales, écrites note par note. */
import { type Rnd, pickOne } from '../sim/rng';

export interface Note { /** Début et durée, en demi-temps. */ at: number; len: number; midi: number }
export interface Tune { /** Secondes par demi-temps. */ step: number; /** Demi-temps par mesure. */ bar: number; length: number; melody: Note[]; bass: Note[]; chords: Note[] }

const SEMITONES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midiOf(name: string): number {
  const [, letter, sharp, octave] = /^([A-G])([#b]?)(\d)$/.exec(name)!;
  return 12 * (Number(octave) + 1) + SEMITONES[letter] + (sharp === '#' ? 1 : sharp === 'b' ? -1 : 0);
}
/** « E5:2 r:1 F5:1 » → notes. */
function melody(text: string): Note[] {
  let at = 0;
  return text.trim().split(/\s+/).flatMap((token) => {
    const [name, len] = token.split(':');
    const note = { at, len: Number(len), midi: name === 'r' ? 0 : midiOf(name) };
    at += note.len;
    return name === 'r' ? [] : [note];
  });
}
const CHORDS: Record<string, [bass: string, ...notes: string[]]> = {
  Am: ['A2', 'E3', 'A3', 'C4'], Dm: ['D2', 'F3', 'A3', 'D4'], E7: ['E2', 'G#3', 'B3', 'D4'], C: ['C2', 'E3', 'G3', 'C4'], G7: ['G2', 'F3', 'G3', 'B3'], F: ['F2', 'F3', 'A3', 'C4'],
  Gm: ['G2', 'G3', 'Bb3', 'D4'], C7: ['C2', 'E3', 'Bb3', 'C4'], Bb: ['Bb1', 'F3', 'Bb3', 'D4'], G: ['G2', 'D3', 'G3', 'B3'],
};
/** Accompagnement : la basse sur le premier temps, les accords sur les autres. */
function comp(names: string, bar: number): Pick<Tune, 'bass' | 'chords'> {
  const bass: Note[] = [];
  const chords: Note[] = [];
  names.trim().split(/\s+/).forEach((name, i) => {
    const [root, ...notes] = CHORDS[name].map(midiOf);
    const at = i * bar;
    // Une mesure sur deux, la basse joue la quinte : « poum » et « pam ».
    bass.push({ at, len: 2, midi: i % 2 ? root + 7 - (root > 42 ? 12 : 0) : root });
    if (bar === 8) bass.push({ at: at + 4, len: 2, midi: root + 7 - (root > 42 ? 12 : 0) });
    for (const beat of bar === 6 ? [2, 4] : [2, 6]) for (const midi of notes) chords.push({ at: at + beat, len: 1, midi });
  });
  return { bass, chords };
}
const tune = (step: number, bar: number, parts: string, names: string): Tune => ({ step, bar, length: names.trim().split(/\s+/).length * bar, melody: melody(parts), ...comp(names, bar) });

const VALSE_A = 'E5:1 D#5:1 E5:1 F5:1 E5:1 C5:1 A4:4 C5:2 F5:1 E5:1 F5:1 A5:1 F5:1 D5:1 D5:4 A4:2 B4:1 C5:1 D5:1 E5:1 D5:1 B4:1 G#4:4 B4:2 C5:2 B4:2 A4:2 A4:6';
const VALSE_B = 'E5:1 D#5:1 E5:1 F5:1 E5:1 C5:1 A4:4 C5:2 F5:1 E5:1 F5:1 A5:1 F5:1 D5:1 D5:4 A4:2 E5:1 F5:1 E5:1 D5:1 C5:1 B4:1 C5:1 D5:1 C5:1 B4:1 A4:1 G#4:1 A4:4 E4:2 A4:6';
const VALSE_C = 'G5:4 E5:2 C5:2 D5:2 E5:2 F5:4 D5:2 B4:2 C5:2 D5:2 E5:1 F5:1 E5:1 D#5:1 E5:1 G5:1 A5:4 F5:2 E5:2 D5:2 B4:2 G#4:2 B4:2 E5:2';
const PROMENADE_A = 'A4:2 C5:2 F5:3 E5:1 D5:2 A4:2 D5:4 Bb4:2 D5:2 G5:3 F5:1 E5:2 D5:2 C5:4 A4:2 C5:2 F5:3 G5:1 A5:2 F5:2 D5:4 Bb4:2 D5:2 C5:2 E5:2 F5:6 r:2';
const PROMENADE_B = 'D5:3 C5:1 D5:2 F5:2 C5:3 A4:1 C5:4 Bb4:3 A4:1 Bb4:2 D5:2 G4:2 Bb4:2 C5:4 D5:3 C5:1 D5:2 F5:2 C5:2 F5:2 A5:4 G5:2 F5:2 D5:2 B4:2 C5:4 E5:4';

export const TUNES: Tune[] = [
  tune(0.185, 6, `${VALSE_A} ${VALSE_B} ${VALSE_C} ${VALSE_B}`, 'Am Am Dm Dm E7 E7 Am Am Am Am Dm Dm E7 E7 Am Am C C G7 G7 C F E7 E7 Am Am Dm Dm E7 E7 Am Am'),
  tune(0.26, 8, `${PROMENADE_A} ${PROMENADE_B} ${PROMENADE_A}`, 'F Dm Gm C7 F Dm Gm F Bb F Gm C7 Bb F G7 C7 F Dm Gm C7 F Dm Gm F'),
];
export const nextTune = (last: Tune | null, rnd: Rnd): Tune => pickOne(TUNES.filter((t) => t !== last), rnd);
