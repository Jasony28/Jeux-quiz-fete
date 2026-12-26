import { Character } from '../components/Character';
import { useEffect } from 'react';
import { BASE_POINTS, MODES, BETISIER_SHOW_ANSWER_MS, BETISIER_SHOW_INTRO_MS, BETISIER_UNANIMITY_BONUS, FAMILLE_KINDS, GENERATIONS, JOKERS, ROUND_TYPES } from '../config/gameConfig';
import { useImageUrl } from '../lib/photoStore';
import { answerForBlank, fillBlank, splitBlank } from '../utils/betisier';
import { narrator } from './narrator/narrator';
import { wheelEvent } from '../utils/modifiers';
import { cheatersOf, rankedRoom, skipStatus, sortedPlayers } from '../lib/room';
import { useServerNow } from '../lib/hooks';
import type { Player, PlayerResult, RoomState } from '../types';
import { computeTrophies } from '../utils/trophies';
import { summaryHtml } from '../utils/exportSummary';
import { answeringIds, freeVoters } from './useHostEngine';
import { BluffOptions, BluffReveal } from './HostBluff';
import { EstimateReveal } from './HostEstimate';
import { fullTitle, themeById } from '../config/themes';
import { currentTheme, tx } from '../lib/theme';
import { nextStep } from '../utils/show';
import { bluffAuthor } from '../utils/bluff';
import { ShakingGift } from '../components/Decor';
import { MysteryFace } from '../components/Mystery';
import { parseSelfieId } from '../utils/selfies';
import { AnimatedRanking } from './AnimatedRanking';
import { FinalSuspense, GiftStep, medalOf } from './FinalSuspense';
import { MostVoted } from './MostVoted';
import { TeamStrip } from '../components/Teams';
import type { FinalStep } from '../utils/finale';
import { teamRanking } from '../utils/teams';
import { downloadBlob, souvenirName, souvenirPhoto } from '../utils/souvenirPhoto';
import { Avatar, Confetti, TimerBar, formatPts, nameColor } from '../components/ui';
import type { HostActions } from './useHostEngine';

const genLabel = (id?: string | null) => GENERATIONS.find((g) => g.id === id)?.label;
/** Mode anonyme global, ou « Vote Anonyme » tiré par la roue pour cette question. */
const isAnonymous = (room: RoomState) => room.settings.anonymousMode || room.currentQuestion?.modifier === 'anonymous';
const DIFF_LABEL = { cash: '💰 Cash', carre: '🟦 Carré', duo: '✌️ Duo' } as const;

