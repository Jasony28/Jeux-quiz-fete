import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { RoomState } from '../types';
import { soundManager } from '../utils/soundManager';

/** Apparition des marches du podium (ms après l'arrivée sur l'écran final) : 3ᵉ, 2ᵉ, 1ᵉʳ. */
export const PODIUM_DELAYS_MS = [600, 2000, 3600] as const;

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
      soundManager.setAmbientWanted(false);
      for (const id of list) clearTimeout(id);
    };
  }, []);

  // Musique d'ambiance douce : lobby, choix du jeu et pause repas.
  const phase = room?.meta.phase;
  const paused = !!room?.meta.paused;
  useEffect(() => {
    soundManager.setAmbientWanted(phase === 'LOBBY' || phase === 'MODE_MENU' || paused);
  }, [phase, paused]);

  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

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
      if (m.phase === 'FINAL_AWARDS') {
        // Podium dévoilé marche par marche : roulement, 3ᵉ, 2ᵉ… puis fanfare pour le vainqueur.
        soundManager.play('drumroll');
        later(() => soundManager.play('reveal'), PODIUM_DELAYS_MS[0]);
        later(() => soundManager.play('submit'), PODIUM_DELAYS_MS[1]);
        later(() => {
          soundManager.stop('drumroll');
          soundManager.play('fanfare');
        }, PODIUM_DELAYS_MS[2]);
      }
      if (m.phase === 'REVEAL' && room.reveal) {
        const results = Object.values(room.reveal.results ?? {});
        if (room.currentQuestion?.kind === 'quiz') {
          soundManager.play(results.some((r) => r.correct) ? 'correct' : 'wrong');
          if (results.some((r) => r.chambrage)) later(() => soundManager.play('chambrage'), 900);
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
