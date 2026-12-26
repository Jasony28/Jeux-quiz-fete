import { useEffect, useRef } from 'react';
import { MODES, ROUND_TYPES } from '../../config/gameConfig';
import { getQuizQuestion } from '../../data';
import { tx } from '../../lib/theme';
import { nextStep } from '../../utils/show';
import { wheelEvent } from '../../utils/modifiers';
import { serverNow } from '../../lib/hooks';
import { playersOf, rankedRoom } from '../../lib/room';
import type { PlayerResult, RoomState } from '../../types';
import { useSound } from '../../utils/soundManager';
import type { FinalStep } from '../../utils/finale';
import { teamRanking } from '../../utils/teams';
import type { NarratorLineKey } from '../../config/narratorLines';
import { joinNames, narrator, questionText } from './narrator';

/**
 * Fait parler le narrateur selon l'état de la salle (écran TV uniquement).
 * Règle « zéro cacophonie » : la parole est coupée à chaque changement de
 * phase, pendant la pause et dès qu'un extrait musical est joué.
 */
export function useNarrator(room: RoomState | null | undefined, code?: string, finalStep: FinalStep | null = null) {
  const sound = useSound();
  const phase = room?.meta.phase ?? null;
  const paused = !!room?.meta.paused;
  const audioPlaying = !!room?.meta.audioPlaying;
  const qIndex = room?.meta.questionIndex ?? 0;
  const startedAt = room?.meta.questionStartedAt ?? null;
  const step = room?.meta.step ?? null;
  const introTitle = room?.meta.introTitle ?? null;
  const wheelStart = room?.meta.wheel?.spinStartedAt ?? null;
  const revealId = room?.reveal ? `${room.reveal.questionId}-${startedAt}` : null;

  useEffect(() => {
    narrator.setRoom(code ?? null);
    return () => narrator.setRoom(null);
  }, [code]);

  const roomRef = useRef(room);
  useEffect(() => {
    roomRef.current = room;
  });
  const names = () => Object.fromEntries(playersOf(roomRef.current ?? null).map(([id, p]) => [id, p.name]));

  /* Coupures immédiates ------------------------------------------------ */
  useEffect(() => {
    if (paused || audioPlaying || sound.muted) narrator.stop();
  }, [paused, audioPlaying, sound.muted]);
  useEffect(() => {
    narrator.warmup(); // télécharge la voix naturelle (secours) dès l'ouverture de l'écran Hôte
    return () => narrator.stop();
  }, []);

  /* Clé unique de « moment » : chaque nouveau moment coupe la parole et parle une fois. */
  const momentKey = [phase, qIndex, startedAt, step, introTitle, wheelStart, revealId, finalStep].join('|');
  const first = useRef(true);
  const lastFinal = useRef<FinalStep | null>(null);
  const lastKey = useRef<string | null>(null);
  useEffect(() => {
    const before = lastFinal.current;
    lastFinal.current = finalStep;
    // Premier affichage (rafraîchissement de la page) : on ne relit pas l'écran en cours.
    if (first.current) {
      first.current = false;
      lastKey.current = momentKey;
      return;
    }
    if (lastKey.current === momentKey) return;
    lastKey.current = momentKey;
    narrator.stop();
    const r = roomRef.current;
    if (!r || r.meta.paused) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (finalStep) narrateFinal(r, finalStep, before);
    else narrate(r, names(), timers);
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [momentKey]);

  /* Lobby : accueil des nouveaux joueurs par leur prénom ---------------- */
  // « null » tant que la salle n'est pas chargée : la liste initiale n'est pas saluée.
  const playerIds = room ? `ids:${Object.keys(room.players ?? {}).sort().join(',')}` : null;
  const known = useRef<Set<string> | null>(null);
  useEffect(() => {
    const r = room;
    if (!r || playerIds === null) return;
    const players = r.players ?? {};
    if (known.current === null) {
      known.current = new Set(Object.keys(players));
      return;
    }
    const fresh = Object.keys(players).filter((id) => !known.current!.has(id) && !players[id].isBot);
    for (const id of Object.keys(players)) known.current.add(id);
    if (!fresh.length || audioPlaying || !['LOBBY', 'MODE_MENU'].includes(r.meta.phase)) return;
    narrator.say('playerJoined', { name: joinNames(fresh.map((id) => players[id].name)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerIds]);
}

/** Bouton « Démarrer la soirée » : premier clic = son + narrateur débloqués. */
export function narrateWelcome() {
  narrator.stop();
  narrator.say('lobby');
}

/** Mauvaises réponses consécutives par joueur (pour la vanne « série noire »). */
const wrongStreaks = new Map<string, number>();
const seenReveals = new Set<string>();

export type Tease = { key: NarratorLineKey; vars: Record<string, string> };

const shuffle = <T,>(a: T[]): T[] => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

/**
 * Choisit UNE vanne pour les joueurs qui se sont trompés (ou n'ont pas répondu),
 * par ordre de priorité : série de 3 erreurs, poker perdu, joker double gâché,
 * question de sa propre génération ratée, puis erreur simple ou groupée, puis endormi.
 * Renvoie null si tout le monde a juste ou si personne n'a trouvé (réplique dédiée).
 */
export function pickTease(
  results: Record<string, PlayerResult>,
  names: Record<string, string>,
  streaks: Map<string, number> = new Map(),
): Tease | null {
  const ids = Object.keys(results).filter((id) => names[id]);
  const wrong = ids.filter((id) => !results[id].correct && !results[id].asleep);
  const asleep = ids.filter((id) => results[id].asleep);
  const anyCorrect = ids.some((id) => results[id].correct);
  const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];
  const one = (key: NarratorLineKey, list: string[]): Tease => ({ key, vars: { name: names[pick(list)] } });

  const streak = wrong.filter((id) => (streaks.get(id) ?? 0) >= 3 && (streaks.get(id) ?? 0) % 3 === 0);
  if (streak.length) return one('wrongStreak', streak);
  const poker = wrong.filter((id) => results[id].jokerUsed === 'poker');
  if (poker.length) return one('pokerLost', poker);
  const dbl = wrong.filter((id) => results[id].jokerUsed === 'double');
  if (dbl.length) return one('doubleLost', dbl);
  const chambre = wrong.filter((id) => results[id].chambrage);
  if (chambre.length) return one('chambrage', chambre);
  if (!anyCorrect) return null; // « personne n'a trouvé » suffit
  if (wrong.length === 1) return one('wrongOne', wrong);
  if (wrong.length > 1) {
    const chosen = shuffle(wrong).slice(0, 3);
    return { key: 'wrongMany', vars: { names: joinNames(chosen.map((id) => names[id])) } };
  }
  if (asleep.length) return one('asleep', asleep);
  return null;
}

/** Met à jour les séries d'erreurs (une seule fois par révélation). */
export function updateStreaks(results: Record<string, PlayerResult>, streaks: Map<string, number>) {
  for (const [id, res] of Object.entries(results)) streaks.set(id, res.correct ? 0 : (streaks.get(id) ?? 0) + 1);
}

function topIds(scores: Record<string, number>): string[] {
  const vals = Object.values(scores);
  if (!vals.length) return [];
  const max = Math.max(...vals);
  return Object.keys(scores).filter((id) => scores[id] === max);
}

/** Podium à suspense : chaque place est annoncée au moment où elle s'affiche, jamais avant. */
function narrateFinal(full: RoomState, step: FinalStep, before: FinalStep | null) {
  const r = rankedRoom(full);
  const players = r.players ?? {};
  const ranking = playersOf(r).sort((a, b) => b[1].score - a[1].score || a[1].joinedAt - b[1].joinedAt);
  const winner = () => {
    const top = ranking.filter(([, p]) => p.score === ranking[0][1].score).map(([, p]) => p.name);
    return top.length === 1 ? narrator.line('final', { name: top[0] }) : narrator.line('finalTie', { names: joinNames(top) });
  };
  if (!ranking.length) return;
  if (step === 'intro') narrator.say('finalSuspense');
  else if (step === 'third' && ranking[2]) narrator.say('finalThird', { name: ranking[2][1].name });
  else if (step === 'second' && ranking[1]) narrator.say('finalSecond', { name: ranking[1][1].name });
  else if (step === 'first') narrator.enqueue([winner()]);
  else if (step === 'team') {
    const best = teamRanking(players)[0];
    if (best) narrator.say('finalTeam', { name: best.name });
  } else if (step === 'done') {
    // Suspense passé avec « Espace » : le nom du gagnant n'a pas encore été dit.
    narrator.enqueue([...(before === 'first' || before === 'team' ? [] : [winner()]), narrator.line('finalThanks')]);
  }
}

function narrate(r: RoomState, names: Record<string, string>, timers: ReturnType<typeof setTimeout>[]) {
  const m = r.meta;
  const q = r.currentQuestion;
  const nameList = (ids: string[]) => joinNames(ids.map((id) => names[id]).filter(Boolean));
  switch (m.phase) {
    case 'LOBBY':
      narrator.say('lobby');
      return;
    case 'MODE_MENU':
      narrator.say('menu');
      return;
    case 'INTRO_ROUND': {
      const mode = MODES.find((x) => x.id === m.activeMode);
      const title = m.introTitle ?? '';
      if (m.show?.steps[m.show.index]?.finale && m.questionIndex === 0 && /finale/i.test(title)) {
        narrator.say('intro_grande_finale');
      } else if (mode && title.includes(tx(mode.label))) {
        narrator.say(`intro_${mode.id}` as NarratorLineKey);
      } else if (/finale/i.test(title)) {
        narrator.say('intro_finale');
      } else {
        const id = m.playlist?.[m.questionIndex];
        const mt = id ? getQuizQuestion(id)?.musicType : null;
        if (mt && ROUND_TYPES.some((t) => t.id === mt)) narrator.say(`intro_${mt}` as NarratorLineKey);
      }
      return;
    }
    case 'WHEEL': {
      const w = m.wheel;
      narrator.say('wheel');
      if (!w) return;
      const ev = wheelEvent(w.segments[w.resultIndex]);
      if (!ev) return;
      const delay = Math.max(0, w.spinStartedAt + w.spinMs - serverNow()) + 300;
      timers.push(setTimeout(() => {
        narrator.stop();
        narrator.say('wheelResult', { effect: `${ev.label}. ${ev.desc}` });
      }, delay));
      return;
    }
    case 'PHOTO_DROP':
      narrator.say('photoDrop');
      return;
    case 'BLUFF_WRITE':
      narrator.say('bluffWrite');
      return;
    case 'FINALE_BET':
      narrator.say('finaleBet');
      return;
    case 'QUESTION': {
      if (!q || m.audioPlaying) return;
      if (m.step === 'vote') {
        narrator.say('freeVote');
        return;
      }
      if (m.step === 'show') {
        narrator.say('betisierShow');
        return;
      }
      const last = m.totalQuestions > 1 && m.questionIndex === m.totalQuestions - 1;
      const lead = narrator.line(last ? 'questionLast' : 'question', { n: m.questionIndex + 1, total: m.totalQuestions });
      const text = narrator.settings.readQuestions ? questionText(q) : '';
      narrator.enqueue(text ? [lead, { text, question: true }] : [lead]);
      return;
    }
    case 'LOCKED_SUSPENSE':
      narrator.say('suspense');
      return;
    case 'REVEAL': {
      const rev = r.reveal;
      if (!rev || !q) return;
      const results = rev.results ?? {};
      const ids = Object.keys(results);
      if (q.kind === 'quiz') {
        const items = [narrator.line('revealAnswer', { answer: rev.answer })];
        const correct = ids.filter((id) => results[id].correct);
        if (!correct.length) items.push(narrator.line('revealNobody'));
        else if (correct.length === ids.length && ids.length > 1) items.push(narrator.line('revealEveryone'));
        else {
          const fastest = ids.filter((id) => results[id].rank === 0);
          if (fastest.length) items.push(narrator.line('revealFastest', { name: nameList(fastest) }));
        }
        const revealKey = `${rev.questionId}-${m.questionStartedAt}`;
        if (!seenReveals.has(revealKey)) {
          seenReveals.add(revealKey);
          updateStreaks(results, wrongStreaks);
        }
        const tease = pickTease(results, names, wrongStreaks);
        if (tease) items.push(narrator.line(tease.key, tease.vars));
        narrator.enqueue(items);
        return;
      }
      if (q.kind === 'estimate') {
        const closest = rev.majorityIds ?? [];
        const exact = closest.some((id) => results[id]?.exact);
        narrator.enqueue([
          narrator.line('revealAnswer', { answer: rev.answer }),
          ...(closest.length ? [narrator.line(exact ? 'estimateExact' : 'estimateClosest', { name: nameList(closest) })] : []),
        ]);
        return;
      }
      if (q.kind === 'bluff') {
        const author = q.authorId ? names[q.authorId] : null;
        const guessers = ids.filter((id) => id !== q.authorId && !results[id].asleep);
        const fooled = q.authorId ? results[q.authorId]?.votesReceived ?? 0 : 0;
        const found = guessers.filter((id) => results[id].correct).length;
        const key = !author || guessers.length < 2 ? 'bluffTruth' : fooled === guessers.length ? 'bluffAll' : found === guessers.length ? 'bluffNone' : 'bluffTruth';
        narrator.say(key, { name: author ?? '', answer: rev.answer });
        return;
      }
      if (q.kind === 'whose') {
        const owner = rev.ownerId ? names[rev.ownerId] : null;
        if (!owner) return;
        if (q.mode === 'selfies') {
          narrator.say('selfieOwner', { name: owner });
          return;
        }
        const guessers = ids.filter((id) => id !== rev.ownerId && !results[id].asleep);
        const found = guessers.filter((id) => results[id].correct);
        const key = guessers.length >= 2 && !found.length ? 'photoNobody' : guessers.length >= 2 && found.length === guessers.length ? 'photoEveryone' : 'photoOwner';
        narrator.say(key, { name: owner });
        return;
      }
      const majority = rev.majorityIds ?? [];
      if (q.kind === 'free_text') {
        const unanimous = ids.filter((id) => results[id].unanimous);
        if (unanimous.length === 1) {
          narrator.say('revealUnanimous', { name: names[unanimous[0]] ?? '' });
          return;
        }
        narrator.enqueue([majority.length ? narrator.line('revealFreeText', { name: nameList(majority) }) : narrator.line('revealNoVotes')]);
        return;
      }
      if (q.kind === 'dossier' && rev.answer) {
        narrator.say('revealAnswer', { answer: rev.answer });
        return;
      }
      if (!majority.length) narrator.say('revealNoVotes');
      else if (majority.length === 1) narrator.say('revealMajority', { name: names[majority[0]] ?? '' });
      else narrator.say('revealMajorityTie', { names: nameList(majority) });
      return;
    }
    case 'LEADERBOARD': {
      const next = m.questionIndex + 1 >= m.totalQuestions ? nextStep(m.show) : null;
      const nextLabel = next?.finale ? 'la grande finale' : tx(MODES.find((x) => x.id === next?.mode)?.label ?? '');
      const announce = next ? [narrator.line('showNext', { name: nextLabel })] : [];
      // Suspense total : on ne dit pas qui est en tête.
      if (r.settings.hideLeaderboardBeforeFinal) return narrator.enqueue(announce);
      const scores = Object.fromEntries(playersOf(r).map(([id, p]) => [id, p.score]));
      const top = topIds(scores);
      if (!top.length) return;
      const items = [
        top.length === 1
          ? narrator.line('leaderboard', { name: names[top[0]], score: scores[top[0]] })
          : narrator.line('leaderboardTie', { names: nameList(top) }),
      ];
      // Petite pique pour la lanterne rouge (une fois sur deux, à partir de 3 joueurs).
      const ids = Object.keys(scores);
      const min = Math.min(...ids.map((id) => scores[id]));
      const last = ids.filter((id) => scores[id] === min);
      if (ids.length >= 3 && last.length === 1 && min < scores[top[0]] && Math.random() < 0.5) {
        items.push(narrator.line('lastPlace', { name: names[last[0]] }));
      }
      narrator.enqueue([...items, ...announce]);
      return;
    }
  }
}
