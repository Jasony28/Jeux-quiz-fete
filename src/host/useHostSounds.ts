import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { RoomState } from '../types';
import { soundManager } from '../utils/soundManager';

/** État du son (débloqué, mute, volume) pour l'interface. */
export function useSoundState() {
  return useSyncExternalStore(soundManager.subscribe, soundManager.getState);
}

/**
 * Déclenche les bruitages de l'écran TV à partir des changements de l'état de la salle.
 * Au premier rendu (ex. rafraîchissement de la page) on mémorise l'état sans rien jouer.
 */
export function useHostSounds(room: RoomState | null | undefined, now: number) {
  const prev = useRef<{
    phase: string | null;
    question: number | null;
    subs: Set<string>;
    votes: Set<string>;
    reactions: Set<string>;
  } | null>(null);
  const lastTick = useRef<{ key: string; secs: number }>({ key: '', secs: -1 });
  const timers = useRef<number[]>([]);

  useEffect(() => {
    soundManager.installAutoUnlock();
    const list = timers.current;
    return () => {
      soundManager.stop('drumroll');
      for (const id of list) clearTimeout(id);
    };
  }, []);

  // Événements (phases, réponses, votes, réactions).
  useEffect(() => {
    if (!room) return;
    const m = room.meta;
    const subs = new Set(Object.keys(room.currentSubmissions ?? {}));
    const votes = new Set(Object.keys(room.currentVotes ?? {}));
    const reactions = new Set(Object.keys(room.reactions ?? {}));
    const p = prev.current;
    prev.current = { phase: m.phase, question: m.questionStartedAt, subs, votes, reactions };
    if (!p) return;

    if (p.phase !== m.phase) {
      if (p.phase === 'LOCKED_SUSPENSE') soundManager.stop('drumroll');
      if (m.phase === 'LOCKED_SUSPENSE') soundManager.play('drumroll');
      if (m.phase === 'FINAL_AWARDS') soundManager.play('fanfare');
      if (m.phase === 'REVEAL' && room.reveal) {
        const results = Object.values(room.reveal.results ?? {});
        if (room.currentQuestion?.kind === 'quiz') {
          soundManager.play(results.some((r) => r.correct) ? 'correct' : 'wrong');
          if (results.some((r) => r.chambrage)) timers.current.push(window.setTimeout(() => soundManager.play('chambrage'), 900));
        } else {
          soundManager.play('reveal');
        }
      }
    }

    if (m.phase === 'QUESTION' && p.question === m.questionStartedAt) {
      if ([...subs].some((id) => !p.subs.has(id)) || [...votes].some((id) => !p.votes.has(id))) soundManager.play('submit');
    }
    if ([...reactions].some((k) => !p.reactions.has(k))) soundManager.play('emoji');
  }, [room]);

  // Tic-tac : une fois par seconde pendant les 10 dernières secondes (jamais en double).
  const m = room?.meta;
  const secs = m?.phase === 'QUESTION' && !m.paused && m.phaseEndsAt ? Math.ceil((m.phaseEndsAt - now) / 1000) : null;
  const tickKey = `${m?.questionStartedAt}-${m?.step ?? ''}`;
  useEffect(() => {
    if (secs === null || secs < 1 || secs > 10) return;
    if (lastTick.current.key === tickKey && lastTick.current.secs === secs) return;
    lastTick.current = { key: tickKey, secs };
    soundManager.play(secs <= 3 ? 'tickUrgent' : 'tick');
  }, [secs, tickKey]);
}
