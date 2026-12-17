import {
  Check, ClipboardCopy, Crown, WifiOff, Drum, Gavel, Hourglass, Lightbulb, Medal, Moon, RotateCcw, Shuffle, Trophy, Vote, X, Zap,
} from 'lucide-react';
import { BASE_POINTS, FAMILLE_KINDS, GENERATIONS, JOKERS, MODES, MUSIC_TYPES, VOTE_POINTS } from '../config/gameConfig';
import { eligibleActiveIds, sortedPlayers } from '../lib/room';
import { getQuizQuestion } from '../data';
import type { Difficulty, Player, PlayerResult, RoomState } from '../types';
import { computeTrophies } from '../utils/trophies';
import { freeVoters } from './useHostEngine';
import {
  AutoFit, Avatar, Confetti, DIFFICULTY, DifficultyBadge, formatPts, formatScore, formatSeconds, ordinal,
} from '../components/ui';
import { JOKER_ICON, KIND_ICON, MODE_ICON, MUSIC_STYLE, TROPHY_ICON } from '../components/icons';
import { HostAudio } from './HostAudio';
import type { HostActions } from './useHostEngine';

const genLabel = (id?: string | null) => GENERATIONS.find((g) => g.id === id)?.label;

/* ------------------------------------------------------------------ */
/* Paroles façon karaoké chic                                          */
/* ------------------------------------------------------------------ */

