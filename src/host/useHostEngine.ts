import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  AVATARS, BOT_NAMES, GENERATIONS, INTRO_MODE_MS, INTRO_SHORT_MS, LEADERBOARD_EVERY, MAX_PLAYERS, MODES,
  MUSIC_TYPES, PLAYER_COLORS, REACTION_EMOJIS, REACTION_TTL_MS, SUSPENSE_MS,
} from '../config/gameConfig';
import { DATA, getFamilleQuestion, getQuizQuestion } from '../data';
import { getPreviewUrl, prefetchPreviews } from '../lib/itunes';
import { backend } from '../lib/backend';
import { serverNow, useLatest } from '../lib/hooks';
import {
  averageScore, eligibleActiveIds, isGone, playersOf, roomPath,
} from '../lib/room';
import type {
  Difficulty, GameMode, HistoryEntry, JokerId, Player, PlayerResult, PublicQuestion, RevealData, RoomState, Settings,
  Submission,
} from '../types';
import { buildOptions, buildPlaylist } from '../utils/playlist';
import { markPlayed } from '../utils/questionHistory';
import { applyScores, computeFreeTextResults, computeQuizResults, computeVoteResults } from '../utils/scoring';
import { shuffle } from '../utils/shuffle';

/** Firebase refuse `undefined` : on le retire récursivement. */
function clean<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Fin de l'affichage (réponse / classement) en mode semi-automatique, null = manuel. */
function autoAdvanceAt(r: RoomState): number | null {
  const secs = r.settings.autoAdvanceSeconds ?? 0;
  return secs > 0 ? serverNow() + secs * 1000 : null;
}

const pick = <T,>(arr: readonly T[]) => arr[Math.floor(Math.random() * arr.length)];

/* ------------------------------------------------------------------ */
/* Bots de test                                                        */
/* ------------------------------------------------------------------ */

function botQuizAnswer(q: PublicQuestion): Submission {
  const full = getQuizQuestion(q.id)!;
  const roll = Math.random();
  const difficulty: Difficulty = roll < 0.3 ? 'cash' : roll < 0.7 ? 'carre' : 'duo';
  const pCorrect = { cash: 0.5, carre: 0.65, duo: 0.85 }[difficulty];
  const correct = Math.random() < pCorrect;
  let answerValue: string;
  if (difficulty === 'cash') {
    if (correct) {
      // Parfois une petite faute de frappe pour tester la tolérance.
      const a = full.answer;
      answerValue = a.length >= 6 && Math.random() < 0.3 ? a.slice(0, -2) + a.slice(-1) : a.toLowerCase();
    } else answerValue = pick(full.wrongOptions);
  } else {
    const options = difficulty === 'carre' ? q.carreOptions ?? [] : q.duoOptions ?? [];
    answerValue = correct ? full.answer : pick(options.filter((o) => o !== full.answer));
  }
  return { difficulty, answerValue, submittedAt: 0 };
}

const BOT_COMMENTS = ['Évident !', 'Désolé…', 'Je dis ça, je dis rien', 'Preuves à l’appui', 'Tout le monde le sait', 'Souvenir de 2019 😂'];
const BOT_FREE_TEXTS = [
  'Une paire de chaussettes en laine', 'Un abonnement à la salle de sport', 'Un pull qui gratte', 'Un bon d’achat de 5 €',
  'Il dort pendant 11 mois', 'Une calculatrice', 'Rudolphine', 'Parce que c’est la tradition', 'Un livre de recettes de régime',
  'Le grand débat du siècle', 'Faire du sport', 'Arrêter le chocolat',
];

function botJoker(bot: Player, room: RoomState): JokerId | null {
  if (!room.settings.jokersEnabled || Math.random() > 0.15) return null;
  const available = (['double', 'shield', 'poker'] as JokerId[]).filter((j) => bot.jokers?.[j]);
  return available.length ? pick(available) : null;
}

