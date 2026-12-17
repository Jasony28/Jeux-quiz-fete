import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Check, ChevronLeft, Clock, Drum, Hourglass, Lightbulb, Moon, Pencil, Send, Trophy, Tv, Vote, WifiOff, X,
} from 'lucide-react';
import {
  BASE_POINTS, COMMENT_MAX, FAMILLE_KINDS, FREE_TEXT_MAX, JOKERS, MUSIC_TYPES, REACTION_COOLDOWN_MS, REACTION_EMOJIS,
  VOTE_POINTS,
} from '../config/gameConfig';
import { backend } from '../lib/backend';
import { serverNow, useConnected, useServerNow } from '../lib/hooks';
import { eligibleActiveIds, freeVoters, roomPath, sortedPlayers } from '../lib/room';
import type { Difficulty, JokerId, Player, RoomState, Submission } from '../types';
import { Avatar, DIFFICULTY, MiniTimer, PauseOverlay, formatPts, formatScore, ordinal } from '../components/ui';
import { JOKER_ICON, KIND_ICON, MUSIC_STYLE } from '../components/icons';

/* ------------------------------------------------------------------ */
/* Squelette d'écran : zone centrale scrollable + action ancrée         */
/* ------------------------------------------------------------------ */

const FooterContext = createContext<ReactNode>(null);

/** Seule la zone centrale peut défiler ; l'action principale reste dans la zone du pouce. */
export function Screen({ children, action, center = false }: { children: ReactNode; action?: ReactNode; center?: boolean }) {
  const reactions = useContext(FooterContext);
  return (
    <>
      <div className="scroll-fade -mx-4 min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4">
        <div className={center ? 'flex min-h-full flex-col items-center justify-center gap-3 py-4 text-center' : 'flex flex-col gap-3.5 py-3'}>
          {children}
        </div>
      </div>
      {action ? <div className="shrink-0 pt-3">{action}</div> : reactions && <div className="shrink-0 pt-2">{reactions}</div>}
    </>
  );
}