export function Lyrics({ text, answer, className = '' }: { text: string; answer?: string; className?: string }) {
  const parts = text.split(/_{3,}/);
  return (
    <div className={`relative w-full overflow-hidden rounded-2xl bg-encre px-[2.2vw] py-[2vh] text-center font-display text-tv-xl leading-[1.4] font-medium text-creme/90 italic ${className}`}>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-or/70 to-transparent" />
      <div className="whitespace-pre-line">
        {parts.map((part, i) => (
          <span key={i}>
            {part}
            {i < parts.length - 1 && (
              <span
                className={`mx-1 inline-block min-w-[5ch] rounded-lg border-b-4 border-or px-3 not-italic font-bold transition-colors duration-300 ${answer ? 'animate-pop bg-or text-encre' : 'bg-or/15 text-transparent'}`}
              >
                {answer ?? '\u00a0'}
              </span>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bandeau joueurs : 1 rangée ≤ 6, 2 rangées de 6 jusqu'à 12            */
/* ------------------------------------------------------------------ */

export type StripStatus = 'thinking' | 'done' | 'idle';

export function stripStatus(room: RoomState): Record<string, StripStatus> {
  const out: Record<string, StripStatus> = {};
  const { phase, step } = room.meta;
  const q = room.currentQuestion;
  if (!q || (phase !== 'QUESTION' && phase !== 'LOCKED_SUSPENSE')) return out;
  const voteStep = q.kind === 'free_text' && step === 'vote';
  const ids = voteStep ? freeVoters(room) : eligibleActiveIds(room);
  const subs = voteStep ? room.currentVotes ?? {} : room.currentSubmissions ?? {};
  for (const id of ids) out[id] = subs[id] ? 'done' : phase === 'QUESTION' ? 'thinking' : 'idle';
  return out;
}

export function PlayerStrip({ room, status }: { room: RoomState; status: Record<string, StripStatus> }) {
  const players = sortedPlayers(room);
  const many = players.length > 6;
  const hidden = room.settings.hideLeaderboardBeforeFinal;
  return (
    <div className={many ? 'grid grid-cols-6 gap-2.5' : 'flex justify-center gap-3'}>
      {players.map(([id, p]) => {
        const st = status[id] ?? 'idle';
        return (
          <div
            key={id}
            className={`surface flex min-w-0 items-center gap-2 px-2.5 py-1.5 transition duration-300 ${many ? '' : 'max-w-[19rem] flex-1'} ${st === 'done' ? 'border-succes/70 bg-succes/12' : ''} ${p.active ? '' : 'opacity-40'}`}
          >
            <div className="relative">
              <Avatar player={p} size="clamp(28px, 4.2vh, 44px)" dim={st === 'thinking'} />
              {p.online === false && st !== 'done' && (
                <span className="absolute -right-1 -bottom-1 grid size-[1.3em] place-items-center rounded-full bg-canneberge text-creme ring-2 ring-surface" title="Téléphone déconnecté">
                  <WifiOff className="size-[0.8em]" strokeWidth={3} />
                </span>
              )}
              {st === 'done' && (
                <span className="animate-pop absolute -right-1 -bottom-1 grid size-[1.3em] place-items-center rounded-full bg-succes text-creme ring-2 ring-surface">
                  <Check className="size-[0.85em]" strokeWidth={3.5} />
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-tv-sm font-bold" style={{ color: p.color }}>{p.name}</div>
              <div className="flex items-center justify-between gap-1.5 text-tv-xs">
                <span className="truncate font-semibold text-creme/80 tabular">{hidden ? '•••' : formatScore(p.score)}</span>
                {st === 'thinking' && (
                  <span className="flex shrink-0 items-center gap-1 text-creme/55">
                    <Hourglass className="size-[1em] animate-pulse" />{!many && 'Réfléchit…'}
                  </span>
                )}
                {st === 'done' && <span className="shrink-0 font-bold text-succes">{many ? '✓' : '✓ Répondu'}</span>}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* INTRO_ROUND : bannière (épreuves Musique bien distinctes)            */
/* ------------------------------------------------------------------ */

export function HostIntro({ room }: { room: RoomState }) {
  const id = room.meta.playlist?.[room.meta.questionIndex];
  const mt = room.meta.activeMode === 'musique' && id ? getQuizQuestion(id)?.musicType : null;
  const music = mt ? MUSIC_STYLE[mt] : null;
  const musicLabel = mt ? MUSIC_TYPES.find((t) => t.id === mt)?.label : null;
  const mode = MODES.find((m) => m.id === room.meta.activeMode);
  const Icon = music?.Icon ?? (mode ? MODE_ICON[mode.id] : Trophy);
  const color = music?.color ?? '#e6b85c';
  const finale = room.meta.introTitle?.includes('finale');
  // Les titres stockés contiennent parfois un emoji en tête : on le retire (icônes lucide à la place).
  const title = (musicLabel ?? room.meta.introTitle ?? '').replace(/^[^\p{L}\d]+/u, '');
  return (
    <div className="grid min-h-0 flex-1 place-items-center">
      <div key={`${room.meta.questionIndex}-${title}`} className="animate-enter flex max-w-[80vw] flex-col items-center gap-[2.5vh] text-center">
        <div className="grid place-items-center rounded-full p-[3vh]" style={{ background: `${color}1f`, boxShadow: `inset 0 0 0 2px ${color}88, 0 0 80px -10px ${color}66` }}>
          <Icon className="size-[11vh]" style={{ color }} strokeWidth={1.75} />
        </div>
        {music && <div className="chip text-tv-base tracking-[0.2em] uppercase" style={{ background: `${color}22`, color }}>Épreuve · {music.short}</div>}
        <div className={`font-display text-tv-hero leading-none font-extrabold text-balance ${finale ? 'text-canneberge' : 'text-creme'}`}>{title}</div>
        {room.meta.introSubtitle && <div className="text-tv-xl font-semibold text-creme/75 tabular">{room.meta.introSubtitle}</div>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* QUESTION                                                            */
/* ------------------------------------------------------------------ */

function QuestionChips({ room }: { room: RoomState }) {
  const q = room.currentQuestion!;
  const music = q.musicType ? MUSIC_STYLE[q.musicType] : null;
  const KindIcon = q.kind !== 'quiz' ? KIND_ICON[q.kind] : null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 text-tv-xs">
      {KindIcon && q.kind !== 'quiz' && (
        <span className="chip bg-encre/8 text-encre/75"><KindIcon className="size-[1.1em]" />{FAMILLE_KINDS[q.kind].label}</span>
      )}
      {music && q.musicType && (
        <span className="chip" style={{ background: `${music.color}22`, color: music.color === '#e6b85c' ? '#9a6f12' : music.color }}>
          <music.Icon className="size-[1.1em]" />{MUSIC_TYPES.find((t) => t.id === q.musicType)?.label}
        </span>
      )}
      {q.category && <span className="chip bg-encre/8 text-encre/75">{q.category}</span>}
      {q.generation && <span className="chip bg-encre/8 text-encre/75">{genLabel(q.generation)}</span>}
      {q.isFinale && <span className="chip bg-canneberge text-creme">Finale · points ×2</span>}
    </div>
  );
}

const INSTRUCTIONS = {
  vote_classic: 'Votez sur vos téléphones',
  dossier: 'Dossier ouvert : désignez le coupable sur vos téléphones',
  vote_double: 'Votez… puis pronostiquez qui aura la majorité',
  free_text: 'Écrivez la réponse la plus drôle (60 caractères max)',
} as const;

function AnsweredCounter({ done, total, verb }: { done: number; total: number; verb: string }) {
  const all = total > 0 && done >= total;
  return (
    <div className={`chip text-tv-sm ${all ? 'bg-succes/20 text-succes' : 'bg-surface text-creme/80 ring-1 ring-surface-line'}`}>
      {all ? <Check className="size-[1.1em]" strokeWidth={3} /> : <Hourglass className="size-[1.1em] animate-pulse" />}
      <span className="tabular">{all ? `Tout le monde a ${verb} !` : <>En attente · <b className="text-or">{done}/{total}</b> ont {verb}</>}</span>
    </div>
  );
}

/** Grille des réponses libres : 2 colonnes (≤ 6) ou 3 colonnes (7–12), hauteurs harmonisées. */
function FreeAnswersGrid({ room, reveal = false }: { room: RoomState; reveal?: boolean }) {
  const answers = room.currentQuestion?.freeAnswers ?? [];
  const players = room.players ?? {};
  const authors = room.reveal?.freeAuthors ?? {};
  const freeVotes = room.reveal?.freeVotes ?? {};
  const results = room.reveal?.results ?? {};
  const sorted = reveal
    ? [...answers].sort((a, b) => (results[authors[b.id]]?.votesReceived ?? 0) - (results[authors[a.id]]?.votesReceived ?? 0))
    : answers;
  return (
    <div className={`grid w-full auto-rows-fr gap-[1.4vh] ${answers.length > 6 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {sorted.map((a, i) => {
        const author = players[authors[a.id]];
        const res = results[authors[a.id]];
        const voters = Object.entries(freeVotes).filter(([, aid]) => aid === a.id).map(([v]) => players[v]).filter(Boolean);
        const top = reveal && room.reveal?.majorityIds?.includes(authors[a.id]) && (res?.votesReceived ?? 0) > 0;
        return (
          <div
            key={a.id}
            className={`animate-enter flex min-w-0 flex-col justify-between gap-[0.8vh] rounded-2xl px-[1.1vw] py-[1.2vh] ${top ? 'card-creme ring-4 ring-or' : reveal ? 'surface' : 'card-creme'}`}
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <div className={`text-tv-base leading-snug font-bold text-pretty ${top || !reveal ? 'text-encre' : 'text-creme'}`}>
              <span className="text-or">«&nbsp;</span>{a.text}<span className="text-or">&nbsp;»</span>
            </div>
            {reveal && author && (
              <div className="flex min-w-0 items-center gap-2 text-tv-xs">
                <Avatar player={author} size="clamp(22px, 3.2vh, 34px)" />
                <span className="min-w-0 truncate font-bold" style={{ color: author.color }}>{author.name}</span>
                {top && <Crown className="size-[1.2em] shrink-0 text-or" />}
                <span className={`ml-auto flex shrink-0 items-center gap-1 font-extrabold tabular ${top ? 'text-encre' : ''}`}>
                  <Vote className="size-[1.1em]" />{res?.votesReceived ?? 0}
                </span>
                <span className={`shrink-0 font-bold tabular ${(res?.points ?? 0) < 0 ? 'text-canneberge' : top ? 'text-[#9a6f12]' : 'text-or'}`}>{res ? formatPts(res.points) : ''}</span>
              </div>
            )}
            {reveal && (res?.jokerUsed || (!room.settings.anonymousMode && voters.length > 0)) && (
              <div className="flex min-w-0 items-center gap-1">
                {!room.settings.anonymousMode && voters.slice(0, 8).map((v, j) => <Avatar key={j} player={v} size="clamp(18px, 2.4vh, 26px)" />)}
                {res?.jokerUsed && <span className="ml-auto"><JokerBadge result={res} /></span>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function HostQuestion({ room, muted, onPlayingChange }: { room: RoomState; muted: boolean; onPlayingChange: (p: boolean) => void }) {
  const q = room.currentQuestion!;
  const voteStep = q.kind === 'free_text' && room.meta.step === 'vote';
  const ids = voteStep ? freeVoters(room) : eligibleActiveIds(room);
  const subs = voteStep ? room.currentVotes ?? {} : room.currentSubmissions ?? {};
  const submitted = ids.filter((id) => subs[id]).length;

  if (voteStep) {
    return (
      <div key={`${q.id}-vote`} className="animate-enter flex min-h-0 flex-1 flex-col items-center gap-[1.6vh]">
        <div className="flex w-full shrink-0 items-center justify-between gap-6">
          <h1 className="min-w-0 font-display text-tv-lg leading-tight font-bold text-creme/90 text-balance">{q.prompt}</h1>
          <AnsweredCounter done={submitted} total={ids.length} verb="voté" />
        </div>
        <div className="chip shrink-0 bg-or/15 text-tv-sm text-or"><Vote className="size-[1.1em]" />Votez pour la meilleure réponse (pas la vôtre !)</div>
        <AutoFit className="w-full flex-1"><FreeAnswersGrid room={room} /></AutoFit>
      </div>
    );
  }

  return (
    <AutoFit className="flex-1">
      <div key={q.id} className="animate-enter mx-auto flex w-full max-w-[82rem] flex-col items-center gap-[2.2vh]">
        <div className="card-creme flex w-full flex-col items-center gap-[1.8vh] px-[3vw] py-[3.2vh] text-center">
          <QuestionChips room={room} />
          <h1 className="font-display text-tv-2xl leading-[1.14] font-bold text-balance text-encre">{q.prompt}</h1>
          {q.lyrics && <Lyrics text={q.lyrics} />}
          {q.hint && (
            <div className="flex items-center gap-2 text-tv-base font-semibold text-encre/70">
              <Lightbulb className="size-[1.2em] text-[#b8862b]" />{q.hint}
            </div>
          )}
          {q.audioUrl && <HostAudio question={q} active={!room.meta.paused} muted={muted} onPlayingChange={onPlayingChange} />}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {q.kind === 'quiz' ? (
            (Object.keys(DIFFICULTY) as Difficulty[]).map((d) => {
              const { label, color, Icon } = DIFFICULTY[d];
              return (
                <span key={d} className="chip text-tv-sm" style={{ background: `${color}22`, color, boxShadow: `inset 0 0 0 1px ${color}55` }}>
                  <Icon className="size-[1.1em]" />{label}<span className="text-creme/80 tabular">{BASE_POINTS[d]}</span>
                </span>
              );
            })
          ) : (
            <span className="text-tv-base font-semibold text-creme/80">{INSTRUCTIONS[q.kind]}</span>
          )}
          <AnsweredCounter done={submitted} total={ids.length} verb="répondu" />
        </div>
      </div>
    </AutoFit>
  );
}

export function HostSuspense() {
  return (
    <div className="grid min-h-0 flex-1 place-items-center">
      <div className="animate-enter flex flex-col items-center gap-[3vh] text-center">
        <div className="grid place-items-center rounded-full bg-or/10 p-[4vh] ring-2 ring-or/40">
          <Drum className="animate-drum size-[14vh] text-or" strokeWidth={1.6} />
        </div>
        <div className="font-display text-tv-3xl font-extrabold">Verdict en cours…</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* REVEAL                                                              */
/* ------------------------------------------------------------------ */

function SpeedBadge({ r, startedAt }: { r: PlayerResult; startedAt: number | null }) {
  if (r.rank == null) return null;
  const ms = startedAt && r.submittedAt ? Math.max(0, r.submittedAt - startedAt) : null; // horloges des téléphones ≠ TV de quelques ms
  const first = r.rank === 0;
  return (
    <span className={`chip shrink-0 py-0.5 tabular ${first ? 'bg-or text-encre' : 'bg-or/12 text-or'}`} style={{ animationDelay: `${300 + r.rank * 120}ms` }}>
      <Zap className="size-[1em]" fill="currentColor" />
      {ordinal(r.rank + 1)}{ms !== null && <> · {formatSeconds(ms)}</>} · {formatPts(r.speedBonus)}
    </span>
  );
}

function QuizRevealRow({ id, p, r, actions, startedAt, index, arbitrationColumn }: {
  id: string; p: Player; r: PlayerResult; actions: HostActions; startedAt: number | null; index: number; arbitrationColumn: boolean;
}) {
  const cash = r.difficulty === 'cash';
  const tone = r.asleep ? 'opacity-55' : r.correct ? 'border-succes/70 bg-succes/12' : '';
  return (
    <div className={`surface animate-enter flex min-w-0 items-center gap-[0.8vw] px-[0.9vw] py-[0.9vh] ${tone}`} style={{ animationDelay: `${index * 45}ms` }}>
      <Avatar player={p} size="clamp(28px, 4.6vh, 48px)" />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 truncate text-tv-sm font-bold" style={{ color: p.color }}>{p.name}</span>
          {r.difficulty ? <DifficultyBadge d={r.difficulty} className="text-tv-xs" /> : <span className="chip bg-white/8 py-0.5 text-tv-xs text-creme/60"><Moon className="size-[1em]" />Endormi</span>}
        </div>
        <div className="flex min-w-0 items-center gap-2 text-tv-xs">
          {!r.asleep && (
            <span className={`flex min-w-0 items-center gap-1 font-semibold ${r.correct ? 'text-succes' : 'text-creme/70'}`}>
              {r.correct ? <Check className="size-[1.1em] shrink-0" strokeWidth={3} /> : <X className="size-[1.1em] shrink-0 text-canneberge" strokeWidth={3} />}
              <span className="truncate">{r.answerValue ?? '—'}</span>
            </span>
          )}
          {r.overridden && <span className="chip shrink-0 bg-or/15 py-0 text-or"><Gavel className="size-[1em]" />arbitré</span>}
          {r.tolerance && <span className="shrink-0 text-or">± tolérance</span>}
          {r.chambrage && <span className="shrink-0 text-creme/60">· sa génération !</span>}
          <span className="ml-auto flex shrink-0 items-center gap-1.5">
            <SpeedBadge r={r} startedAt={startedAt} />
            {r.contreGen > 0 && <span className="chip bg-glacier/20 py-0.5 text-[#7cc3e0]"><Shuffle className="size-[1em]" />+{r.contreGen}</span>}
          </span>
        </div>
      </div>
      <div className={`w-[6.2em] shrink-0 text-right font-display text-tv-base font-extrabold tabular ${r.points > 0 ? 'text-or' : r.points < 0 ? 'text-canneberge' : 'text-creme/40'}`}>
        {formatPts(r.points)}
      </div>
      {!cash && arbitrationColumn && <div aria-hidden className="w-9 shrink-0" />}
      {cash && (
        <div className="flex min-w-9 shrink-0 items-center gap-1" title="Arbitrage Hôte (Cash)">
          {!r.exact ? (
            <button className="icon-btn size-9 text-succes ring-succes/40 hover:bg-succes/20" onClick={() => actions.setOverride(id, true)} title="Accepter quand même" aria-label="Accepter"><Check className="size-5" strokeWidth={3} /></button>
          ) : (
            <button className="icon-btn size-9 text-canneberge ring-canneberge/40 hover:bg-canneberge/20" onClick={() => actions.setOverride(id, false)} title="Refuser" aria-label="Refuser"><X className="size-5" strokeWidth={3} /></button>
          )}
          {r.overridden && (
            <button className="icon-btn size-9" onClick={() => actions.setOverride(id, null)} title="Annuler l'arbitrage" aria-label="Annuler"><RotateCcw className="size-4" /></button>
          )}
        </div>
      )}
    </div>
  );
}

export function HostReveal({ room, actions }: { room: RoomState; actions: HostActions }) {
  const reveal = room.reveal;
  const q = room.currentQuestion;
  if (!reveal || !q) return null;
  const players = room.players ?? {};
  const rows = Object.entries(reveal.results)
    .filter(([id]) => players[id])
    .sort((a, b) => b[1].points - a[1].points);
  const hasCash = rows.some(([, r]) => r.difficulty === 'cash');

  if (q.kind === 'quiz') {
    return (
      <div key={`${q.id}-reveal`} className="flex min-h-0 flex-1 flex-col items-center gap-[1.6vh]">
        <h2 className="w-full shrink-0 text-center font-display text-tv-lg leading-tight font-semibold text-balance text-creme/80">{q.prompt}</h2>
        <div className="shrink-0">
          {q.lyrics ? (
            <Lyrics text={q.lyrics} answer={reveal.answer} className="max-w-[70vw] text-tv-lg" />
          ) : (
            <div className="animate-pop flex items-center gap-3 rounded-2xl bg-or px-[2.4vw] py-[1.4vh] font-display text-tv-2xl leading-tight font-extrabold text-encre shadow-[0_10px_40px_-10px_rgba(230,184,92,.7)]">
              <Check className="size-[1em] shrink-0" strokeWidth={3.5} />
              <span className="text-balance">{reveal.answer}</span>
            </div>
          )}
        </div>
        {hasCash && (
          <div className="flex shrink-0 items-center gap-2 text-tv-xs text-creme/65">
            <Gavel className="size-[1.2em] text-or" />
            <span><b className="text-or">Arbitrage Cash</b> : <Check className="inline size-[1em] text-succes" strokeWidth={3} /> accepter une réponse approximative · <X className="inline size-[1em] text-canneberge" strokeWidth={3} /> refuser — les bonus sont recalculés.</span>
          </div>
        )}
        <AutoFit className="w-full flex-1" align="start">
          <div className={`grid w-full gap-[1vh] ${rows.length > 6 ? 'grid-cols-2 gap-x-[1.2vw]' : 'mx-auto max-w-[62rem] grid-cols-1'}`}>
            {rows.map(([id, r], i) => (
              <QuizRevealRow key={id} id={id} p={players[id]} r={r} actions={actions} startedAt={room.meta.questionStartedAt} index={i} arbitrationColumn={hasCash} />
            ))}
          </div>
        </AutoFit>
      </div>
    );
  }

  return (
    <div key={`${q.id}-reveal`} className="flex min-h-0 flex-1 flex-col gap-[1.6vh]">
      <h2 className="shrink-0 text-center font-display text-tv-lg leading-tight font-semibold text-balance text-creme/85">{q.prompt}</h2>
      {q.kind === 'free_text' ? (
        <AutoFit className="flex-1"><FreeAnswersGrid room={room} reveal /></AutoFit>
      ) : (
        <VoteReveal room={room} />
      )}
    </div>
  );
}

function VoteReveal({ room }: { room: RoomState }) {
  const reveal = room.reveal!;
  const players = room.players ?? {};
  const anon = room.settings.anonymousMode;
  const counts = reveal.voteCounts ?? {};
  const max = Math.max(1, ...Object.values(counts));
  const targets = Object.keys(counts)
    .filter((id) => players[id] && counts[id] > 0)
    .sort((a, b) => counts[b] - counts[a]);
  const zero = Object.keys(reveal.results).filter((id) => players[id] && !counts[id]);
  const votersFor = (tid: string) => Object.entries(reveal.results).filter(([, r]) => r.targetId === tid).map(([id]) => id);
  const comments = Object.entries(reveal.results)
    .filter(([id, r]) => r.comment && players[id])
    .sort((a, b) => (counts[b[1].targetId ?? ''] ?? 0) - (counts[a[1].targetId ?? ''] ?? 0));
  const isDouble = room.currentQuestion?.kind === 'vote_double';
  const guessers = Object.entries(reveal.results).filter(([id, r]) => r.guessCorrect && players[id]);
  const jokers = Object.entries(reveal.results).filter(([id, r]) => r.jokerUsed && players[id]);
  const asleep = Object.entries(reveal.results).filter(([id, r]) => r.asleep && players[id]);
  const rowMax = 'clamp(44px, 8vh, 84px)';

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[1.4vh]">
      <div className={`grid min-h-0 flex-1 gap-[1.5vw] ${comments.length ? 'grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]' : 'grid-cols-1'}`}>
        {/* Barres de votes */}
        <div className="grid min-h-0 content-center gap-[0.9vh]" style={{ gridTemplateRows: `repeat(${targets.length}, minmax(0, ${rowMax}))` }}>
          {targets.map((tid, i) => {
            const p = players[tid];
            const c = counts[tid] ?? 0;
            const top = reveal.majorityIds?.includes(tid);
            return (
              <div key={tid} className={`surface flex min-h-0 min-w-0 items-center gap-[0.8vw] px-[0.8vw] ${top ? 'border-or/70 bg-or/12' : ''}`}>
                <Avatar player={p} size="clamp(26px, 4.6vh, 50px)" />
                <div className="flex w-[clamp(7rem,11vw,13rem)] min-w-0 shrink-0 items-center gap-1.5">
                  <span className="truncate text-tv-sm font-bold" style={{ color: p.color }}>{p.name}</span>
                  {top && <Crown className="size-[1.2em] shrink-0 text-or" />}
                </div>
                <div className="relative h-[62%] min-w-0 flex-1 overflow-hidden rounded-xl bg-white/6">
                  <div
                    className="animate-grow absolute inset-y-0 left-0 rounded-xl opacity-80"
                    style={{ width: `${(c / max) * 100}%`, background: p.color, animationDelay: `${i * 90}ms` }}
                  />
                  {!anon && (
                    <div className="absolute inset-0 flex items-center gap-1 overflow-hidden px-1.5">
                      {votersFor(tid).map((vid) => players[vid] && <Avatar key={vid} player={players[vid]} size="clamp(16px, 3vh, 32px)" />)}
                    </div>
                  )}
                </div>
                <div className="w-[2ch] shrink-0 text-right font-display text-tv-xl font-extrabold tabular">{c}</div>
              </div>
            );
          })}
        </div>

        {/* Justifications en bulles */}
        {comments.length > 0 && (
          <AutoFit className="min-h-0">
            <div className="flex flex-col gap-[0.8vh]">
              <div className="text-tv-xs font-bold tracking-[0.18em] text-or uppercase">Justifications</div>
              {comments.map(([vid, r], i) => {
                const voter = players[vid];
                const target = r.targetId ? players[r.targetId] : null;
                return (
                  <div key={vid} className="animate-enter flex min-w-0 items-center gap-2" style={{ animationDelay: `${300 + i * 70}ms` }}>
                    <div className="min-w-0 flex-1 rounded-2xl rounded-bl-sm bg-creme px-3 py-[0.6vh] text-tv-xs leading-snug font-semibold text-encre">
                      {!anon && voter && <b style={{ color: darken(voter.color) }}>{voter.name} · </b>}
                      {r.comment}
                    </div>
                    {target && <Avatar player={target} size="clamp(20px, 3.4vh, 34px)" />}
                  </div>
                );
              })}
            </div>
          </AutoFit>
        )}
      </div>

      {/* Bas de révélation : pronostics, jokers, endormis, finale */}
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 text-tv-xs">
        {isDouble && (
          <span className="chip max-w-full bg-glacier/20 text-[#9fd3ea]">
            Pronostic exact (+{VOTE_POINTS.guess * reveal.multiplier}) :
            <span className="truncate">{guessers.length ? guessers.map(([id]) => players[id].name).join(', ') : 'personne !'}</span>
          </span>
        )}
        {jokers.map(([id, r]) => <JokerBadge key={id} result={r} name={players[id].name} />)}
        {zero.length > 0 && targets.length > 0 && <span className="text-creme/50">0 vote : {zero.length} joueur{zero.length > 1 ? 's' : ''}</span>}
        {asleep.length > 0 && <span className="chip bg-white/8 text-creme/60"><Moon className="size-[1em]" />Endormis : {asleep.map(([id]) => players[id].name).join(', ')}</span>}
        {reveal.multiplier > 1 && <span className="chip bg-canneberge text-creme">Finale : points ×{reveal.multiplier}</span>}
      </div>
    </div>
  );
}

/** Version plus sombre d'une couleur joueur, lisible sur fond crème. */
function darken(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.round(v * 0.62).toString(16).padStart(2, '0');
  return `#${f(n >> 16)}${f((n >> 8) & 255)}${f(n & 255)}`;
}

export function JokerBadge({ result, name }: { result: PlayerResult; name?: string }) {
  const j = JOKERS.find((x) => x.id === result.jokerUsed);
  if (!j) return null;
  const Icon = JOKER_ICON[j.id];
  return (
    <span className="chip max-w-full bg-joker/30 py-0.5 text-tv-xs text-creme ring-1 ring-joker/60">
      <Icon className="size-[1em] shrink-0" />
      <span className="truncate">{name ? `${name} · ` : ''}{j.label}</span>
      {result.jokerDelta !== 0 && <span className={`tabular ${result.jokerDelta > 0 ? 'text-or' : 'text-[#ff8b8b]'}`}>{formatPts(result.jokerDelta)}</span>}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* LEADERBOARD & FINAL_AWARDS                                          */
/* ------------------------------------------------------------------ */

export function Ranking({ room, limit }: { room: RoomState; limit?: number }) {
  const players = sortedPlayers(room).sort((a, b) => b[1].score - a[1].score).slice(0, limit);
  const max = Math.max(1, ...players.map(([, p]) => p.score));
  const lastPoints = room.reveal?.results ?? {};
  return (
    <div className="grid h-full min-h-0 content-center gap-[0.8vh]" style={{ gridTemplateRows: `repeat(${players.length}, minmax(0, clamp(40px, 7.5vh, 76px)))` }}>
      {players.map(([id, p], i) => (
        <div key={id} className={`surface animate-enter flex min-h-0 min-w-0 items-center gap-[1vw] px-[1vw] ${i === 0 ? 'border-or/70 bg-or/10' : ''}`} style={{ animationDelay: `${i * 50}ms` }}>
          <div className={`w-[2ch] shrink-0 text-center font-display text-tv-lg font-extrabold tabular ${i < 3 ? 'text-or' : 'text-creme/60'}`}>{i + 1}</div>
          <Avatar player={p} size="clamp(26px, 5vh, 52px)" />
          <div className="w-[clamp(8rem,14vw,16rem)] min-w-0 shrink-0 truncate text-tv-base font-bold" style={{ color: p.color }}>{p.name}</div>
          <div className="relative h-[45%] min-w-0 flex-1 overflow-hidden rounded-full bg-white/6">
            <div className="animate-grow h-full rounded-full" style={{ width: `${Math.max(0, p.score / max) * 100}%`, background: p.color, animationDelay: `${i * 80}ms` }} />
          </div>
          <div className={`w-[7.5em] shrink-0 text-right font-display text-tv-lg font-extrabold tabular ${p.score < 0 ? 'text-canneberge' : ''}`}>{formatScore(p.score)}</div>
          <div className="w-[5.5em] shrink-0 text-right text-tv-xs font-bold text-or tabular">{lastPoints[id]?.points ? formatPts(lastPoints[id].points) : ''}</div>
        </div>
      ))}
    </div>
  );
}

export function HostLeaderboard({ room }: { room: RoomState }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[1.8vh]">
      <h1 className="flex shrink-0 items-center justify-center gap-3 font-display text-tv-2xl font-extrabold">
        <Trophy className="size-[1em] text-or" /> Classement
      </h1>
      <div className="mx-auto flex min-h-0 w-full max-w-[86rem] flex-1 flex-col"><Ranking room={room} /></div>
    </div>
  );
}

export const finalTrophies = (room: RoomState) =>
  computeTrophies(Object.values(room.history ?? {}), room.players ?? {});

export function summaryText(room: RoomState): string {
  const players = sortedPlayers(room).sort((a, b) => b[1].score - a[1].score);
  const date = new Date().toLocaleDateString('fr-FR');
  const trophies = finalTrophies(room);
  return [
    `🎄 La Grande Soirée de Noël — ${date}`,
    `Mode : ${room.meta.activeMode ?? '-'} · ${room.meta.totalQuestions} questions`,
    '',
    ...players.map(([, p], i) => `${i + 1}. ${p.name} — ${p.score} pts`),
    ...(trophies.length ? ['', 'Trophées :'] : []),
    ...trophies.map((t) => `${t.emoji} ${t.title} : ${t.winners.map((id) => room.players?.[id]?.name).join(' & ')} (${t.detail})`),
  ].join('\n');
}

export function HostFinal({ room, actions }: { room: RoomState; actions: HostActions }) {
  const trophies = finalTrophies(room);
  const top = sortedPlayers(room).sort((a, b) => b[1].score - a[1].score);
  const podium = [top[1], top[0], top[2]];
  const heights = ['14vh', '20vh', '10vh'];
  const medalColor = ['#c9d2d6', '#e6b85c', '#c98a5a'];
  const place = [2, 1, 3];
  const exportSummary = async () => {
    const text = summaryText(room);
    try {
      await navigator.clipboard.writeText(text);
    } catch { /* presse-papier indisponible */ }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = `soiree-noel-${room.meta.activeMode}.txt`;
    a.click();
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[1.6vh]">
      <Confetti />
      <AutoFit className="flex-1">
        <div className="flex flex-col items-center gap-[2vh]">
          <h1 className="flex items-center gap-3 font-display text-tv-2xl font-extrabold"><Trophy className="size-[1em] text-or" />Bravo à tous !</h1>
          <div className="flex items-end justify-center gap-[1.6vw]">
            {podium.map((entry, i) =>
              entry ? (
                <div key={entry[0]} className="animate-enter flex w-[clamp(11rem,17vw,19rem)] min-w-0 flex-col items-center gap-[0.8vh]" style={{ animationDelay: `${[500, 1000, 0][i]}ms` }}>
                  {i === 1 && <Crown className="size-[5vh] text-or" fill="currentColor" />}
                  <Avatar player={entry[1]} size={i === 1 ? 'clamp(60px, 12vh, 130px)' : 'clamp(48px, 9vh, 100px)'} />
                  <div className="w-full truncate text-center text-tv-lg font-bold" style={{ color: entry[1].color }}>{entry[1].name}</div>
                  <div className="text-tv-base font-semibold tabular">{formatScore(entry[1].score)}</div>
                  <div
                    className="animate-rise grid w-full place-items-center rounded-t-2xl font-display text-tv-3xl font-extrabold text-encre"
                    style={{ height: heights[i], background: `linear-gradient(180deg, ${medalColor[i]}, ${medalColor[i]}aa)`, animationDelay: `${[500, 1000, 0][i]}ms` }}
                  >
                    <span className="flex items-center gap-1"><Medal className="size-[0.8em]" />{place[i]}</span>
                  </div>
                </div>
              ) : <div key={i} className="w-[clamp(11rem,17vw,19rem)]" />,
            )}
          </div>
          {trophies.length > 0 && (
            <div className="grid w-full grid-cols-4 gap-[1vh_1vw]">
              {trophies.map((t, i) => {
                const Icon = TROPHY_ICON[t.id] ?? Trophy;
                return (
                  <div key={t.id} className="surface animate-enter flex min-w-0 items-center gap-3 px-3 py-[1vh]" style={{ animationDelay: `${1400 + i * 200}ms` }}>
                    <div className="grid shrink-0 place-items-center rounded-xl bg-or/15 p-2 text-or"><Icon className="size-[3.6vh]" /></div>
                    <div className="min-w-0">
                      <div className="truncate font-display text-tv-sm font-bold text-or">{t.title}</div>
                      <div className="line-clamp-2 text-tv-sm leading-tight font-bold">{t.winners.map((id) => room.players?.[id]?.name).filter(Boolean).join(' & ')}</div>
                      <div className="truncate text-tv-xs text-creme/60">{t.detail}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </AutoFit>
      <div className="flex shrink-0 justify-center gap-3 text-tv-sm">
        <button className="btn-ghost px-5 py-2.5" onClick={exportSummary}><ClipboardCopy className="size-[1.1em]" />Exporter le résumé</button>
        <button className="btn-or px-5 py-2.5" onClick={() => actions.backToMenu(true)}>Menu · garder les scores</button>
        <button className="btn-rouge px-5 py-2.5" onClick={() => actions.backToMenu(false)}>Menu · remettre à 0</button>
      </div>
    </div>
  );
}
