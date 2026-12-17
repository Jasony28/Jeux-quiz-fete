import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  AVATARS, BOT_NAMES, GENERATIONS, INTRO_MODE_MS, INTRO_SHORT_MS, LEADERBOARD_EVERY, MAX_PLAYERS, MODES,
  MUSIC_TYPES, PLAYER_COLORS, SUSPENSE_MS,
} from '../config/gameConfig';
import { getFamilleQuestion, getQuizQuestion } from '../data';
import { backend } from '../lib/backend';
import { serverNow, useLatest } from '../lib/hooks';
import {
  averageScore, eligibleActiveIds, playersOf, roomPath,
} from '../lib/room';
import type {
  Difficulty, GameMode, HistoryEntry, Player, PlayerResult, PublicQuestion, RevealData, RoomState, Settings,
  Submission,
} from '../types';
import { buildOptions, buildPlaylist } from '../utils/playlist';
import { applyScores, computeQuizResults, computeVoteResults } from '../utils/scoring';

/** Firebase refuse `undefined` : on le retire récursivement. */
function clean<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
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

function botVote(botId: string, room: RoomState): Submission {
  const targets = eligibleActiveIds(room).filter((id) => room.settings.allowSelfVote || id !== botId);
  return { targetId: pick(targets), submittedAt: 0 };
}

/* ------------------------------------------------------------------ */
/* Moteur Hôte                                                         */
/* ------------------------------------------------------------------ */