/** Paroles avec le trou « _____ » bien visible. */
export function Lyrics({ text, answer }: { text: string; answer?: string }) {
  const parts = text.split(/_{3,}/);
  return (
    <div className="whitespace-pre-line rounded-3xl bg-creme px-8 py-6 font-question text-4xl font-bold italic leading-snug text-sapin">
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < parts.length - 1 && (
            <span className="mx-1 inline-block min-w-32 rounded-lg border-b-4 border-canneberge bg-or/40 px-3 text-center not-italic">
              {answer ?? '\u00a0'}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bandeau joueurs : 1 rangée ≤ 6, 2 rangées de 6 jusqu'à 12            */
/* ------------------------------------------------------------------ */

export function PlayerStrip({ room, showSubmitted }: { room: RoomState; showSubmitted: boolean }) {
  const players = sortedPlayers(room);
  const subs = room.currentSubmissions ?? {};
  const eligible = room.currentQuestion?.eligible ?? {};
  // « Qui se cache là ? » : pas de selfie sous la tête mystère, ce serait donner la réponse.
  const author = bluffAuthor(room);
  const hideFaces = room.currentQuestion?.mode === 'selfies';
  const many = players.length > 6;
  return (
    <div className={`grid gap-2 ${players.length > 6 ? 'grid-cols-6' : 'grid-flow-col auto-cols-fr'} mini:gap-1 portrait:grid-flow-row! portrait:grid-cols-3!`}>
      {players.map(([id, p]) => {
        const waiting = showSubmitted && p.active && eligible[id] && !subs[id] && id !== author;
        const done = showSubmitted && !!subs[id];
        return (
          <div
            key={id}
            className={`flex min-w-0 items-center gap-3 rounded-2xl px-3 py-2 transition ${done ? 'bg-or/25 ring-2 ring-or' : 'bg-sapin/75 ring-1 ring-white/10'} ${p.active ? '' : 'opacity-40'}`}
          >
            <div className="relative">
              <Avatar player={hideFaces ? { ...p, photo: null } : p} size={many ? 50 : 60} dim={!!waiting} />
              {showSubmitted && id === author && <span className="absolute -right-2 -bottom-1 text-2xl leading-none">🤥</span>}
              {done && <span className="absolute -right-2 -bottom-1 text-2xl leading-none">✅</span>}
            </div>
            <div className="min-w-0">
              <div className={`truncate leading-tight font-extrabold ${many ? 'text-[1.4rem]' : 'text-3xl'}`} style={{ color: nameColor(p.color) }}>{p.cheater && '🚨 '}{p.name}</div>
              <div className={`font-bold tabular-nums ${many ? 'text-lg leading-tight' : 'text-xl'}`}>
                {room.settings.hideLeaderboardBeforeFinal ? '•••' : `${p.score} pts`}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* INTRO_ROUND                                                         */
/* ------------------------------------------------------------------ */

export function HostIntro({ room }: { room: RoomState }) {
  return (
    <div className="grid h-full place-items-center">
      <div className="text-center animate-pop">
        <div className="font-display text-9xl leading-none text-balance text-or drop-shadow-lg">{room.meta.introTitle}</div>
        {room.meta.introSubtitle && <div className="ruban mt-10 inline-block text-4xl font-bold">{room.meta.introSubtitle}</div>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* QUESTION                                                            */
/* ------------------------------------------------------------------ */

export function QuestionHeader({ room }: { room: RoomState }) {
  const q = room.currentQuestion!;
  const mt = ROUND_TYPES.find((t) => t.id === q.musicType);
  return (
    <div className="flex flex-wrap items-center gap-3 text-2xl">
      <span className="rounded-full bg-white/10 px-4 py-1">
        Question {room.meta.questionIndex + 1} / {room.meta.totalQuestions}
      </span>
      {!!q.boost && <span className="rounded-full bg-or px-4 py-1 font-bold text-sapin">🎪 Points ×{q.boost}</span>}
      {q.isFinale && <span className="rounded-full bg-canneberge px-4 py-1 font-bold">🔥 FINALE ×2</span>}
      {q.mode === 'selfies' && <span className="rounded-full bg-or/20 px-4 py-1 text-or">🕵️ Qui se cache là ?</span>}
      {q.kind !== 'quiz' && q.mode !== 'betisier' && q.mode !== 'selfies' && (
        <span className="rounded-full bg-or/20 px-4 py-1 text-or">{FAMILLE_KINDS[q.kind].emoji} {FAMILLE_KINDS[q.kind].label}</span>
      )}
      {q.category && <span className="rounded-full bg-or/20 px-4 py-1 text-or">{q.category}</span>}
      {mt && <span className="rounded-full bg-or/20 px-4 py-1 text-or">{mt.emoji} {mt.label}</span>}
      {q.generation && <span className="rounded-full bg-or/20 px-4 py-1 text-or">📼 {genLabel(q.generation)}</span>}
      {q.allOrNothing && <span className="rounded-full bg-canneberge px-4 py-1 font-bold">💣 TOUT OU RIEN</span>}
      {q.modifier && (
        <span className="animate-pop rounded-full px-4 py-1 font-bold text-sapin" style={{ background: wheelEvent(q.modifier)?.color }} title={wheelEvent(q.modifier)?.desc}>
          🎡 {wheelEvent(q.modifier)?.emoji} {wheelEvent(q.modifier)?.label}
        </span>
      )}
    </div>
  );
}

const INSTRUCTIONS = {
  vote_classic: 'Votez sur vos téléphones 🗳️',
  dossier: '📁 Dossier ouvert : désignez le coupable sur vos téléphones !',
  vote_double: '🔮 Votez… puis pronostiquez qui aura la majorité !',
  free_text: '✍️ Écrivez la réponse la plus drôle (60 caractères max)',
  whose: '📱 Devinez sur vos téléphones à qui appartient cette photo !',
  estimate: '🎯 Tapez votre estimation : le plus proche gagne !',
  bluff: '📱 Une seule réponse est vraie : trouvez-la sur vos téléphones !',
} as const;

/** Grille des réponses libres : 2 colonnes (≤ 6) ou 3 colonnes (≤ 12). */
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
    <div className={`grid w-full gap-3 ${answers.length > 6 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {sorted.map((a, i) => {
        const author = players[authors[a.id]];
        const res = results[authors[a.id]];
        const voters = Object.entries(freeVotes).filter(([, aid]) => aid === a.id).map(([v]) => players[v]).filter(Boolean);
        const top = reveal && room.reveal?.majorityIds?.includes(authors[a.id]);
        return (
          <div
            key={a.id}
            className={`animate-pop flex flex-col rounded-3xl px-5 text-left ${answers.length > 6 ? 'gap-1 py-2.5' : 'gap-2 py-4'} ${!reveal ? 'bg-creme text-sapin' : top ? 'bg-or/25 ring-4 ring-or' : 'bg-white/10'}`}
            style={{ animationDelay: `${i * 80}ms` }}
          >
            <div className={`font-extrabold leading-snug ${answers.length > 6 ? 'text-2xl' : 'text-3xl'}`}>« {a.text} »</div>
            {reveal && author && (
              <div className="flex items-center gap-3 text-2xl">
                <Avatar player={author} size={answers.length > 6 ? 40 : 48} />
                <span className="min-w-0 truncate font-extrabold" style={{ color: nameColor(author.color) }}>{author.name}</span>
                {/* Votants empilés : les prénoms et les points gardent la place. */}
                <span className="ml-auto flex shrink-0 pl-3">
                  {!isAnonymous(room) && voters.map((v, j) => <span key={j} className={j ? '-ml-3' : ''}><Avatar player={v} size={answers.length > 6 ? 34 : 40} /></span>)}
                </span>
                <span className="shrink-0 font-black">{res?.votesReceived ?? 0} 🗳️</span>
                <span className="shrink-0 font-black text-or">{res ? formatPts(res.points) : ''}</span>
              </div>
            )}
            {reveal && res?.unanimous && (
              <div className="animate-pop text-xl font-black text-or">🏆 CARTON PLEIN ! +{BETISIER_UNANIMITY_BONUS * (room.reveal?.multiplier ?? 1)}</div>
            )}
            {reveal && res?.jokerUsed && <JokerBadge result={res} />}
          </div>
        );
      })}
    </div>
  );
}

/** Visuel « Écoutez ! » pendant l'extrait musical. */
function Equalizer({ playing }: { playing: boolean }) {
  return (
    <div className="flex items-center gap-5 text-4xl font-bold text-or">
      <span>🎵 {playing ? 'Écoutez !' : 'Extrait en pause'}</span>
      <div className="flex h-16 items-end gap-1.5">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <span
            key={i}
            className="w-3 rounded-full bg-or"
            style={{
              height: '100%',
              transformOrigin: 'bottom',
              animation: playing ? `eq 0.${6 + (i % 4)}s ${i * 0.09}s ease-in-out infinite alternate` : undefined,
              transform: playing ? undefined : 'scaleY(0.2)',
            }}
          />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Le Grand Bêtisier                                                   */
/* ------------------------------------------------------------------ */

/** Énoncé avec le trou bien visible, éventuellement rempli par une réponse. */
export function BlankPrompt({ prompt, answer, className = '' }: { prompt: string; answer?: string; className?: string }) {
  const parts = splitBlank(prompt);
  if (!parts) return <span className={className}>{prompt}{answer && <> <span className="text-or">{answer}</span></>}</span>;
  const filled = answer !== undefined ? answerForBlank(prompt, answer) : null;
  return (
    <span className={className}>
      {parts[0]}
      {filled !== null ? (
        <span className="mx-1 rounded-xl bg-or px-3 text-sapin">{filled}</span>
      ) : (
        <span className="mx-1 inline-block min-w-40 rounded-lg border-b-4 border-or bg-or/30 align-baseline">&nbsp;</span>
      )}
      {parts[1]}
    </span>
  );
}

/** Image à légender : dessin du jeu ou photo de l'hôte (stockée sur cet appareil). */
export function BetisierImage({ src, className = '' }: { src: string; className?: string }) {
  const url = useImageUrl(src);
  if (url === undefined) return <div className={`grid place-items-center rounded-3xl bg-white/5 text-3xl ${className}`}>⏳</div>;
  if (url === null) {
    return <div className={`grid place-items-center rounded-3xl bg-white/5 p-6 text-center text-2xl ${className}`}>📸 Photo introuvable sur cet appareil</div>;
  }
  return <img src={url} alt="" className={`rounded-3xl object-contain shadow-2xl ring-4 ring-white/20 ${className}`} />;
}

/** Défilé des réponses (étape « show ») : une réponse à la fois, insérée dans la phrase. */
function BetisierShow({ room, now }: { room: RoomState; now: number }) {
  const q = room.currentQuestion!;
  const answers = q.freeAnswers ?? [];
  const per = room.meta.showPerMs ?? BETISIER_SHOW_ANSWER_MS;
  const total = BETISIER_SHOW_INTRO_MS + answers.length * per;
  const left = room.meta.paused ? room.meta.remainingMsOnPause ?? 0 : Math.max(0, (room.meta.phaseEndsAt ?? now) - now);
  const elapsed = total - left;
  const idx = elapsed < BETISIER_SHOW_INTRO_MS ? -1 : Math.min(answers.length - 1, Math.floor((elapsed - BETISIER_SHOW_INTRO_MS) / per));
  const current = idx >= 0 ? answers[idx] : null;

  // Le narrateur lit chaque phrase complétée (réglage « lire chaque réponse »).
  useEffect(() => {
    if (!current || !narrator.readsAnswers()) return;
    narrator.enqueue([{ text: fillBlank(q.prompt, current.text), question: true }]);
  }, [current, q.prompt]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
      {!current ? (
        <div className="animate-pop font-display text-8xl text-or">📜 Voici vos réponses…</div>
      ) : (
        <>
          <div className="text-2xl opacity-70">Réponse {idx + 1} / {answers.length}</div>
          <div className="flex w-full max-w-7xl items-center justify-center gap-8">
            {q.image && <BetisierImage src={q.image} className="max-h-[calc(42*var(--vh))] w-[38%]" />}
            <div key={current.id} className="carte-noel animate-pop px-10 py-8 font-question text-5xl font-extrabold leading-snug">
              <BlankPrompt prompt={q.prompt} answer={current.text} />
            </div>
          </div>
          <div className="flex gap-2">
            {answers.map((a, i) => <span key={a.id} className={`h-3 w-10 rounded-full ${i <= idx ? 'bg-or' : 'bg-white/20'}`} />)}
          </div>
        </>
      )}
    </div>
  );
}

export function HostQuestion({ room, now }: { room: RoomState; now: number }) {
  const q = room.currentQuestion!;
  const voteStep = q.kind === 'free_text' && room.meta.step === 'vote';
  const showStep = q.kind === 'free_text' && room.meta.step === 'show';
  const betisier = q.mode === 'betisier';
  if (showStep) {
    return (
      <div className="flex h-full flex-col gap-6 p-8 mini:gap-2 mini:p-2">
        <QuestionHeader room={room} />
        <BetisierShow room={room} now={now} />
        <div className="text-center text-xl opacity-70">Préparez votre vote… <span className="kbd">R</span> pour passer au vote</div>
      </div>
    );
  }
  const ids = voteStep ? freeVoters(room) : answeringIds(room);
  const subs = voteStep ? room.currentVotes ?? {} : room.currentSubmissions ?? {};
  const submitted = ids.filter((id) => subs[id]).length;
  return (
    <div className="flex h-full flex-col gap-6 p-8 mini:gap-2 mini:p-2">
      <QuestionHeader room={room} />
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 text-center mini:gap-3">
        {q.audioUrl && <Equalizer playing={!!room.meta.audioPlaying} />}
        {q.mode === 'selfies' ? (
          <div className="flex flex-col items-center gap-5">
            <MysteryFace key={q.id} room={room} playerId={parseSelfieId(q.id)?.playerId ?? ''} totalMs={(q.timerSeconds ?? room.settings.timerSeconds) * 1000} className="h-[calc(38*var(--vh))] w-[calc(38*var(--vh))]" />
            <h1 className="font-display text-6xl leading-none text-or">{q.prompt}</h1>
          </div>
        ) : q.kind === 'whose' && q.image ? (
          <div className="flex w-full max-w-7xl flex-col items-center gap-3">
            <BetisierImage src={q.image} className="max-h-[calc(40*var(--vh))] max-w-full" />
            <h1 className="font-question text-4xl font-extrabold leading-tight">{q.prompt}</h1>
          </div>
        ) : betisier ? (
          <div className={`flex w-full items-center justify-center gap-10 ${voteStep ? 'max-w-6xl' : 'max-w-7xl'}`}>
            {q.image && <BetisierImage src={q.image} className={voteStep ? 'max-h-[calc(24*var(--vh))] w-[22%]' : 'max-h-[calc(50*var(--vh))] w-[45%]'} />}
            <h1 className={`font-question font-extrabold leading-tight text-balance ${voteStep ? 'text-4xl' : `carte-noel mini:px-6! mini:py-3! mini:text-4xl! px-12 py-9 ${q.image ? 'text-5xl' : 'text-6xl'}`} ${q.image ? 'flex-1 text-left' : ''}`}>
              <BlankPrompt prompt={q.prompt} />
            </h1>
          </div>
        ) : (
          <h1 className={`max-w-6xl font-question font-extrabold leading-tight text-balance ${voteStep ? 'text-4xl' : `carte-noel mini:px-6! mini:py-3! mini:text-4xl! px-14 ${q.lyrics || q.audioUrl ? 'py-6 text-5xl' : 'py-10 text-6xl'}`}`}>{q.prompt}</h1>
        )}
        {q.kind === 'bluff' && <BluffOptions room={room} />}
        {q.lyrics && <Lyrics text={q.lyrics} />}
        {q.hint && <div className="text-3xl text-or/90">💡 {q.hint}</div>}
        {q.kind === 'quiz' ? (
          <div className="flex flex-wrap items-center justify-center gap-4 text-2xl">
            <span className="font-semibold">Choisissez sur vos téléphones :</span>
            {(['cash', 'carre', 'duo'] as const).map((d) => (
              <span key={d} className="flex items-center gap-3 rounded-full bg-sapin/80 py-1.5 pr-1.5 pl-5 font-bold ring-1 ring-white/20">
                {DIFF_LABEL[d]} <span className="rounded-full bg-or px-4 py-0.5 font-black text-sapin">{BASE_POINTS[d]}</span>
              </span>
            ))}
          </div>
        ) : voteStep ? (
          <>
            <div className="text-2xl opacity-80">🗳️ Votez pour la meilleure réponse (pas la vôtre !)</div>
            <FreeAnswersGrid room={room} />
          </>
        ) : (
          <div className="text-2xl opacity-80">
            {q.mode === 'selfies' ? '⚡ Répondez sur vos téléphones : les plus rapides gagnent plus, mais un seul essai !' : betisier ? '✍️ Complétez sur vos téléphones : la réponse la plus drôle gagne ! (💡 bouton « Inspire-moi » si besoin)' : INSTRUCTIONS[q.kind]}
          </div>
        )}
      </div>
      <div className="text-center text-2xl">
        <span className="font-bold text-or">{submitted}</span> / {ids.length} {voteStep ? 'votes' : 'réponses'}
      </div>
      <TimerBar
        endsAt={room.meta.phaseEndsAt}
        totalMs={(q.timerSeconds ?? room.settings.timerSeconds) * 1000}
        now={now}
        paused={room.meta.paused}
        remaining={room.meta.remainingMsOnPause}
      />
      {/* Beaucoup de réponses à lire : elles prennent la place du bandeau des joueurs. */}
      {!(voteStep && (q.freeAnswers?.length ?? 0) > 6) && <PlayerStrip room={room} showSubmitted={!voteStep} />}
    </div>
  );
}

export function HostSuspense() {
  return (
    <div className="grid h-full place-items-center mini:overflow-hidden">
      <div className="text-center">
        <ShakingGift className="mx-auto h-72 w-72 mini:h-52 mini:w-52" />
        <div className="relative mt-8 font-display text-8xl text-or drop-shadow-lg">Verdict en cours…</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* REVEAL                                                              */
/* ------------------------------------------------------------------ */

/** Hauteur d'une ligne (en vh) pour que `n` lignes (espacées de 1vh) remplissent `space` vh, sans dépasser `max`. */
const rowVh = (n: number, space: number, max: number) => Math.min(max, (space - Math.max(0, n - 1)) / Math.max(1, n));
const vh = (row: number, k: number) => `calc(${(row * k).toFixed(2)}*var(--vh))`;

function QuizRevealRow({ id, p, r, actions, compact, row }: {
  id: string; p: Player; r: PlayerResult; actions: HostActions; compact: boolean; row: number;
}) {
  const canArbitrate = r.difficulty === 'cash';
  // compact = plus de 6 joueurs : affichage sur 2 colonnes, colonnes resserrées.
  // Tailles en vh : tout grandit avec la TV et le nombre de joueurs, pour être lisible de loin.
  return (
    <div
      className={`flex min-w-0 shrink-0 items-center rounded-2xl animate-pop ${canArbitrate ? 'mini:min-h-[46px] [@media(pointer:coarse)]:min-h-[46px]' : ''} ${compact ? 'gap-2 px-2' : 'gap-4 px-4'} ${r.correct ? 'bg-[#1c6b4f] ring-2 ring-houx' : 'bg-sapin/75 ring-1 ring-white/10'}`}
      style={{ height: vh(row, 1) }}
    >
      <Avatar player={p} size={vh(row, 0.78)} />
      <div className={`${compact ? 'w-[26%]' : 'w-[20%]'} shrink-0 truncate font-bold`} style={{ color: nameColor(p.color), fontSize: vh(row, 0.42) }}>{p.name}</div>
      <div className="shrink-0 whitespace-nowrap opacity-80" style={{ fontSize: vh(row, 0.26) }} title={r.difficulty ? DIFF_LABEL[r.difficulty] : 'Endormi'}>
        {compact ? (r.difficulty ? DIFF_LABEL[r.difficulty].split(' ')[0] : '😴') : r.difficulty ? DIFF_LABEL[r.difficulty] : '😴 Endormi'}
      </div>
      <div className="min-w-0 flex-1 truncate" style={{ fontSize: vh(row, 0.36) }}>
        {r.answerValue ?? '—'}
        {r.overridden && <span className="ml-2 text-or" style={{ fontSize: vh(row, 0.22) }}>(arbitrage)</span>}
        {r.tolerance && <span className="ml-2 text-or" style={{ fontSize: vh(row, 0.22) }}>(tolérance ±)</span>}
        {r.chambrage && <span className="ml-2">🙈{compact ? '' : ' Ta propre génération !'}</span>}
      </div>
      <div className="shrink-0 whitespace-nowrap text-right opacity-80" style={{ fontSize: vh(row, 0.26) }}>
        {r.rank != null && <span>⚡{compact ? '' : ` #${r.rank + 1}`} +{r.speedBonus}</span>}
        {r.contreGen > 0 && <span className="ml-1">🔀 +{r.contreGen}</span>}
        {r.modifierDelta !== 0 && <span className="ml-1" title="Effet de la roue">🎡 {r.modifierDelta > 0 ? '+' : ''}{r.modifierDelta}</span>}
        {r.betAmount > 0 && <span className={`ml-1 font-bold ${r.betDelta > 0 ? 'text-or' : 'text-canneberge'}`} title={`Mise : ${r.betAmount} pts`}>💣 {r.betDelta > 0 ? '+' : ''}{r.betDelta}</span>}
      </div>
      <div
        className={`shrink-0 whitespace-nowrap text-right font-black tabular-nums ${r.points > 0 ? 'text-or' : r.points < 0 ? 'text-canneberge' : 'opacity-50'}`}
        style={{ fontSize: vh(row, 0.6) }}
      >
        {formatPts(r.points)}
      </div>
      {canArbitrate && (
        <div className="flex shrink-0 justify-end gap-1">
          {!r.exact ? (
            <button className="btn-ghost px-2 py-1 text-xs" title="Accepter quand même" onClick={() => actions.setOverride(id, true)}>{compact ? '✓' : '✓ Accepter'}</button>
          ) : (
            <button className="btn-ghost px-2 py-1 text-xs" title="Refuser" onClick={() => actions.setOverride(id, false)}>{compact ? '✗' : '✗ Refuser'}</button>
          )}
          {r.overridden && (
            <button className="btn-ghost px-2 py-1 text-xs" onClick={() => actions.setOverride(id, null)} title="Annuler l'arbitrage">↺</button>
          )}
        </div>
      )}
    </div>
  );
}

/** « Question suivante dans 12 s » (mode semi-automatique) ou rappel de la touche Espace. */
function NextCountdown({ room, label }: { room: RoomState; label: string }) {
  const now = useServerNow(250);
  const { phaseEndsAt, paused, remainingMsOnPause, questionIndex, totalQuestions } = room.meta;
  const text = room.meta.phase === 'REVEAL' && questionIndex + 1 >= totalQuestions ? (nextStep(room.meta.show) ? 'Classement' : 'Résultats finaux') : label;
  const skip = skipStatus(room);
  const skipLine = skip.total > 0 && (
    <div className="mt-1 text-center text-2xl font-semibold opacity-90">⏭️ {skip.done}/{skip.total} veulent passer</div>
  );
  if (!phaseEndsAt && !(paused && remainingMsOnPause)) {
    return <div><div className="text-center text-lg opacity-70 mini:hidden"><span className="kbd">Espace</span> pour continuer</div>{skipLine}</div>;
  }
  const left = paused ? remainingMsOnPause ?? 0 : Math.max(0, (phaseEndsAt ?? now) - now);
  return (
    <div>
      <div className="text-center text-2xl">
        <span className="font-semibold text-or">{text} dans {Math.ceil(left / 1000)} s</span>
        <span className="opacity-60">{paused ? ' · en pause' : ''}<span className="mini:hidden"> · <span className="kbd">Espace</span> pour passer · <span className="kbd">P</span> pour attendre</span></span>
      </div>
      {skipLine}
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

  return (
    <div className="flex h-full flex-col gap-5 p-8 [@media(max-height:820px)]:gap-2 [@media(max-height:820px)]:px-6 [@media(max-height:820px)]:py-4 mini:p-2!">
      <QuestionHeader room={room} />
      <div className={`flex items-center justify-center gap-6 ${q.kind === 'whose' ? 'hidden' : ''}`}>
        {q.mode === 'betisier' && q.image && <BetisierImage src={q.image} className="max-h-[calc(16*var(--vh))] w-40" />}
        <h2 className="text-center font-question text-4xl font-extrabold leading-tight text-balance [@media(max-height:820px)]:text-3xl">
          {q.mode === 'betisier' ? <BlankPrompt prompt={q.prompt} /> : q.prompt}
        </h2>
      </div>
      {q.kind === 'quiz' ? (
        <>
          <div className="text-center">
            {q.lyrics ? (
              <div className="inline-block"><Lyrics text={q.lyrics} answer={reveal.answer} /></div>
            ) : (
              <div className="ruban inline-block text-6xl font-black animate-pop [@media(max-height:820px)]:text-5xl">
                {reveal.answer}
              </div>
            )}
          </div>
          <div className={`min-h-0 flex-1 gap-[calc(1*var(--vh))] overflow-auto p-0.5 portrait:[zoom:0.65] ${rows.length > 6 ? 'grid auto-rows-min grid-cols-2 gap-x-3 portrait:grid-cols-1!' : 'flex flex-col'}`}>
            {rows.map(([id, r]) => (
              <QuizRevealRow
                key={id} id={id} p={players[id]} r={r} actions={actions} compact={rows.length > 6}
                row={rowVh(rows.length > 6 ? Math.ceil(rows.length / 2) : rows.length, 48, 10)}
              />
            ))}
          </div>
        </>
      ) : q.kind === 'whose' ? (
        <WhoseReveal room={room} />
      ) : q.kind === 'bluff' ? (
        <BluffReveal room={room} />
      ) : q.kind === 'estimate' ? (
        <EstimateReveal room={room} />
      ) : q.kind === 'free_text' ? (
        <div className="flex-1 overflow-auto"><FreeAnswersGrid room={room} reveal /></div>
      ) : (
        <>
          {q.kind === 'dossier' && reveal.answer && (
            <div className="animate-pop text-center text-4xl font-extrabold">
              📁 La vraie réponse : <span className="rounded-2xl bg-or px-4 py-1 text-sapin">{reveal.answer}</span>
              <span className="ml-3 align-middle text-xl font-normal opacity-80">(+{150 * reveal.multiplier} pts pour l’avoir trouvé)</span>
            </div>
          )}
          <VoteReveal room={room} />
        </>
      )}
      <ModifierBanner room={room} />
      <NextCountdown room={room} label="Question suivante" />
    </div>
  );
}

/** Effet de la roue / échange de Noël, expliqué sous la révélation. */
function ModifierBanner({ room }: { room: RoomState }) {
  const reveal = room.reveal;
  const players = room.players ?? {};
  const swap = reveal?.swap;
  // L'effet lui-même reste affiché dans l'en-tête de la question.
  if (!reveal || (!reveal.modifierNote && !swap && reveal.modifier !== 'swap')) return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-3 text-xl">
      {reveal.modifierNote && <span>{tx(reveal.modifierNote)}</span>}
      {swap && players[swap.from] && players[swap.to] && (
        <span className="animate-pop font-bold">
          🔄 <span style={{ color: nameColor(players[swap.from].color) }}>{players[swap.from].name}</span> prend le total de{' '}
          <span style={{ color: nameColor(players[swap.to].color) }}>{players[swap.to].name}</span> (et inversement) !
        </span>
      )}
      {reveal.modifier === 'swap' && !swap && <span className="opacity-80">🔄 Pas d’échange cette fois (meilleur score déjà en tête ou personne n’a marqué).</span>}
    </div>
  );
}

/** « À qui la photo ? » : propriétaire, puis le choix de chacun. */
function WhoseReveal({ room }: { room: RoomState }) {
  const reveal = room.reveal!;
  const q = room.currentQuestion!;
  const players = room.players ?? {};
  const owner = reveal.ownerId ? players[reveal.ownerId] : null;
  const ownerRes = reveal.ownerId ? reveal.results[reveal.ownerId] : null;
  const rows = Object.entries(reveal.results)
    .filter(([id]) => players[id] && id !== reveal.ownerId)
    .sort((a, b) => Number(b[1].correct) - Number(a[1].correct) || (a[1].submittedAt ?? 0) - (b[1].submittedAt ?? 0));
  const anonymous = isAnonymous(room);
  return (
    <div className="flex min-h-0 flex-1 gap-8">
      <div className="flex w-[42%] flex-col items-center justify-center gap-4">
        {q.image && <BetisierImage src={q.image} className="max-h-[calc(50*var(--vh))] max-w-full" />}
        {q.mode === 'selfies' && owner && <div className="animate-pop"><Avatar player={owner} size="calc(52*var(--vh))" /></div>}
      </div>
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-4">
        <div className="animate-pop flex items-center gap-4 rounded-3xl bg-or px-6 py-4 text-sapin">
          {owner && <Avatar player={owner} size={72} />}
          <div>
            <div className="text-2xl font-semibold">{q.mode === 'selfies' ? 'C’était…' : "C'était la photo de…"}</div>
            <div className="text-6xl font-black">{owner?.name ?? '???'}</div>
          </div>
          {ownerRes && (
            <div className="ml-auto text-right">
              <div className="text-xl">🤫 {ownerRes.votesReceived} piégé{ownerRes.votesReceived > 1 ? 's' : ''}</div>
              <div className="text-3xl font-black">{formatPts(ownerRes.points)}</div>
            </div>
          )}
        </div>
        <div className={`grid gap-2 overflow-auto ${rows.length > 6 ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {rows.map(([id, r], i) => {
            const target = r.targetId ? players[r.targetId] : null;
            return (
              <div
                key={id}
                className={`animate-pop flex items-center gap-3 rounded-2xl px-4 py-2 ${r.correct ? 'bg-[#1c6b4f] ring-2 ring-houx' : 'bg-sapin/75 ring-1 ring-white/10'}`}
                style={{ animationDelay: `${i * 70}ms` }}
              >
                <Avatar player={players[id]} size={40} />
                <span className="w-40 truncate text-xl font-extrabold" style={{ color: nameColor(players[id].color) }}>{players[id].name}</span>
                <span className="min-w-0 flex-1 truncate text-xl">
                  {r.asleep ? '😴 Endormi' : anonymous ? (r.correct ? '✅ Trouvé' : '❌ Raté') : <>→ {target?.name ?? '—'} {r.correct ? '✅' : '❌'}</>}
                </span>
                <span className={`text-2xl font-black tabular-nums ${r.points > 0 ? 'text-or' : 'opacity-50'}`}>{formatPts(r.points)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** « À qui la photo ? » : dépôt des photos depuis les téléphones. */
export function HostPhotoDrop({ room, per }: { room: RoomState; per: number }) {
  const players = sortedPlayers(room).filter(([, p]) => p.active);
  const counts = room.photoCounts ?? {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const senders = players.filter(([id]) => (counts[id] ?? 0) > 0).length;
  return (
    <div className="flex h-full flex-col items-center gap-8 p-10 text-center">
      <div className="font-display text-8xl leading-none text-or">📸 Envoyez vos photos !</div>
      <div className="max-w-5xl text-3xl leading-snug">
        Sur votre téléphone, choisissez <b className="text-or">{per} photo{per > 1 ? 's' : ''}</b> de votre galerie.
        <br />
        <span className="opacity-80">Chut 🤫 personne ne doit savoir lesquelles sont les vôtres !</span>
      </div>
      <div className={`grid w-full max-w-6xl gap-3 ${players.length > 6 ? 'grid-cols-4' : 'grid-cols-3'}`}>
        {players.map(([id, p]) => {
          const n = Math.min(per, counts[id] ?? 0);
          const done = n >= per;
          return (
            <div key={id} className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${done ? 'bg-or/25 ring-2 ring-or' : 'bg-sapin/75 ring-1 ring-white/10'}`}>
              <Avatar player={p} size={48} dim={!done} />
              <span className="truncate text-2xl font-extrabold" style={{ color: nameColor(p.color) }}>{p.name}</span>
              <span className="ml-auto text-2xl font-black tabular-nums">{done ? '✅' : `${n}/${per}`}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-auto text-2xl">
        <b className="text-or">{total}</b> photo{total > 1 ? 's' : ''} reçue{total > 1 ? 's' : ''}
        <span className="opacity-60"> · </span>
        {senders >= 2
          ? <span className="opacity-80"><span className="kbd">Espace</span> pour commencer sans attendre</span>
          : <span className="opacity-80">il faut les photos d'au moins 2 joueurs</span>}
      </div>
      <div className="text-base opacity-60">Les photos passent par le serveur quelques secondes, puis restent seulement sur ce PC.</div>
    </div>
  );
}

function VoteReveal({ room }: { room: RoomState }) {
  const reveal = room.reveal!;
  const players = room.players ?? {};
  const counts = reveal.voteCounts ?? {};
  const max = Math.max(1, ...Object.values(counts));
  const targets = Object.keys(reveal.results)
    .filter((id) => players[id] && counts[id])
    .sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0));
  // Personne n'a voté pour eux : pas de ligne vide, seulement les points gagnés avec leur vote.
  const others = new Map<number, string[]>();
  for (const [id, r] of Object.entries(reveal.results))
    if (players[id] && !counts[id] && r.points) others.set(r.points, [...(others.get(r.points) ?? []), id]);
  const votersFor = (tid: string) => Object.entries(reveal.results).filter(([, r]) => r.targetId === tid).map(([id]) => id);
  const commentsFor = (tid: string) => Object.entries(reveal.results).filter(([, r]) => r.targetId === tid && r.comment);
  const isDouble = room.currentQuestion?.kind === 'vote_double';
  const guessers = Object.entries(reveal.results).filter(([id, r]) => r.guessCorrect && players[id]);
  const jokers = Object.entries(reveal.results).filter(([id, r]) => r.jokerUsed && players[id]);
  const asleep = Object.entries(reveal.results).filter(([id, r]) => r.asleep && players[id]);

  const comments = Object.values(reveal.results).filter((r) => r.comment).length;
  const row = rowVh(targets.length, Math.max(18, (others.size ? 40 : 48) - 5.5 * Math.ceil(comments / 2)), 9);
  const crowned = (reveal.majorityIds ?? []).filter((id) => players[id] && counts[id]).slice(0, 4);
  return (
    <div className="flex min-h-0 flex-1 gap-6">
    {crowned.length > 0 && <MostVoted room={room} ids={crowned} />}
    <div className="flex min-w-0 flex-1 flex-col gap-[calc(1*var(--vh))] overflow-auto p-1">
      {targets.map((tid, i) => {
        const p = players[tid];
        const c = counts[tid] ?? 0;
        const top = reveal.majorityIds?.includes(tid);
        return (
          <div key={tid} className={`flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl px-4 py-[calc(0.6*var(--vh))] ${top ? 'bg-[#6b5a2c] ring-2 ring-or' : 'bg-sapin/75 ring-1 ring-white/10'}`}>
            <Avatar player={p} size={vh(row, 0.75)} />
            <div className="w-[27%] truncate font-bold" style={{ color: nameColor(p.color), fontSize: vh(row, 0.42) }}>{p.name} {top && '👑'}</div>
            <div className="relative flex-1 overflow-hidden rounded-xl bg-white/5" style={{ height: vh(row, 0.6) }}>
              <div
                className="animate-grow absolute inset-y-0 left-0 rounded-xl"
                style={{ width: `${(c / max) * 100}%`, background: p.color, animationDelay: `${i * 120}ms` }}
              />
              {!isAnonymous(room) && (
                <div className={`absolute inset-0 flex items-center px-2 ${c > 6 ? '-space-x-[1vw]' : 'gap-1'}`}>
                  {votersFor(tid).map((vid) => players[vid] && <Avatar key={vid} player={players[vid]} size={vh(row, 0.45)} />)}
                </div>
              )}
            </div>
            <div className="min-w-[2ch] text-right font-black tabular-nums" style={{ fontSize: vh(row, 0.6) }}>{c}</div>
            <div className="min-w-[12%] whitespace-nowrap text-right font-bold text-or" style={{ fontSize: vh(row, 0.4) }}>
              {reveal.results[tid]?.points ? <span title="Points gagnés par ce joueur avec son vote">🗳️ {formatPts(reveal.results[tid].points)}</span> : ''}
            </div>
            {commentsFor(tid).length > 0 && (
              <div className="flex w-full flex-wrap gap-1.5 pl-[8%]">
                {commentsFor(tid).map(([vid, r]) => (
                  <span key={vid} className="rounded-2xl rounded-bl-none bg-creme px-3 py-1 text-xl font-semibold text-sapin">
                    {!isAnonymous(room) && players[vid] && <b style={{ color: players[vid].color }}>{players[vid].name} : </b>}
                    {r.comment}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
      {[...others].sort((a, b) => b[0] - a[0]).map(([points, ids]) => (
        <div key={points} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-sapin/75 px-4 py-2 text-xl font-bold ring-1 ring-white/10">
          <span className="text-2xl font-black text-or">🗳️ {formatPts(points)}</span>
          {ids.map((id) => <span key={id} style={{ color: nameColor(players[id].color) }}>{players[id].name}</span>)}
        </div>
      ))}
      {isDouble && (
        <div className="text-center text-xl">
          🔮 Pronostic exact (+{150 * reveal.multiplier}) :{' '}
          {guessers.length ? guessers.map(([id]) => players[id].name).join(', ') : 'personne !'}
        </div>
      )}
      {jokers.length > 0 && (
        <div className="flex flex-wrap justify-center gap-2">
          {jokers.map(([id, r]) => <JokerBadge key={id} result={r} name={players[id].name} />)}
        </div>
      )}
      {asleep.length > 0 && (
        <div className="text-center text-lg opacity-70">
          😴 Endormis : {asleep.map(([id]) => players[id].name).join(', ')}
        </div>
      )}
      {room.currentQuestion?.isFinale && <div className="text-center text-2xl font-bold text-canneberge">Finale : points ×{reveal.multiplier} !</div>}
    </div>
    </div>
  );
}

export function JokerBadge({ result, name }: { result: PlayerResult; name?: string }) {
  const j = JOKERS.find((x) => x.id === result.jokerUsed);
  if (!j) return null;
  return (
    <span className="rounded-full bg-[#8f5cc2]/40 px-3 py-1 text-sm font-bold">
      {j.emoji} {name ? `${name} : ` : ''}{tx(j.label)}
      {result.jokerDelta !== 0 && <span className={result.jokerDelta > 0 ? ' text-or' : ' text-canneberge'}> {formatPts(result.jokerDelta)}</span>}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* LEADERBOARD & FINAL_AWARDS                                          */
/* ------------------------------------------------------------------ */

/** « Grande Soirée » : le programme, jeux finis cochés, et le suivant en grand. */
function ShowProgress({ room }: { room: RoomState }) {
  const show = room.meta.show!;
  const next = nextStep(show)!;
  const m = MODES.find((x) => x.id === next.mode)!;
  return (
    <div className="flex items-center justify-center gap-6 mini:gap-2 portrait:flex-wrap">
      <div className="flex gap-1.5" role="img" aria-label={`Jeu ${show.index + 1} sur ${show.steps.length} terminé`}>
        {show.steps.map((s, i) => (
          <span key={i} className={`grid h-12 w-12 place-items-center rounded-full text-2xl mini:h-8 mini:w-8 mini:text-lg ${i <= show.index ? 'bg-houx/40' : i === show.index + 1 ? 'bg-or ring-4 ring-or/40' : 'bg-white/10'}`}>
            {i <= show.index ? '✅' : s.finale ? '🏆' : tx(MODES.find((x) => x.id === s.mode)?.emoji ?? '')}
          </span>
        ))}
      </div>
      <div className="animate-pop text-4xl font-extrabold mini:text-xl">
        Prochain jeu : <span className="text-or">{next.finale ? '🏆 la grande finale !' : `${tx(m.emoji)} ${tx(m.label)}`}</span>
      </div>
    </div>
  );
}

export function HostLeaderboard({ room }: { room: RoomState }) {
  const teams = teamRanking(room.players ?? {});
  const between = !!nextStep(room.meta.show) && room.meta.questionIndex + 1 >= room.meta.totalQuestions;
  const hidden = room.settings.hideLeaderboardBeforeFinal;
  return (
    <div className="flex h-full flex-col gap-[calc(2*var(--vh))] p-8 mini:p-2">
      <h1 className="text-center font-display text-[calc(7.5*var(--vh))] leading-none text-or">{hidden ? '🤫 Suspense…' : '🏆 Classement'}</h1>
      {hidden ? (
        <div className="grid flex-1 place-items-center text-center text-4xl">Le classement reste secret jusqu’au podium !</div>
      ) : (
        <>
          <div data-fit className="min-h-0 flex-1 overflow-auto p-1"><AnimatedRanking key={room.meta.questionIndex} room={room} space={(teams.length ? 50 : 63) - (between ? 9 : 0)} /></div>
          <TeamStrip teams={teams} players={room.players ?? {}} />
        </>
      )}
      {between && <ShowProgress room={room} />}
      <NextCountdown room={room} label={between ? 'Prochain jeu' : 'Question suivante'} />
    </div>
  );
}

export const finalTrophies = (room: RoomState) =>
  computeTrophies(Object.values(room.history ?? {}), room.players ?? {});

/** « 🌍 Quiz Culture G · 12 questions », ou le programme de la « Grande Soirée ». */
export function gameSummary(room: RoomState): string {
  if (room.meta.show) return `🎪 Grande Soirée : ${room.meta.show.steps.length} jeux · ${Object.keys(room.history ?? {}).length} questions`;
  const m = MODES.find((x) => x.id === room.meta.activeMode);
  return `${m ? `${tx(m.emoji)} ${tx(m.label)} · ` : ''}${room.meta.totalQuestions} questions`;
}

export function summaryText(full: RoomState): string {
  const room = rankedRoom(full);
  const cheaters = cheatersOf(full);
  const players = sortedPlayers(room).sort((a, b) => b[1].score - a[1].score);
  const date = new Date().toLocaleDateString('fr-FR');
  const trophies = finalTrophies(room);
  const teams = teamRanking(room.players ?? {});
  return [
    `${themeById(currentTheme()).emoji} ${fullTitle(currentTheme())} — ${date}`,
    gameSummary(room),
    '',
    ...players.map(([, p], i) => `${i + 1}. ${p.name} — ${p.score} pts`),
    ...(cheaters.length ? [`🚨 Hors classement pour triche : ${cheaters.map(([, p]) => p.name).join(', ')}`] : []),
    ...(teams.length ? ['', 'Équipes (moyenne par joueur) :'] : []),
    ...teams.map((t, i) => `${i + 1}. ${t.name} — ${t.average} pts`),
    ...(trophies.length ? ['', 'Trophées :'] : []),
    ...trophies.map((t) => `${t.emoji} ${t.title} : ${t.winners.map((id) => room.players?.[id]?.name).join(' & ')} (${t.detail})`),
  ].join('\n');
}

export function HostFinal({ room, actions, step, onEnd }: { room: RoomState; actions: HostActions; step: FinalStep; onEnd: () => void }) {
  return step === 'done' ? <FinalResults full={room} actions={actions} onEnd={onEnd} /> : <FinalSuspense room={rankedRoom(room)} step={step} />;
}

function FinalResults({ full, actions, onEnd }: { full: RoomState; actions: HostActions; onEnd: () => void }) {
  const room = rankedRoom(full);
  const cheaters = cheatersOf(full);
  const trophies = finalTrophies(room);
  const top = sortedPlayers(room).sort((a, b) => b[1].score - a[1].score);
  const podium = [top[1], top[0], top[2]];
  const teams = teamRanking(room.players ?? {});
  // Équipes ou nombreux trophées : podium plus bas, équipes à sa droite, pour que tout tienne sans défiler.
  const compact = teams.length > 0 || trophies.length > 4;
  const heights = compact ? ['h-24', 'h-32', 'h-20'] : ['h-28', 'h-36', 'h-24'];
  const exportSummary = async () => {
    // Texte court dans le presse-papier (WhatsApp…) + page souvenirs imprimable.
    try {
      await navigator.clipboard.writeText(summaryText(full));
    } catch { /* presse-papier indisponible */ }
    downloadBlob(new Blob([summaryHtml(full)], { type: 'text/html' }), `souvenirs-soiree-${new Date().toISOString().slice(0, 10)}.html`);
  };
  return (
    <div className={`flex h-full flex-col px-8 [@media(max-height:820px)]:gap-3 [@media(max-height:820px)]:py-4 ${compact ? 'gap-3 py-5' : 'gap-6 py-8'}`}>
      <Confetti />
      <h1 className={`text-center font-display leading-none text-or ${compact ? 'text-6xl' : 'text-7xl'} [@media(max-height:820px)]:text-5xl`}>{full.meta.show && top[0] ? `🏆 Champion de la soirée : ${top.filter(([, p]) => p.score === top[0][1].score).map(([, p]) => p.name).join(' & ')} !` : '🎉 Bravo à tous !'}</h1>
      <div className="flex items-center justify-center gap-10">
      <div className="flex items-end justify-center gap-8">
        {podium.map((entry, i) =>
          entry ? (
            <div key={entry[0]} className={`flex flex-col items-center animate-pop [@media(max-height:820px)]:gap-0.5 ${compact ? 'w-60 gap-0.5' : 'w-72 gap-2'}`} style={{ animationDelay: `${[400, 900, 0][i]}ms` }}>
              <div className="text-3xl font-bold" style={{ color: nameColor(entry[1].color) }}>{entry[1].name}</div>
              <div className="text-2xl tabular-nums">{entry[1].score} pts</div>
              <Character player={entry[1]} height={(i === 1 ? 230 : 180) * (compact ? 0.72 : 1)} pose={i === 1 ? 'danse' : 'repos'} className="relative z-10 -mb-3" />
              <GiftStep i={i} small={compact} className={heights[i]}>{medalOf(entry[1], top)}</GiftStep>
            </div>
          ) : <div key={i} className={compact ? 'w-60' : 'w-72'} />,
        )}
      </div>
      {teams.length > 0 && <div className="min-w-0 max-w-2xl flex-1"><TeamStrip teams={teams} players={room.players ?? {}} cols={teams.length > 3 ? 2 : 1} /></div>}
      </div>
      {trophies.length > 0 ? (
        <div data-fit className="grid flex-1 auto-rows-min grid-cols-4 gap-3 overflow-auto">
          {trophies.map((t, i) => (
            <div key={t.id} className="card animate-pop flex items-center gap-3 p-3" style={{ animationDelay: `${1200 + i * 250}ms` }}>
              <div className="text-5xl">{t.emoji}</div>
              <div className="min-w-0">
                <div className="font-display text-2xl leading-tight text-or">{t.title}</div>
                <div className="truncate text-lg font-bold">{t.winners.map((id) => room.players?.[id]?.name).filter(Boolean).join(' & ')}</div>
                <div className="truncate text-sm opacity-70">{t.detail}</div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Le podium montre déjà les 3 premiers : la suite tient en petites cartes, sans défilement. */
        <div data-fit className="grid flex-1 auto-rows-min grid-cols-5 content-center gap-2 overflow-auto">
          {top.slice(3).map(([id, p], i) => (
            <div key={id} className="flex items-center gap-2 rounded-2xl bg-sapin/75 px-3 py-1.5 ring-1 ring-white/10">
              <span className="text-xl font-black text-or">{i + 4}</span>
              <Avatar player={p} size={32} />
              <span className="min-w-0 flex-1 truncate text-lg font-bold" style={{ color: nameColor(p.color) }}>{p.name}</span>
              <span className="text-lg font-black tabular-nums">{p.score}</span>
            </div>
          ))}
        </div>
      )}
      {cheaters.length > 0 && (
        <div className="text-center text-xl font-bold">🚨 Hors classement pour triche : {cheaters.map(([, p]) => p.name).join(', ')}</div>
      )}
      <div className="flex flex-wrap justify-center gap-4">
        <button className="btn-ghost px-6 py-3 text-xl" onClick={exportSummary} title="Télécharge une page souvenirs imprimable (et copie le texte)">📄 Exporter le résumé</button>
        <button className="btn-ghost px-6 py-3 text-xl" onClick={async () => downloadBlob(await souvenirPhoto(room), souvenirName())} title="Télécharge une image avec le podium et toutes les têtes">📸 Photo souvenir</button>
        <button className="btn-or px-6 py-3 text-xl" onClick={() => actions.backToMenu(true)}>Rejouer en gardant les scores</button>
        <button className="btn-rouge px-6 py-3 text-xl" onClick={() => actions.backToMenu(false)}>Rejouer à zéro</button>
        <button className="btn-ghost px-6 py-3 text-xl" onClick={onEnd} title="Efface la salle et les selfies du serveur">🧹 Terminer la soirée</button>
      </div>
    </div>
  );
}
