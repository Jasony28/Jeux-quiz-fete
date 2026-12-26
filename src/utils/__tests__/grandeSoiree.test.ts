import { describe, expect, it } from 'vitest';
import { MODES } from '../../config/gameConfig';
import { THEMES, defaultTheme, fitsTheme, themedText } from '../../config/themes';
import { DATA, getBetisierQuestion, getEstimationQuestion, getFamilleQuestion } from '../../data';
import { DEFAULT_SETTINGS } from '../../lib/room';
import type { Submission } from '../../types';
import { formatEstimate, formatGap, parseEstimate } from '../estimation';
import { buildPlaylist } from '../playlist';
import { computeEstimateResults } from '../scoring';
import { FINALE_QUESTIONS, SHOW_MINUTES, SHOW_ORDER, buildShow, defaultGames, nextStep } from '../show';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const say = (answerValue: string): Submission => ({ answerValue, submittedAt: 1 });

describe('Estimation', () => {
  const run = (answers: Record<string, string>, ids = Object.keys(answers), multiplier = 1) =>
    computeEstimateResults({ submissions: Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, say(v)])), eligibleIds: ids, value: 100, multiplier });

  it('300 / 200 / 100 aux plus proches', () => {
    const { results, majorityIds } = run({ a: '90', b: '120', c: '150', d: '500', e: '1000' });
    expect(['a', 'b', 'c', 'd', 'e'].map((k) => results[k].points)).toEqual([300, 200, 100, 0, 0]);
    expect(majorityIds).toEqual(['a']);
  });
  it('à deux, seul le plus proche marque', () => {
    const { results } = run({ a: '90', b: '80' });
    expect([results.a.points, results.b.points]).toEqual([300, 0]);
  });
  it('même écart, mêmes points', () => {
    const { results, majorityIds } = run({ a: '90', b: '110', c: '150', d: '160' });
    expect(['a', 'b', 'c', 'd'].map((k) => results[k].points)).toEqual([300, 300, 0, 0]);
    expect(majorityIds).toEqual(['a', 'b']);
  });
  it('réponse exacte +200, finale ×2', () => {
    expect(run({ a: '100', b: '80' }, undefined, 2).results.a.points).toBe(1000);
  });
  it('sans réponse : endormi', () => {
    const { results } = run({ a: '90' }, ['a', 'z']);
    expect(results.z).toMatchObject({ asleep: true, points: 0 });
  });
  it('lit et affiche les nombres', () => {
    expect(parseEstimate('12 500 km')).toBe(12500);
    expect(parseEstimate('abc')).toBeNull();
    expect(formatEstimate(1889, { isYear: true })).toBe('1889');
    expect(formatEstimate(12500, { unit: 'km' }).replace(/\s/g, ' ')).toBe('12 500 km');
    expect(formatGap(0, {})).toBe('pile !');
    expect(formatGap(2, { isYear: true })).toBe('à 2 ans près');
  });
  it('questions valides', () => {
    expect(new Set(DATA.estimation.map((q) => q.id)).size).toBe(DATA.estimation.length);
    for (const q of DATA.estimation) {
      expect(Number.isInteger(q.value) && q.value > 0, q.id).toBe(true);
      expect(!!q.unit !== !!q.year, q.id).toBe(true);
      expect(getEstimationQuestion(q.id)).toBe(q);
    }
  });
});

