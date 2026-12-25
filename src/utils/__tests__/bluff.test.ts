import { describe, expect, it } from 'vitest';
import { FREE_TEXT_MAX, MAX_PLAYERS } from '../../config/gameConfig';
import { DATA } from '../../data';
import type { Player, RoomState } from '../../types';
import { bluffOptions, buildBluffPlaylist, dealBluff, lieError, parseBluffId, sameAnswer, tidyLie, writtenLies } from '../bluff';
import { wheelEventsFor } from '../modifiers';
import { computeBluffResults } from '../scoring';
import { computeTrophies } from '../trophies';

const task = { id: 'x', prompt: '?', category: 'c', truth: 'Le golf' };
const sub = (answerValue: string) => ({ answerValue, submittedAt: 1 });

describe('Grand Bluff : contenu', () => {
  it('assez de questions pour 12 joueurs × 3, sans doublon, 3 fausses réponses distinctes', () => {
    const list = DATA.bluff;
    expect(list.length).toBeGreaterThanOrEqual(MAX_PLAYERS * 3);
    expect(new Set(list.map((q) => q.id)).size).toBe(list.length);
    expect(new Set(list.map((q) => q.prompt)).size).toBe(list.length);
    for (const q of list) {
      expect(q.decoys, q.id).toHaveLength(3);
      const all = [q.truth, ...q.decoys];
      for (const a of all) {
        expect(tidyLie(a), q.id).toBe(a);
        expect(a.length, q.id).toBeLessThanOrEqual(FREE_TEXT_MAX);
      }
      all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(sameAnswer(a, b), `${q.id} ${a} / ${b}`).toBe(false)));
    }
  });
});

describe('Grand Bluff : mensonges', () => {
  it('même présentation que la vérité', () => {
    expect(tidyLie('  « un   lama. » ')).toBe('Un lama');
    expect(tidyLie('éléphant…')).toBe('Éléphant');
  });
  it('refuse la vérité, même mal écrite, et deux mensonges identiques', () => {
    expect(lieError('Un cochon d’Inde', ['cochon d inde', 'Un chat'])).toMatch(/vraie réponse/);
    expect(lieError('Un éléphant', ['un elefant', 'Un chat'])).toMatch(/vraie réponse/);
    expect(lieError('Le golf', ['le judo', 'Judo'])).toMatch(/ressemblent/);
    expect(lieError('Le golf', ['le judo', ' '])).toMatch(/deux/);
    expect(lieError('17 ans', ['16 ans', '18 ans'])).toBeNull();
    expect(lieError('Un rat', ['Un chat', 'Un rami'])).toBeNull();
  });
});

describe('Grand Bluff : partie', () => {
  it('une question différente par joueur, jamais le même auteur deux fois de suite', () => {
    const ids = ['a', 'b', 'c', 'd'];
    for (let i = 0; i < 50; i++) {
      const tasks = dealBluff(ids, DATA.bluff.slice(0, 12), 3);
      expect(new Set(Object.values(tasks).flat().map((t) => t.id)).size).toBe(12);
      const list = buildBluffPlaylist(tasks);
      expect(new Set(list).size).toBe(12);
      const authors = list.map((id) => parseBluffId(id)!.playerId);
      expect(authors.some((a, k) => a === authors[k - 1])).toBe(false);
    }
  });
  it('3 propositions : la vérité et les 2 mensonges, tirage stable', () => {
    const o = bluffOptions(task, ['Le judo', 'La pétanque'], ['Le tennis', 'Le ski', 'Le surf'], 's');
    expect(o.options.map((x) => x.text).sort()).toEqual(['La pétanque', 'Le golf', 'Le judo']);
    expect(o.options.find((x) => x.id === o.truthId)?.text).toBe('Le golf');
    expect(o.lieIds).toHaveLength(2);
    expect(bluffOptions(task, ['Le judo', 'La pétanque'], ['Le tennis', 'Le ski', 'Le surf'], 's')).toEqual(o);
  });
  it('mensonge manquant ou égal à la vérité : remplacé par une fausse réponse du jeu', () => {
    const o = bluffOptions(task, ['golf', 'Le judo'], ['Judo', 'Le ski', 'Le surf'], 's');
    expect(o.options.map((x) => x.text).sort()).toEqual(['Le golf', 'Le judo', 'Le ski']);
    expect(o.lieIds).toHaveLength(1);
    expect(bluffOptions(task, [], ['Le tennis', 'Le ski', 'Le surf'], 's').lieIds).toEqual([]);
  });
  it('lit les mensonges dans la salle', () => {
    const room = { bluffLies: { a: { n0: { a: 'un lama', b: 'le ski' } } } } as unknown as RoomState;
    expect(writtenLies(room, 'a', 0)).toEqual(['Un lama', 'Le ski']);
    expect(writtenLies(room, 'a', 1)).toEqual([]);
  });
  it('la roue ne propose pas le vote anonyme', () => {
    expect(wheelEventsFor('bluff')).toEqual(['double', 'turbo', 'normal']);
  });
});

describe('Grand Bluff : points', () => {
  it('+100 pour la vérité, +100 à l’auteur par joueur piégé (pas pour les fausses réponses du jeu)', () => {
    const { results } = computeBluffResults({
      submissions: { a: sub('o1'), b: sub('o2'), c: sub('o2'), d: sub('o3'), me: sub('o2') },
      eligibleIds: ['a', 'b', 'c', 'd', 'e', 'me'], authorId: 'me', truthId: 'o1', lieIds: ['o2'], multiplier: 1,
    });
    expect(results.a.points).toBe(100);
    expect(results.b.points).toBe(0);
    expect(results.e.asleep).toBe(true);
    expect(results.me.points).toBe(200);
    expect(results.me.votesReceived).toBe(2);
    expect(results.me.asleep).toBe(false);
  });
  it('trophée Pinocchio d’or', () => {
    const players = { a: {}, b: {} } as unknown as Record<string, Player>;
    const h = { questionId: 'q', mode: 'bluff' as const, kind: 'bluff' as const, points: {}, votesReceived: { a: 2, b: 0 } };
    expect(computeTrophies([h], players).find((t) => t.id === 'pinocchio')).toMatchObject({ winners: ['a'], detail: '2 joueurs piégés' });
  });
});
