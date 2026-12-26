import { BLUFF_WRITE_EXTRA_SECONDS, BLUFF_WRITE_SECONDS } from '../config/gameConfig';
import { sortedPlayers } from '../lib/room';
import type { RoomState } from '../types';
import { bluffReady, liesDone } from '../utils/bluff';
import { Avatar, TimerBar, formatPts, nameColor } from '../components/ui';

const LETTERS = ['A', 'B', 'C'];

/** Écriture des mensonges : la TV montre seulement qui a fini. */
export function HostBluffWrite({ room, now }: { room: RoomState; now: number }) {
  const tasks = room.bluffTasks ?? {};
  const players = sortedPlayers(room).filter(([id, p]) => p.active && tasks[id]);
  const per = Math.max(1, ...Object.values(tasks).map((t) => t.length));
  return (
    <div className="flex h-full flex-col items-center gap-8 p-10 text-center mini:gap-3 mini:p-2">
      <div className="font-display text-8xl leading-none text-or mini:text-5xl">🤥 À vos mensonges !</div>
      <div className="max-w-5xl text-3xl leading-snug mini:text-xl">
        Sur votre téléphone : une question et <b className="text-or">sa vraie réponse</b>.
        <br />
        Inventez <b className="text-or">2 fausses réponses</b> crédibles. Plus vous piégez de monde, plus vous marquez !
      </div>
      <div className={`grid w-full max-w-6xl gap-3 ${players.length > 6 ? 'grid-cols-4' : 'grid-cols-3'}`}>
        {players.map(([id, p]) => {
          const done = bluffReady(room, id);
          return (
            <div key={id} className={`flex min-w-0 items-center gap-3 rounded-2xl px-4 py-3 ${done ? 'bg-or/25 ring-2 ring-or' : 'bg-sapin/75 ring-1 ring-white/10'}`}>
              <Avatar player={p} size={48} dim={!done} />
              <span className="truncate text-2xl font-extrabold" style={{ color: nameColor(p.color) }}>{p.name}</span>
              <span className="ml-auto text-2xl font-black tabular-nums">{done ? '✅' : per > 1 ? `${liesDone(room, id)}/${per}` : '✍️'}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-auto w-full">
        <TimerBar
          endsAt={room.meta.phaseEndsAt}
          totalMs={(BLUFF_WRITE_SECONDS + (per - 1) * BLUFF_WRITE_EXTRA_SECONDS) * 1000}
          now={now}
          paused={room.meta.paused}
          remaining={room.meta.remainingMsOnPause}
        />
      </div>
    </div>
  );
}

/** Question : les 3 propositions en grand. */
export function BluffOptions({ room }: { room: RoomState }) {
  const q = room.currentQuestion!;
  const author = q.authorId ? room.players?.[q.authorId] : null;
  return (
    <>
      {author && (
        <div className="flex items-center gap-3 text-2xl">
          <Avatar player={author} size={48} />
          <span>Deux mensonges signés <b style={{ color: nameColor(author.color) }}>{author.name}</b></span>
        </div>
      )}
      <div className="grid w-full max-w-7xl grid-cols-3 gap-5 mini:gap-2 portrait:grid-cols-1!">
        {(q.bluffOptions ?? []).map((o, i) => (
          <div key={o.id} className="animate-pop flex items-center gap-4 rounded-3xl bg-creme px-6 py-6 text-left text-sapin mini:px-3 mini:py-2" style={{ animationDelay: `${i * 250}ms` }}>
            <span className="font-display text-6xl leading-none text-canneberge mini:text-3xl">{LETTERS[i]}</span>
            <span className="min-w-0 text-4xl leading-tight font-extrabold wrap-anywhere mini:text-xl">{o.text}</span>
          </div>
        ))}
      </div>
    </>
  );
}

/** Révélation : la vérité, les mensonges, et qui est tombé dans quel piège. */
export function BluffReveal({ room }: { room: RoomState }) {
  const q = room.currentQuestion!;
  const reveal = room.reveal!;
  const players = room.players ?? {};
  const author = q.authorId ? players[q.authorId] : null;
  const authorRes = q.authorId ? reveal.results[q.authorId] : null;
  const asleep = Object.entries(reveal.results).filter(([id, r]) => r.asleep && players[id]);
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center gap-5 overflow-auto mini:gap-2">
      <div className="grid grid-cols-3 gap-5 p-1 mini:gap-2 portrait:grid-cols-1!">
        {(q.bluffOptions ?? []).map((o, i) => {
          const truth = o.id === reveal.truthId;
          const voters = Object.entries(reveal.results).filter(([id, r]) => r.answerValue === o.id && players[id]);
          return (
            <div
              key={o.id}
              className={`animate-pop flex flex-col gap-3 rounded-3xl px-5 py-5 mini:px-3 mini:py-2 ${truth ? 'bg-[#1c6b4f] ring-4 ring-houx' : 'bg-sapin/75 ring-1 ring-white/15'}`}
              style={{ animationDelay: `${i * 120}ms` }}
            >
              <div className={`text-2xl font-black mini:text-lg ${truth ? 'text-or' : 'opacity-85'}`}>
                {truth ? '✅ VRAI' : reveal.lieIds?.includes(o.id) ? '🤥 MENSONGE' : '🤖 FAUX (glissé par le jeu)'}
              </div>
              <div className="text-4xl leading-tight font-extrabold wrap-anywhere mini:text-xl">{o.text}</div>
              <div className="mt-auto flex flex-wrap gap-x-4 gap-y-2 border-t border-white/20 pt-3">
                {voters.length === 0 && <span className="text-xl opacity-75">Personne</span>}
                {voters.map(([id, r]) => (
                  <span key={id} className="flex min-w-0 items-center gap-2 text-2xl font-extrabold mini:text-base">
                    <Avatar player={players[id]} size={voters.length > 5 ? 34 : 44} />
                    <span className="truncate" style={{ color: nameColor(players[id].color) }}>{players[id].name}</span>
                    {r.points > 0 && <span className="text-or">{formatPts(r.points)}</span>}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {author && authorRes && (
        <div className="animate-pop mx-auto flex items-center gap-4 rounded-3xl bg-or px-6 py-3 text-3xl font-black text-sapin mini:text-lg">
          <Avatar player={author} size={60} />
          <span>{author.name} a piégé {authorRes.votesReceived || 'zéro'} joueur{authorRes.votesReceived > 1 ? 's' : ''}</span>
          <span>{authorRes.votesReceived ? `😈 ${formatPts(authorRes.points)}` : '😇'}</span>
        </div>
      )}
      {asleep.length > 0 && <div className="text-center text-lg opacity-75">😴 Endormis : {asleep.map(([id]) => players[id].name).join(', ')}</div>}
    </div>
  );
}
