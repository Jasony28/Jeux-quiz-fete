import { describe, expect, it } from 'vitest';
import { DATA } from '../../data';
import { DEFAULT_SETTINGS } from '../../lib/room';
import { buildBetisierPlaylist, fillBlank, fillPlayers, interleave, isPhotoId, photoQuestion, splitBlank } from '../betisier';
import { computeFreeTextResults } from '../scoring';
import type { HistoryStorage } from '../questionHistory';

const memory = (): HistoryStorage => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) } as HistoryStorage;
};

describe('Bêtisier : contenu', () => {
  it('au moins 150 phrases, toutes avec un trou et 2 pistes, sans doublon', () => {
    const list = DATA.betisier;
    expect(list.length).toBeGreaterThanOrEqual(150);
    expect(new Set(list.map((q) => q.id)).size).toBe(list.length);
    expect(new Set(list.map((q) => q.prompt)).size).toBe(list.length);
    for (const q of list) {
      expect(splitBlank(q.prompt), q.id).not.toBeNull();
      expect(q.ideas.length, q.id).toBeGreaterThanOrEqual(2);
    }
  });
  it('les questions piquantes sont exclues par défaut', () => {
    const ids = buildBetisierPlaylist({ ...DEFAULT_SETTINGS, questionCount: 0 }, [], memory());
    const spicy = new Set(DATA.betisier.filter((q) => q.spicy).map((q) => q.id));
    expect(spicy.size).toBeGreaterThan(0);
    expect(ids.some((id) => spicy.has(id))).toBe(false);
  });
});

describe('Bêtisier : énoncés', () => {
  it('remplace {joueur} et {joueur2} par deux pseudos différents', () => {
    const out = fillPlayers('{joueur} et {joueur2} ouvrent un resto', ['Léa', 'Marc', 'Zoé'], 'x');
    const [a, b] = out.split(' et ');
    expect(['Léa', 'Marc', 'Zoé']).toContain(a);
    expect(b.startsWith(a)).toBe(false);
  });
  it('remplaçants quand il manque des joueurs', () => {
    expect(fillPlayers('{joueur} / {joueur2}', [], 's')).toBe('Tonton / Mamie');
    expect(fillPlayers('{joueur} / {joueur2}', ['Mamie'], 's')).toBe('Mamie / Tonton');
  });
  it('insère la réponse sans doubler les guillemets', () => {
    expect(fillBlank('Le slogan : « ______ »', '« Vive moi »')).toBe('Le slogan : « Vive moi »');
    expect(fillBlank('La dinde farcie au ______', ' chocolat ')).toBe('La dinde farcie au chocolat');
  });
  it('photo de l’hôte : énoncé à trou stable', () => {
    const q = photoQuestion('photo:abc', 'ROOM:1');
    expect(isPhotoId(q.image)).toBe(true);
    expect(splitBlank(q.prompt)).not.toBeNull();
    expect(photoQuestion('photo:abc', 'ROOM:1').prompt).toBe(q.prompt);
  });
});

describe('Bêtisier : partie', () => {
  it('photos intercalées, une manche sur trois environ', () => {
    const ids = buildBetisierPlaylist({ ...DEFAULT_SETTINGS, questionCount: 12 }, ['photo:1', 'photo:2', 'photo:3', 'photo:4', 'photo:5', 'photo:6'], memory());
    expect(ids).toHaveLength(12);
    expect(ids.filter(isPhotoId)).toHaveLength(4);
    expect(isPhotoId(ids[0]) && isPhotoId(ids[1])).toBe(false);
  });
  it('photos désactivées', () => {
    const ids = buildBetisierPlaylist({ ...DEFAULT_SETTINGS, questionCount: 8, betisierPhotos: false }, ['photo:1'], memory());
    expect(ids.some(isPhotoId)).toBe(false);
  });
  it('interleave garde tous les éléments, dans l’ordre', () => {
    const out = interleave<number | string>([1, 2, 3, 4, 5, 6], ['a', 'b']);
    expect(out).toHaveLength(8);
    expect(out.filter((x) => typeof x === 'number')).toEqual([1, 2, 3, 4, 5, 6]);
    expect(out.indexOf('a')).toBeGreaterThan(0);
  });
});

describe('Bêtisier : points', () => {
  const subs = { a: { freeText: 'A', submittedAt: 1 }, b: { freeText: 'B', submittedAt: 1 }, c: { freeText: 'C', submittedAt: 1 } };
  const authors = { r1: 'a', r2: 'b', r3: 'c' };
  it('100 pts par vote + carton plein si tous les autres votent pour la même réponse', () => {
    const { results } = computeFreeTextResults({
      submissions: subs, eligibleIds: ['a', 'b', 'c'], votes: { b: 'r1', c: 'r1', a: 'r2' }, authors,
      multiplier: 1, pointsPerVote: 100, unanimityBonus: 200,
    });
    expect(results.a.points).toBe(400);
    expect(results.a.unanimous).toBe(true);
    expect(results.b.points).toBe(100);
    expect(results.b.unanimous).toBeFalsy();
  });
  it('pas de carton plein quand les votes sont partagés', () => {
    const { results } = computeFreeTextResults({
      submissions: subs, eligibleIds: ['a', 'b', 'c'], votes: { a: 'r2', b: 'r3', c: 'r1' }, authors,
      multiplier: 1, pointsPerVote: 100, unanimityBonus: 200,
    });
    expect(results.a.points).toBe(100);
    expect(results.b.points).toBe(100);
    expect(results.a.unanimous || results.b.unanimous).toBeFalsy();
  });
});
