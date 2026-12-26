import { Character } from '../components/Character';
import { useAccount } from '../lib/account';
import { coinsOf } from '../utils/economy';
import { cleanCharacter } from '../utils/look';
import { CoinReward, useCoinReward } from './CoinReward';
import { Coins, Wardrobe } from './Wardrobe';
import { useEffect, useRef, useState } from 'react';
import {
  BASE_POINTS, BET_STEPS, COMMENT_MAX, FAMILLE_KINDS, FREE_TEXT_MAX, JOKERS, ROUND_TYPES, REACTION_COOLDOWN_MS, REACTION_EMOJIS,
  BETISIER_UNANIMITY_BONUS, MODES, GUESS_FOOLED_POINTS, GUESS_PHOTO_MAX_SIDE, GUESS_PHOTO_QUALITY, GUESS_POINTS, VOTE_POINTS,
} from '../config/gameConfig';
import { answerForBlank, inspirationFor, isPhotoId, splitBlank } from '../utils/betisier';
import { GUESS_PREFIX, shrinkImage } from '../lib/photoStore';
import { backend } from '../lib/backend';
import { serverNow, useFinalStep, useServerNow } from '../lib/hooks';
import { canSkip, eligibleActiveIds, rankedRoom, roomPath, skipStatus, sortedPlayers } from '../lib/room';
import type { Difficulty, JokerId, Player, RoomState, Submission } from '../types';
import { Garland, ShakingGift } from '../components/Decor';
import { Avatar, Confetti, PauseOverlay, formatPts, nameColor } from '../components/ui';
import { canHide, parseSelfieId } from '../utils/selfies';
import { Faces } from '../components/Teams';
import { winnerShown } from '../utils/finale';
import { teamOf, teamRanking } from '../utils/teams';
import { SouvenirCard } from './SouvenirCard';
import { PlayerBluffAnswer, PlayerBluffAuthor, PlayerBluffResult, PlayerBluffWrite } from './PlayerBluff';
import { PlayerEstimateAnswer, PlayerEstimateResult } from './PlayerEstimate';
import { tx } from '../lib/theme';
import { nextStep } from '../utils/show';
import { TeamPicker } from './TeamPicker';
import { formatEstimate } from '../utils/estimation';
import { rankMoves } from '../utils/rankMoves';
import { betAmount, wheelEvent } from '../utils/modifiers';

const DIFFS: { id: Difficulty; label: string; desc: string; emoji: string; papier: string }[] = [
  { id: 'cash', label: 'Cash', desc: 'Sans aide, réponse libre', emoji: '💰', papier: '#b8283a' },
  { id: 'carre', label: 'Carré', desc: '4 propositions', emoji: '🟦', papier: '#23698f' },
  { id: 'duo', label: 'Duo', desc: '2 propositions', emoji: '✌️', papier: '#1b7a56' },
];

/** Un papier cadeau par proposition. */
const PAPIERS = ['#b8283a', '#1b7a56', '#23698f', '#a8551c'];

export function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-6 text-center">{children}</div>;
}

function MiniTimer({ room }: { room: RoomState }) {
  const now = useServerNow(250);
  const raw = room.meta.paused ? room.meta.remainingMsOnPause ?? 0 : Math.max(0, (room.meta.phaseEndsAt ?? now) - now);
  // Lecture de la question par le narrateur : le chrono reste plein en attendant.
  const q = room.currentQuestion;
  const total = room.meta.phase === 'QUESTION' && q ? (q.timerSeconds ?? room.settings.timerSeconds) * 1000 : Infinity;
  const left = Math.min(total, raw);
  const secs = Math.ceil(left / 1000);
  return (
    <div className={`text-3xl font-black leading-none tabular-nums ${secs <= 5 ? 'text-canneberge' : secs <= 10 ? 'text-orange-400' : 'text-or'}`}>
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
  const [chosen, setDifficultyState] = useState<Difficulty | null>(() => sessionStorage.getItem(key) as Difficulty | null);
  // 🎡 Cash Obligatoire : pas de choix, tout le monde répond en Cash.
  const difficulty: Difficulty | null = q.modifier === 'cash_only' ? 'cash' : chosen;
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
          <button key={d.id} className="cadeau flex min-h-[80px] items-center gap-4 px-5 text-left" style={{ ['--papier' as string]: d.papier }} onClick={() => choose(d.id)}>
            <span className="text-4xl">{d.emoji}</span>
            <span className="flex-1">
              <span className="block text-2xl">{d.label}</span>
              <span className="block text-sm font-semibold">{d.desc}</span>
            </span>
            <span className="rounded-full bg-or px-3 py-1 text-xl font-black text-sapin">{BASE_POINTS[d.id]}</span>
          </button>
        ))}
      </div>
    );
  }

  if (difficulty === 'cash') {
    return (
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <div className="text-center text-sm opacity-80">{q.modifier === 'cash_only' ? '🎡 Cash obligatoire' : '💰 Cash'} — tape ta réponse</div>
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
      {options.map((o, i) => (
        <button key={o} className="cadeau min-h-[68px] px-4 py-2 text-xl" style={{ ['--papier' as string]: PAPIERS[i % PAPIERS.length] }} disabled={sent} onClick={() => send(o)}>{o}</button>
      ))}
    </div>
  );
}

function PlayerButton({ p, onClick, selected = false, disabled = false }: { p: Player; onClick: () => void; selected?: boolean; disabled?: boolean }) {
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      className={`btn-ghost flex min-h-[60px] items-center gap-3 px-3 text-left text-lg ${selected ? 'ring-4 ring-or' : ''}`}
      style={{ borderLeft: `6px solid ${p.color}` }}
    >
      <Avatar player={p} size={40} />
      <span className="truncate">{p.name}</span>
    </button>
  );
}

