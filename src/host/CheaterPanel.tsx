import { Avatar, nameColor } from '../components/ui';
import { canDisqualify, sortedPlayers } from '../lib/room';
import type { RoomState } from '../types';
import type { HostActions } from './useHostEngine';

/** L'hôte désigne un tricheur : il continue à jouer, mais n'apparaît plus dans le classement final. */
export function CheaterPanel({ room, actions, onClose }: { room: RoomState; actions: HostActions; onClose: () => void }) {
  return (
    <div role="dialog" aria-label="Tricheurs" className="card absolute bottom-14 right-4 z-40 max-h-[calc(100%-5rem)] w-[28rem] max-w-[96vw] overflow-y-auto p-5 text-base mini:top-2 mini:bottom-[54px] mini:max-h-none" style={{ background: '#113638' }}>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-display text-3xl text-or">🚨 Qui a triché ?</h2>
        <button className="btn-ghost px-3 py-1" aria-label="Fermer" onClick={onClose}>✕</button>
      </div>
      <p className="mb-3 text-sm opacity-80">Un tricheur peut continuer à jouer, mais il est retiré du classement final, des équipes et des trophées. Tu peux annuler à tout moment.</p>
      <ul className="flex flex-col gap-2">
        {sortedPlayers(room).map(([id, p]) => (
          <li key={id} className={`flex items-center gap-3 rounded-2xl px-3 py-2 ${p.cheater ? 'bg-canneberge/40' : 'bg-white/5'}`}>
            <Avatar player={p} size={40} />
            <span className="min-w-0 flex-1 truncate text-lg font-bold" style={{ color: nameColor(p.color) }}>{p.name}</span>
            <button
              className={`${p.cheater ? 'btn-ghost' : 'btn-rouge'} min-h-[44px] shrink-0 px-4 disabled:opacity-40`}
              disabled={!p.cheater && !canDisqualify(room)}
              onClick={() => actions.toggleCheater(id)}
            >
              {p.cheater ? 'Annuler' : 'Tricheur !'}
            </button>
          </li>
        ))}
      </ul>
      {!canDisqualify(room) && <p className="mt-3 text-sm text-or">Il doit rester au moins un joueur au classement.</p>}
    </div>
  );
}
