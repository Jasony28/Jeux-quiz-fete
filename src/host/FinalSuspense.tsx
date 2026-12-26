import { Bow } from '../components/Decor';
import { TeamStrip } from '../components/Teams';
import { Character } from '../components/Character';
import { Confetti, nameColor } from '../components/ui';
import { sortedPlayers } from '../lib/room';
import type { Player, RoomState } from '../types';
import { type FinalStep, winnerShown } from '../utils/finale';
import { teamRanking } from '../utils/teams';

const PAPERS = ['#1b7a56', '#b8283a', '#23698f'];
const MEDALS = ['🥇', '🥈', '🥉'];

/** Marche du podium : un cadeau (couvercle, ruban, nœud). */
export function GiftStep({ i, className = '', style, small = false, children }: { i: number; small?: boolean; className?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  return (
    <div className={`relative w-full rounded-b-xl shadow-2xl ${className}`} style={{ ...style, background: `linear-gradient(90deg, transparent 42%, #ffcf5c 42% 58%, transparent 58%), linear-gradient(#ffffff22, #00000033), ${PAPERS[i]}` }}>
      <div className="absolute -inset-x-3 top-0 h-7 rounded-lg shadow-lg [@media(max-height:820px)]:h-4" style={{ background: `linear-gradient(90deg, transparent 42.5%, #ffe08a 42.5% 57.5%, transparent 57.5%), linear-gradient(#ffffff55, #ffffff18), ${PAPERS[i]}` }} />
      <Bow className="absolute -top-8 left-1/2 w-24 -translate-x-1/2 [@media(max-height:820px)]:-top-5 [@media(max-height:820px)]:w-16" />
      <div className={`grid h-full place-items-center drop-shadow-lg [@media(max-height:820px)]:pt-3 [@media(max-height:820px)]:text-4xl ${small ? 'pt-5 text-4xl' : 'pt-6 text-7xl'}`}>{children}</div>
    </div>
  );
}

/** Médaille d'un joueur, en tenant compte des ex æquo. */
export const medalOf = (p: Player, all: [string, Player][]) => MEDALS[all.filter(([, o]) => o.score > p.score).length] ?? '👏';

const TITLES: Record<Exclude<FinalStep, 'team' | 'done'>, string> = {
  intro: 'Et maintenant… le podium !',
  third: 'Troisième place…',
  second: 'Deuxième place…',
  drum: 'Et la première place revient à…',
  first: 'Bravo !',
};

/** Le podium se dévoile : 3e, 2e, roulement de tambour, 1er, puis la meilleure équipe. */
export function FinalSuspense({ room, step }: { room: RoomState; step: Exclude<FinalStep, 'done'> }) {
  const players = room.players ?? {};
  const top = sortedPlayers(room).sort((a, b) => b[1].score - a[1].score);
  if (step === 'team') {
    const teams = teamRanking(players);
    const best = teams[0];
    if (!best) return null;
    return (
      <div className="flex h-full flex-col items-center justify-center gap-[calc(3*var(--vh))] p-8 text-center">
        <Confetti />
        <div className="text-4xl font-bold">La meilleure équipe de la soirée</div>
        <h1 className="animate-pop font-display text-[min(calc(13*var(--vh)),14vw)] leading-none text-or">{best.name}</h1>
        <div className="flex justify-center gap-10">
          {best.members.map((id) => (
            <div key={id} className="flex flex-col items-center gap-2">
              <Character player={players[id]} height="calc(30*var(--vh))" pose="danse" />
              <div className="text-3xl font-extrabold" style={{ color: nameColor(players[id].color) }}>{players[id].name}</div>
            </div>
          ))}
        </div>
        <div className="text-4xl font-black">{best.average} points par joueur en moyenne</div>
        <div className="w-full max-w-6xl"><TeamStrip teams={teams} players={players} /></div>
      </div>
    );
  }
  const shown = [step === 'second' || step === 'drum' || step === 'first', step === 'first', step !== 'intro'];
  const podium = [top[1], top[0], top[2]];
  const heights = ['calc(16*var(--vh))', 'calc(21*var(--vh))', 'calc(12*var(--vh))'];
  return (
    <div className="flex h-full flex-col p-8 pb-0">
      {winnerShown(step) && <Confetti />}
      <h1 key={step} className={`text-center font-display text-[min(calc(9*var(--vh)),9vw)] leading-none text-or ${step === 'drum' ? 'animate-pulse' : 'animate-pop'}`}>{TITLES[step]}</h1>
      <div className="relative flex flex-1 items-end justify-center gap-10">
        {/* Les autres applaudissent en bas, une fois le gagnant connu (avant, leur présence trahirait le podium). */}
        {step === 'first' && [0, 1].map((side) => (
          <div key={side} className={`absolute bottom-0 flex portrait:hidden! ${side ? '-right-4' : '-left-4'}`}>
            {top.slice(3).filter((_, i) => i % 2 === side).map(([id, p]) => (
              <span key={id} className="animate-pop -mx-[calc(1.6*var(--vh))]"><Character player={p} height="calc(21*var(--vh))" pose="bravo" /></span>
            ))}
          </div>
        ))}
        {podium.map((entry, i) => entry && (
          <div key={entry[0]} className="flex w-96 flex-col items-center">
            {shown[i] ? (
              <div className="animate-pop flex flex-col items-center gap-1">
                <div className={`max-w-96 truncate font-extrabold leading-tight ${i === 1 ? 'text-6xl' : 'text-4xl'}`} style={{ color: nameColor(entry[1].color) }}>{i === 1 && '👑 '}{entry[1].name}</div>
                <div className="text-3xl font-black tabular-nums">{entry[1].score} pts</div>
                <Character player={entry[1]} height={i === 1 ? 'calc(38*var(--vh))' : 'calc(30*var(--vh))'} pose={i === 1 ? 'danse' : 'bravo'} className="relative z-10 -mb-[calc(2.5*var(--vh))]" />
              </div>
            ) : (
              <div className={`font-display text-[calc(14*var(--vh))] leading-none text-or ${step === 'drum' ? 'animate-drum' : 'opacity-60'}`}>?</div>
            )}
            <GiftStep i={i} className={shown[i] ? '' : 'mt-9 [@media(max-height:820px)]:mt-6'} style={{ height: heights[i] }}>{shown[i] ? MEDALS[[1, 0, 2][i]] : ''}</GiftStep>
          </div>
        ))}
      </div>
      <div className="py-3 text-center text-lg opacity-80 mini:hidden"><span className="kbd">Espace</span> pour voir tout de suite le résultat</div>
    </div>
  );
}