/** Jokers à usage unique (un seul par manche). */
function JokerPicker({ me, enabled, value, onChange }: { me: Player; enabled: boolean; value: JokerId | null; onChange: (j: JokerId | null) => void }) {
  if (!enabled) return null;
  const available = JOKERS.filter((j) => me.jokers?.[j.id]);
  if (!available.length) return <div className="text-center text-xs opacity-60">Plus de jokers disponibles</div>;
  return (
    <div>
      <div className="mb-1 text-sm opacity-80">Jouer un joker ? <span className="opacity-60">(usage unique)</span></div>
      <div className="grid grid-cols-3 gap-2">
        {available.map((j) => (
          <button
            key={j.id}
            type="button"
            onClick={() => onChange(value === j.id ? null : j.id)}
            className={`min-h-[64px] rounded-2xl px-1 py-2 text-xs font-bold ${value === j.id ? 'bg-[#8f5cc2] ring-4 ring-creme' : 'bg-white/10'}`}
          >
            <div className="text-2xl">{j.emoji}</div>
            {tx(j.label)}
          </button>
        ))}
      </div>
      {value && <div className="mt-1 text-center text-xs opacity-80">{JOKERS.find((j) => j.id === value)?.desc}</div>}
    </div>
  );
}

/** vote_classic, dossier, vote_double : choix → (pronostic) → justification + joker → Valider. */
function VoteAnswer({ room, me, playerId, submit }: { room: RoomState; me: Player; playerId: string; submit: (s: Omit<Submission, 'submittedAt'>) => void }) {
  const q = room.currentQuestion!;
  const [target, setTarget] = useState<string | null>(null);
  const [guess, setGuess] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [joker, setJoker] = useState<JokerId | null>(null);
  const [sent, setSent] = useState(false);
  const players = room.players ?? {};
  const eligible = eligibleActiveIds(room);
  const list = (allowSelf: boolean) => sortedPlayers(room).filter(([id]) => eligible.includes(id) && (allowSelf || id !== playerId));
  const cols = eligible.length > 6 ? 'grid-cols-2' : 'grid-cols-1';

  if (!target) {
    return (
      <div className="flex flex-col gap-2">
        {q.kind === 'vote_double' && <div className="text-center text-sm opacity-80">1/2 — Ton vote personnel</div>}
        <div className={`grid gap-2 ${cols}`}>
          {list(room.settings.allowSelfVote).map(([id, p]) => <PlayerButton key={id} p={p} onClick={() => setTarget(id)} />)}
        </div>
      </div>
    );
  }
  if (q.kind === 'vote_double' && !guess) {
    return (
      <div className="flex flex-col gap-2">
        <div className="text-center text-sm opacity-80">2/2 — 🔮 Qui aura la majorité des votes ? (+{VOTE_POINTS.guess * (q.isFinale ? 2 : 1) * (q.boost ?? 1)})</div>
        <div className={`grid gap-2 ${cols}`}>
          {list(true).map(([id, p]) => <PlayerButton key={id} p={p} onClick={() => setGuess(id)} />)}
        </div>
        <button className="btn-ghost py-2 text-sm" onClick={() => setTarget(null)}>← Changer mon vote</button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl bg-white/10 p-3 text-center">
        Ton vote : <b style={{ color: nameColor(players[target]?.color) }}>{players[target]?.name}</b>
        {guess && <> · Pronostic : <b style={{ color: nameColor(players[guess]?.color) }}>{players[guess]?.name}</b></>}
        <button className="ml-2 text-sm underline opacity-70" onClick={() => { setTarget(null); setGuess(null); }}>modifier</button>
      </div>
      <div>
        <div className="mb-1 text-sm opacity-80">Une justification ? <span className="opacity-60">(facultatif)</span></div>
        <input
          className="w-full rounded-2xl bg-creme px-4 py-3 text-lg text-sapin outline-none ring-or focus:ring-4"
          maxLength={COMMENT_MAX}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Parce que…"
        />
        <div className="text-right text-xs opacity-60">{comment.length}/{COMMENT_MAX}</div>
      </div>
      <JokerPicker me={me} enabled={room.settings.jokersEnabled} value={joker} onChange={setJoker} />
      <button
        className="btn-or min-h-[60px] text-2xl"
        disabled={sent}
        onClick={() => {
          setSent(true);
          submit({ targetId: target, guessId: guess, comment: comment.trim() || null, jokerUsed: joker });
        }}
      >
        Valider
      </button>
    </div>
  );
}

/* ---- À qui la photo ? -------------------------------------------- */

const myPhotosKey = (code: string, pid: string) => `gsn_my_photos_${code}_${pid}`;
/** Photos envoyées depuis ce téléphone (pour reconnaître les siennes pendant le jeu). */
function myPhotoIds(code: string, pid: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(myPhotosKey(code, pid)) || '[]');
  } catch {
    return [];
  }
}
function rememberPhoto(code: string, pid: string, id: string) {
  localStorage.setItem(myPhotosKey(code, pid), JSON.stringify([...myPhotoIds(code, pid), id].slice(-30)));
}
const blobToDataUrl = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(b);
  });