export function useHostEngine(code: string, room: RoomState | null | undefined) {
  const roomRef = useLatest(room);
  const done = useRef(new Set<string>());
  const bots = useRef<{ key: number | null; plan: Record<string, number> }>({ key: null, plan: {} });
  const path = roomPath(code);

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
      const now = serverNow();
      const eligible: Record<string, true> = {};
      for (const [pid, p] of playersOf(r)) if (p.active) eligible[pid] = true;

      let question: PublicQuestion;
      if (mode === 'famille') {
        const fq = getFamilleQuestion(id)!;
        question = {
          id, mode, kind: 'vote_classic', prompt: fq.prompt, eligible,
          isFinale: r.settings.finaleDoublePoints && r.meta.totalQuestions > 1 && index === r.meta.totalQuestions - 1,
        };
      } else {
        const q = getQuizQuestion(id)!;
        question = {
          id, mode, kind: 'quiz', prompt: q.question, eligible,
          category: q.category ?? null,
          musicType: q.musicType ?? null,
          generation: q.generation ?? null,
          lyrics: q.lyrics ?? null,
          hint: q.hint ?? null,
          numeric: q.numeric ?? /^\d+$/.test(q.answer.trim()),
          audioUrl: q.audioUrl ?? null,
          clipStartSec: q.clipStartSec ?? null,
          clipEndSec: q.clipEndSec ?? null,
          ...buildOptions(q, code),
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
        currentQuestion: question,
        currentSubmissions: null,
        hostOverrides: null,
        reveal: null,
      });
    },
    [code, roomRef, update],
  );

  const lockQuestion = useCallback(() => {
    const now = serverNow();
    update({ 'meta/phase': 'LOCKED_SUSPENSE', 'meta/phaseEndsAt': now + SUSPENSE_MS, 'meta/audioPlaying': false });
  }, [update]);

  const computeResults = (r: RoomState, overrides: Record<string, boolean>) => {
    const q = r.currentQuestion!;
    const eligibleIds = eligibleActiveIds(r);
    const submissions = r.currentSubmissions ?? {};
    const multiplier = q.isFinale ? 2 : 1;
    if (q.kind === 'vote_classic') {
      return {
        multiplier,
        ...computeVoteResults({
          submissions, eligibleIds, targetIds: eligibleIds, multiplier, speedBonusEnabled: r.settings.voteSpeedBonus,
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
    const overrides = r.hostOverrides ?? {};
    const scoresBefore = Object.fromEntries(playersOf(r).map(([id, p]) => [id, p.score]));
    const { results, multiplier, voteCounts, majorityIds } = computeResults(r, overrides) as ReturnType<typeof computeResults> & {
      voteCounts?: Record<string, number>; majorityIds?: string[];
    };
    const answer = q.kind === 'quiz' ? getQuizQuestion(q.id)!.answer : '';
    const reveal: RevealData = { questionId: q.id, answer, results, scoresBefore, voteCounts, majorityIds, multiplier };
    const history: HistoryEntry = {
      questionId: q.id,
      mode: q.mode,
      kind: q.kind,
      points: Object.fromEntries(Object.entries(results).map(([id, res]) => [id, res.points])),
      targets: q.kind === 'vote_classic'
        ? Object.fromEntries(Object.entries(results).filter(([, res]) => res.targetId).map(([id, res]) => [id, res.targetId!]))
        : undefined,
      majorityIds,
    };
    update({
      ...scorePatch(scoresBefore, results, r),
      reveal,
      [`history/q${r.meta.questionIndex}`]: history,
      'meta/phase': 'REVEAL',
      'meta/phaseEndsAt': null,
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
        [`history/q${r.meta.questionIndex}/points`]: Object.fromEntries(
          Object.entries(results).map(([id, res]) => [id, res.points]),
        ),
      });
    },
    [roomRef, update],
  );

  const showIntro = (index: number, title: string, subtitle: string | null, ms: number) =>
    update({
      'meta/phase': 'INTRO_ROUND',
      'meta/questionIndex': index,
      'meta/introTitle': title,
      'meta/introSubtitle': subtitle,
      'meta/phaseEndsAt': serverNow() + ms,
      currentQuestion: null,
      currentSubmissions: null,
      reveal: null,
    });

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
    [roomRef, startQuestion, update],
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
          currentQuestion: null,
          currentSubmissions: null,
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
            if (last) return update({ 'meta/phase': 'FINAL_AWARDS' });
            if (!r.settings.hideLeaderboardBeforeFinal && (questionIndex + 1) % LEADERBOARD_EVERY === 0)
              return update({ 'meta/phase': 'LEADERBOARD' });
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
        if (r.meta.phase === 'QUESTION') once(`lock-${r.meta.questionStartedAt}`, lockQuestion);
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

      removePlayer: (pid: string) => update({ [`players/${pid}`]: null, [`currentSubmissions/${pid}`]: null }),

      backToMenu(keepScores: boolean) {
        const r = get();
        const patch: Record<string, unknown> = {
          'meta/phase': 'MODE_MENU',
          'meta/paused': false,
          'meta/phaseEndsAt': null,
          'meta/audioPlaying': false,
          currentQuestion: null,
          currentSubmissions: null,
          hostOverrides: null,
          reveal: null,
        };
        if (!keepScores) for (const [pid] of playersOf(r)) patch[`players/${pid}/score`] = 0;
        update(patch);
      },

      setAudioPlaying: (playing: boolean) => update({ 'meta/audioPlaying': playing }),
    };
  }, [update, startQuestion, lockQuestion, revealQuestion, goToQuestion, setOverride]);

  /* ---- Boucle d'horloge (auto-transitions + bots) ----------------- */

  useEffect(() => {
    const tick = () => {
      const r = roomRef.current;
      if (!r || r.meta.paused) return;
      const m = r.meta;
      const now = serverNow();

      if (m.phase === 'INTRO_ROUND' && m.phaseEndsAt && now >= m.phaseEndsAt) {
        once(`intro-${m.questionIndex}-${m.phaseEndsAt}`, () => startQuestion(m.questionIndex));
      }

      if (m.phase === 'QUESTION' && r.currentQuestion && m.questionStartedAt) {
        const q = r.currentQuestion;
        const subs = r.currentSubmissions ?? {};
        // Bots : délais de réponse variés, planifiés au début de la question.
        if (bots.current.key !== m.questionStartedAt) {
          const maxDelay = Math.min(r.settings.timerSeconds * 700, 14000);
          const plan: Record<string, number> = {};
          for (const [pid, p] of playersOf(r)) if (p.isBot) plan[pid] = 1200 + Math.random() * (maxDelay - 1200);
          bots.current = { key: m.questionStartedAt, plan };
        }
        for (const [pid, delay] of Object.entries(bots.current.plan)) {
          const bot = r.players?.[pid];
          if (!bot?.active || !q.eligible[pid] || subs[pid] || now < m.questionStartedAt + delay) continue;
          once(`bot-${m.questionStartedAt}-${pid}`, () => {
            const sub = q.kind === 'quiz' ? botQuizAnswer(q) : botVote(pid, r);
            backend.set(`${path}/currentSubmissions/${pid}`, clean({ ...sub, submittedAt: now }));
          });
        }
        const ids = eligibleActiveIds(r);
        const allIn = ids.length > 0 && ids.every((id) => subs[id]);
        if (allIn || (m.phaseEndsAt && now >= m.phaseEndsAt)) once(`lock-${m.questionStartedAt}`, lockQuestion);
      }

      if (m.phase === 'LOCKED_SUSPENSE' && m.phaseEndsAt && now >= m.phaseEndsAt) {
        once(`reveal-${m.questionStartedAt}`, revealQuestion);
      }
    };
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [roomRef, path, startQuestion, lockQuestion, revealQuestion]);

  return actions;
}

export type HostActions = ReturnType<typeof useHostEngine>;
