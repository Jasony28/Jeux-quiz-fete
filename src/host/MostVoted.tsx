import { Avatar, nameColor } from '../components/ui';
import type { RoomState } from '../types';
import { crownTitle } from '../utils/crown';

/** La ou les têtes les plus votées, en géant, couronne comprise. */
export function MostVoted({ room, ids }: { room: RoomState; ids: string[] }) {
  const players = room.players ?? {};
  const size = ids.length === 1 ? '33vh' : ids.length === 2 ? '20vh' : '15vh';
  return (
    <div className="flex w-[34%] shrink-0 flex-col items-center justify-center gap-[1.5vh] text-center">
      <div className="flex flex-wrap items-end justify-center gap-x-[1.5vw] gap-y-[1vh]">
        {ids.map((id, i) => (
          <div key={id} className="animate-pop flex flex-col items-center" style={{ animationDelay: `${500 + i * 200}ms` }}>
            <div className="z-10 -mb-[1.8vh] leading-none" style={{ fontSize: ids.length === 1 ? '9vh' : '6vh' }}>👑</div>
            <Avatar player={players[id]} size={size} />
            <div className={`max-w-full font-extrabold leading-tight ${ids.length === 1 ? 'text-6xl' : 'text-3xl'}`} style={{ color: nameColor(players[id].color) }}>{players[id].name}</div>
          </div>
        ))}
      </div>
      <div className="font-display text-4xl leading-tight text-balance text-or">{crownTitle(room.reveal?.questionId ?? '', room.reveal?.voteCounts ?? {})}</div>
    </div>
  );
}
