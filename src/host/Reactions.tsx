import { hashSeed } from '../utils/shuffle';
import type { RoomState } from '../types';

/** Réactions emoji en direct, flottant sur l'écran TV (nettoyées après 5 s par le moteur). */
export function ReactionsOverlay({ room }: { room: RoomState }) {
  const players = room.players ?? {};
  return (
    <>
      {Object.entries(room.reactions ?? {}).map(([key, r]) => {
        const p = players[r.playerId];
        const left = 5 + (hashSeed(key) % 90);
        return (
          <div key={key} className="reaction flex flex-col items-center" style={{ left: `${left}vw` }}>
            <span className="text-7xl drop-shadow-lg">{r.emoji}</span>
            {p && <span className="rounded-full px-2 text-sm font-bold" style={{ background: p.color }}>{p.name}</span>}
          </div>
        );
      })}
    </>
  );
}
