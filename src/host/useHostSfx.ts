import { useEffect, useRef, useState } from 'react';
import { SUSPENSE_MS } from '../config/gameConfig';
import { installUnlock, sfx } from '../lib/sfx';
import type { RoomState } from '../types';

/** true dès que le navigateur autorise le son (après un premier clic / une touche). */
export function useSfxUnlocked() {
  const [unlocked, setUnlocked] = useState(sfx.unlocked);
  useEffect(() => {
    const off = installUnlock();
    const unsub = sfx.subscribe(setUnlocked);
    return () => { off(); unsub(); };
  }, []);
  return unlocked;
}

/**
 * Observe l'état de la salle et joue les bruitages correspondants sur la TV.
 * Purement « en lecture » : n'écrit rien en base, ne modifie pas la logique de jeu.
 */
export function useHostSfx(room: RoomState, now: number, enabled: boolean) {
  const prev = useRef<{
    phase?: string; started?: number | null; step?: string | null; players: number; subs: number; votes: number;
    secs?: number; reactions: Set<string>; paused?: boolean; first: boolean;
  }>({ players: 0, subs: 0, votes: 0, reactions: new Set(), first: true });

  const { phase, questionStartedAt, step, paused, phaseEndsAt, audioPlaying } = room.meta;
  const players = Object.keys(room.players ?? {}).length;
  const subs = Object.keys(room.currentSubmissions ?? {}).length;
  const votes = Object.keys(room.currentVotes ?? {}).length;
  const secs = phase === 'QUESTION' && phaseEndsAt && !paused ? Math.ceil(Math.max(0, phaseEndsAt - now) / 1000) : undefined;
  const reactionKeys = Object.keys(room.reactions ?? {}).join(',');

  useEffect(() => {
    const p = prev.current;
    const play: typeof sfx.play = (name, opts) => enabled && !p.first && sfx.play(name, opts);
    // Pendant un extrait musical, les bruitages sont atténués.
    const duck = audioPlaying ? 0.35 : 1;

    if (players > p.players && (phase === 'LOBBY' || phase === 'MODE_MENU')) play('join');
    if (paused !== p.paused && paused) play('pause');

    if (phase !== p.phase) {
      if (phase === 'INTRO_ROUND') play('whoosh');
      else if (phase === 'LOCKED_SUSPENSE') play('drumroll', { duration: SUSPENSE_MS / 1000 - 0.1 });
      else if (phase === 'REVEAL') play('reveal');
      else if (phase === 'LEADERBOARD' || phase === 'FINAL_AWARDS') play('fanfare');
    }
    if (phase === 'QUESTION' && (questionStartedAt !== p.started || (step === 'vote' && p.step !== 'vote'))) play('start', { gain: duck });
    if (phase === 'QUESTION' && questionStartedAt === p.started && (subs > p.subs || votes > p.votes)) play('submit', { gain: 0.8 * duck });

    if (secs !== undefined && secs !== p.secs && secs > 0 && secs <= 10 && p.secs !== undefined) {
      play(secs <= 5 ? 'tickUrgent' : 'tick', { gain: duck });
    }

    const current = new Set(reactionKeys ? reactionKeys.split(',') : []);
    for (const k of current) if (!p.reactions.has(k)) { play('pop', { gain: 0.7 }); break; }

    prev.current = { phase, started: questionStartedAt, step, players, subs, votes, secs, reactions: current, paused, first: false };
  }, [enabled, phase, questionStartedAt, step, players, subs, votes, secs, reactionKeys, paused, audioPlaying]);
}
