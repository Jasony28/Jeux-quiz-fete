import type { Player } from '../types';
import { TEAM_MAX, checkTeamName, teamsOf } from '../utils/teams';
import { backend } from './backend';
import { serverNow } from './hooks';
import { roomPath } from './room';

const read = async (code: string) => ((await backend.get(`${roomPath(code)}/players`)) ?? {}) as Record<string, Player>;
const write = (code: string, id: string, duoId: string) =>
  backend.update(`${roomPath(code)}/players/${id}`, { duoId, teamAt: duoId === 'Solo' ? null : serverNow() });
const members = (players: Record<string, Player>, name: string) => teamsOf(players).find((t) => t.name === name)?.members ?? [];

export const leaveTeam = (code: string, id: string) => write(code, id, 'Solo');

export async function joinTeam(code: string, id: string, name: string) {
  const full = () => new Error(`« ${name} » est complète (${TEAM_MAX}/${TEAM_MAX}).`);
  const others = members(await read(code), name).filter((m) => m !== id);
  if (!others.length) throw new Error('Cette équipe n’existe plus.');
  if (others.length >= TEAM_MAX) throw full();
  await write(code, id, name);
  // Deux personnes ont pris la dernière place en même temps : la seconde ressort.
  if (members(await read(code), name).indexOf(id) >= TEAM_MAX) {
    await leaveTeam(code, id);
    throw full();
  }
}

export async function createTeam(code: string, id: string, raw: string) {
  const res = checkTeamName(raw, await read(code));
  if ('error' in res) throw new Error(res.error);
  await write(code, id, res.name);
}