function PrimaryButton({ children, disabled, onClick, type = 'button' }: { children: ReactNode; disabled?: boolean; onClick?: () => void; type?: 'button' | 'submit' }) {
  return (
    <button type={type} className="btn-or min-h-[56px] w-full text-xl" disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}

function BigIcon({ children, tone = 'or' }: { children: ReactNode; tone?: 'or' | 'succes' | 'canneberge' | 'muted' }) {
  const c = { or: 'bg-or/15 text-or ring-or/40', succes: 'bg-succes/15 text-succes ring-succes/40', canneberge: 'bg-canneberge/15 text-canneberge ring-canneberge/40', muted: 'bg-white/8 text-creme/70 ring-white/15' }[tone];
  return <div className={`animate-pop grid size-20 place-items-center rounded-full ring-2 ${c}`}>{children}</div>;
}

/* ------------------------------------------------------------------ */
/* En-tête de question (dans la zone scrollable)                       */
/* ------------------------------------------------------------------ */

function QuestionBlock({ room, compact = false }: { room: RoomState; compact?: boolean }) {
  const q = room.currentQuestion!;
  const music = q.musicType ? MUSIC_STYLE[q.musicType] : null;
  const KindIcon = q.kind !== 'quiz' ? KIND_ICON[q.kind] : null;
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
        <span className="chip bg-or/15 py-0.5 text-or tabular">Q {room.meta.questionIndex + 1}/{room.meta.totalQuestions}</span>
        {music && q.musicType && (
          <span className="chip py-0.5" style={{ background: `${music.color}26`, color: music.color }}>
            <music.Icon className="size-3.5" />{MUSIC_TYPES.find((t) => t.id === q.musicType)?.label}
          </span>
        )}
        {KindIcon && q.kind !== 'quiz' && <span className="chip bg-white/8 py-0.5 text-creme/80"><KindIcon className="size-3.5" />{FAMILLE_KINDS[q.kind].label}</span>}
        {q.isFinale && <span className="chip bg-canneberge py-0.5 text-creme">Finale ×2</span>}
      </div>
      <h1 className={`font-display leading-[1.2] font-bold text-pretty ${compact ? 'text-lg text-creme/90' : 'text-[22px]'}`}>{q.prompt}</h1>
      {q.lyrics && (
        <div className="rounded-2xl bg-encre px-4 py-3 text-center font-display text-[17px] leading-relaxed text-creme/90 italic ring-1 ring-or/30">
          <div className="whitespace-pre-line">
            {q.lyrics.split(/_{3,}/).map((part, i, arr) => (
              <span key={i}>{part}{i < arr.length - 1 && <span className="mx-1 inline-block min-w-16 rounded border-b-[3px] border-or bg-or/15">&nbsp;</span>}</span>
            ))}
          </div>
        </div>
      )}
      {q.hint && <div className="flex items-start gap-2 text-[15px] font-semibold text-or"><Lightbulb className="mt-0.5 size-4 shrink-0" />{q.hint}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Quiz : Cash / Carré / Duo                                           */
/* ------------------------------------------------------------------ */

type Submit = (s: Omit<Submission, 'submittedAt'>) => void;

function QuizAnswer({ room, submit }: { room: RoomState; submit: Submit }) {
  const q = room.currentQuestion!;
  const key = `gsn_diff_${room.meta.questionStartedAt}`;
  // La difficulté choisie est verrouillée (même après rafraîchissement).
  const [difficulty, setDifficultyState] = useState<Difficulty | null>(() => sessionStorage.getItem(key) as Difficulty | null);
  const [text, setText] = useState('');
  const [choice, setChoice] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const choose = (d: Difficulty) => {
    sessionStorage.setItem(key, d);
    setDifficultyState(d);
  };
  const send = (answerValue: string | null) => {
    if (sent || !difficulty || !answerValue?.trim()) return;
    setSent(true);
    submit({ difficulty, answerValue: answerValue.trim() });
  };

  if (!difficulty) {
    return (
      <Screen>
        <QuestionBlock room={room} />
        <div className="mt-1 text-center text-sm font-semibold text-creme/70">Choisis ta difficulté (en secret !)</div>
        <div className="flex flex-col gap-2.5">
          {(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => {
            const { label, color, Icon, desc } = DIFFICULTY[d];
            return (
              <button
                key={d}
                className="btn min-h-[68px] justify-start gap-3.5 bg-surface px-4 text-left ring-1 ring-surface-line"
                style={{ boxShadow: `inset 4px 0 0 ${color}` }}
                onClick={() => choose(d)}
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-xl" style={{ background: `${color}26`, color }}><Icon className="size-6" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xl" style={{ color }}>{label}</span>
                  <span className="block text-[13px] font-medium text-creme/65">{desc}</span>
                </span>
                <span className="font-display text-xl font-extrabold tabular" style={{ color }}>{BASE_POINTS[d]}</span>
              </button>
            );
          })}
        </div>
      </Screen>
    );
  }

  const { label, color, Icon } = DIFFICULTY[difficulty];
  const badge = (
    <div className="chip self-center py-1 text-sm" style={{ background: `${color}26`, color }}>
      <Icon className="size-4" />{label} · {BASE_POINTS[difficulty]} pts
    </div>
  );

  if (difficulty === 'cash') {
    return (
      <form className="contents" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <Screen action={<PrimaryButton type="submit" disabled={sent || !text.trim()}><Send className="size-5" />Valider</PrimaryButton>}>
          <QuestionBlock room={room} />
          {badge}
          <input
            autoFocus
            className="w-full rounded-2xl bg-creme px-4 py-3.5 text-[20px] font-bold text-encre outline-none ring-or placeholder:text-encre/40 focus:ring-4"
            inputMode={q.numeric ? 'numeric' : 'text'}
            enterKeyHint="send"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={60}
            autoComplete="off"
            autoCorrect="off"
            placeholder="Ta réponse…"
          />
        </Screen>
      </form>
    );
  }

  const options = (difficulty === 'carre' ? q.carreOptions : q.duoOptions) ?? [];
  return (
    <Screen action={<PrimaryButton disabled={sent || !choice} onClick={() => send(choice)}><Send className="size-5" />Valider</PrimaryButton>}>
      <QuestionBlock room={room} />
      {badge}
      <div className="flex flex-col gap-2.5">
        {options.map((o, i) => {
          const on = choice === o;
          return (
            <button
              key={o}
              disabled={sent}
              onClick={() => setChoice(o)}
              aria-pressed={on}
              className={`btn min-h-[56px] justify-start gap-3 px-3.5 py-2.5 text-left text-[17px] leading-snug ${on ? 'bg-or/15 text-creme ring-2 ring-or' : 'bg-surface ring-1 ring-surface-line'}`}
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-lg font-display text-base font-extrabold" style={{ background: on ? '#e6b85c' : `${color}26`, color: on ? '#14261f' : color }}>
                {String.fromCharCode(65 + i)}
              </span>
              <span className="min-w-0 flex-1 break-words">{o}</span>
              {on && <Check className="size-5 shrink-0 text-or" strokeWidth={3} />}
            </button>
          );
        })}
      </div>
    </Screen>
  );
}

/* ------------------------------------------------------------------ */
/* Noël en famille                                                     */
/* ------------------------------------------------------------------ */

/** Bouton joueur. En 2 colonnes (7–12 joueurs) : avatar au-dessus du prénom pour garder les 14 lettres visibles. */
function PlayerButton({ p, onClick, selected = false, compact = false }: { p: Player; onClick: () => void; selected?: boolean; compact?: boolean }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={selected}
      className={`btn relative min-w-0 ${compact ? 'min-h-[64px] flex-col gap-1 px-1.5 py-2 text-[15px] tracking-[-0.01em]' : 'min-h-[56px] justify-start gap-2.5 px-3 text-left text-[17px]'} ${selected ? 'bg-or/15 ring-2 ring-or' : 'bg-surface ring-1 ring-surface-line'}`}
      style={{ boxShadow: compact ? `inset 0 3px 0 ${p.color}` : `inset 4px 0 0 ${p.color}` }}
    >
      <Avatar player={p} size={compact ? 28 : 36} />
      <span className={`min-w-0 truncate ${compact ? 'w-full text-center' : 'flex-1'}`}>{p.name}</span>
      {selected && <Check className={`size-4 shrink-0 text-or ${compact ? 'absolute top-1.5 right-1.5' : ''}`} strokeWidth={3} />}
    </button>
  );
}

/** Jokers à usage unique (un seul par manche). */
function JokerPicker({ me, enabled, value, onChange }: { me: Player; enabled: boolean; value: JokerId | null; onChange: (j: JokerId | null) => void }) {
  if (!enabled) return null;
  const available = JOKERS.filter((j) => me.jokers?.[j.id]);
  if (!available.length) return <div className="text-center text-xs text-creme/55">Plus de jokers disponibles</div>;
  return (
    <div>
      <div className="mb-1.5 text-sm font-semibold text-creme/75">Jouer un joker ? <span className="font-normal text-creme/50">(usage unique)</span></div>
      <div className="grid grid-cols-3 gap-2">
        {available.map((j) => {
          const Icon = JOKER_ICON[j.id];
          const on = value === j.id;
          return (
            <button
              key={j.id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? null : j.id)}
              className={`btn min-h-[64px] min-w-0 flex-col gap-1 px-1 py-2 text-[12px] leading-tight ${on ? 'bg-joker text-creme ring-2 ring-creme' : 'bg-surface ring-1 ring-surface-line'}`}
            >
              <Icon className="size-5 shrink-0" />
              <span className="line-clamp-2 w-full text-center">{j.label}</span>
            </button>
          );
        })}
      </div>
      {value && <div className="mt-1.5 text-center text-xs text-creme/75">{JOKERS.find((j) => j.id === value)?.desc}</div>}
    </div>
  );
}

/** vote_classic, dossier, vote_double : choix → (pronostic) → justification + joker → Valider. */
function VoteAnswer({ room, me, playerId, submit, preset }: {
  room: RoomState; me: Player; playerId: string; submit: Submit; preset?: { target?: string; step?: number };
}) {
  const q = room.currentQuestion!;
  const isDouble = q.kind === 'vote_double';
  const [target, setTarget] = useState<string | null>(preset?.target ?? null);
  const [guess, setGuess] = useState<string | null>(null);
  const [step, setStep] = useState(preset?.step ?? 0); // 0 vote, 1 pronostic, 2 justification
  const [comment, setComment] = useState('');
  const [joker, setJoker] = useState<JokerId | null>(null);
  const [sent, setSent] = useState(false);
  const players = room.players ?? {};
  const eligible = eligibleActiveIds(room);
  const list = (allowSelf: boolean) => sortedPlayers(room).filter(([id]) => eligible.includes(id) && (allowSelf || id !== playerId));
  const two = eligible.length > 6;
  const grid = `grid gap-2 ${two ? 'grid-cols-2' : 'grid-cols-1'}`;

  if (step < 2) {
    const guessing = step === 1;
    const value = guessing ? guess : target;
    return (
      <Screen action={
        <div className="flex gap-2">
          {guessing && <button className="btn-ghost min-h-[56px] w-14 shrink-0" onClick={() => setStep(0)} aria-label="Retour"><ChevronLeft className="size-6" /></button>}
          <PrimaryButton disabled={!value} onClick={() => setStep(guessing || !isDouble ? 2 : 1)}>Continuer</PrimaryButton>
        </div>
      }>
        <QuestionBlock room={room} />
        <div className="text-center text-sm font-semibold text-creme/70">
          {isDouble ? (guessing ? `2/2 — Qui aura la majorité des votes ? (+${VOTE_POINTS.guess})` : '1/2 — Ton vote personnel') : 'Touche un joueur'}
        </div>
        <div className={grid}>
          {list(guessing || room.settings.allowSelfVote).map(([id, p]) => (
            <PlayerButton key={id} p={p} compact={two} selected={value === id} onClick={() => (guessing ? setGuess(id) : setTarget(id))} />
          ))}
        </div>
      </Screen>
    );
  }

  const t = target ? players[target] : null;
  const g = guess ? players[guess] : null;
  return (
    <Screen action={
      <PrimaryButton disabled={sent} onClick={() => {
        setSent(true);
        submit({ targetId: target, guessId: guess, comment: comment.trim() || null, jokerUsed: joker });
      }}>
        <Send className="size-5" />Valider
      </PrimaryButton>
    }>
      <QuestionBlock room={room} compact />
      <div className="surface flex flex-col gap-2 p-3">
        {t && (
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar player={t} size={36} />
            <div className="min-w-0 flex-1">
              <div className="text-xs text-creme/60">Ton vote</div>
              <div className="truncate font-bold" style={{ color: t.color }}>{t.name}</div>
            </div>
            <button className="btn-ghost h-11 shrink-0 px-3 text-sm" onClick={() => { setStep(0); setGuess(null); }}><Pencil className="size-4" />Modifier</button>
          </div>
        )}
        {g && (
          <div className="flex min-w-0 items-center gap-2.5 border-t border-surface-line pt-2">
            <Avatar player={g} size={30} />
            <div className="min-w-0 flex-1 truncate text-sm">Pronostic : <b style={{ color: g.color }}>{g.name}</b></div>
          </div>
        )}
      </div>
      <div>
        <label className="mb-1.5 block text-sm font-semibold text-creme/75" htmlFor="comment">Une justification ? <span className="font-normal text-creme/50">(facultatif)</span></label>
        <input
          id="comment"
          className="w-full rounded-2xl bg-creme px-4 py-3 text-[17px] text-encre outline-none ring-or placeholder:text-encre/40 focus:ring-4"
          maxLength={COMMENT_MAX}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Parce que…"
          enterKeyHint="done"
        />
        <div className="mt-1 text-right text-xs text-creme/50 tabular">{comment.length}/{COMMENT_MAX}</div>
      </div>
      <JokerPicker me={me} enabled={room.settings.jokersEnabled} value={joker} onChange={setJoker} />
    </Screen>
  );
}

/** free_text, étape 1 : écrire sa réponse. */
function FreeTextWrite({ room, me, submit }: { room: RoomState; me: Player; submit: Submit }) {
  const [text, setText] = useState('');
  const [joker, setJoker] = useState<JokerId | null>(null);
  const [sent, setSent] = useState(false);
  const send = () => {
    if (!text.trim() || sent) return;
    setSent(true);
    submit({ freeText: text.trim(), jokerUsed: joker });
  };
  return (
    <Screen action={<PrimaryButton disabled={sent || !text.trim()} onClick={send}><Send className="size-5" />Valider</PrimaryButton>}>
      <QuestionBlock room={room} />
      <div>
        <textarea
          autoFocus
          rows={3}
          className="w-full resize-none rounded-2xl bg-creme px-4 py-3 text-[18px] leading-snug font-bold text-encre outline-none ring-or placeholder:text-encre/40 focus:ring-4"
          maxLength={FREE_TEXT_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ta réponse la plus drôle…"
        />
        <div className="text-right text-xs text-creme/50 tabular">{text.length}/{FREE_TEXT_MAX}</div>
      </div>
      <JokerPicker me={me} enabled={room.settings.jokersEnabled} value={joker} onChange={setJoker} />
    </Screen>
  );
}

/** free_text, étape 2 : voter pour la meilleure réponse (auto-vote bloqué). */
function FreeTextVote({ room, playerId, code, readOnly }: { room: RoomState; playerId: string; code: string; readOnly?: boolean }) {
  const [choice, setChoice] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const authors = room.freeAuthors ?? {};
  const answers = (room.currentQuestion?.freeAnswers ?? []).filter((a) => authors[a.id] !== playerId);
  const vote = () => {
    if (sent || !choice) return;
    setSent(true);
    navigator.vibrate?.(30);
    if (!readOnly) backend.set(`${roomPath(code)}/currentVotes/${playerId}`, choice);
  };
  return (
    <Screen action={<PrimaryButton disabled={sent || !choice} onClick={vote}><Vote className="size-5" />Valider mon vote</PrimaryButton>}>
      <QuestionBlock room={room} compact />
      <div className="text-center text-sm font-semibold text-creme/70">Vote pour la meilleure réponse</div>
      <div className="flex flex-col gap-2">
        {answers.map((a) => {
          const on = choice === a.id;
          return (
            <button
              key={a.id}
              disabled={sent}
              onClick={() => setChoice(a.id)}
              aria-pressed={on}
              className={`btn min-h-[56px] justify-start gap-2 px-3.5 py-2.5 text-left text-[16px] leading-snug font-semibold ${on ? 'bg-or/15 ring-2 ring-or' : 'bg-surface ring-1 ring-surface-line'}`}
            >
              <span className="min-w-0 flex-1 break-words">« {a.text} »</span>
              {on && <Check className="size-5 shrink-0 text-or" strokeWidth={3} />}
            </button>
          );
        })}
      </div>
    </Screen>
  );
}

/** Réactions emoji en direct (1 envoi / 0,5 s). */
function ReactionBar({ code, playerId, readOnly }: { code: string; playerId: string; readOnly?: boolean }) {
  const last = useRef(0);
  const [flash, setFlash] = useState<string | null>(null);
  const send = (emoji: string) => {
    const now = serverNow();
    if (now - last.current < REACTION_COOLDOWN_MS) return;
    last.current = now;
    if (!readOnly) backend.set(`${roomPath(code)}/reactions/r_${now}_${playerId}`, { playerId, emoji, ts: now });
    navigator.vibrate?.(15);
    setFlash(emoji);
    setTimeout(() => setFlash(null), 300);
  };
  return (
    <div className="surface grid grid-cols-6 gap-1 p-1">
      {REACTION_EMOJIS.map((e) => (
        <button
          key={e}
          aria-label={`Réaction ${e}`}
          className={`grid h-[52px] min-w-0 place-items-center rounded-xl text-[28px] transition duration-150 active:scale-110 active:bg-white/10 ${flash === e ? 'scale-110 bg-or/20' : ''}`}
          onClick={() => send(e)}
        >
          {e}
        </button>
      ))}
    </div>
  );
}

function WaitingCount({ done, total, verb = 'répondu' }: { done: number; total: number; verb?: string }) {
  return (
    <div className="chip bg-surface text-sm text-creme/80 ring-1 ring-surface-line tabular">
      <Hourglass className="size-4 animate-pulse text-or" />En attente · <b className="text-or">{done}/{total}</b> ont {verb}
    </div>
  );
}

/** Vibration spontanée : seulement si l'utilisateur a déjà touché la page (sinon Chrome la bloque). */
function buzz(pattern: number | number[]) {
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  navigator.vibrate?.(pattern);
}

/** Bandeau « Reconnexion… » quand le téléphone perd le réseau (Wi-Fi / 4G / serveur). */
export const useOnline = useConnected;

export function ReconnectBanner() {
  return (
    <div className="animate-fade flex shrink-0 items-center justify-center gap-2 rounded-xl bg-canneberge/20 px-3 py-2 text-sm font-semibold text-[#ffb3b3] ring-1 ring-canneberge/50">
      <WifiOff className="size-4" />Reconnexion…
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Écran de jeu mobile                                                 */
/* ------------------------------------------------------------------ */

function HeaderTimer({ room }: { room: RoomState }) {
  const now = useServerNow(250);
  return <MiniTimer endsAt={room.meta.phaseEndsAt} now={now} paused={room.meta.paused} remaining={room.meta.remainingMsOnPause} />;
}

export function PlayerGame({ code, room, playerId, me, onEdit, readOnly = false, preset }: {
  code: string; room: RoomState; playerId: string; me: Player; onEdit: () => void;
  /** Aperçu stress-test : aucune écriture en base. */
  readOnly?: boolean;
  preset?: { target?: string; step?: number; offline?: boolean };
}) {
  const { phase } = room.meta;
  const q = room.currentQuestion;
  const online = useOnline() && !preset?.offline;
  const voteStep = q?.kind === 'free_text' && room.meta.step === 'vote';
  const mySub = room.currentSubmissions?.[playerId];
  const myVote = room.currentVotes?.[playerId];
  const myResult = room.reveal?.results?.[playerId];
  const ranking = sortedPlayers(room).sort((a, b) => b[1].score - a[1].score);
  const myRank = ranking.findIndex(([id]) => id === playerId) + 1;
  const hiddenScore = room.settings.hideLeaderboardBeforeFinal && phase !== 'FINAL_AWARDS';

  const submit: Submit = (s) => {
    navigator.vibrate?.(30);
    if (readOnly) return;
    backend.set(`${roomPath(code)}/currentSubmissions/${playerId}`, JSON.parse(JSON.stringify({ ...s, submittedAt: serverNow() })));
  };

  // Retour haptique (Android ; iOS l'ignore) : nouvelle question / nouvelle étape de vote.
  const eligibleNow = !!q?.eligible[playerId];
  useEffect(() => {
    if (phase === 'QUESTION' && eligibleNow && me.active) buzz(40);
  }, [phase, room.meta.questionStartedAt, room.meta.step, eligibleNow, me.active]);
  // … et résultat personnel à la révélation : double impulsion = gagné, longue = raté.
  const revealKey = phase === 'REVEAL' && myResult && !myResult.asleep ? room.meta.questionStartedAt : null;
  const won = !!myResult && (q?.kind === 'quiz' ? myResult.correct : q?.kind === 'free_text' ? myResult.votesReceived > 0 : myResult.inMajority);
  useEffect(() => {
    if (revealKey) buzz(won ? [30, 60, 30] : 160);
  }, [revealKey, won]);

  // Nettoie les anciennes difficultés mémorisées.
  useEffect(() => {
    for (const k of Object.keys(sessionStorage)) if (k.startsWith('gsn_diff_') && k !== `gsn_diff_${room.meta.questionStartedAt}`) sessionStorage.removeItem(k);
  }, [room.meta.questionStartedAt]);

  const ids = q ? (voteStep ? freeVoters(room) : eligibleActiveIds(room)) : [];
  const answered = ids.filter((id) => (voteStep ? room.currentVotes ?? {} : room.currentSubmissions ?? {})[id]).length;

  let body: ReactNode;
  if (!me.active) {
    body = (
      <Screen center>
        <BigIcon tone="muted"><Moon className="size-9" /></BigIcon>
        <div className="font-display text-2xl font-bold">Le maître du jeu t’a mis en pause</div>
        <div className="text-creme/65">Tu reviendras dans la partie dès qu’il te réactivera.</div>
      </Screen>
    );
  } else if (phase === 'LOBBY' || phase === 'MODE_MENU') {
    body = (
      <Screen center action={phase === 'LOBBY' ? <button className="btn-ghost min-h-[52px] w-full text-base" onClick={onEdit}><Pencil className="size-4" />Modifier mon profil</button> : undefined}>
        <Avatar player={me} size={112} className="animate-pop" />
        <div className="w-full truncate font-display text-3xl font-extrabold" style={{ color: me.color }}>{me.name}</div>
        <div className="chip bg-succes/15 text-base text-succes"><Check className="size-4" strokeWidth={3} />Tu es inscrit !</div>
        <div className="text-creme/70 text-balance">
          <Tv className="mr-1.5 inline size-4 align-[-2px]" />{phase === 'LOBBY' ? 'Regarde la TV, la partie va bientôt commencer…' : 'L’hôte choisit le prochain jeu…'}
        </div>
      </Screen>
    );
  } else if (phase === 'INTRO_ROUND') {
    body = (
      <Screen center>
        <div className="font-display text-[34px] leading-tight font-extrabold text-or text-balance">{room.meta.introTitle?.replace(/^[^\p{L}\d]+/u, '')}</div>
        <div className="text-lg text-creme/80">{room.meta.introSubtitle}</div>
        <div className="mt-2 flex items-center gap-2 text-creme/60"><Tv className="size-4" />Regarde la TV</div>
      </Screen>
    );
  } else if (phase === 'QUESTION' && q) {
    if (!q.eligible[playerId]) {
      body = <Screen center><BigIcon tone="muted"><Clock className="size-9" /></BigIcon><div className="text-xl font-bold">Bienvenue ! Tu rejoins la partie à la prochaine question.</div></Screen>;
    } else if (voteStep && myVote) {
      const a = q.freeAnswers?.find((x) => x.id === myVote);
      body = (
        <Screen center>
          <BigIcon tone="succes"><Vote className="size-9" /></BigIcon>
          <div className="font-display text-2xl font-bold">Vote enregistré !</div>
          {a && <div className="surface w-full px-4 py-3 text-[17px] font-semibold break-words">« {a.text} »</div>}
          <WaitingCount done={answered} total={ids.length} verb="voté" />
        </Screen>
      );
    } else if (voteStep && !(q.freeAnswers ?? []).some((a) => room.freeAuthors?.[a.id] !== playerId)) {
      body = <Screen center><BigIcon tone="muted"><Hourglass className="size-9" /></BigIcon><div className="text-xl">Les autres votent…</div></Screen>;
    } else if (!voteStep && mySub) {
      const joker = JOKERS.find((j) => j.id === mySub.jokerUsed);
      const JIcon = joker ? JOKER_ICON[joker.id] : null;
      const target = mySub.targetId ? room.players?.[mySub.targetId] : null;
      body = (
        <Screen center>
          <BigIcon tone="succes"><Send className="size-9" /></BigIcon>
          <div className="font-display text-2xl font-bold">Réponse envoyée !</div>
          {mySub.answerValue && <div className="surface w-full px-4 py-3 text-xl font-bold break-words">{mySub.answerValue}</div>}
          {mySub.freeText && <div className="surface w-full px-4 py-3 text-[17px] font-semibold break-words">« {mySub.freeText} »</div>}
          {target && (
            <div className="surface flex w-full min-w-0 items-center gap-2.5 px-3 py-2.5 text-left">
              <Avatar player={target} size={36} />
              <div className="min-w-0 flex-1">
                <div className="text-xs text-creme/60">Tu as voté pour</div>
                <div className="truncate font-bold" style={{ color: target.color }}>{target.name}</div>
              </div>
            </div>
          )}
          {mySub.comment && <div className="w-full rounded-2xl rounded-bl-sm bg-creme px-3 py-2 text-left text-[15px] font-semibold break-words text-encre">{mySub.comment}</div>}
          {joker && JIcon && <div className="chip bg-joker/30 text-sm ring-1 ring-joker/60"><JIcon className="size-4" />Joker joué : {joker.label}</div>}
          <WaitingCount done={answered} total={ids.length} />
        </Screen>
      );
    } else if (q.kind === 'quiz') {
      body = <QuizAnswer key={room.meta.questionStartedAt} room={room} submit={submit} />;
    } else if (q.kind === 'free_text') {
      body = voteStep
        ? <FreeTextVote key={`v${room.meta.questionStartedAt}`} room={room} playerId={playerId} code={code} readOnly={readOnly} />
        : <FreeTextWrite key={room.meta.questionStartedAt} room={room} me={me} submit={submit} />;
    } else {
      body = <VoteAnswer key={room.meta.questionStartedAt} room={room} me={me} playerId={playerId} submit={submit} preset={preset} />;
    }
  } else if (phase === 'LOCKED_SUSPENSE') {
    body = <Screen center><BigIcon><Drum className="animate-drum size-10" /></BigIcon><div className="font-display text-2xl font-bold text-or">Verdict en cours…</div></Screen>;
  } else if (phase === 'REVEAL') {
    if (!myResult) body = <Screen center><Tv className="size-10 text-or" /><div className="text-xl">Regarde la TV</div></Screen>;
    else if (myResult.asleep) body = <Screen center><BigIcon tone="muted"><Moon className="size-9" /></BigIcon><div className="font-display text-2xl font-bold">Endormi !</div><div className="text-creme/65">Pas de réponse cette fois.</div></Screen>;
    else if (q && q.kind !== 'quiz') {
      const joker = JOKERS.find((j) => j.id === myResult.jokerUsed);
      const JIcon = joker ? JOKER_ICON[joker.id] : null;
      const good = q.kind === 'free_text' ? myResult.votesReceived > 0 : myResult.inMajority;
      body = (
        <Screen center>
          <BigIcon tone={good ? 'succes' : 'muted'}>{good ? <Check className="size-10" strokeWidth={3} /> : <X className="size-10" strokeWidth={3} />}</BigIcon>
          <div className="font-display text-2xl font-bold text-balance">
            {q.kind === 'free_text'
              ? (myResult.votesReceived > 0 ? `Ta réponse a reçu ${myResult.votesReceived} vote${myResult.votesReceived > 1 ? 's' : ''} !` : 'Aucun vote… le public est dur !')
              : (myResult.inMajority ? 'Tu as voté avec la majorité !' : 'Tu n’étais pas dans la majorité')}
          </div>
          {q.kind === 'vote_double' && <div className="text-lg">{myResult.guessCorrect ? 'Pronostic exact !' : 'Pronostic raté'}</div>}
          {joker && JIcon && (
            <div className="chip bg-joker/30 text-sm ring-1 ring-joker/60">
              <JIcon className="size-4" />{joker.label} {myResult.jokerDelta !== 0 && <b className="tabular">{formatPts(myResult.jokerDelta)}</b>}
            </div>
          )}
          <div className={`font-display text-5xl font-extrabold tabular ${myResult.points < 0 ? 'text-canneberge' : 'text-or'}`}>{formatPts(myResult.points)}</div>
        </Screen>
      );
    } else {
      body = (
        <Screen center>
          <BigIcon tone={myResult.correct ? 'succes' : 'canneberge'}>{myResult.correct ? <Check className="size-10" strokeWidth={3} /> : <X className="size-10" strokeWidth={3} />}</BigIcon>
          <div className="font-display text-2xl font-bold">
            {myResult.correct ? (myResult.tolerance ? 'Presque ! (tolérance)' : 'Bonne réponse !') : 'Raté !'}
          </div>
          {myResult.chambrage && <div className="text-base text-creme/75">Sur une question de TA génération…</div>}
          {!myResult.correct && room.reveal && <div className="w-full text-creme/80 break-words">La réponse était : <b className="text-creme">{room.reveal.answer}</b></div>}
          <div className={`font-display text-5xl font-extrabold tabular ${myResult.points < 0 ? 'text-canneberge' : 'text-or'}`}>{formatPts(myResult.points)}</div>
          <div className="flex flex-wrap justify-center gap-1.5 text-sm">
            {myResult.base > 0 && <span className="chip bg-white/8 py-0.5">Base {myResult.base}</span>}
            {myResult.speedBonus > 0 && <span className="chip bg-or/15 py-0.5 text-or tabular">⚡ {ordinal((myResult.rank ?? 0) + 1)} · +{myResult.speedBonus}</span>}
            {myResult.contreGen > 0 && <span className="chip bg-glacier/20 py-0.5 text-[#9fd3ea]">Contre-génération +{myResult.contreGen}</span>}
          </div>
        </Screen>
      );
    }
  } else if (phase === 'LEADERBOARD' || phase === 'FINAL_AWARDS') {
    const hidden = phase === 'LEADERBOARD' && room.settings.hideLeaderboardBeforeFinal;
    body = (
      <Screen center>
        <BigIcon><Trophy className="size-10" /></BigIcon>
        {!hidden && <div className="font-display text-4xl font-extrabold tabular">{ordinal(myRank)} <span className="text-2xl text-creme/60">sur {ranking.length}</span></div>}
        <div className="font-display text-2xl font-bold text-or tabular">{hidden ? 'Suspense…' : formatScore(me.score)}</div>
      </Screen>
    );
  } else {
    body = <Screen center><Tv className="size-10 text-or" /><div className="text-xl">Regarde la TV</div></Screen>;
  }

  // Pas de réactions pendant la saisie d'une réponse (évite les faux clics à une main).
  const answering = phase === 'QUESTION' && !!q && !!q.eligible[playerId] && (voteStep ? !myVote : !mySub);
  const showReactions = me.active && phase !== 'LOBBY' && phase !== 'MODE_MENU' && !answering;
  const showTimer = phase === 'QUESTION' && !!q;

  return (
    <div className="mx-auto flex h-[100dvh] w-full max-w-md flex-col overflow-hidden px-4 pt-[max(12px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))]">
      <header className="surface flex shrink-0 items-center gap-2 px-2 py-2">
        <Avatar player={me} size={32} />
        <div className="min-w-0 flex-1 truncate text-[15px] font-bold" style={{ color: me.color }}>{me.name}</div>
        {showTimer && <HeaderTimer room={room} />}
        <div className="shrink-0 rounded-lg bg-or/12 px-1.5 py-1 text-[13px] font-extrabold text-or tabular">{hiddenScore ? '•••' : formatScore(me.score)}</div>
      </header>
      {!online && <div className="pt-2"><ReconnectBanner /></div>}
      <FooterContext.Provider value={showReactions ? <ReactionBar code={code} playerId={playerId} readOnly={readOnly} /> : null}>
        {body}
      </FooterContext.Provider>
      {room.meta.paused && <PauseOverlay />}
    </div>
  );
}
