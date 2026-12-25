import { useEffect, useState } from 'react';
import { Avatar, nameColor } from '../components/ui';
import type { RoomState } from '../types';
import { rankMoves } from '../utils/rankMoves';

const HOLD_MS = 1300;
const MOVE_MS = 1600;
const MEDALS = ['🥇', '🥈', '🥉'];
const vh = (n: number) => `calc(${n.toFixed(2)}*var(--vh))`;

/** Avancement 0 → 1 : on montre d'abord l'ancien classement, puis tout le monde bouge. */
function useProgress() {
  const [t, setT] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now() + HOLD_MS;
    const loop = (now: number) => {
      const v = Math.min(1, Math.max(0, (now - start) / MOVE_MS));
      setT(v);
      if (v < 1) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
}

/** Classement qui se met à jour sous les yeux des joueurs. `space` : hauteur disponible en vh. */
export function AnimatedRanking({ room, space = 63 }: { room: RoomState; space?: number }) {
  const players = room.players ?? {};
  const { before, after, oldScores, moves } = rankMoves(room);
  const t = useProgress();
  const n = after.length;
  const row = Math.min(13, (space - Math.max(0, n - 1)) / Math.max(1, n));
  // Beaucoup de joueurs = lignes basses : le texte prend presque toute la hauteur.
  const k = n > 7 ? 1.35 : 1;
  const scoreAt = (id: string) => Math.round(oldScores[id] + (players[id].score - oldScores[id]) * t);
  const max = Math.max(1, ...after.map(scoreAt));
  const done = t >= 1;
  return (
    <div className="relative" style={{ height: vh(n * row + Math.max(0, n - 1)) }}>
      {after.map((id, i) => {
        const p = players[id];
        const pos = before.indexOf(id) + (i - before.indexOf(id)) * t;
        const move = moves?.[id] ?? 0;
        const gain = p.score - oldScores[id];
        const rank = done ? i : Math.round(pos);
        return (
          <div
            key={id}
            className={`absolute inset-x-0 flex items-center gap-[1.6vw] rounded-2xl px-[1.5vw] ${rank === 0 ? 'bg-[#6b5a2c] ring-2 ring-or' : 'bg-[#0d3336] ring-1 ring-white/10'}`}
            // Ceux qui montent passent devant ceux qui descendent.
            style={{ height: vh(row), top: 0, transform: `translateY(${vh(pos * (row + 1))})`, zIndex: before.indexOf(id) > i ? 2 : 1 }}
          >
            <div className="min-w-[2ch] text-center font-black text-or" style={{ fontSize: vh(row * 0.55 * k) }}>{MEDALS[rank] ?? rank + 1}</div>
            <Avatar player={p} size={vh(row * 0.78)} />
            <div className="w-[24%] portrait:w-auto! portrait:flex-1 truncate font-bold" style={{ color: nameColor(p.color), fontSize: vh(row * 0.5 * k) }}>{p.cheater && '🚨 '}{p.name}</div>
            <div className="w-[13%] portrait:hidden! whitespace-nowrap font-black" style={{ fontSize: vh(row * 0.34 * k) }}>
              {done && move !== 0 && (
                <span className={`animate-pop inline-block rounded-full px-[.8vw] leading-tight ${move > 0 ? 'bg-[#1c6b4f] text-white' : 'bg-white/10 text-creme/80'}`}>
                  {move > 0 ? `▲ +${move}` : `▼ −${-move}`} place{Math.abs(move) > 1 ? 's' : ''}
                </span>
              )}
            </div>
            <div className="flex-1 overflow-hidden rounded-xl bg-white/5 portrait:hidden!" style={{ height: vh(row * 0.35) }}>
              <div className="h-full rounded-xl" style={{ width: `${Math.max(0, (scoreAt(id) / max) * 100)}%`, background: p.color }} />
            </div>
            <div className="min-w-[4ch] whitespace-nowrap text-right font-black tabular-nums" style={{ fontSize: vh(row * 0.6 * k) }}>{scoreAt(id)}</div>
            <div className={`w-[9%] whitespace-nowrap text-right font-bold ${gain < 0 ? 'text-canneberge' : 'text-or'}`} style={{ fontSize: vh(row * 0.36 * k) }}>
              {gain ? `${gain > 0 ? '+' : ''}${gain}` : ''}
            </div>
          </div>
        );
      })}
    </div>
  );
}
