import { useState } from 'react';
import { BLUFF_FOOLED_POINTS, BLUFF_TRUTH_POINTS, FREE_TEXT_MAX } from '../config/gameConfig';
import { backend } from '../lib/backend';
import { roomPath } from '../lib/room';
import type { PlayerResult, RoomState, Submission } from '../types';
import { lieError, tidyLie, writtenLies } from '../utils/bluff';
import { formatPts } from '../components/ui';
import { Center } from './PlayerGame';

/** Écriture : sa question, la vraie réponse, et deux mensonges à inventer. */
export function PlayerBluffWrite({ code, room, playerId, timer }: {
  code: string; room: RoomState; playerId: string; timer: React.ReactNode;
}) {
  const tasks = room.bluffTasks?.[playerId] ?? [];
  const n = tasks.findIndex((_, i) => writtenLies(room, playerId, i).length < 2);
  if (!tasks.length)
    return <Center><div className="text-6xl">🤥</div><div className="text-xl font-bold">Les autres préparent leurs mensonges… Tu pourras répondre à leurs questions !</div></Center>;
  if (n === -1)
    return (
      <Center>
        <div className="text-6xl">🤥</div>
        <div className="font-display text-4xl leading-tight">Mensonges enregistrés !</div>
        <div className="opacity-70">Garde ton sérieux… On attend les autres.</div>
      </Center>
    );
  return <WriteForm key={n} code={code} playerId={playerId} n={n} total={tasks.length} task={tasks[n]} timer={timer} />;
}

function WriteForm({ code, playerId, n, total, task, timer }: {
  code: string; playerId: string; n: number; total: number; task: { prompt: string; truth: string }; timer: React.ReactNode;
}) {
  const [lies, setLies] = useState(['', '']);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const send = () => {
    if (sent) return;
    const problem = lieError(task.truth, lies);
    setError(problem);
    if (problem) return;
    setSent(true);
    navigator.vibrate?.(30);
    void backend.set(`${roomPath(code)}/bluffLies/${playerId}/n${n}`, { a: tidyLie(lies[0]), b: tidyLie(lies[1]) });
  };
  return (
    <form className="flex flex-col gap-3 p-4" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <div className="flex items-center justify-between text-sm opacity-80">
        <span>🤥 Ta question{total > 1 ? ` ${n + 1}/${total}` : ''} · ne montre pas ton écran</span>
        {timer}
      </div>
      <div className="carte-noel px-4 py-4 text-center font-question text-2xl font-extrabold leading-snug text-balance" style={{ borderWidth: 6, borderRadius: 22 }}>{task.prompt}</div>
      <div className="rounded-2xl bg-[#1c6b4f] px-4 py-3 text-center ring-2 ring-houx">
        <div className="text-sm">🤫 La vraie réponse</div>
        <div className="text-2xl font-black">{task.truth}</div>
      </div>
      <div className="text-center text-lg font-semibold text-or">Invente 2 mensonges crédibles pour piéger les autres</div>
      {lies.map((lie, i) => (
        <input
          key={i}
          className="w-full rounded-2xl bg-creme px-4 py-3 text-xl font-bold text-sapin outline-none ring-or focus:ring-4"
          maxLength={FREE_TEXT_MAX}
          value={lie}
          autoComplete="off"
          aria-label={`Mensonge ${i + 1}`}
          placeholder={`Mensonge n° ${i + 1}…`}
          onChange={(e) => {
            setError(null);
            setLies(lies.map((l, j) => (j === i ? e.target.value : l)));
          }}
        />
      ))}
      {error && <div className="text-center font-bold text-canneberge" role="alert">{error}</div>}
      <button type="submit" className="btn-or min-h-[60px] text-2xl" disabled={sent || lies.some((l) => !l.trim())}>Valider mes mensonges</button>
    </form>
  );
}

/** Pendant sa propre question, l'auteur regarde les autres hésiter. */
export function PlayerBluffAuthor({ room, playerId }: { room: RoomState; playerId: string }) {
  const answers = Object.keys(room.currentSubmissions ?? {}).filter((id) => id !== playerId).length;
  return (
    <Center>
      <div className="text-7xl">🤥</div>
      <div className="font-display text-4xl leading-tight">C’est ta question !</div>
      <div className="text-lg">Garde ton sérieux : tu gagnes {BLUFF_FOOLED_POINTS} pts par joueur piégé.</div>
      <div className="opacity-70">{answers} réponse{answers > 1 ? 's' : ''} pour l’instant…</div>
    </Center>
  );
}

const PAPIERS = ['#b8283a', '#1b7a56', '#23698f'];

/** Trouver la vraie réponse parmi les 3. */
export function PlayerBluffAnswer({ room, submit }: { room: RoomState; submit: (s: Omit<Submission, 'submittedAt'>) => void }) {
  const q = room.currentQuestion!;
  const [sent, setSent] = useState(false);
  const author = q.authorId ? room.players?.[q.authorId]?.name : null;
  return (
    <div className="flex flex-col gap-3">
      <div className="text-center text-sm opacity-80">1 vérité, 2 mensonges{author ? ` de ${author}` : ''} : où est la vérité ? (+{BLUFF_TRUTH_POINTS * (q.boost ?? 1)})</div>
      {(q.bluffOptions ?? []).map((o, i) => (
        <button
          key={o.id}
          disabled={sent}
          className="cadeau min-h-[68px] px-4 py-3 text-xl"
          style={{ ['--papier' as string]: PAPIERS[i] }}
          onClick={() => {
            setSent(true);
            submit({ answerValue: o.id });
          }}
        >
          {o.text}
        </button>
      ))}
    </div>
  );
}

export function PlayerBluffResult({ room, playerId, result }: { room: RoomState; playerId: string; result: PlayerResult }) {
  const q = room.currentQuestion!;
  const mine = q.authorId === playerId;
  const author = q.authorId ? room.players?.[q.authorId]?.name : null;
  const n = result.votesReceived;
  const fooled = !mine && !result.correct && !!result.answerValue && !!room.reveal?.lieIds?.includes(result.answerValue);
  return (
    <Center>
      <div className="text-7xl">{mine ? (n ? '😈' : '😇') : result.correct ? '🎉' : '🤥'}</div>
      <div className="text-2xl font-bold">
        {mine ? (n ? `${n} joueur${n > 1 ? 's' : ''} piégé${n > 1 ? 's' : ''} !` : 'Personne n’est tombé dans le piège…')
          : result.correct ? 'Tu as trouvé la vérité !' : fooled && author ? `${author} t’a bien eu !` : 'Raté !'}
      </div>
      {!mine && !result.correct && <div className="text-lg">La vérité : <b>{room.reveal?.answer}</b></div>}
      {result.modifierDelta !== 0 && <div className="text-lg">🎡 Roue : <b>{formatPts(result.modifierDelta)}</b></div>}
      <div className="animate-pop text-5xl font-black text-or">{formatPts(result.points)}</div>
    </Center>
  );
}
