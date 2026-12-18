import { useCallback, useEffect, useRef, useState } from 'react';
import type { Phase, PublicQuestion } from '../types';
import { soundManager } from '../utils/soundManager';
import { useSoundState } from './useHostSounds';

type Status = 'idle' | 'loading' | 'playing' | 'paused' | 'blocked' | 'error';

/**
 * Lecteur des extraits du Quiz Musique — exclusivement sur le PC Hôte (aucun son sur les téléphones).
 * - Lecture automatique au début de la question, de clipStartSec à clipEndSec.
 * - Arrêt et remise à zéro à chaque changement de question / de phase.
 * - Extrait absent ou illisible : la question continue en mode texte, sans erreur.
 * - Mute et volume : ceux du gestionnaire de sons global.
 */
export function HostAudio({ question, phase, paused, onPlayingChange }: {
  question: PublicQuestion | null | undefined;
  phase: Phase;
  paused: boolean;
  onPlayingChange: (playing: boolean) => void;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const { unlocked } = useSoundState();
  const [status, setStatus] = useState<Status>('idle');
  const url = question?.audioUrl ?? null;
  const qid = question?.id ?? null;
  const start = Math.max(0, question?.clipStartSec ?? 0);
  const end = question?.clipEndSec ?? null;
  const shouldPlay = !!url && phase === 'QUESTION' && !paused;

  // Le moteur écrit meta/audioPlaying : on ne prévient qu'en cas de changement réel.
  const reported = useRef<boolean | null>(null);
  const onChange = useRef(onPlayingChange);
  onChange.current = onPlayingChange;
  const report = useCallback((playing: boolean) => {
    if (reported.current === playing) return;
    reported.current = playing;
    onChange.current(playing);
  }, []);

  /** Extrait déjà lancé automatiquement pour cette question / arrivé à clipEndSec. */
  const autoStarted = useRef<string | null>(null);
  const clipDone = useRef(false);

  const playFrom = useCallback(
    (from: number | null) => {
      const a = audio.current;
      if (!a || !a.src) return;
      const go = () => {
        if (from !== null) {
          const safe = Number.isFinite(a.duration) && from >= a.duration ? 0 : from;
          try {
            a.currentTime = safe;
          } catch {
            /* métadonnées pas encore prêtes */
          }
          clipDone.current = false;
        }
        a.play().catch((e: unknown) => {
          // Lecture bloquée par le navigateur (pas encore d'interaction) : on attend « Activer le son ».
          const blocked = (e as DOMException)?.name === 'NotAllowedError';
          setStatus(blocked ? 'blocked' : 'error');
          report(false);
        });
      };
      if (a.readyState >= 1) go();
      else a.addEventListener('loadedmetadata', go, { once: true });
    },
    [report],
  );

  // Inscription auprès du gestionnaire (mute + volume global) et nettoyage final.
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    const unregister = soundManager.registerMedia(a);
    return () => {
      unregister();
      a.pause();
      a.removeAttribute('src');
      a.load();
    };
  }, []);

  // Changement de question : arrêt, remise à zéro, chargement du nouvel extrait.
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    a.pause();
    autoStarted.current = null;
    clipDone.current = false;
    if (url) {
      a.src = url;
      a.load();
      setStatus('loading');
    } else {
      a.removeAttribute('src');
      a.load();
      setStatus('idle');
      report(false);
    }
  }, [url, qid, report]);

  // Lecture automatique au début de la question ; arrêt pendant le suspense, la révélation et la pause repas ;
  // reprise après la pause repas. (Les transitions seules comptent : un ⏸ manuel n'est jamais annulé.)
  const prevShould = useRef(false);
  useEffect(() => {
    const a = audio.current;
    const was = prevShould.current;
    prevShould.current = shouldPlay;
    if (!a || !url) return;
    if (!shouldPlay) {
      if (was) a.pause();
      return;
    }
    if (autoStarted.current !== qid) {
      autoStarted.current = qid;
      playFrom(start);
    } else if (!was && a.paused && !clipDone.current) {
      playFrom(null);
    }
  }, [shouldPlay, qid, url, start, playFrom]);

  // Lecture bloquée par le navigateur : nouvel essai (une fois) dès que le son est activé.
  const retried = useRef<string | null>(null);
  useEffect(() => {
    if (!unlocked || status !== 'blocked' || !shouldPlay || retried.current === qid) return;
    retried.current = qid;
    playFrom(start);
  }, [unlocked, status, shouldPlay, qid, start, playFrom]);

  // Toujours le même élément <audio> (jamais démonté entre deux questions).
  return (
    <div className={url ? 'flex items-center gap-2' : 'hidden'}>
      <audio
        ref={audio}
        preload="auto"
        className="hidden"
        onTimeUpdate={(e) => {
          if (end !== null && e.currentTarget.currentTime >= end) {
            clipDone.current = true;
            e.currentTarget.pause();
          }
        }}
        onPlaying={() => {
          setStatus('playing');
          report(true);
        }}
        onPause={() => {
          setStatus((s) => (s === 'error' || s === 'blocked' ? s : 'paused'));
          report(false);
        }}
        onEnded={() => {
          clipDone.current = true;
          setStatus('paused');
          report(false);
        }}
        onError={() => {
          // Fichier absent, URL expirée, hors ligne… : mode texte silencieux.
          if (!audio.current?.getAttribute('src')) return;
          setStatus('error');
          report(false);
        }}
      />
      {!url ? null : status === 'error' ? (
        <span className="text-sm opacity-70" title="La question reste jouable avec le texte et les indices">🔇 Extrait indisponible</span>
      ) : (
        <>
          {status === 'blocked' && <span className="text-sm text-or">Son bloqué : cliquez sur « Activer le son »</span>}
          <button className="btn-ghost px-3 py-1.5 text-sm" onClick={() => playFrom(start)}>▶ Relancer</button>
          <button
            className="btn-ghost px-3 py-1.5 text-sm"
            disabled={status !== 'playing'}
            onClick={() => audio.current?.pause()}
          >
            ⏸ Pause
          </button>
        </>
      )}
    </div>
  );
}