function botVote(botId: string, room: RoomState): Submission {
  const q = room.currentQuestion!;
  const all = eligibleActiveIds(room);
  const targets = all.filter((id) => room.settings.allowSelfVote || id !== botId);
  return {
    targetId: pick(targets),
    guessId: q.kind === 'vote_double' ? pick(all) : null,
    comment: Math.random() < 0.3 ? pick(BOT_COMMENTS) : null,
    jokerUsed: botJoker(room.players![botId], room),
    submittedAt: 0,
  };
}

function botFreeText(botId: string, room: RoomState): Submission {
  return { freeText: pick(BOT_FREE_TEXTS), jokerUsed: botJoker(room.players![botId], room), submittedAt: 0 };
}

/** Joueurs pouvant voter pour au moins une réponse libre qui n'est pas la leur. */
export function freeVoters(room: RoomState): string[] {
  const authors = room.freeAuthors ?? {};
  const answers = room.currentQuestion?.freeAnswers ?? [];
  return eligibleActiveIds(room).filter((id) => answers.some((a) => authors[a.id] !== id));
}

/* ------------------------------------------------------------------ */
/* Un seul écran Hôte pilote la partie                                 */
/* ------------------------------------------------------------------ */

/** Un écran Hôte qui ne s'est pas manifesté depuis ce délai perd la main. */
export const HOST_LEASE_TTL_MS = 6000;
const HOST_LEASE_REFRESH_MS = 2000;

