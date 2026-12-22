import type { Player } from '../types';
import type { RankedTeam } from '../utils/teams';
import { Avatar, nameColor } from './ui';

/** Têtes empilées d'une équipe. */
export function Faces({ ids, players, size }: { ids: string[]; players: Record<string, Player>; size: number | string }) {
  return (
    <span className="flex shrink-0">
      {ids.map((id, i) => players[id] && <span key={id} className={i ? '-ml-2' : ''}><Avatar player={players[id]} size={size} /></span>)}
    </span>
  );
}

/** Classement des équipes sur la TV : une seule rangée, ou `cols` colonnes. */
export function TeamStrip({ teams, players, cols = teams.length }: { teams: RankedTeam[]; players: Record<string, Player>; cols?: number }) {
  if (!teams.length) return null;
  const small = teams.length > 4;
  return (
    <div className="grid gap-2 text-left" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {teams.map((t, i) => (
        <div key={t.name} className={`flex flex-col justify-center gap-1 rounded-2xl px-4 py-2 ${i === 0 ? 'bg-[#6b5a2c] ring-2 ring-or' : 'bg-sapin/75 ring-1 ring-white/10'}`}>
          <div className={`flex items-baseline gap-2 font-extrabold ${small ? 'text-lg' : 'text-2xl'}`}>
            <span className="text-or">{['🥇', '🥈', '🥉'][i] ?? i + 1}</span>
            <span className="min-w-0 flex-1 truncate" style={{ color: nameColor(players[t.members[0]]?.color) }}>{t.name}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <Faces ids={t.members} players={players} size={small ? 24 : 32} />
            <span className={`whitespace-nowrap font-black tabular-nums ${small ? 'text-lg' : 'text-2xl'}`}>{t.average}<span className="text-sm font-bold opacity-75"> pts/joueur</span></span>
          </div>
        </div>
      ))}
    </div>
  );
}
