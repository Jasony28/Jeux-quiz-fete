import { describe, expect, it } from 'vitest';
import type { Player, RoomState } from '../../types';
import { clampView, cropSide } from '../crop';
import { crownTitle } from '../crown';
import { finalProgress } from '../finale';
import { checkTeamName, teamRanking, teamsOf } from '../teams';

const player = (patch: Partial<Player> = {}): Player => ({
  name: 'X', avatar: 'santa', color: '#fff', generation: 'gen_80_90', duoId: 'Solo', score: 0, active: true, isBot: false,
  joinedAtQuestion: 0, joinedAt: 0, jokers: { double: true, shield: true, poker: true }, ...patch,
});

describe('équipes', () => {
  const players = {
    a: player({ duoId: 'Rennes', score: 1000, teamAt: 2 }), b: player({ duoId: 'Rennes', score: 500, teamAt: 1 }),
    c: player({ duoId: 'Lutins', score: 600, teamAt: 3 }), d: player({ duoId: 'Lutins', score: 600, teamAt: 4 }), e: player({ duoId: 'Lutins', score: 600, teamAt: 5 }),
    f: player({ duoId: 'Seule', score: 9000, teamAt: 6 }), g: player({ score: 9000 }),
  };
  it('membres par ordre d’arrivée', () => {
    expect(teamsOf(players)[0]).toEqual({ name: 'Rennes', members: ['b', 'a'] });
  });
  it('moyenne par joueur : la grande équipe n’est pas avantagée, l’équipe d’une personne ne compte pas', () => {
    expect(teamRanking(players).map((t) => [t.name, t.average])).toEqual([['Rennes', 750], ['Lutins', 600]]);
  });
  it('un joueur en pause ne compte pas ; pas de classement avec une seule équipe', () => {
    expect(teamRanking({ ...players, b: { ...players.b, active: false } })).toEqual([]);
  });
  it('nom d’équipe : nettoyé, unique, « solo » interdit', () => {
    expect(checkTeamName('  Les   Bûches ', players)).toEqual({ name: 'Les Bûches' });
    for (const bad of ['', '   ', 'SOLO', ' rennes ']) expect(checkTeamName(bad, players)).toHaveProperty('error');
  });
});

describe('podium à suspense', () => {
  const room = (players: Record<string, Player>, finalAt?: number) => ({ meta: { phase: 'FINAL_AWARDS', finalAt }, players }) as unknown as RoomState;
  const run = (r: RoomState) => {
    const steps: string[] = [];
    let now = r.meta.finalAt!;
    for (let i = 0; i < 10; i++) {
      const p = finalProgress(r, now)!;
      steps.push(p.step);
      if (p.nextIn === null) break;
      now += p.nextIn;
    }
    return steps;
  };
  const p3 = { a: player(), b: player(), c: player() };
  it('déroulé selon le nombre de joueurs et d’équipes', () => {
    expect(run(room(p3, 1000))).toEqual(['intro', 'third', 'second', 'drum', 'first', 'done']);
    expect(run(room({ a: player(), b: player() }, 1000))).toEqual(['intro', 'second', 'drum', 'first', 'done']);
    const t = { a: player({ duoId: 'A' }), b: player({ duoId: 'A' }), c: player({ duoId: 'B' }), d: player({ duoId: 'B' }) };
    expect(run(room(t, 1000)).at(-2)).toBe('team');
  });
  it('Espace (0) ou ancienne partie : résultat direct', () => {
    expect(finalProgress(room(p3, 0), 5)!.step).toBe('done');
    expect(finalProgress(room(p3), 5)!.step).toBe('done');
  });
});

describe('recadrage et couronne', () => {
  it('le cadre ne sort jamais de l’image', () => {
    for (const v of [{ zoom: 9, x: -50, y: 9999 }, { zoom: 0.2, x: 0, y: 0 }, { zoom: 2, x: 300, y: 10 }]) {
      const c = clampView(v, 600, 1000);
      const half = cropSide(600, 1000, c.zoom) / 2;
      expect(c.x - half).toBeGreaterThanOrEqual(0);
      expect(c.x + half).toBeLessThanOrEqual(600);
      expect(c.y - half).toBeGreaterThanOrEqual(0);
      expect(c.y + half).toBeLessThanOrEqual(1000);
    }
  });
  it('titre selon unanimité ou égalité', () => {
    expect(crownTitle('q', { a: 4 })).not.toBe(crownTitle('q', { a: 2, b: 2 }));
    expect(crownTitle('q', { a: 3, b: 0 })).toBe(crownTitle('q', { a: 4 }));
  });
});
