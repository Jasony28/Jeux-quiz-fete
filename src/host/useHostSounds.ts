import { useEffect, useRef } from 'react';
import { SUSPENSE_MS } from '../config/gameConfig';
import { soundManager } from '../utils/soundManager';
import type { RoomState } from '../types';
import { DRUM_MS, type FinalStep, winnerShown } from '../utils/finale';

/**
 * Bruitages de l'écran TV, déduits de l'état de la salle :
 * validation joueur, tic-tac des 10 dernières secondes, roulement de tambour,
 * bonne / mauvaise réponse, chambrage contre-génération, réactions emoji,
 * transitions et fanfare finale. Rien n'est joué sur les téléphones.
 */
export function useHostSounds(room: RoomState | null | undefined, now: number, finalStep: FinalStep | null) {
  const phase = room?.meta.phase ?? null;
  const paused = !!room?.meta.paused;
  const startedAt = room?.meta.questionStartedAt ?? null;
  const step = room?.meta.step ?? null;
  const phaseEndsAt = room?.meta.phaseEndsAt ?? null;

  /* ---- Changements de phase -------------------------------------- */
  const prevPhase = useRef<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    const prev = prevPhase.current;
    prevPhase.current = phase;
    // Premier rendu (rafraîchissement de la page) : on ne rejoue pas le son de la phase en cours.
    if (prev === null || prev === phase || !phase) return;
    if (prev === 'LOCKED_SUSPENSE') soundManager.stopDrumroll();
    switch (phase) {
      case 'INTRO_ROUND':
        soundManager.play('intro');
        break;
      case 'LOCKED_SUSPENSE':
        soundManager.startDrumroll(SUSPENSE_MS);
        break;
      case 'LEADERBOARD':
        soundManager.play('whoosh');
        break;
      case 'FINALE_BET':
        soundManager.play('bet');
        break;
    }
  }, [phase]);

  /* ---- Podium à suspense ------------------------------------------ */
  // Valeur initiale : étape déjà à l'écran au chargement de la page, on ne la rejoue pas.
  const prevFinal = useRef<{ step: FinalStep | null } | null>(null);
  const loaded = !!room;
  useEffect(() => {
    if (!loaded) return;
    const prev = prevFinal.current;
    prevFinal.current = { step: finalStep };
    if (!prev || prev.step === finalStep) return;
    if (prev.step === 'drum') soundManager.stopDrumroll();
    if (!finalStep) return;
    if (finalStep === 'intro') soundManager.play('intro');
    else if (finalStep === 'drum') soundManager.startDrumroll(DRUM_MS);
    else if (finalStep === 'team') soundManager.play('correct');
    else if (!winnerShown(finalStep)) soundManager.play('reveal');
    else if (!winnerShown(prev.step)) soundManager.play('fanfare');
  }, [finalStep, loaded]);

  /* ---- Révélation : bonne / mauvaise réponse ---------------------- */
  const revealKey = room?.reveal ? `${room.reveal.questionId}-${startedAt}` : null;
  // Valeur initiale = révélation déjà affichée au chargement de la page : on ne la rejoue pas.
  const lastReveal = useRef<string | null>(revealKey);
  useEffect(() => {
    if (!revealKey || phase !== 'REVEAL' || lastReveal.current === revealKey) return;
    lastReveal.current = revealKey;
    const reveal = room!.reveal!;
    const results = Object.values(reveal.results ?? {});
    if (room!.currentQuestion?.kind === 'quiz') {
      soundManager.play(results.some((r) => r.correct) ? 'correct' : 'wrong');
      if (results.some((r) => r.chambrage)) timers.current.push(setTimeout(() => soundManager.play('chambrage'), 900));
    } else {
      soundManager.play('reveal');
    }
  }, [revealKey, phase, room]);

  /* ---- Validation des joueurs (✓) --------------------------------- */
  const answered = phase === 'QUESTION'
    ? Object.keys((step === 'vote' ? room?.currentVotes : room?.currentSubmissions) ?? {}).length
    : 0;
  const answeredRef = useRef<{ key: string; count: number }>({ key: '', count: 0 });
  useEffect(() => {
    const key = `${startedAt}-${step}`;
    if (answeredRef.current.key !== key) {
      answeredRef.current = { key, count: answered };
      return;
    }
    if (answered > answeredRef.current.count) soundManager.play('submit');
    answeredRef.current.count = answered;
  }, [answered, startedAt, step]);

  /* ---- Tic-tac des 10 dernières secondes -------------------------- */
  const secsLeft = phase === 'QUESTION' && !paused && phaseEndsAt ? Math.ceil((phaseEndsAt - now) / 1000) : null;
  const lastTick = useRef<{ key: number | null; sec: number | null }>({ key: null, sec: null });
  useEffect(() => {
    if (secsLeft === null) return;
    if (lastTick.current.key !== phaseEndsAt) lastTick.current = { key: phaseEndsAt, sec: null };
    if (secsLeft < 1 || secsLeft > 10 || lastTick.current.sec === secsLeft) return;
    lastTick.current.sec = secsLeft;
    soundManager.play(secsLeft <= 3 ? 'tickUrgent' : 'tick');
  }, [secsLeft, phaseEndsAt]);

  /* ---- Pause : on coupe le tambour -------------------------------- */
  useEffect(() => {
    if (paused) soundManager.stopDrumroll();
  }, [paused]);

  /* ---- Réactions emoji -------------------------------------------- */
  const reactionKeys = Object.keys(room?.reactions ?? {});
  const newest = reactionKeys.length ? reactionKeys.sort().at(-1)! : null;
  const seenReaction = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (seenReaction.current === undefined) {
      seenReaction.current = newest;
      return;
    }
    if (newest && newest !== seenReaction.current && (seenReaction.current === null || newest > seenReaction.current)) {
      soundManager.play('reaction');
    }
    seenReaction.current = newest;
  }, [newest]);

  /* ---- Nettoyage --------------------------------------------------- */
  useEffect(() => {
    const list = timers.current;
    return () => {
      for (const t of list) clearTimeout(t);
      list.length = 0;
      soundManager.stopDrumroll();
    };
  }, []);
}
