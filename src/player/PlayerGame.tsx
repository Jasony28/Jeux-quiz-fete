import { useEffect, useState } from 'react';
import { BASE_POINTS, MUSIC_TYPES } from '../config/gameConfig';
import { backend } from '../lib/backend';
import { serverNow, useServerNow } from '../lib/hooks';
import { eligibleActiveIds, roomPath, sortedPlayers } from '../lib/room';
import type { Difficulty, Player, RoomState, Submission } from '../types';
import { Avatar, PauseOverlay, formatPts } from '../components/ui';

const DIFFS: { id: Difficulty; label: string; desc: string; emoji: string }[] = [
  { id: 'cash', label: 'Cash', desc: 'Sans aide, réponse libre', emoji: '💰' },
  { id: 'carre', label: 'Carré', desc: '4 propositions', emoji: '🟦' },
  { id: 'duo', label: 'Duo', desc: '2 propositions', emoji: '✌️' },
];

function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-6 text-center">{children}</div>;
}

function MiniTimer({ room }: { room: RoomState }) {
  const now = useServerNow(250);
  const left = room.meta.paused ? room.meta.remainingMsOnPause ?? 0 : Math.max(0, (room.meta.phaseEndsAt ?? now) - now);
  const secs = Math.ceil(left / 1000);
  return (
    <div className={`font-mono text-2xl font-black tabular-nums ${secs <= 5 ? 'text-canneberge' : secs <= 10 ? 'text-orange-400' : 'text-or'}`}>
      ⏱ {secs}s
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Saisie d'une réponse : Cash / Carré / Duo                           */
/* ------------------------------------------------------------------ */

function QuizAnswer({ room, submit }: { room: RoomState; submit: (s: Omit<Submission, 'submittedAt'>) => void }) {
  const q = room.currentQuestion!;
  const key = `gsn_diff_${room.meta.questionStartedAt}`;
  // La difficulté choisie est verrouillée (même après rafraîchissement).
  const [difficulty, setDifficultyState] = useState<Difficulty | null>(() => sessionStorage.getItem(key) as Difficulty | null);
  const [text, setText] = useState('');
  const [sent, setSent] = useState(false);
  const choose = (d: Difficulty) => {
    sessionStorage.setItem(key, d);
    setDifficultyState(d);
  };
  const send = (answerValue: string) => {
    if (sent || !difficulty || !answerValue.trim()) return;
    setSent(true);
    submit({ difficulty, answerValue: answerValue.trim() });
  };

  if (!difficulty) {
    return (
      <div className="flex flex-col gap-3">
        <div className="text-center text-sm opacity-80">Choisis ta difficulté (en secret !)</div>
        {DIFFS.map((d) => (
          <button key={d.id} className="btn-ghost flex min-h-[72px] items-center gap-4 px-5 text-left" onClick={() => choose(d.id)}>
            <span className="text-4xl">{d.emoji}</span>
            <span className="flex-1">
              <span className="block text-2xl">{d.label}</span>
              <span className="block text-sm font-normal opacity-70">{d.desc}</span>
            </span>
            <span className="text-xl text-or">{BASE_POINTS[d.id]}</span>
          </button>
        ))}
      </div>
    );
  }

  if (difficulty === 'cash') {
    return (
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <div className="text-center text-sm opacity-80">💰 Cash — tape ta réponse</div>
        <input
          autoFocus
          className="w-full rounded-2xl bg-creme px-4 py-4 text-2xl font-bold text-sapin outline-none ring-or focus:ring-4"
          inputMode={q.numeric ? 'numeric' : 'text'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={60}
          autoComplete="off"
          autoCorrect="off"
          placeholder="Ta réponse…"
        />
        <button type="submit" className="btn-or min-h-[60px] text-2xl" disabled={sent || !text.trim()}>Valider</button>
      </form>
    );
  }

  const options = (difficulty === 'carre' ? q.carreOptions : q.duoOptions) ?? [];
  return (
    <div className="flex flex-col gap-3">
      <div className="text-center text-sm opacity-80">{difficulty === 'carre' ? '🟦 Carré' : '✌️ Duo'} — touche ta réponse</div>
      {options.map((o) => (
        <button key={o} className="btn-ghost min-h-[64px] px-4 text-xl" disabled={sent} onClick={() => send(o)}>{o}</button>
      ))}
    </div>
  );
}

function VoteAnswer({ room, playerId, submit }: { room: RoomState; playerId: string; submit: (s: Omit<Submission, 'submittedAt'>) => void }) {
  const [sent, setSent] = useState(false);
  const ids = eligibleActiveIds(room).filter((id) => room.settings.allowSelfVote || id !== playerId);
  const players = room.players ?? {};
  const all = sortedPlayers(room).filter(([id]) => ids.includes(id));
  return (
    <div className={`grid gap-2 ${all.length > 6 ? 'grid-cols-2' : 'grid-cols-1'}`}>
      {all.map(([id]) => {
        const p = players[id];
        return (
          <button
            key={id}
            disabled={sent}
            onClick={() => { setSent(true); submit({ targetId: id }); }}
            className="btn-ghost flex min-h-[60px] items-center gap-3 px-3 text-left text-lg"
            style={{ borderLeft: `6px solid ${p.color}` }}
          >
            <Avatar player={p} size={40} />
            <span className="truncate">{p.name}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Écran de jeu mobile                                                 */
/* ------------------------------------------------------------------ */

export function PlayerGame({ code, room, playerId, me, onEdit }: {
  code: string; room: RoomState; playerId: string; me: Player; onEdit: () => void;
}) {
  const { phase } = room.meta;
  const q = room.currentQuestion;
  const mySub = room.currentSubmissions?.[playerId];
  const myResult = room.reveal?.results?.[playerId];
  const ranking = sortedPlayers(room).sort((a, b) => b[1].score - a[1].score);
  const myRank = ranking.findIndex(([id]) => id === playerId) + 1;

  const submit = (s: Omit<Submission, 'submittedAt'>) => {
    navigator.vibrate?.(30);
    backend.set(`${roomPath(code)}/currentSubmissions/${playerId}`, JSON.parse(JSON.stringify({ ...s, submittedAt: serverNow() })));
  };

  // Nettoie les anciennes difficultés mémorisées.
  useEffect(() => {
    for (const k of Object.keys(sessionStorage)) if (k.startsWith('gsn_diff_') && k !== `gsn_diff_${room.meta.questionStartedAt}`) sessionStorage.removeItem(k);
  }, [room.meta.questionStartedAt]);

  let body: React.ReactNode;
  if (!me.active) {
    body = <Center><div className="text-6xl">💤</div><div className="text-2xl font-bold">Le maître du jeu t’a mis en pause</div><div className="opacity-70">Tu reviendras dans la partie dès qu’il te réactivera.</div></Center>;
  } else if (phase === 'LOBBY' || phase === 'MODE_MENU') {
    body = (
      <Center>
        <Avatar player={me} size={120} />
        <div className="text-3xl font-bold" style={{ color: me.color }}>{me.name}</div>
        <div className="text-xl">Tu es inscrit ! 🎉</div>
        <div className="opacity-70">{phase === 'LOBBY' ? 'Regarde la TV, la partie va bientôt commencer…' : 'L’hôte choisit le prochain jeu…'}</div>
        {phase === 'LOBBY' && <button className="btn-ghost mt-4 px-5 py-3" onClick={onEdit}>✏️ Modifier mon profil</button>}
      </Center>
    );
  } else if (phase === 'INTRO_ROUND') {
    body = <Center><div className="font-display text-4xl font-bold text-or">{room.meta.introTitle}</div><div className="text-lg opacity-80">{room.meta.introSubtitle}</div><div className="mt-4 opacity-70">Regarde la TV 📺</div></Center>;
  } else if (phase === 'QUESTION' && q) {
    const mt = MUSIC_TYPES.find((t) => t.id === q.musicType);
    if (!q.eligible[playerId]) {
      body = <Center><div className="text-5xl">⏳</div><div className="text-xl font-bold">Bienvenue ! Tu rejoins la partie à la prochaine question.</div></Center>;
    } else if (mySub) {
      body = (
        <Center>
          <div className="text-6xl">📨</div>
          <div className="text-2xl font-bold">Réponse envoyée !</div>
          {mySub.answerValue && <div className="rounded-2xl bg-white/10 px-5 py-3 text-xl">{mySub.answerValue}</div>}
          {mySub.targetId && room.players?.[mySub.targetId] && <div className="text-xl">Tu as voté pour <b>{room.players[mySub.targetId].name}</b></div>}
          <div className="opacity-70">On attend les autres…</div>
        </Center>
      );
    } else {
      body = (
        <div className="flex flex-col gap-4 p-4">
          <div className="flex items-center justify-between text-sm opacity-80">
            <span>Q{room.meta.questionIndex + 1}/{room.meta.totalQuestions}{mt ? ` · ${mt.emoji} ${mt.label}` : ''}{q.isFinale ? ' · 🔥 ×2' : ''}</span>
            <MiniTimer room={room} />
          </div>
          <div className="text-center font-display text-2xl font-bold leading-snug">{q.prompt}</div>
          {q.lyrics && (
            <div className="whitespace-pre-line rounded-2xl bg-creme px-4 py-3 text-center text-lg italic text-sapin">
              {q.lyrics.split(/_{3,}/).map((part, i, arr) => (
                <span key={i}>{part}{i < arr.length - 1 && <span className="mx-1 inline-block min-w-16 border-b-4 border-canneberge bg-or/40">&nbsp;</span>}</span>
              ))}
            </div>
          )}
          {q.hint && <div className="text-center text-or">💡 {q.hint}</div>}
          {q.kind === 'quiz'
            ? <QuizAnswer key={room.meta.questionStartedAt} room={room} submit={submit} />
            : <VoteAnswer key={room.meta.questionStartedAt} room={room} playerId={playerId} submit={submit} />}
        </div>
      );
    }
  } else if (phase === 'LOCKED_SUSPENSE') {
    body = <Center><div className="animate-drum text-7xl">🥁</div><div className="text-2xl font-bold text-or">Verdict en cours…</div></Center>;
  } else if (phase === 'REVEAL') {
    if (!myResult) body = <Center><div className="text-xl">Regarde la TV 📺</div></Center>;
    else if (myResult.asleep) body = <Center><div className="text-7xl">😴</div><div className="text-2xl font-bold">Endormi !</div><div className="opacity-70">Pas de réponse cette fois.</div></Center>;
    else if (q?.kind === 'vote_classic') {
      body = (
        <Center>
          <div className="text-7xl">{myResult.inMajority ? '🤝' : '🙃'}</div>
          <div className="text-2xl font-bold">{myResult.inMajority ? 'Tu as voté avec la majorité !' : 'Tu n’étais pas dans la majorité'}</div>
          <div className="text-4xl font-black text-or">{formatPts(myResult.points)}</div>
        </Center>
      );
    } else {
      body = (
        <Center>
          <div className="text-7xl">{myResult.correct ? '🎉' : myResult.chambrage ? '🙈' : '❌'}</div>
          <div className="text-2xl font-bold">
            {myResult.correct ? (myResult.tolerance ? 'Presque ! (tolérance)' : 'Bonne réponse !') : 'Raté !'}
          </div>
          {myResult.chambrage && <div className="text-lg">Sur une question de TA génération… 😏</div>}
          {!myResult.correct && room.reveal && <div className="opacity-80">La réponse était : <b>{room.reveal.answer}</b></div>}
          <div className="text-4xl font-black text-or">{formatPts(myResult.points)}</div>
          <div className="text-sm opacity-80">
            {myResult.base > 0 && <>Base {myResult.base}</>}
            {myResult.speedBonus > 0 && <> · ⚡ vitesse +{myResult.speedBonus} (#{(myResult.rank ?? 0) + 1})</>}
            {myResult.contreGen > 0 && <> · 🔀 contre-génération +{myResult.contreGen}</>}
          </div>
        </Center>
      );
    }
  } else if (phase === 'LEADERBOARD' || phase === 'FINAL_AWARDS') {
    const hidden = phase === 'LEADERBOARD' && room.settings.hideLeaderboardBeforeFinal;
    body = (
      <Center>
        <div className="text-7xl">{phase === 'FINAL_AWARDS' ? (myRank === 1 ? '🥇' : myRank === 2 ? '🥈' : myRank === 3 ? '🥉' : '🎄') : '🏆'}</div>
        {!hidden && <div className="text-3xl font-bold">{myRank}<sup>{myRank === 1 ? 'er' : 'e'}</sup> sur {ranking.length}</div>}
        <div className="text-2xl text-or">{hidden ? 'Suspense…' : `${me.score} pts`}</div>
      </Center>
    );
  } else {
    body = <Center><div className="text-xl">Regarde la TV 📺</div></Center>;
  }

  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col">
      <header className="flex items-center gap-3 bg-black/25 px-4 py-2">
        <Avatar player={me} size={36} />
        <div className="flex-1 truncate font-bold" style={{ color: me.color }}>{me.name}</div>
        <div className="font-mono text-sm opacity-60">{code}</div>
        <div className="font-bold tabular-nums text-or">{room.settings.hideLeaderboardBeforeFinal && phase !== 'FINAL_AWARDS' ? '•••' : `${me.score} pts`}</div>
      </header>
      <main className="flex-1">{body}</main>
      {room.meta.paused && <PauseOverlay />}
    </div>
  );
}
