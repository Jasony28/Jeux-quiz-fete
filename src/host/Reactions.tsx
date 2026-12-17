import { hashSeed } from '../utils/shuffle';
import type { RoomState } from '../types';

/** Réactions emoji en direct, flottant sur l'écran TV (nettoyées après 5 s par le moteur). */
export function ReactionsOverlay({ room }: { room: RoomState }) {
  const players = room.players ?? {};
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {Object.entries(room.reactions ?? {}).map(([key, r]) => {
        const p = players[r.playerId];
        const left = 6 + (hashSeed(key) % 86);
        return (
          <div key={key} className="reaction flex -translate-x-1/2 flex-col items-center gap-1" style={{ left: `${left}vw` }}>
            <span className="text-[clamp(2.5rem,6vh,4.5rem)] leading-none drop-shadow-[0_6px_14px_rgba(0,0,0,.5)]">{r.emoji}</span>
            {p && (
              <span className="max-w-[12rem] truncate rounded-full px-2.5 py-0.5 text-[clamp(.75rem,1.6vh,1rem)] font-bold text-encre shadow" style={{ background: p.color }}>
                {p.name}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
