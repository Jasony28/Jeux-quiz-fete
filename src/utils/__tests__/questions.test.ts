import { describe, expect, it } from 'vitest';
import { GENERATIONS, INTENSITIES, MUSIC_TYPES, TOON_TYPES } from '../../config/gameConfig';
import { DATA } from '../../data';
import type { QuizQuestion, Settings } from '../../types';
import { buildOptions, buildPlaylist, spreadCount } from '../playlist';
import { fuzzyMatch } from '../fuzzyMatch';
import { type HistoryStorage, countUsed, getUsedIds, pickFresh, resetHistory } from '../questionHistory';

const memory = (): HistoryStorage => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};
const settings = (patch: Partial<Settings> = {}): Settings =>
  ({ questionCount: 0, perGenerationCount: 3, intensities: ['doux', 'epice', 'dossiers'], ...patch }) as Settings;

describe('banques de questions', () => {
  const quiz: [string, QuizQuestion[]][] = [['culture_g', DATA.culture_g], ['generations', DATA.generations], ['musique', DATA.musique], ['rap', DATA.rap], ['dessins', DATA.dessins]];
  it('aucun id en double, toutes banques confondues', () => {
    const ids = [...DATA.culture_g, ...DATA.generations, ...DATA.musique, ...DATA.rap, ...DATA.dessins, ...DATA.famille].map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it.each(quiz)('%s : format complet et cohérent', (_, list) => {
    for (const q of list) {
      expect(q.question.trim(), q.id).not.toBe('');
      expect(q.answer.trim(), q.id).not.toBe('');
      expect(q.wrongOptions, q.id).toHaveLength(3);
      expect(q.wrongOptions, q.id).not.toContain(q.answer);
      expect(new Set(q.wrongOptions).size, q.id).toBe(3);
      expect(q.wrongOptions, q.id).toContain(q.duoWrongOption);
    }
  });
  it('questions du même mode jamais identiques', () => {
    for (const [, list] of quiz) {
      const texts = list.map((q) => `${q.question} ${q.lyrics ?? ''}`.toLowerCase());
      expect(new Set(texts).size).toBe(texts.length);
    }
    const prompts = DATA.famille.map((q) => q.prompt.toLowerCase());
    expect(new Set(prompts).size).toBe(prompts.length);
  });
  it('générations, musique et famille : valeurs valides', () => {
    const gens = GENERATIONS.map((g) => g.id as string);
    for (const q of DATA.generations) expect(gens, q.id).toContain(q.generation);
    const types = MUSIC_TYPES.map((t) => t.id as string);
    for (const q of DATA.musique) {
      expect(types, q.id).toContain(q.musicType);
      if (q.musicType === 'paroles') expect(q.lyrics, q.id).toMatch(/_{3,}/);
    }
    const intensities = INTENSITIES.map((i) => i.id as string);
    for (const q of DATA.famille) {
      expect(['vote_classic', 'vote_double', 'free_text', 'dossier'], q.id).toContain(q.type);
      expect(intensities, q.id).toContain(q.intensity);
    }
  });
});

describe('réponses Cash', () => {
  it('dessins animés et rap : bonnes réponses et variantes acceptées, mauvaises refusées', () => {
    for (const q of [...DATA.dessins, ...DATA.rap]) {
      const ok = (s: string) => fuzzyMatch(s, q.answer, q.acceptedAnswers, { wrongOptions: q.wrongOptions });
      for (const a of [q.answer, ...(q.acceptedAnswers ?? [])]) expect(ok(a), `${q.id} ${a}`).toBe(true);
      for (const w of q.wrongOptions) expect(ok(w), `${q.id} ${w}`).toBe(false);
    }
  });
});

describe('tirage sans répétition', () => {
  const pool = Array.from({ length: 10 }, (_, i) => ({ id: `q${i}` }));

  it('aucune question rejouée tant que le paquet n’est pas épuisé', () => {
    const storage = memory();
    const a = pickFresh('test', pool, 4, storage).map((q) => q.id);
    const b = pickFresh('test', pool, 4, storage).map((q) => q.id);
    expect(new Set([...a, ...b]).size).toBe(8);
    expect(countUsed('test', pool, storage)).toBe(8);
  });

  it('paquet épuisé : complète avec les anciennes et démarre un nouveau cycle', () => {
    const storage = memory();
    const a = pickFresh('test', pool, 4, storage).map((q) => q.id);
    const b = pickFresh('test', pool, 4, storage).map((q) => q.id);
    const c = pickFresh('test', pool, 4, storage).map((q) => q.id);
    const leftovers = pool.map((q) => q.id).filter((id) => !a.includes(id) && !b.includes(id));
    expect(c).toHaveLength(4);
    for (const id of leftovers) expect(c).toContain(id); // les 2 jamais jouées sont prises d'abord
    expect(c.filter((id) => a.includes(id))).toHaveLength(2); // complétées par les plus anciennes
    expect(getUsedIds('test', storage).sort()).toEqual([...c].sort()); // nouveau cycle
  });

  it('réinitialisation', () => {
    const storage = memory();
    pickFresh('test', pool, 5, storage);
    resetHistory(['test'], storage);
    expect(getUsedIds('test', storage)).toEqual([]);
  });

  it('3 parties consécutives sans question identique (Culture G, 15 questions)', () => {
    const storage = memory();
    const games = [0, 1, 2].map(() => buildPlaylist('culture_g', settings({ questionCount: 15 }), storage));
    const all = games.flat();
    expect(all).toHaveLength(45);
    expect(new Set(all).size).toBe(45);
  });

  it('Quiz Générations : pas de répétition sur 3 parties, alternance par génération', () => {
    const storage = memory();
    const games = [0, 1, 2].map(() => buildPlaylist('generations', settings({ perGenerationCount: 4 }), storage));
    expect(new Set(games.flat()).size).toBe(48);
    for (const g of games) expect(g).toHaveLength(16);
  });

  it('Quiz Musique : sous-paquets tirés séparément puis alternés artiste → titre → paroles', () => {
    const storage = memory();
    const games = [0, 1, 2].map(() => buildPlaylist('musique', settings({ questionCount: 12 }), storage));
    expect(new Set(games.flat()).size).toBe(36);
    for (const g of games) {
      const types = g.map((id) => DATA.musique.find((q) => q.id === id)!.musicType);
      expect(types.slice(0, 3)).toEqual(['artiste', 'titre', 'paroles']);
      expect(types.slice(3, 6)).toEqual(['artiste', 'titre', 'paroles']);
    }
  });

  it('Quiz Rap : 150 questions, 4 épreuves alternées, un extrait pour chaque artiste et titre', () => {
    expect(DATA.rap).toHaveLength(150);
    const types = ['artiste', 'titre', 'paroles', 'culture_rap'];
    for (const q of DATA.rap) {
      expect(types, q.id).toContain(q.musicType);
      expect(!!q.itunesId, q.id).toBe(q.musicType === 'artiste' || q.musicType === 'titre');
      if (q.musicType === 'paroles') expect(q.lyrics, q.id).toMatch(/_{3,}/);
    }
    const tracks = DATA.rap.flatMap((q) => q.itunesId ?? []);
    expect(new Set(tracks).size).toBe(tracks.length);
    const storage = memory();
    const games = [0, 1, 2].map(() => buildPlaylist('rap', settings({ questionCount: 12 }), storage));
    expect(new Set(games.flat()).size).toBe(36);
    for (const g of games) expect(g.slice(0, 8).map((id) => DATA.rap.find((q) => q.id === id)!.musicType)).toEqual([...types, ...types]);
  });

  it('Quiz Dessins animés : 180 questions, épreuves alternées, chaque générique a son extrait', () => {
    expect(DATA.dessins).toHaveLength(180);
    const types = TOON_TYPES.map((t) => t.id as string);
    for (const q of DATA.dessins) {
      expect(types, q.id).toContain(q.musicType);
      expect(!!q.itunesId, q.id).toBe(q.musicType === 'generique');
    }
    const storage = memory();
    const games = [0, 1, 2].map(() => buildPlaylist('dessins', settings({ questionCount: 12 }), storage));
    expect(new Set(games.flat()).size).toBe(36);
    for (const g of games) expect(g.slice(0, 6).map((id) => DATA.dessins.find((q) => q.id === id)!.musicType)).toEqual([...types, ...types]);
  });

  it('Noël en famille : respecte les intensités, pas de répétition', () => {
    const storage = memory();
    const s = settings({ questionCount: 10, intensities: ['doux'] });
    const games = [0, 1, 2].map(() => buildPlaylist('famille', s, storage));
    expect(new Set(games.flat()).size).toBe(30);
    for (const id of games.flat()) expect(DATA.famille.find((q) => q.id === id)!.intensity).toBe('doux');
  });

  it('répartition en tourniquet', () => {
    expect(spreadCount(10, [20, 20, 20, 20])).toEqual([3, 3, 2, 2]);
    expect(spreadCount(10, [1, 20, 20, 20])).toEqual([1, 3, 3, 3]);
    expect(spreadCount(100, [2, 3])).toEqual([2, 3]);
  });
});

describe('propositions Carré / Duo', () => {
  it('la bonne réponse ne reste pas en position 1', () => {
    const q = DATA.culture_g[0];
    const positions = new Set<number>();
    for (let i = 0; i < 40; i++) {
      const { carreOptions, duoOptions } = buildOptions(q, `seed-${i}`);
      expect(carreOptions).toHaveLength(4);
      expect(carreOptions).toContain(q.answer);
      expect(duoOptions.sort()).toEqual([q.answer, q.duoWrongOption].sort());
      positions.add(carreOptions.indexOf(q.answer));
    }
    expect(positions.size).toBe(4);
  });
});
