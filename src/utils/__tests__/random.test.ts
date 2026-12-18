import { beforeEach, describe, expect, it } from 'vitest';
import { DATA } from '../../data';
import { DEFAULT_SETTINGS } from '../../lib/room';
import type { GameMode, Settings } from '../../types';
import { buildOptions, buildPlaylist } from '../playlist';
import { drawQuestions, loadHistory, markPlayed, resetHistory } from '../questionHistory';

const MODES: GameMode[] = ['culture_g', 'generations', 'musique', 'famille'];
const settings = (patch: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, questionCount: 10, perGenerationCount: 3, ...patch });

/** Simule une partie complète : chaque question lancée est marquée comme jouée (comme le moteur Hôte). */
function playGame(mode: GameMode, s: Settings) {
  const ids = buildPlaylist(mode, s);
  markPlayed(mode, ids);
  return ids;
}

beforeEach(() => resetHistory(MODES));

describe('banque de questions', () => {
  it('ids uniques sur tous les fichiers', () => {
    const ids = [...DATA.culture_g, ...DATA.generations, ...DATA.musique, ...DATA.famille].map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('pièges cohérents (Carré + Duo)', () => {
    for (const q of [...DATA.culture_g, ...DATA.generations, ...DATA.musique]) {
      expect(q.wrongOptions.length, q.id).toBeGreaterThanOrEqual(3);
      expect(q.wrongOptions, q.id).not.toContain(q.answer);
      expect(q.wrongOptions, q.id).toContain(q.duoWrongOption);
    }
  });
});

describe('mélange sans répétition', () => {
  for (const mode of MODES) {
    it(`${mode} : 3 parties consécutives sans aucune question en commun`, () => {
      const s = settings();
      const games = [playGame(mode, s), playGame(mode, s), playGame(mode, s)];
      for (const g of games) expect(new Set(g).size).toBe(g.length);
      const all = games.flat();
      expect(new Set(all).size).toBe(all.length);
    });
  }

  it("paquet épuisé : les questions jamais jouées passent d'abord, puis nouveau cycle", () => {
    const pool = Array.from({ length: 10 }, (_, i) => ({ id: `q${i}` }));
    const first = drawQuestions(pool, 8, []);
    const second = drawQuestions(pool, 8, first.map((q) => q.id));
    const unplayed = pool.filter((q) => !first.includes(q)).map((q) => q.id);
    expect(second.slice(0, 2).map((q) => q.id).sort()).toEqual(unplayed.sort());
    expect(new Set(second.map((q) => q.id)).size).toBe(8);
  });

  it("l'historique est mis à jour et réinitialisable", () => {
    markPlayed('culture_g', ['a', 'b']);
    markPlayed('culture_g', ['a']);
    expect(loadHistory('culture_g')).toEqual(['b', 'a']);
    resetHistory(['culture_g']);
    expect(loadHistory('culture_g')).toEqual([]);
  });

  it('deux questions du même groupe ne tombent jamais dans la même partie', () => {
    for (let i = 0; i < 20; i++) {
      const ids = buildPlaylist('musique', settings({ questionCount: 0 }));
      const groups = ids.map((id) => DATA.musique.find((q) => q.id === id)!.group).filter(Boolean);
      expect(new Set(groups).size).toBe(groups.length);
    }
  });

  it('Quiz Musique : alternance artiste → titre → paroles → annee', () => {
    const ids = buildPlaylist('musique', settings({ questionCount: 12 }));
    const types = ids.map((id) => DATA.musique.find((q) => q.id === id)!.musicType);
    expect(types).toEqual(Array.from({ length: 12 }, (_, i) => ['artiste', 'titre', 'paroles', 'annee'][i % 4]));
  });

  it('Carré / Duo : la bonne réponse change de position', () => {
    const q = DATA.culture_g[0];
    const positions = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const { carreOptions, duoOptions } = buildOptions(q);
      expect([...carreOptions].sort()).toEqual([q.answer, ...q.wrongOptions.slice(0, 3)].sort());
      expect(duoOptions).toContain(q.answer);
      positions.add(carreOptions.indexOf(q.answer));
    }
    expect(positions.size).toBe(4);
  });
});
