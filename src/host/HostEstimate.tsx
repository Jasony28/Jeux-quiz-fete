import type { RoomState } from '../types';
import { formatEstimate, formatGap } from '../utils/estimation';
import { Avatar, formatPts, nameColor } from '../components/ui';

/** L'Estimation : la bonne réponse, son anecdote, puis tout le monde du plus proche au plus loin. */
export function EstimateReveal({ room }: { room: RoomState }) {
  const reveal = room.reveal!;
  const q = room.currentQuestion!;
  const players = room.players ?? {};
  const rows = Object.entries(reveal.results)
    .filter(([id]) => players[id])
    .sort((a, b) => (a[1].gap ?? Infinity) - (b[1].gap ?? Infinity));
  const many = rows.length > 6;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 mini:gap-2">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="ruban animate-pop inline-block text-7xl font-black mini:text-4xl">{reveal.answer}</div>
        {reveal.note && <div className="max-w-5xl text-2xl text-balance opacity-90 mini:text-lg">💡 {reveal.note}</div>}
      </div>
      <div className={`grid min-h-0 flex-1 auto-rows-min content-center gap-2 overflow-auto p-1 portrait:grid-cols-1! ${many ? 'grid-cols-2' : 'mx-auto w-full max-w-5xl grid-cols-1'}`}>
        {rows.map(([id, r], i) => (
          <div
            key={id}
            className={`animate-pop flex min-w-0 items-center gap-4 rounded-2xl px-4 py-2 mini:gap-2 mini:px-2 mini:py-1 ${r.correct ? 'bg-[#1c6b4f] ring-2 ring-houx' : 'bg-sapin/75 ring-1 ring-white/10'}`}
            style={{ animationDelay: `${i * 90}ms` }}
          >
            <Avatar player={players[id]} size={many ? 44 : 54} />
            <span className="w-[24%] shrink-0 truncate text-2xl font-extrabold" style={{ color: nameColor(players[id].color) }}>{players[id].name}</span>
            <span className="min-w-0 flex-1 truncate text-3xl font-black tabular-nums">
              {r.asleep ? <span className="text-xl font-normal">😴 Pas de réponse</span> : formatEstimate(Number(r.answerValue), q)}
              {r.gap !== undefined && <span className="ml-3 text-lg font-semibold opacity-80">{r.exact ? '🎯 ' : ''}{formatGap(r.gap, q)}</span>}
            </span>
            <span className={`shrink-0 text-3xl font-black tabular-nums ${r.points > 0 ? 'text-or' : 'opacity-50'}`}>{formatPts(r.points)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