/** Identifiant de cet onglet (conservé en cas de rafraîchissement de la page). */
export const hostTabId: string = (() => {
  const KEY = 'gsn_host_tab';
  try {
    const existing = sessionStorage.getItem(KEY);
    if (existing) return existing;
    const id = `h_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(KEY, id);
    return id;
  } catch {
    return `h_${Math.random().toString(36).slice(2, 10)}`;
  }
})();

/** Cet onglet pilote-t-il la partie ? (pas d'autre écran Hôte actif récemment) */
export function isHostLeader(room: RoomState | null | undefined, now: number): boolean {
  const lease = room?.hostLease;
  return !lease || lease.id === hostTabId || now - lease.at > HOST_LEASE_TTL_MS;
}

/* ------------------------------------------------------------------ */
/* Moteur Hôte                                                         */
/* ------------------------------------------------------------------ */

export function useHostEngine(code: string, room: RoomState | null | undefined) {
  const roomRef = useLatest(room);
  const done = useRef(new Set<string>());
  const bots = useRef<{ key: string | null; start: number; plan: Record<string, number> }>({ key: null, start: 0, plan: {} });
  const lastCleanup = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const path = roomPath(code);

  /* Minuteries des bots annulées si l'écran Hôte est fermé / démonté. */
  useEffect(() => {
    const set = timers.current;
    return () => {
      for (const t of set) clearTimeout(t);
      set.clear();
    };
  }, []);
  const later = useCallback((fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.current.delete(t);
      fn();
    }, ms);
    timers.current.add(t);
  }, []);

  const update = useCallback((patch: Record<string, unknown>) => backend.update(path, clean(patch)), [path]);

  /** Exécute une transition une seule fois (protège contre les doubles déclenchements). */
  const once = (key: string, fn: () => void) => {
    if (done.current.has(key)) return;
    done.current.add(key);
    fn();
  };

  /* ---- Transitions ------------------------------------------------ */

  const startQuestion = useCallback(
    (index: number) => {
      const r = roomRef.current;
      if (!r) return;
      const id = r.meta.playlist?.[index];
      const mode = r.meta.activeMode;
      if (!id || !mode) return;
      // Garde-fou : la question est déjà lancée (double déclenchement Espace + horloge).
      if (r.meta.phase === 'QUESTION' && r.meta.questionIndex === index && r.currentQuestion?.id === id) return;
      const now = serverNow();
      // Historique « déjà jouée » (localStorage du PC Hôte) : pas de répétition d'une partie à l'autre.
      markPlayed(mode, [id]);
      const eligible: Record<string, true> = {};
      for (const [pid, p] of playersOf(r)) if (p.active) eligible[pid] = true;

      let question: PublicQuestion;
      if (mode === 'famille') {
        const fq = getFamilleQuestion(id)!;
        question = {
          id, mode, kind: fq.type, prompt: fq.prompt, eligible,
          isFinale: r.settings.finaleDoublePoints && r.meta.totalQuestions > 1 && index === r.meta.totalQuestions - 1,
        };
      } else {
        const q = getQuizQuestion(id)!;
        const audioUrl = q.audioUrl ?? getPreviewUrl(q.itunesId) ?? null;
        question = {
          id, mode, kind: 'quiz', prompt: audioUrl ? q.audioQuestion ?? q.question : q.question, eligible,
          category: q.category ?? null,
          musicType: q.musicType ?? null,
          generation: q.generation ?? null,
          lyrics: q.lyrics ?? null,
          hint: q.hint ?? null,
          numeric: q.numeric ?? /^\d+$/.test(q.answer.trim()),
          audioUrl,
          clipStartSec: q.clipStartSec ?? null,
          clipEndSec: q.clipEndSec ?? null,
          ...buildOptions(q),
        };
      }
      update({
        'meta/phase': 'QUESTION',
        'meta/questionIndex': index,
        'meta/questionStartedAt': now,
        'meta/phaseEndsAt': now + r.settings.timerSeconds * 1000,
        'meta/paused': false,
        'meta/remainingMsOnPause': null,
        'meta/audioPlaying': !!question.audioUrl,
        'meta/step': question.kind === 'free_text' ? 'write' : null,
        currentQuestion: question,
        currentSubmissions: null,
        currentVotes: null,
        freeAuthors: null,
        hostOverrides: null,
        reveal: null,
      });
    },
    [roomRef, update],
  );

  const lockQuestion = useCallback(() => {
    if (roomRef.current?.meta.phase !== 'QUESTION') return;
    const now = serverNow();
    update({ 'meta/phase': 'LOCKED_SUSPENSE', 'meta/phaseEndsAt': now + SUSPENSE_MS, 'meta/audioPlaying': false });
  }, [roomRef, update]);

  /** free_text : fin de l'écriture, publication anonyme des réponses puis vote. */
  const startFreeVote = useCallback(() => {
    const r = roomRef.current;
    if (!r?.currentQuestion || r.meta.phase !== 'QUESTION' || r.meta.step !== 'write') return;
    const subs = r.currentSubmissions ?? {};
    const writers = shuffle(eligibleActiveIds(r).filter((id) => subs[id]?.freeText));
    if (writers.length < 2) return lockQuestion();
    const authors: Record<string, string> = {};
    const answers = writers.map((pid, i) => {
      const aid = `a${i + 1}`;
      authors[aid] = pid;
      return { id: aid, text: subs[pid].freeText! };
    });
    const now = serverNow();
    update({
      'meta/step': 'vote',
      'meta/phaseEndsAt': now + r.settings.timerSeconds * 1000,
      'currentQuestion/freeAnswers': answers,
      freeAuthors: authors,
      currentVotes: null,
    });
  }, [roomRef, update, lockQuestion]);

  const computeResults = (r: RoomState, overrides: Record<string, boolean>) => {
    const q = r.currentQuestion!;
    const eligibleIds = eligibleActiveIds(r);
    const submissions = r.currentSubmissions ?? {};
    const multiplier = q.isFinale ? 2 : 1;
    const jokersEnabled = r.settings.jokersEnabled;
    if (q.kind === 'free_text') {
      return {
        multiplier,
        ...computeFreeTextResults({
          submissions, eligibleIds, votes: r.currentVotes ?? {}, authors: r.freeAuthors ?? {}, multiplier, jokersEnabled,
        }),
      };
    }
    if (q.kind !== 'quiz') {
      return {
        multiplier,
        ...computeVoteResults({
          kind: q.kind, submissions, eligibleIds, targetIds: eligibleIds, multiplier,
          speedBonusEnabled: r.settings.voteSpeedBonus, jokersEnabled,
        }),
      };
    }
    return {
      multiplier,
      results: computeQuizResults({
        question: getQuizQuestion(q.id)!,
        mode: q.mode,
        submissions,
        eligibleIds,
        players: r.players ?? {},
        overrides,
        allowYearTolerance: r.settings.allowYearTolerance,
        speedBonusMode: r.settings.speedBonusMode ?? 'doux',
      }),
    };
  };

  const scorePatch = (scoresBefore: Record<string, number>, results: Record<string, PlayerResult>, r: RoomState) => {
    const patch: Record<string, unknown> = {};
    const next = applyScores(scoresBefore, results);
    for (const [pid, score] of Object.entries(next)) if (r.players?.[pid]) patch[`players/${pid}/score`] = score;
    return patch;
  };

  const revealQuestion = useCallback(() => {
    const r = roomRef.current;
    if (!r?.currentQuestion) return;
    const q = r.currentQuestion;
    // Idempotence : une seule révélation (donc un seul ajout de points) par question.
    // Les scores sont de toute façon écrits en valeur absolue (scoresBefore + points).
    if (r.meta.phase !== 'LOCKED_SUSPENSE' || r.reveal?.questionId === q.id) return;
    const overrides = r.hostOverrides ?? {};
    const scoresBefore = Object.fromEntries(playersOf(r).map(([id, p]) => [id, p.score]));
    const { results, multiplier, voteCounts, majorityIds } = computeResults(r, overrides) as ReturnType<typeof computeResults> & {
      voteCounts?: Record<string, number>; majorityIds?: string[];
    };
    const answer = q.kind === 'quiz' ? getQuizQuestion(q.id)!.answer : '';
    const reveal: RevealData = {
      questionId: q.id, answer, results, scoresBefore, voteCounts, majorityIds, multiplier,
      freeVotes: q.kind === 'free_text' ? r.currentVotes ?? {} : undefined,
      freeAuthors: q.kind === 'free_text' ? r.freeAuthors ?? {} : undefined,
    };
    const entries = Object.entries(results);
    const subs = r.currentSubmissions ?? {};
    const isVote = q.kind === 'vote_classic' || q.kind === 'vote_double' || q.kind === 'dossier';
    const history: HistoryEntry = {
      questionId: q.id,
      mode: q.mode,
      kind: q.kind,
      points: Object.fromEntries(entries.map(([id, res]) => [id, res.points])),
      targets: isVote ? Object.fromEntries(entries.filter(([, res]) => res.targetId).map(([id, res]) => [id, res.targetId!])) : undefined,
      guesses: q.kind === 'vote_double' ? Object.fromEntries(entries.filter(([, res]) => res.guessId).map(([id, res]) => [id, res.guessId!])) : undefined,
      majorityIds,
      comments: Object.fromEntries(entries.filter(([, res]) => res.comment).map(([id]) => [id, true as const])),
      responseMs: Object.fromEntries(
        entries.filter(([id]) => subs[id]?.submittedAt && r.meta.questionStartedAt)
          .map(([id]) => [id, Math.max(0, subs[id].submittedAt - r.meta.questionStartedAt!)]),
      ),
      votesReceived: q.kind === 'quiz' ? undefined : Object.fromEntries(entries.map(([id, res]) => [id, res.votesReceived])),
    };
    const jokerPatch: Record<string, unknown> = {};
    for (const [id, res] of entries) if (res.jokerUsed && r.players?.[id]) jokerPatch[`players/${id}/jokers/${res.jokerUsed}`] = false;
    update({
      ...scorePatch(scoresBefore, results, r),
      ...jokerPatch,
      reveal,
      [`history/q${r.meta.questionIndex}`]: history,
      'meta/phase': 'REVEAL',
      'meta/phaseEndsAt': autoAdvanceAt(r),
      'meta/audioPlaying': false,
    });
  }, [roomRef, update]);

  /** Arbitrage Hôte : accepte / refuse une réponse puis recalcule toute la question. */
  const setOverride = useCallback(
    (pid: string, value: boolean | null) => {
      const r = roomRef.current;
      if (!r?.reveal || !r.currentQuestion) return;
      const overrides = { ...(r.hostOverrides ?? {}) };
      if (value === null) delete overrides[pid];
      else overrides[pid] = value;
      const { results } = computeResults(r, overrides);
      update({
        ...scorePatch(r.reveal.scoresBefore, results, r),
        [`hostOverrides/${pid}`]: value,
        'reveal/results': results,
        ...(r.meta.phaseEndsAt ? { 'meta/phaseEndsAt': Math.max(r.meta.phaseEndsAt, autoAdvanceAt(r) ?? 0) } : {}),
        [`history/q${r.meta.questionIndex}/points`]: Object.fromEntries(
          Object.entries(results).map(([id, res]) => [id, res.points]),
        ),
      });
    },
    [roomRef, update],
  );

  const showIntro = useCallback((index: number, title: string, subtitle: string | null, ms: number) =>
    update({
      'meta/phase': 'INTRO_ROUND',
      'meta/questionIndex': index,
      'meta/introTitle': title,
      'meta/introSubtitle': subtitle,
      'meta/phaseEndsAt': serverNow() + ms,
      currentQuestion: null,
      currentSubmissions: null,
      reveal: null,
    }), [update]);

  const goToQuestion = useCallback(
    (index: number) => {
      const r = roomRef.current;
      if (!r) return;
      if (index >= r.meta.totalQuestions) {
        update({ 'meta/phase': 'FINAL_AWARDS', 'meta/phaseEndsAt': null });
        return;
      }
      const id = r.meta.playlist?.[index];
      if (r.meta.activeMode === 'musique' && id) {
        const mt = MUSIC_TYPES.find((t) => t.id === getQuizQuestion(id)?.musicType);
        if (mt) return showIntro(index, `${mt.emoji} ${mt.label}`, `Question ${index + 1} / ${r.meta.totalQuestions}`, INTRO_SHORT_MS);
      }
      const isFinale = r.meta.activeMode === 'famille' && r.settings.finaleDoublePoints && r.meta.totalQuestions > 1 && index === r.meta.totalQuestions - 1;
      if (isFinale) return showIntro(index, '🔥 Manche finale', 'Tous les points sont doublés !', INTRO_SHORT_MS);
      startQuestion(index);
    },
    [roomRef, startQuestion, showIntro, update],
  );

  /* ---- Actions Hôte ---------------------------------------------- */

  const actions = useMemo(() => {
    const get = () => roomRef.current!;
    return {
      openMenu: () => update({ 'meta/phase': 'MODE_MENU' }),
      backToLobby: () => update({ 'meta/phase': 'LOBBY', 'meta/paused': false }),
      updateSettings: (patch: Partial<Settings>) =>
        update(Object.fromEntries(Object.entries(patch).map(([k, v]) => [`settings/${k}`, v]))),

      startMode(mode: GameMode, resetScores: boolean): string | null {
        const r = get();
        const playlist = buildPlaylist(mode, r.settings);
        if (!playlist.length) return 'Aucune question disponible avec ces réglages.';
        prefetchPreviews(playlist.map((id) => getQuizQuestion(id)?.itunesId ?? 0).filter(Boolean));
        const m = MODES.find((x) => x.id === mode)!;
        const patch: Record<string, unknown> = {
          'meta/phase': 'INTRO_ROUND',
          'meta/activeMode': mode,
          'meta/playlist': playlist,
          'meta/totalQuestions': playlist.length,
          'meta/questionIndex': 0,
          'meta/roundIndex': r.meta.roundIndex + 1,
          'meta/introTitle': `${m.emoji} ${m.label}`,
          'meta/introSubtitle': `${playlist.length} question${playlist.length > 1 ? 's' : ''} — préparez vos téléphones !`,
          'meta/phaseEndsAt': serverNow() + INTRO_MODE_MS,
          'meta/paused': false,
          'meta/remainingMsOnPause': null,
          'meta/step': null,
          currentQuestion: null,
          currentSubmissions: null,
          currentVotes: null,
          freeAuthors: null,
          hostOverrides: null,
          reveal: null,
          history: null,
        };
        if (resetScores) for (const [pid] of playersOf(r)) patch[`players/${pid}/score`] = 0;
        update(patch);
        return null;
      },

      /** Touche Espace. */
      next() {
        const r = get();
        const { phase, questionIndex, totalQuestions } = r.meta;
        switch (phase) {
          case 'LOBBY':
            return update({ 'meta/phase': 'MODE_MENU' });
          case 'INTRO_ROUND':
            return once(`intro-${questionIndex}-${r.meta.phaseEndsAt}`, () => startQuestion(questionIndex));
          case 'LOCKED_SUSPENSE':
            return once(`reveal-${r.meta.questionStartedAt}`, revealQuestion);
          case 'REVEAL': {
            const last = questionIndex + 1 >= totalQuestions;
            if (last) return update({ 'meta/phase': 'FINAL_AWARDS', 'meta/phaseEndsAt': null });
            if (!r.settings.hideLeaderboardBeforeFinal && (questionIndex + 1) % LEADERBOARD_EVERY === 0)
              return update({ 'meta/phase': 'LEADERBOARD', 'meta/phaseEndsAt': autoAdvanceAt(r) });
            return goToQuestion(questionIndex + 1);
          }
          case 'LEADERBOARD':
            return goToQuestion(questionIndex + 1);
          default:
            return undefined;
        }
      },

      /** Touche R : clôt la question / révèle immédiatement. */
      revealNow() {
        const r = get();
        if (r.meta.phase === 'QUESTION' && r.meta.step === 'write') once(`vote-${r.meta.questionStartedAt}`, startFreeVote);
        else if (r.meta.phase === 'QUESTION') once(`lock-${r.meta.questionStartedAt}`, lockQuestion);
        else if (r.meta.phase === 'LOCKED_SUSPENSE') once(`reveal-${r.meta.questionStartedAt}`, revealQuestion);
      },

      /** Touche P : pause repas. */
      togglePause() {
        const r = get();
        const now = serverNow();
        if (r.meta.paused) {
          update({
            'meta/paused': false,
            'meta/phaseEndsAt': r.meta.remainingMsOnPause !== null ? now + r.meta.remainingMsOnPause : r.meta.phaseEndsAt,
            'meta/remainingMsOnPause': null,
          });
        } else {
          update({
            'meta/paused': true,
            'meta/remainingMsOnPause': r.meta.phaseEndsAt ? Math.max(0, r.meta.phaseEndsAt - now) : null,
          });
        }
      },

      setOverride,

      addBots(count: number) {
        const r = get();
        const players = playersOf(r);
        const inLobby = r.meta.phase === 'LOBBY' || r.meta.phase === 'MODE_MENU';
        const usedAvatars = new Set(players.map(([, p]) => p.avatar));
        const usedColors = new Set(players.map(([, p]) => p.color));
        const usedNames = new Set(players.map(([, p]) => p.name));
        const startScore = !inLobby && r.settings.lateJoinScoreMode === 'average' ? averageScore(r) : 0;
        const patch: Record<string, unknown> = {};
        const n = Math.min(count, MAX_PLAYERS - players.length);
        for (let i = 0; i < n; i++) {
          const avatar = AVATARS.find((a) => !usedAvatars.has(a.id))!.id;
          const color = PLAYER_COLORS.find((c) => !usedColors.has(c)) ?? PLAYER_COLORS[0];
          const name = BOT_NAMES.find((b) => !usedNames.has(b)) ?? `Bot ${i}`;
          usedAvatars.add(avatar);
          usedColors.add(color);
          usedNames.add(name);
          const bot: Player = {
            name, avatar, color, generation: pick(GENERATIONS).id, duoId: 'Solo', score: startScore,
            active: true, isBot: true, joinedAtQuestion: r.meta.questionIndex, joinedAt: Date.now() + i,
            jokers: { double: true, shield: true, poker: true },
          };
          patch[`players/b_${Math.random().toString(36).slice(2, 7)}`] = bot;
        }
        if (n > 0) update(patch);
        return n;
      },

      togglePlayerActive: (pid: string) => {
        const p = get().players?.[pid];
        if (p) update({ [`players/${pid}/active`]: !p.active });
      },

      removePlayer: (pid: string) =>
        update({ [`players/${pid}`]: null, [`currentSubmissions/${pid}`]: null, [`currentVotes/${pid}`]: null, [`presence/${pid}`]: null }),

      /** Reprend la main si un autre écran Hôte pilotait la partie. */
      takeOver: () => update({ hostLease: { id: hostTabId, at: serverNow() } }),

      backToMenu(keepScores: boolean) {
        const r = get();
        const patch: Record<string, unknown> = {
          'meta/phase': 'MODE_MENU',
          'meta/paused': false,
          'meta/phaseEndsAt': null,
          'meta/audioPlaying': false,
          'meta/step': null,
          currentQuestion: null,
          currentSubmissions: null,
          currentVotes: null,
          freeAuthors: null,
          hostOverrides: null,
          reveal: null,
        };
        if (!keepScores) for (const [pid] of playersOf(r)) patch[`players/${pid}/score`] = 0;
        update(patch);
      },

      setAudioPlaying: (playing: boolean) => {
        const r = roomRef.current;
        if (r && !!r.meta.audioPlaying !== playing) update({ 'meta/audioPlaying': playing });
      },
    };
  }, [roomRef, update, startQuestion, lockQuestion, startFreeVote, revealQuestion, goToQuestion, setOverride]);

  /* Pré-charge les extraits musicaux dès l'ouverture de l'écran TV. */
  useEffect(() => {
    prefetchPreviews(DATA.musique.map((q) => q.itunesId ?? 0).filter(Boolean));
  }, []);

  /* ---- Boucle d'horloge (auto-transitions + bots) ----------------- */

  useEffect(() => {
    const tick = () => {
      const r = roomRef.current;
      if (!r) return;
      const now = serverNow();
      // Deux onglets / PC Hôte ouverts : un seul fait avancer la partie (sinon bots et transitions en double).
      if (!isHostLeader(r, now)) return;
      if (r.hostLease?.id !== hostTabId || now - (r.hostLease?.at ?? 0) > HOST_LEASE_REFRESH_MS) {
        update({ hostLease: { id: hostTabId, at: now } });
      }
      if (r.meta.paused) return;
      const m = r.meta;

      if (m.phase === 'INTRO_ROUND' && m.phaseEndsAt && now >= m.phaseEndsAt) {
        once(`intro-${m.questionIndex}-${m.phaseEndsAt}`, () => startQuestion(m.questionIndex));
      }

      if (m.phase === 'QUESTION' && r.currentQuestion && m.questionStartedAt) {
        const q = r.currentQuestion;
        const subs = r.currentSubmissions ?? {};
        const votes = r.currentVotes ?? {};
        const step = q.kind === 'free_text' ? m.step ?? 'write' : null;
        const stepKey = `${m.questionStartedAt}-${step}`;
        // Bots : délais de réponse variés, planifiés au début de chaque étape.
        if (bots.current.key !== stepKey) {
          const maxDelay = Math.min(r.settings.timerSeconds * 700, 14000);
          const plan: Record<string, number> = {};
          for (const [pid, p] of playersOf(r)) if (p.isBot) plan[pid] = 1200 + Math.random() * (maxDelay - 1200);
          bots.current = { key: stepKey, start: now, plan };
        }
        for (const [pid, delay] of Object.entries(bots.current.plan)) {
          const bot = r.players?.[pid];
          if (!bot?.active || !q.eligible[pid] || now < bots.current.start + delay) continue;
          if (step === 'vote') {
            if (votes[pid]) continue;
            const authors = r.freeAuthors ?? {};
            const options = (q.freeAnswers ?? []).filter((a) => authors[a.id] !== pid);
            if (options.length)
              once(`botvote-${stepKey}-${pid}`, () => backend.set(`${path}/currentVotes/${pid}`, pick(options).id));
            continue;
          }
          if (subs[pid]) continue;
          once(`bot-${stepKey}-${pid}`, () => {
            const sub = q.kind === 'quiz' ? botQuizAnswer(q) : q.kind === 'free_text' ? botFreeText(pid, r) : botVote(pid, r);
            backend.set(`${path}/currentSubmissions/${pid}`, clean({ ...sub, submittedAt: now }));
          });
        }
        const timeUp = !!m.phaseEndsAt && now >= m.phaseEndsAt;
        // On n'attend pas un téléphone déconnecté depuis plus de 10 s (batterie vide, appli fermée…).
        const allDone = (ids: string[], answers: Record<string, unknown>) =>
          ids.length > 0 && ids.filter((id) => !isGone(r, id, now)).every((id) => answers[id]);
        if (step === 'write') {
          if (allDone(eligibleActiveIds(r), subs) || timeUp) once(`vote-${m.questionStartedAt}`, startFreeVote);
        } else if (step === 'vote') {
          if (allDone(freeVoters(r), votes) || timeUp) once(`lock-${m.questionStartedAt}`, lockQuestion);
        } else {
          if (allDone(eligibleActiveIds(r), subs) || timeUp) once(`lock-${m.questionStartedAt}`, lockQuestion);
        }
      }

      // Bots : quelques réactions emoji pendant la révélation.
      if (m.phase === 'REVEAL') {
        for (const [pid, p] of playersOf(r)) {
          if (!p.isBot) continue;
          once(`react-${m.questionStartedAt}-${pid}`, () => {
            if (Math.random() < 0.35)
              later(() => backend.set(`${path}/reactions/r_${serverNow()}_${pid}`, { playerId: pid, emoji: pick(REACTION_EMOJIS), ts: serverNow() }), Math.random() * 3000);
          });
        }
      }

      // Nettoyage des réactions de plus de 5 s.
      const stale = Object.entries(r.reactions ?? {}).filter(([, x]) => now - x.ts > REACTION_TTL_MS);
      if (stale.length && now - lastCleanup.current > 1000) {
        lastCleanup.current = now;
        update(Object.fromEntries(stale.map(([k]) => [`reactions/${k}`, null])));
      }

      if (m.phase === 'LOCKED_SUSPENSE' && m.phaseEndsAt && now >= m.phaseEndsAt) {
        once(`reveal-${m.questionStartedAt}`, revealQuestion);
      }

      // Mode semi-automatique : après la réponse ou le classement, on enchaîne tout seul.
      if ((m.phase === 'REVEAL' || m.phase === 'LEADERBOARD') && m.phaseEndsAt && now >= m.phaseEndsAt) {
        once(`auto-${m.phase}-${m.questionIndex}-${m.phaseEndsAt}`, actions.next);
      }
    };
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [roomRef, path, update, startQuestion, lockQuestion, startFreeVote, revealQuestion, actions, later]);

  return actions;
}

export type HostActions = ReturnType<typeof useHostEngine>;