describe('Thèmes', () => {
  it('thème selon la date', () => {
    expect(defaultTheme(new Date(2026, 11, 24))).toBe('noel');
    expect(defaultTheme(new Date(2026, 11, 31))).toBe('nouvel_an');
    expect(defaultTheme(new Date(2027, 0, 2))).toBe('nouvel_an');
    expect(defaultTheme(new Date(2027, 5, 2))).toBe('neutre');
  });
  it('reconnaît les mots de Noël', () => {
    expect(fitsTheme('Le sapin a pris feu', 'neutre')).toBe(false);
    expect(fitsTheme('Le Père Noël est passé', 'anniversaire')).toBe(false);
    expect(fitsTheme('Quelle ville est en Bretagne : Rennes ?', 'neutre')).toBe(true);
    expect(fitsTheme('Le soir du réveillon', 'nouvel_an')).toBe(true);
    expect(fitsTheme('Le soir du réveillon', 'neutre')).toBe(false);
    expect(fitsTheme('Le sapin', 'noel')).toBe(true);
  });
  it('les noms des jeux n’évoquent plus Noël', () => {
    for (const m of MODES) expect(fitsTheme(themedText(m.label, 'neutre'), 'neutre')).toBe(true);
    expect(themedText('Roue du Père Noël', 'neutre')).toBe('Grande Roue');
  });
  it('toutes les listes « Toutes » respectent le thème', () => {
    for (const { id: theme } of THEMES) {
      const settings = { ...DEFAULT_SETTINGS, theme, questionCount: 0, perGenerationCount: 0, betisierPhotos: false };
      for (const mode of ['famille', 'betisier', 'estimation', 'culture_g', 'generations', 'dessins'] as const) {
        const ids = buildPlaylist(mode, settings, mem());
        expect(ids.length, `${theme} ${mode}`).toBeGreaterThan(20);
        for (const id of ids) {
          const q = getFamilleQuestion(id) ?? getBetisierQuestion(id);
          if (!q) continue;
          expect(q.only ?? theme, id).toBe(theme);
          expect(fitsTheme(q.prompt, theme), id).toBe(true);
        }
      }
    }
  });
  it('une partie du Nouvel An contient des questions du Nouvel An, au bon nombre', () => {
    const settings = { ...DEFAULT_SETTINGS, theme: 'nouvel_an' as const, questionCount: 10, betisierPhotos: false };
    for (const mode of ['famille', 'betisier'] as const) {
      const ids = buildPlaylist(mode, settings, mem());
      expect(new Set(ids).size).toBe(10);
      expect(ids.filter((id) => (getFamilleQuestion(id) ?? getBetisierQuestion(id))?.only === 'nouvel_an').length).toBe(4);
    }
  });
});

describe('Grande Soirée', () => {
  const ctx = { players: 6, selfies: 0, photosPerPlayer: 2, autoAdvanceSeconds: 15 };
  it('30 min : Culture G, Musique, Bêtisier, Bluff puis la finale', () => {
    const { steps } = buildShow(30, defaultGames(30, ctx), ctx);
    expect(steps.map((s) => s.mode)).toEqual(['culture_g', 'musique', 'betisier', 'bluff', 'culture_g']);
    expect(steps.at(-1)).toEqual({ mode: 'culture_g', count: FINALE_QUESTIONS, finale: true });
  });
  it('tient à peu près dans la durée choisie, de 3 à 12 joueurs', () => {
    for (const players of [3, 6, 9, 12]) {
      for (const min of SHOW_MINUTES) {
        const c = { ...ctx, players, selfies: players };
        const { minutes, steps } = buildShow(min, defaultGames(min, c), c);
        expect(minutes, `${players} joueurs, ${min} min`).toBeGreaterThan(min * 0.75);
        expect(minutes, `${players} joueurs, ${min} min`).toBeLessThan(min * 1.25);
        for (const s of steps) expect(s.count).toBeGreaterThan(1);
      }
    }
  });
  it('écarte les jeux impossibles', () => {
    const { steps } = buildShow(60, SHOW_ORDER, { ...ctx, players: 1 });
    expect(steps.some((s) => s.mode === 'bluff' || s.mode === 'selfies')).toBe(false);
  });
  it('jeu suivant', () => {
    const { steps } = buildShow(30, ['culture_g'], ctx);
    expect(nextStep({ steps, index: 0 })?.finale).toBe(true);
    expect(nextStep({ steps, index: 1 })).toBeNull();
    expect(nextStep(null)).toBeNull();
  });
});
