import type { Player } from '../types';

/** Équipes formées dans le lobby : `duoId` porte le nom de l'équipe (« Solo » = sans équipe). */
export const TEAM_MIN = 2;
export const TEAM_MAX = 5;
export const TEAM_NAME_MAX = 18;
export const TEAM_IDEAS = ['Les Rennes', 'Les Lutins', 'Les Grincheux', 'Les Bûches', 'Les Flocons', 'Les Pères Noël'] as const;

type Players = Record<string, Player>;
export interface Team {
  name: string;
  members: string[];
}
export interface RankedTeam extends Team {
  /** Moyenne par joueur : une équipe de 2 a autant de chances qu'une équipe de 5. */
  average: number;
}

export const teamOf = (p?: Pick<Player, 'duoId'>): string | null => {
  const t = p?.duoId?.trim();
  return t && t !== 'Solo' ? t : null;
};

/** Équipes par ordre de création, membres par ordre d'arrivée. */
export function teamsOf(players: Players): Team[] {
  const at = (id: string) => players[id].teamAt ?? players[id].joinedAt ?? 0;
  const teams = new Map<string, string[]>();
  for (const id of Object.keys(players).sort((a, b) => at(a) - at(b) || a.localeCompare(b))) {
    const name = teamOf(players[id]);
    if (name) teams.set(name, [...(teams.get(name) ?? []), id]);
  }
  return [...teams].map(([name, members]) => ({ name, members }));
}

/** Classement des équipes d'au moins 2 joueurs actifs. Vide s'il n'y a pas au moins 2 équipes à comparer. */
export function teamRanking(players: Players): RankedTeam[] {
  const teams = teamsOf(players)
    .map((t) => ({ ...t, members: t.members.filter((id) => players[id].active) }))
    .filter((t) => t.members.length >= TEAM_MIN)
    .map((t) => ({ ...t, average: Math.round(t.members.reduce((s, id) => s + players[id].score, 0) / t.members.length) }));
  return teams.length >= 2 ? teams.sort((a, b) => b.average - a.average) : [];
}

const key = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');

/** Nom proposé pour une nouvelle équipe : nettoyé, ou l'explication du refus. */
export function checkTeamName(raw: string, players: Players): { name: string } | { error: string } {
  const name = raw.trim().replace(/\s+/g, ' ').slice(0, TEAM_NAME_MAX).trim();
  if (!name) return { error: 'Donne un nom à ton équipe.' };
  if (key(name) === 'solo') return { error: 'Choisis un autre nom.' };
  if (teamsOf(players).some((t) => key(t.name) === key(name))) return { error: 'Cette équipe existe déjà : rejoins-la !' };
  return { name };
}
