import { describe, expect, it } from 'vitest';
import type { HistoryEntry, Player, PlayerResult, RoomState } from '../../types';
import { emptyResult } from '../scoring';
import { applyBets, applyModifier, betAmount, finalScores, wheelEventsFor } from '../modifiers';
import { bestJustifications, duoStats, escapeHtml, summaryHtml } from '../exportSummary';
import { restoredState, shouldOfferRestore, type HostBackup } from '../../lib/hostBackup';

const res = (points: number, correct: boolean, submittedAt: number | null = null): PlayerResult =>
  ({ ...emptyResult(), points, correct, submittedAt });

describe('Roue du Père Noël', () => {
  it('propose les bons effets selon le mode', () => {
    const quiz = wheelEventsFor('culture_g');
    const famille = wheelEventsFor('famille');
    expect(quiz).toEqual(expect.arrayContaining(['double', 'turbo', 'poison', 'immunity', 'cash_only', 'swap', 'normal']));
    expect(quiz).not.toContain('anonymous');
    expect(famille).toEqual(expect.arrayContaining(['double', 'turbo', 'anonymous', 'normal']));
    expect(famille).not.toContain('poison');
    expect(wheelEventsFor(null)).toEqual([]);
  });

  it('Points ×2 ne double que les gains', () => {
    const r = { a: res(150, true), b: res(-50, false), c: res(0, false) };
    applyModifier('double', 'quiz', r, {});
    expect([r.a.points, r.a.modifierDelta, r.b.points, r.c.points]).toEqual([300, 150, -50, 0]);
  });

  it('Cadeau empoisonné : le leader gagne ou perd 200', () => {
    const r = { a: res(100, true), b: res(0, false), c: res(100, true) };
    applyModifier('poison', 'quiz', r, { a: 500, b: 500, c: 100 });
    expect(r.a.points).toBe(300);
    expect(r.b.points).toBe(-200);
    expect(r.c.points).toBe(100);
    // Égalité générale : pas de leader, pas d'effet.
    const r2 = { a: res(100, true), b: res(0, false) };
    const out = applyModifier('poison', 'quiz', r2, { a: 0, b: 0 });
    expect([r2.a.points, r2.b.points]).toEqual([100, 0]);
    expect(out.note).toMatch(/Pas encore de leader/);
  });

  it('Immunité du Lutin : le dernier double s’il répond juste', () => {
    const r = { a: res(100, true), b: res(80, true) };
    applyModifier('immunity', 'quiz', r, { a: 300, b: 50 });
    expect([r.a.points, r.b.points, r.b.modifierDelta]).toEqual([100, 160, 80]);
  });

  it('Échange de Noël : le meilleur de la question échange avec celui juste devant', () => {
    const r = { a: res(0, false), b: res(200, true, 5), c: res(200, true, 9) };
    const { scores, swap } = finalScores({ a: 900, b: 300, c: 100 }, r, 'swap');
    // b (plus rapide) passe à 500 ; celui juste devant est a (900).
    expect(swap).toEqual({ from: 'b', to: 'a' });
    expect(scores).toEqual({ a: 500, b: 900, c: 300 });
  });

  it('Échange de Noël : rien si le meilleur est déjà premier', () => {
    const { scores, swap } = finalScores({ a: 900, b: 300 }, { a: res(100, true), b: res(0, false) }, 'swap');
    expect(swap).toBeNull();
    expect(scores).toEqual({ a: 1000, b: 300 });
  });
});

describe('Finale Tout ou Rien', () => {
  it('gagne ou perd la mise, jamais sur un score négatif', () => {
    const r = { a: res(100, true), b: res(0, false), c: res(0, false), d: res(0, false) };
    applyBets(r, { a: { pct: 50, at: 0 }, b: { pct: 100, at: 0 }, c: { pct: 100, at: 0 } }, { a: 400, b: 300, c: -50, d: 200 });
    expect([r.a.betAmount, r.a.betDelta, r.a.points]).toEqual([200, 200, 300]);
    expect([r.b.betAmount, r.b.points]).toEqual([300, -300]);
    expect([r.c.betAmount, r.c.points]).toEqual([0, 0]);
    expect(r.d.betAmount).toBe(0); // pas de mise = 0 %
    expect(betAmount(333, 25)).toBe(83);
  });
});

const player = (name: string, score: number, duoId = 'Solo'): Player =>
  ({ name, score, duoId, avatar: 'santa', color: '#fff', generation: 'gen80', active: true, isBot: false } as unknown as Player);

describe('Galerie Souvenirs', () => {
  const players = { a: player('<script>', 300, 'Couple A'), b: player('Bob', 200, 'Couple A'), c: player('Céline', 100) };
  const history: HistoryEntry[] = [
    { questionId: 'x1', mode: 'famille', kind: 'vote_classic', points: {}, targets: { a: 'c', b: 'c', c: 'a' }, majorityIds: ['c'], votesReceived: { c: 2, a: 1 }, commentTexts: { a: 'Toujours en retard <b>', c: 'Parce que' } },
    { questionId: 'x2', mode: 'famille', kind: 'vote_classic', points: {}, targets: { a: 'c', b: 'a' }, majorityIds: ['c', 'a'], votesReceived: { c: 1, a: 1 }, commentTexts: { b: 'Le roi du karaoké' } },
  ];

  it('classe les justifications (majorité d’abord)', () => {
    const best = bestJustifications(history);
    expect(best.map((j) => j.text)).toEqual(['Toujours en retard <b>', 'Le roi du karaoké', 'Parce que']);
  });

  it('calcule la complicité des duos', () => {
    expect(duoStats(players, history)).toEqual([{ duo: 'Couple A', members: ['a', 'b'], total: 500, agreements: 1, together: 2 }]);
  });

  it('échappe les saisies des joueurs', () => {
    expect(escapeHtml('<a href="x">\'&')).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
    const room = { meta: { activeMode: 'famille', totalQuestions: 2 }, settings: {}, players, history: { 0: history[0], 1: history[1] } } as unknown as RoomState;
    const html = summaryHtml(room, new Date(2026, 11, 24));
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('Toujours en retard &lt;b&gt;');
    expect(html).toContain('Couple A');
  });
});

describe('Sauvegarde automatique', () => {
  const room = { meta: { phase: 'QUESTION', createdAt: 1, paused: false, phaseEndsAt: 20_000, remainingMsOnPause: null } } as unknown as RoomState;
  const backup: HostBackup = { code: 'ABCD', savedAt: 10_000, room };

  it('ne propose la reprise que si la partie n’est plus là', () => {
    expect(shouldOfferRestore(backup, 'ABCD', undefined)).toBe(false);
    expect(shouldOfferRestore(backup, 'ABCD', room)).toBe(false);
    expect(shouldOfferRestore(backup, 'ABCD', null)).toBe(true);
    expect(shouldOfferRestore(backup, 'WXYZ', room)).toBe(true);
    expect(shouldOfferRestore(backup, 'ABCD', { ...room, meta: { ...room.meta, phase: 'LOBBY' } } as RoomState)).toBe(true);
    expect(shouldOfferRestore(null, 'ABCD', null)).toBe(false);
  });

  it('restaure en pause avec le temps restant', () => {
    const r = restoredState(backup);
    expect(r.meta.paused).toBe(true);
    expect(r.meta.remainingMsOnPause).toBe(10_000);
    expect(room.meta.paused).toBe(false);
  });
});
