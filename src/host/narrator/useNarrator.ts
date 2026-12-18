import { useEffect, useRef } from 'react';
import { MODES, MUSIC_TYPES, WHEEL_EVENTS } from '../../config/gameConfig';
import { getQuizQuestion } from '../../data';
import { serverNow } from '../../lib/hooks';
import { playersOf } from '../../lib/room';
import type { RoomState } from '../../types';
import { useSound } from '../../utils/soundManager';
import type { NarratorLineKey } from '../../config/narratorLines';
import { joinNames, narrator, questionText } from './narrator';

/**
 * Fait parler le narrateur selon l'état de la salle (écran TV uniquement).
 * Règle « zéro cacophonie » : la parole est coupée à chaque changement de
 * phase, pendant la pause et dès qu'un extrait musical est joué.
 */
export function useNarrator(room: RoomState | null | undefined) {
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
    narrator.warmup(); // télécharge la voix naturelle dès l'ouverture de l'écran Hôte
    return () => narrator.stop();
  }, []);

  /* Clé unique de « moment » : chaque nouveau moment coupe la parole et parle une fois. */
  const momentKey = [phase, qIndex, startedAt, step, introTitle, wheelStart, revealId].join('|');
  const first = useRef(true);
  const lastKey = useRef<string | null>(null);
  useEffect(() => {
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
    narrate(r, names(), timers);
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

function topIds(scores: Record<string, number>): string[] {
  const vals = Object.values(scores);
  if (!vals.length) return [];
  const max = Math.max(...vals);
  return Object.keys(scores).filter((id) => scores[id] === max);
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
      if (mode && title.includes(mode.label)) {
        narrator.say(`intro_${mode.id}` as NarratorLineKey);
      } else if (/finale/i.test(title)) {
        narrator.say('intro_finale');
      } else {
        const id = m.playlist?.[m.questionIndex];
        const mt = id ? getQuizQuestion(id)?.musicType : null;
        if (mt && MUSIC_TYPES.some((t) => t.id === mt)) narrator.say(`intro_${mt}` as NarratorLineKey);
      }
      return;
    }
    case 'WHEEL': {
      const w = m.wheel;
      narrator.say('wheel');
      if (!w) return;
      const ev = WHEEL_EVENTS.find((e) => e.id === w.segments[w.resultIndex]);
      if (!ev) return;
      const delay = Math.max(0, w.spinStartedAt + w.spinMs - serverNow()) + 300;
      timers.push(setTimeout(() => {
        narrator.stop();
        narrator.say('wheelResult', { effect: `${ev.label}. ${ev.desc}` });
      }, delay));
      return;
    }
    case 'FINALE_BET':
      narrator.say('finaleBet');
      return;
    case 'QUESTION': {
      if (!q || m.audioPlaying) return;
      if (m.step === 'vote') {
        narrator.say('freeVote');
        return;
      }
      const last = m.totalQuestions > 1 && m.questionIndex === m.totalQuestions - 1;
      const lead = narrator.line(last ? 'questionLast' : 'question', { n: m.questionIndex + 1, total: m.totalQuestions });
      const text = narrator.settings.readQuestions ? questionText(q) : '';
      narrator.enqueue(text ? [lead, text] : [lead]);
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
        const chambre = ids.filter((id) => results[id].chambrage);
        if (chambre.length) items.push(narrator.line('chambrage', { name: nameList(chambre.slice(0, 2)) }));
        narrator.enqueue(items);
        return;
      }
      const majority = rev.majorityIds ?? [];
      if (q.kind === 'free_text') {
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
      const scores = Object.fromEntries(playersOf(r).map(([id, p]) => [id, p.score]));
      const top = topIds(scores);
      if (!top.length) return;
      if (top.length === 1) narrator.say('leaderboard', { name: names[top[0]], score: scores[top[0]] });
      else narrator.say('leaderboardTie', { names: nameList(top) });
      return;
    }
    case 'FINAL_AWARDS': {
      const scores = Object.fromEntries(playersOf(r).map(([id, p]) => [id, p.score]));
      const top = topIds(scores);
      const items = [];
      if (top.length === 1) items.push(narrator.line('final', { name: names[top[0]] }));
      else if (top.length > 1) items.push(narrator.line('finalTie', { names: nameList(top) }));
      items.push(narrator.line('finalThanks'));
      narrator.enqueue(items);
      return;
    }
  }
}