/** Dépôt : choisir ses photos dans la galerie, les vérifier, puis les envoyer. */
function PlayerPhotoDrop({ code, room, playerId, per }: { code: string; room: RoomState; playerId: string; per: number }) {
  const confirmed = room.photoCounts?.[playerId] ?? 0;
  const [picked, setPicked] = useState<{ file: File; url: string }[]>([]);
  const [sent, setSent] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const done = Math.max(confirmed, sent);
  const remaining = Math.max(0, per - done);
  // Libère les aperçus quand l'écran disparaît.
  const previews = useRef<string[]>([]);
  useEffect(() => () => previews.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const choose = (files: FileList | null) => {
    if (!files) return;
    const slots = remaining - picked.length;
    const next = [...files].filter((f) => f.type.startsWith('image/')).slice(0, Math.max(0, slots));
    const added = next.map((file) => ({ file, url: URL.createObjectURL(file) }));
    previews.current.push(...added.map((a) => a.url));
    setPicked((list) => [...list, ...added]);
    setError(null);
  };
  const send = async () => {
    setBusy(true);
    setError(null);
    let ok = 0;
    for (const { file } of picked) {
      try {
        const data = await blobToDataUrl(await shrinkImage(file, GUESS_PHOTO_MAX_SIDE, GUESS_PHOTO_QUALITY));
        const id = `${GUESS_PREFIX}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
        rememberPhoto(code, playerId, id);
        await backend.set(`${roomPath(code)}/photoUploads/${playerId}/${id}`, { data, at: serverNow() });
        ok++;
      } catch {
        setError('Une photo n’a pas pu être envoyée (format non pris en charge ?). Essaie une autre photo.');
      }
    }
    navigator.vibrate?.(30);
    setSent((n) => Math.max(n, done) + ok);
    setPicked([]);
    setBusy(false);
  };

  if (remaining === 0) {
    return (
      <Center>
        <div className="text-6xl">🤫</div>
        <div className="text-2xl font-bold">Tes {per} photo{per > 1 ? 's sont envoyées' : ' est envoyée'} !</div>
        <div className="opacity-70">Ne dis rien à personne… Regarde la TV, on attend les autres.</div>
      </Center>
    );
  }
  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="text-center font-display text-4xl text-or">📸 Choisis {remaining} photo{remaining > 1 ? 's' : ''}</div>
      <div className="rounded-2xl bg-white/5 p-3 text-sm leading-snug">
        😏 Prends des photos <b>surprenantes</b> : chaque joueur qui ne devine pas qu’elles sont à toi te rapporte des points.
        <br />🔒 Évite les photos trop privées : elles s’afficheront en grand sur la TV.
      </div>
      {picked.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {picked.map((p, i) => (
            <div key={p.url} className="relative aspect-square overflow-hidden rounded-xl bg-black/30">
              <img src={p.url} alt="" className="h-full w-full object-cover" />
              <button
                className="absolute right-1 top-1 h-7 w-7 rounded-full bg-canneberge text-sm font-bold"
                onClick={() => setPicked((list) => list.filter((_, j) => j !== i))}
                disabled={busy}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
      {picked.length < remaining && (
        <label className={`btn-ghost flex min-h-[60px] cursor-pointer items-center justify-center text-xl ${busy ? 'opacity-50' : ''}`}>
          🖼️ {picked.length ? 'Ajouter une photo' : 'Choisir dans ma galerie'}
          <input type="file" accept="image/*" multiple className="hidden" disabled={busy} onChange={(e) => { choose(e.target.files); e.target.value = ''; }} />
        </label>
      )}
      {error && <div className="text-center text-sm text-canneberge">{error}</div>}
      <button className="btn-or min-h-[60px] text-2xl" disabled={busy || picked.length === 0} onClick={() => void send()}>
        {busy ? 'Envoi…' : `Envoyer ${picked.length || ''} photo${picked.length > 1 ? 's' : ''}`}
      </button>
      {done > 0 && <div className="text-center text-sm opacity-70">✅ {done} déjà envoyée{done > 1 ? 's' : ''}</div>}
    </div>
  );
}

/** Deviner le propriétaire (ou faire semblant si c'est sa propre photo). */
function WhoseAnswer({ room, playerId, code, submit }: {
  room: RoomState; playerId: string; code: string; submit: (s: Omit<Submission, 'submittedAt'>) => void;
}) {
  const q = room.currentQuestion!;
  const [sent, setSent] = useState(false);
  const selfies = q.mode === 'selfies';
  const mine = selfies ? parseSelfieId(q.id)?.playerId === playerId : myPhotoIds(code, playerId).includes(q.id);
  const others = sortedPlayers(room).filter(([id, p]) => id !== playerId && p.active && q.eligible[id] && (!selfies || canHide(p)));
  return (
    <div className="flex flex-col gap-2">
      {mine ? (
        <div className="rounded-2xl bg-or/25 p-3 text-center">
          <div className="text-xl font-bold">{selfies ? '🤫 C’est TOI !' : '🤫 C’est TA photo !'}</div>
          <div className="text-sm">Fais semblant de chercher : choisis quelqu’un pour brouiller les pistes (ça ne compte pas).</div>
        </div>
      ) : (
        <div className="text-center text-sm opacity-80">{selfies ? 'Qui est-ce ? Vite, mais un seul essai !' : `À qui est cette photo ? (+${GUESS_POINTS * (q.isFinale ? 2 : 1) * (q.boost ?? 1)} si tu trouves)`}</div>
      )}
      <div className="grid grid-cols-2 gap-2">
        {others.map(([id, p]) => (
          <button
            key={id}
            disabled={sent}
            className="btn-ghost flex min-h-[64px] items-center gap-2 px-3 py-2 text-left"
            onClick={() => {
              setSent(true);
              submit({ targetId: id });
            }}
          >
            <Avatar player={selfies ? { ...p, photo: null } : p} size={36} />
            <span className="truncate text-lg font-bold" style={{ color: nameColor(p.color) }}>{p.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Énoncé avec trou (téléphone). */
function PhoneBlank({ prompt, answer }: { prompt: string; answer?: string }) {
  const parts = splitBlank(prompt);
  if (!parts) return <>{prompt}</>;
  return (
    <>
      {parts[0]}
      {answer ? (
        <span className="mx-1 rounded-lg bg-or px-2 text-sapin">{answerForBlank(prompt, answer)}</span>
      ) : (
        <span className="mx-1 inline-block min-w-16 rounded border-b-4 border-or bg-or/30">&nbsp;</span>
      )}
      {parts[1]}
    </>
  );
}

/** Bêtisier : pistes d'inspiration, une à la fois. */
function Inspiration({ ideas, seed }: { ideas?: string[]; seed: string }) {
  const [n, setN] = useState(0);
  const list = inspirationFor(ideas, seed);
  return (
    <div className="flex flex-col gap-2">
      {list.slice(0, n).map((idea, i) => (
        <div key={i} className="animate-pop rounded-xl bg-or/15 px-3 py-2 text-sm">💡 {idea}</div>
      ))}
      {n < list.length && (
        <button type="button" className="btn-ghost py-2 text-sm" onClick={() => setN(n + 1)}>
          {n === 0 ? '💡 Inspire-moi !' : '💡 Une autre piste'}
        </button>
      )}
    </div>
  );
}

/** free_text, étape 1 : écrire sa réponse. */
function FreeTextWrite({ submit, betisier }: {
  submit: (s: Omit<Submission, 'submittedAt'>) => void;
  betisier?: { ideas?: string[]; seed: string };
}) {
  const [text, setText] = useState('');
  const [sent, setSent] = useState(false);
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (!text.trim() || sent) return; setSent(true); submit({ freeText: text.trim() }); }}>
      <div>
        <textarea
          autoFocus
          rows={3}
          className="w-full resize-none rounded-2xl bg-creme px-4 py-3 text-xl font-bold text-sapin outline-none ring-or focus:ring-4"
          maxLength={FREE_TEXT_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={betisier ? 'Complète la phrase… fais rire tout le monde !' : 'Ta réponse la plus drôle…'}
        />
        <div className="text-right text-xs opacity-60">{text.length}/{FREE_TEXT_MAX}</div>
      </div>
      {betisier ? <Inspiration ideas={betisier.ideas} seed={betisier.seed} /> : <div className="text-center text-xs opacity-60">Pas de joker sur la réponse libre.</div>}
      <button type="submit" className="btn-or min-h-[60px] text-2xl" disabled={sent || !text.trim()}>Valider</button>
    </form>
  );
}

/** free_text, étape 2 : voter pour la meilleure réponse (auto-vote bloqué). */
function FreeTextVote({ room, playerId, code }: { room: RoomState; playerId: string; code: string }) {
  const [sent, setSent] = useState(false);
  const authors = room.freeAuthors ?? {};
  const answers = (room.currentQuestion?.freeAnswers ?? []).filter((a) => authors[a.id] !== playerId);
  const vote = (aid: string) => {
    if (sent) return;
    setSent(true);
    navigator.vibrate?.(30);
    backend.set(`${roomPath(code)}/currentVotes/${playerId}`, aid);
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="text-center text-sm opacity-80">🗳️ Vote pour la meilleure réponse</div>
      {answers.map((a) => (
        <button key={a.id} disabled={sent} className="btn-ghost min-h-[60px] px-4 py-3 text-left text-lg" onClick={() => vote(a.id)}>
          « {a.text} »
        </button>
      ))}
    </div>
  );
}


/** Réactions emoji en direct (1 envoi / 0,5 s). */
function ReactionBar({ code, playerId }: { code: string; playerId: string }) {
  const last = useRef(0);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  useEffect(() => () => {
    if (flashTimer.current) clearTimeout(flashTimer.current);
  }, []);
  const send = (emoji: string) => {
    const now = serverNow();
    if (now - last.current < REACTION_COOLDOWN_MS) return;
    last.current = now;
    backend.push(`${roomPath(code)}/reactions`, { playerId, emoji, ts: now });
    setFlash(emoji);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 300);
  };
  return (
    <div className="flex justify-around bg-sapin/90 px-2 py-2 backdrop-blur">
      {REACTION_EMOJIS.map((e) => (
        <button key={e} className={`h-12 w-12 rounded-full text-3xl transition active:scale-125 ${flash === e ? 'scale-125' : ''}`} onClick={() => send(e)}>
          {e}
        </button>
      ))}
    </div>
  );
}

/** Classement complet : tout le monde, du 1er au dernier, sa propre ligne en doré. */
function PhoneRanking({ ranking, playerId, moves }: { ranking: [string, Player][]; playerId: string; moves: Record<string, number> | null }) {
  return (
    <ol className="flex w-full flex-col gap-1.5 text-left">
      {ranking.map(([id, p], i) => {
        const mine = id === playerId;
        return (
          <li key={id} className={`flex items-center gap-3 rounded-2xl px-3 py-1.5 ${mine ? 'bg-or text-sapin' : 'bg-sapin/75 ring-1 ring-white/10'}`}>
            <span className={`w-8 shrink-0 text-center text-xl font-black ${mine ? '' : 'text-or'}`}>{['🥇', '🥈', '🥉'][i] ?? i + 1}</span>
            <Avatar player={p} size={34} />
            <span className="min-w-0 flex-1 truncate text-lg font-bold" style={mine ? undefined : { color: nameColor(p.color) }}>{p.cheater && '🚨 '}{p.name}</span>
            {!!moves?.[id] && <span className={`shrink-0 text-sm font-black ${mine ? '' : moves[id] > 0 ? 'text-houx' : 'text-canneberge'}`}>{moves[id] > 0 ? `▲${moves[id]}` : `▼${-moves[id]}`}</span>}
            <span className="shrink-0 font-black tabular-nums">{p.score.toLocaleString('fr-FR')} pts</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Classement des équipes (moyenne par joueur), sous le classement individuel. */
function PhoneTeams({ room, playerId }: { room: RoomState; playerId: string }) {
  const players = room.players ?? {};
  const teams = teamRanking(players);
  if (!teams.length) return null;
  return (
    <div className="w-full pt-2 text-left">
      <h2 className="mb-2 font-display text-3xl text-or">Les équipes</h2>
      <ol className="flex flex-col gap-1.5">
        {teams.map((t, i) => {
          const mine = t.name === teamOf(players[playerId]);
          return (
            <li key={t.name} className={`flex items-center gap-3 rounded-2xl px-3 py-2 ${mine ? 'bg-or text-sapin' : 'bg-sapin/75 ring-1 ring-white/10'}`}>
              <span className="w-8 shrink-0 text-center text-xl font-black">{['🥇', '🥈', '🥉'][i] ?? i + 1}</span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="truncate text-lg font-bold">{t.name}</span>
                <Faces ids={t.members} players={players} size={26} />
              </span>
              <span className="shrink-0 text-right font-black tabular-nums">{t.average.toLocaleString('fr-FR')} pts<span className="block text-xs font-bold opacity-80">par joueur</span></span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Bouton « Passer » : quand tous les joueurs ont appuyé, la TV passe à la suite. */
function SkipButton({ code, room, playerId }: { code: string; room: RoomState; playerId: string }) {
  const skip = skipStatus(room);
  const pressed = room.skipVotes?.[playerId] === skip.key;
  const toggle = () => {
    navigator.vibrate?.(30);
    backend.set(`${roomPath(code)}/skipVotes/${playerId}`, pressed ? null : skip.key);
  };
  return (
    <div className="bg-linear-to-t from-sapin/90 from-60% to-transparent px-4 pt-6 pb-3">
      <button className={`${pressed ? 'btn-ghost' : 'btn-or'} w-full py-3 text-lg font-bold`} onClick={toggle}>
        {pressed ? `✅ En attente des autres (${skip.done}/${skip.total})` : `⏭️ Passer (${skip.done}/${skip.total})`}
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* v2 : Roue du Père Noël et mises de la finale                        */
/* ------------------------------------------------------------------ */

function PlayerWheel({ room }: { room: RoomState }) {
  const now = useServerNow(250);
  const w = room.meta.wheel;
  if (!w) return <Center><div className="text-xl">Regarde la TV 📺</div></Center>;
  const ev = wheelEvent(w.segments[w.resultIndex]);
  if (now < w.spinStartedAt + w.spinMs || !ev)
    return <Center><div className="animate-spin text-8xl [animation-duration:1.2s]">🎡</div><div className="text-2xl font-bold text-or">{tx('La roue du Père Noël tourne…')}</div><div className="opacity-70">Regarde la TV 📺</div></Center>;
  return (
    <Center>
      <div className="animate-pop text-8xl">{ev.emoji}</div>
      <div className="font-display text-4xl" style={{ color: nameColor(ev.color) }}>{ev.label}</div>
      <div className="text-lg">{ev.desc}</div>
      <div className="opacity-70">Pour la question {w.target + 1}</div>
    </Center>
  );
}

function PlayerBet({ code, room, playerId, me }: { code: string; room: RoomState; playerId: string; me: Player }) {
  const bet = room.bets?.[playerId];
  const [pct, setPct] = useState(50);
  const hidden = room.settings.hideLeaderboardBeforeFinal;
  const amount = (p: number) => (hidden ? `${p} %` : `${betAmount(me.score, p)} pts`);
  if (bet)
    return (
      <Center>
        <div className="text-6xl">🔒</div>
        <div className="font-display text-4xl leading-tight">Mise verrouillée : {bet.pct} %</div>
        {!hidden && <div className="text-xl text-or">{betAmount(me.score, bet.pct)} pts en jeu</div>}
        <div className="opacity-70">La dernière question arrive…</div>
      </Center>
    );
  const send = () => {
    navigator.vibrate?.(30);
    backend.set(`${roomPath(code)}/bets/${playerId}`, { pct, at: serverNow() });
  };
  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex items-center justify-between">
        <span className="font-display text-3xl text-or">💣 Tout ou Rien</span>
        <MiniTimer room={room} />
      </div>
      <div className="text-center opacity-90">
        Combien de ton score mises-tu sur la dernière question ? Bonne réponse : tu gagnes ta mise. Mauvaise : tu la perds !
      </div>
      {me.score <= 0 && <div className="text-center text-sm text-or">Ton score est à 0 : ta mise ne rapporte rien… mais elle ne coûte rien non plus !</div>}
      <div className="grid grid-cols-3 gap-2">
        {BET_STEPS.map((p) => (
          <button key={p} className={`min-h-[60px] rounded-2xl text-xl font-bold transition ${pct === p ? 'bg-or text-sapin' : 'bg-white/10'}`} onClick={() => setPct(p)}>
            {p === 100 ? 'Tapis' : `${p} %`}
          </button>
        ))}
      </div>
      <input type="range" min={0} max={100} step={5} value={pct} onChange={(e) => setPct(Number(e.target.value))} className="accent-[#e6b85c]" aria-label="Pourcentage misé" />
      <div className="text-center text-3xl font-black">{pct} % <span className="text-or">· {amount(pct)}</span></div>
      <button className="btn-or min-h-[64px] text-2xl" onClick={send}>🔒 Valider ma mise</button>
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
  const voteStep = q?.kind === 'free_text' && room.meta.step === 'vote';
  const showStep = q?.kind === 'free_text' && room.meta.step === 'show';
  const betisier = q?.mode === 'betisier';
  const mySub = room.currentSubmissions?.[playerId];
  const myVote = room.currentVotes?.[playerId];
  const myResult = room.reveal?.results?.[playerId];
  // Classement final : sans les tricheurs désignés par l'hôte.
  const standings = phase === 'FINAL_AWARDS' ? rankedRoom(room) : room;
  const ranking = sortedPlayers(standings).sort((a, b) => b[1].score - a[1].score);
  const myRank = ranking.findIndex(([id]) => id === playerId) + 1;

  // Podium à suspense : le téléphone n'affiche rien avant la TV.
  const finalStep = useFinalStep(room, 700);
  const suspense = finalStep !== null && !winnerShown(finalStep);

  const { status, wallet } = useAccount();
  const [shopping, setShopping] = useState(false);
  const pay = useCoinReward(code, room, playerId, phase === 'FINAL_AWARDS' && !suspense);
  // Le personnage affiché sur la TV suit celui de l'atelier.
  const mine = JSON.stringify(cleanCharacter(wallet.character));
  const onTv = me.character ? JSON.stringify(cleanCharacter(me.character)) : null;
  useEffect(() => {
    if (status !== 'loading' && mine !== onTv) void backend.set(`${roomPath(code)}/players/${playerId}/character`, JSON.parse(mine));
  }, [status, mine, onTv, code, playerId]);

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
    body = <Center><div className="text-6xl">💤</div><div className="font-display text-4xl leading-tight">Le maître du jeu t’a mis en pause</div><div className="opacity-70">Tu reviendras dans la partie dès qu’il te réactivera.</div></Center>;
  } else if (phase === 'LOBBY' || phase === 'MODE_MENU') {
    body = (
      <Center>
        <button className="flex flex-col items-center gap-2" onClick={() => setShopping(true)}>
          <Character player={me} height={210} />
          <span className="btn-or px-6 py-3 text-lg">🛍️ Mon perso · <Coins n={coinsOf(wallet)} /></span>
        </button>
        <div className="font-display text-5xl" style={{ color: nameColor(me.color) }}>{me.name}</div>
        <div className="opacity-70">{phase === 'LOBBY' ? 'Regarde la TV, la partie va bientôt commencer…' : 'L’hôte choisit le prochain jeu…'}</div>
        {!me.photo && <button className="btn-or mt-4 px-6 py-3 text-lg" onClick={onEdit}>🤳 Ajouter mon selfie</button>}
        <button className="btn-ghost px-5 py-3" onClick={onEdit}>✏️ Modifier mon profil</button>
        <TeamPicker code={code} room={room} playerId={playerId} />
      </Center>
    );
  } else if (phase === 'PHOTO_DROP') {
    const per = Math.max(1, Math.min(5, room.settings.photoGuessCount ?? 3));
    body = <PlayerPhotoDrop key={room.meta.roundIndex} code={code} room={room} playerId={playerId} per={per} />;
  } else if (phase === 'BLUFF_WRITE') {
    body = <PlayerBluffWrite key={room.meta.roundIndex} code={code} room={room} playerId={playerId} timer={<MiniTimer room={room} />} />;
  } else if (phase === 'WHEEL') {
    body = <PlayerWheel room={room} />;
  } else if (phase === 'FINALE_BET') {
    body = <PlayerBet key={room.meta.questionIndex} code={code} room={room} playerId={playerId} me={me} />;
  } else if (phase === 'INTRO_ROUND') {
    body = <Center><div className="font-display text-5xl leading-tight text-balance text-or">{room.meta.introTitle}</div><div className="text-lg opacity-80">{room.meta.introSubtitle}</div><div className="mt-4 opacity-70">Regarde la TV 📺</div></Center>;
  } else if (phase === 'QUESTION' && q) {
    const mt = ROUND_TYPES.find((t) => t.id === q.musicType);
    if (!q.eligible[playerId]) {
      body = <Center><div className="text-5xl">⏳</div><div className="text-xl font-bold">Bienvenue ! Tu rejoins la partie à la prochaine question.</div></Center>;
    } else if (q.kind === 'bluff' && q.authorId === playerId) {
      body = <PlayerBluffAuthor room={room} playerId={playerId} />;
    } else if (showStep) {
      body = (
        <Center>
          <div className="text-6xl">📺</div>
          <div className="font-display text-4xl leading-tight">Les réponses défilent sur la TV !</div>
          {mySub?.freeText ? (
            <div className="rounded-2xl bg-white/10 px-5 py-3 text-lg">Ta réponse : « {mySub.freeText} »</div>
          ) : (
            <div className="opacity-70">Pas de réponse cette fois… mais tu pourras voter !</div>
          )}
          <div className="opacity-70">Prépare ton vote 🗳️</div>
        </Center>
      );
    } else if (voteStep && myVote) {
      const a = q.freeAnswers?.find((x) => x.id === myVote);
      body = (
        <Center>
          <div className="text-6xl">🗳️</div>
          <div className="font-display text-4xl leading-tight">Vote enregistré !</div>
          {a && <div className="rounded-2xl bg-white/10 px-5 py-3 text-lg">« {a.text} »</div>}
          <div className="opacity-70">On attend les autres…</div>
        </Center>
      );
    } else if (voteStep && !(q.freeAnswers ?? []).some((a) => room.freeAuthors?.[a.id] !== playerId)) {
      body = <Center><div className="text-5xl">⏳</div><div className="text-xl">Les autres votent…</div></Center>;
    } else if (!voteStep && mySub) {
      body = (
        <Center>
          <div className="text-6xl">📨</div>
          <div className="font-display text-4xl leading-tight">Réponse envoyée !</div>
          {mySub.answerValue && <div className="rounded-2xl bg-white/10 px-5 py-3 text-xl">{q.bluffOptions?.find((o) => o.id === mySub.answerValue)?.text ?? (q.kind === 'estimate' ? formatEstimate(Number(mySub.answerValue), q) : mySub.answerValue)}</div>}
          {mySub.freeText && (
            <div className="rounded-2xl bg-white/10 px-5 py-3 text-xl">
              {betisier ? <PhoneBlank prompt={q.prompt} answer={mySub.freeText} /> : `« ${mySub.freeText} »`}
            </div>
          )}
          {mySub.jokerUsed && <div className="text-lg">{JOKERS.find((j) => j.id === mySub.jokerUsed)?.emoji} Joker joué : {tx(JOKERS.find((j) => j.id === mySub.jokerUsed)?.label ?? '')}</div>}
          {mySub.targetId && room.players?.[mySub.targetId] && <div className="text-xl">Tu as voté pour <b>{room.players[mySub.targetId].name}</b></div>}
          <div className="opacity-70">On attend les autres…</div>
        </Center>
      );
    } else {
      body = (
        <div className="flex flex-col gap-4 p-4">
          <div className="flex items-center justify-between text-sm opacity-80">
            <span>Q{room.meta.questionIndex + 1}/{room.meta.totalQuestions}{mt ? ` · ${mt.emoji} ${mt.label}` : ''}{betisier ? ` · ${q.category ?? '🤡 Bêtisier'}` : q.mode === 'selfies' ? ' · 🕵️ Qui se cache là ?' : q.kind !== 'quiz' ? ` · ${FAMILLE_KINDS[q.kind].emoji} ${FAMILLE_KINDS[q.kind].label}` : ''}{q.isFinale ? ' · 🔥 ×2' : ''}{q.boost ? ` · 🎪 ×${q.boost}` : ''}{q.allOrNothing ? ' · 💣 Tout ou Rien' : ''}{q.modifier ? ` · 🎡 ${wheelEvent(q.modifier)?.emoji} ${wheelEvent(q.modifier)?.label}` : ''}</span>
            <MiniTimer room={room} />
          </div>
          {q.audioUrl && <div className="text-center text-lg font-semibold text-or">🎧 Écoute l'extrait sur la TV !</div>}
          {q.kind === 'whose' && <div className="text-center text-lg font-semibold text-or">📺 {q.mode === 'selfies' ? 'Regarde la tête mystère sur la TV !' : 'Regarde la photo sur la TV !'}</div>}
          {betisier && q.image && (isPhotoId(q.image)
            ? <div className="text-center text-lg font-semibold text-or">📺 Regarde la photo sur la TV !</div>
            : <img src={`${import.meta.env.BASE_URL}${q.image}`} alt="" className="mx-auto max-h-48 rounded-2xl" />)}
          <div className="carte-noel px-4 py-4 text-center font-question text-2xl font-extrabold leading-snug text-balance" style={{ borderWidth: 6, borderRadius: 22 }}>{betisier ? <PhoneBlank prompt={q.prompt} /> : q.prompt}</div>
          {q.lyrics && (
            <div className="whitespace-pre-line rounded-2xl bg-creme px-4 py-3 text-center text-lg italic text-sapin">
              {q.lyrics.split(/_{3,}/).map((part, i, arr) => (
                <span key={i}>{part}{i < arr.length - 1 && <span className="mx-1 inline-block min-w-16 border-b-4 border-canneberge bg-or/40">&nbsp;</span>}</span>
              ))}
            </div>
          )}
          {q.hint && <div className="text-center text-or">💡 {q.hint}</div>}
          {q.kind === 'bluff' ? (
            <PlayerBluffAnswer key={room.meta.questionStartedAt} room={room} submit={submit} />
          ) : q.kind === 'estimate' ? (
            <PlayerEstimateAnswer key={room.meta.questionStartedAt} room={room} submit={submit} />
          ) : q.kind === 'whose' ? (
            <WhoseAnswer key={room.meta.questionStartedAt} room={room} playerId={playerId} code={code} submit={submit} />
          ) : q.kind === 'quiz' ? (
            <QuizAnswer key={room.meta.questionStartedAt} room={room} submit={submit} />
          ) : q.kind === 'free_text' ? (
            voteStep
              ? <FreeTextVote key={`v${room.meta.questionStartedAt}`} room={room} playerId={playerId} code={code} />
              : <FreeTextWrite key={room.meta.questionStartedAt} submit={submit} betisier={betisier ? { ideas: q.ideas, seed: `${playerId}:${q.id}` } : undefined} />
          ) : (
            <VoteAnswer key={room.meta.questionStartedAt} room={room} me={me} playerId={playerId} submit={submit} />
          )}
        </div>
      );
    }
  } else if (phase === 'LOCKED_SUSPENSE') {
    body = <Center><ShakingGift className="h-40 w-40" /><div className="relative mt-4 font-display text-4xl text-or">Verdict en cours…</div></Center>;
  } else if (phase === 'REVEAL') {
    if (!myResult) body = <Center><div className="text-xl">Regarde la TV 📺</div></Center>;
    else if (myResult.asleep) body = <Center><div className="text-7xl">😴</div><div className="font-display text-4xl leading-tight">Endormi !</div><div className="opacity-70">Pas de réponse cette fois.</div></Center>;
    else if (q?.kind === 'bluff') body = <PlayerBluffResult room={room} playerId={playerId} result={myResult} />;
    else if (q?.kind === 'estimate') body = <PlayerEstimateResult room={room} result={myResult} />;
    else if (q?.kind === 'whose') {
      const ownerName = room.reveal?.answer || '???';
      const isOwner = room.reveal?.ownerId === playerId;
      body = (
        <Center>
          <div className="text-7xl">{isOwner ? '🤫' : myResult.correct ? '🎉' : '❌'}</div>
          <div className="text-2xl font-bold">
            {isOwner ? (q.mode === 'selfies' ? 'C’était toi !' : 'C’était ta photo !') : myResult.correct ? 'Bien vu !' : 'Raté !'}
          </div>
          <div className="text-lg">
            {isOwner
              ? `${myResult.votesReceived} joueur${myResult.votesReceived > 1 ? 's' : ''} piégé${myResult.votesReceived > 1 ? 's' : ''} (+${GUESS_FOOLED_POINTS * (room.reveal?.multiplier ?? 1)} chacun)`
              : <>{q.mode === 'selfies' ? 'C’était' : 'C’était la photo de'} <b>{ownerName}</b></>}
          </div>
          <div className="animate-pop text-5xl font-black text-or">{formatPts(myResult.points)}</div>
        </Center>
      );
    } else if (q && q.kind !== 'quiz') {
      const joker = JOKERS.find((j) => j.id === myResult.jokerUsed);
      body = (
        <Center>
          {q.kind === 'free_text' ? (
            <>
              <div className="text-7xl">{myResult.votesReceived > 0 ? '😂' : '🦗'}</div>
              <div className="text-2xl font-bold">
                {myResult.votesReceived > 0 ? `Ta réponse a reçu ${myResult.votesReceived} vote${myResult.votesReceived > 1 ? 's' : ''} !` : 'Aucun vote… le public est dur !'}
              </div>
              {myResult.unanimous && <div className="animate-pop rounded-2xl bg-or/30 px-4 py-2 text-xl font-black">🏆 Carton plein ! +{BETISIER_UNANIMITY_BONUS * (room.reveal?.multiplier ?? 1)}</div>}
            </>
          ) : (
            <>
              <div className="text-7xl">{myResult.inMajority ? '🤝' : '🙃'}</div>
              <div className="text-2xl font-bold">{myResult.inMajority ? 'Tu as voté avec la majorité !' : 'Tu n’étais pas dans la majorité'}</div>
              {q.kind === 'vote_double' && (
                <div className="text-lg">{myResult.guessCorrect ? '🔮 Pronostic exact !' : '🔮 Pronostic raté'}</div>
              )}
            </>
          )}
          {myResult.modifierDelta !== 0 && <div className="text-lg">🎡 Roue : <b>{formatPts(myResult.modifierDelta)}</b></div>}
          {joker && (
            <div className="rounded-2xl bg-[#8f5cc2]/40 px-4 py-2">
              {joker.emoji} {tx(joker.label)} {myResult.jokerDelta !== 0 && <b>{formatPts(myResult.jokerDelta)}</b>}
            </div>
          )}
          <div className={`text-4xl font-black ${myResult.points < 0 ? 'text-canneberge' : 'text-or'}`}>{formatPts(myResult.points)}</div>
        </Center>
      );
    } else {
      body = (
        <Center>
          {myResult.correct && <Confetti count={40} />}
          <div className="animate-pop text-8xl">{myResult.correct ? '🎉' : myResult.chambrage ? '🙈' : '❌'}</div>
          <div className="text-2xl font-bold">
            {myResult.correct ? (myResult.tolerance ? 'Presque ! (tolérance)' : 'Bonne réponse !') : 'Raté !'}
          </div>
          {myResult.chambrage && <div className="text-lg">Sur une question de TA génération… 😏</div>}
          {!myResult.correct && room.reveal && <div className="opacity-80">La réponse était : <b>{room.reveal.answer}</b></div>}
          {room.reveal?.swap && [room.reveal.swap.from, room.reveal.swap.to].includes(playerId) && (
            <div className="rounded-2xl bg-or/30 px-4 py-2 font-bold">🔄 {tx('Échange de Noël')} : ton score a été échangé !</div>
          )}
          <div className="animate-pop text-5xl font-black text-or">{formatPts(myResult.points)}</div>
          <div className="text-sm opacity-80">
            {myResult.base > 0 && <>Base {myResult.base}</>}
            {myResult.speedBonus > 0 && <> · ⚡ vitesse +{myResult.speedBonus} (#{(myResult.rank ?? 0) + 1})</>}
            {myResult.contreGen > 0 && <> · 🔀 contre-génération +{myResult.contreGen}</>}
            {myResult.modifierDelta !== 0 && <> · 🎡 roue {formatPts(myResult.modifierDelta)}</>}
          </div>
          {myResult.betAmount > 0 && (
            <div className={`rounded-2xl px-4 py-2 text-xl font-bold ${myResult.betDelta > 0 ? 'bg-or/30' : 'bg-canneberge/50'}`}>
              💣 Mise {myResult.betDelta > 0 ? 'gagnée' : 'perdue'} : {formatPts(myResult.betDelta)}
            </div>
          )}
        </Center>
      );
    }
  } else if (suspense) {
    body = (
      <Center>
        <div className="animate-drum text-8xl">🥁</div>
        <div className="font-display text-5xl text-or">Suspense…</div>
        <div className="text-xl">Le podium se dévoile sur la TV !</div>
      </Center>
    );
  } else if (phase === 'LEADERBOARD' || phase === 'FINAL_AWARDS') {
    const hidden = phase === 'LEADERBOARD' && room.settings.hideLeaderboardBeforeFinal;
    const next = phase === 'LEADERBOARD' && room.meta.questionIndex + 1 >= room.meta.totalQuestions ? nextStep(room.meta.show) : null;
    const nextMode = next && MODES.find((m) => m.id === next.mode);
    body = (
      <Center>
        <div className="text-7xl">{phase === 'FINAL_AWARDS' ? (!myRank ? '🚨' : myRank === 1 ? '🥇' : myRank === 2 ? '🥈' : myRank === 3 ? '🥉' : '👏') : '🏆'}</div>
        {phase === 'FINAL_AWARDS' && myRank >= 1 && myRank <= 3 && <Confetti count={60} />}
        {phase === 'FINAL_AWARDS' && myRank > 0 && <Character player={me} height={190} pose={myRank <= 3 ? 'danse' : 'bravo'} />}
        {nextMode && <div className="rounded-2xl bg-white/10 px-5 py-3 text-lg font-bold">Prochain jeu : <span className="text-or">{next.finale ? '🏆 la grande finale' : `${tx(nextMode.emoji)} ${tx(nextMode.label)}`}</span></div>}
        {!myRank && <div className="text-3xl font-black text-balance">Hors classement pour triche !</div>}
        {!hidden && myRank > 0 && <div className="text-4xl font-black">{myRank}<sup>{myRank === 1 ? 'er' : 'e'}</sup> sur {ranking.length}</div>}
        {pay && pay.total > 0 && <CoinReward pay={pay} onShop={() => setShopping(true)} />}
        {hidden ? <div className="text-2xl text-or">Suspense…</div> : <PhoneRanking ranking={ranking} playerId={playerId} moves={phase === 'LEADERBOARD' ? rankMoves(room).moves : null} />}
        {!hidden && (phase === 'LEADERBOARD' || finalStep !== 'first') && <PhoneTeams room={standings} playerId={playerId} />}
        {finalStep === 'done' && <SouvenirCard key={ranking.map(([id]) => id).join()} room={room} />}
      </Center>
    );
  } else {
    body = <Center><div className="text-xl">Regarde la TV 📺</div></Center>;
  }

  // La boutique se referme toute seule quand le jeu reprend.
  if (shopping && me.active && (phase === 'LOBBY' || phase === 'MODE_MENU' || (phase === 'FINAL_AWARDS' && !suspense)))
    return <div className="relative z-10 h-dvh"><Wardrobe player={me} onClose={() => setShopping(false)} /></div>;

  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col">
      <header className="flex items-center gap-3 bg-sapin/90 px-4 pt-3 pb-2">
        <Avatar player={me} size={36} />
        <div className="flex-1 truncate font-bold" style={{ color: nameColor(me.color) }}>{me.name}</div>
        <div className="font-mono text-sm opacity-60">{code}</div>
        <div className="font-bold tabular-nums text-or">{suspense || (room.settings.hideLeaderboardBeforeFinal && phase !== 'FINAL_AWARDS') ? '•••' : `${me.score} pts`}</div>
      </header>
      <Garland className="h-5" />
      <main className="flex-1">{body}</main>
      {/* Toujours visibles en bas, même quand la page défile (classement à 12 joueurs). */}
      <div className="sticky bottom-0 z-20">
        {me.active && canSkip(room) && <SkipButton code={code} room={room} playerId={playerId} />}
        {me.active && phase !== 'LOBBY' && phase !== 'MODE_MENU' && <ReactionBar code={code} playerId={playerId} />}
      </div>
      {room.meta.paused && <PauseOverlay />}
    </div>
  );
}
