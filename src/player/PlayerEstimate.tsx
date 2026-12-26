import { useState } from 'react';
import { Confetti, formatPts } from '../components/ui';
import { ESTIMATE_POINTS } from '../config/gameConfig';
import type { PlayerResult, RoomState, Submission } from '../types';
import { formatEstimate, formatGap, parseEstimate } from '../utils/estimation';
import { Center } from './PlayerGame';

export function PlayerEstimateAnswer({ room, submit }: { room: RoomState; submit: (s: Omit<Submission, 'submittedAt'>) => void }) {
  const q = room.currentQuestion!;
  const [text, setText] = useState('');
  const [sent, setSent] = useState(false);
  const value = parseEstimate(text);
  const send = () => {
    if (sent || value === null) return;
    setSent(true);
    submit({ answerValue: String(value) });
  };
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <div className="text-center text-sm opacity-80">🎯 Le plus proche gagne {ESTIMATE_POINTS[0]} points. Au pif, ça marche aussi !</div>
      <div className="flex items-center gap-3">
        <input
          autoFocus
          className="w-full min-w-0 flex-1 rounded-2xl bg-creme px-4 py-4 text-center text-4xl font-black text-sapin tabular-nums outline-none ring-or focus:ring-4"
          inputMode="numeric"
          aria-label={`Ton estimation${q.unit ? ` en ${q.unit}` : ''}`}
          // Les milliers sont espacés pendant la saisie : on voit tout de suite s'il manque un zéro.
          value={value === null ? '' : formatEstimate(value, { isYear: q.isYear })}
          onChange={(e) => setText(e.target.value)}
          autoComplete="off"
          placeholder="?"
        />
        {q.unit && <span className="max-w-[40%] text-xl font-bold">{q.unit}</span>}
      </div>
      <button type="submit" className="btn-or min-h-[60px] text-2xl" disabled={sent || value === null}>Valider</button>
    </form>
  );
}

export function PlayerEstimateResult({ room, result }: { room: RoomState; result: PlayerResult }) {
  const q = room.currentQuestion;
  const place = (result.rank ?? 0) + 1;
  return (
    <Center>
      {result.correct && <Confetti count={40} />}
      <div className="animate-pop text-8xl">{result.exact ? '🎯' : place === 1 ? '🥇' : result.correct ? '👏' : '🙃'}</div>
      <div className="text-2xl font-bold">{result.exact ? 'Pile dessus !' : place === 1 ? 'Le plus proche, c’est toi !' : `${place}e plus proche`}</div>
      <div className="text-lg">La réponse : <b>{room.reveal?.answer}</b></div>
      <div className="opacity-80">Tu as dit {formatEstimate(Number(result.answerValue), q)}{!result.exact && `, ${formatGap(result.gap ?? 0, q)}`}</div>
      {result.modifierDelta !== 0 && <div className="text-lg">🎡 Roue : <b>{formatPts(result.modifierDelta)}</b></div>}
      <div className="animate-pop text-5xl font-black text-or">{formatPts(result.points)}</div>
    </Center>
  );
}
