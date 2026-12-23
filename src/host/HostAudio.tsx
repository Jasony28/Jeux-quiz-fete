import { useCallback, useEffect, useRef, useState } from 'react';
import type { PublicQuestion } from '../types';
import { useSound, VOICE_DUCK } from '../utils/soundManager';

const LOAD_TIMEOUT_MS = 8000;

/**
 * Lecture des extraits MP3 — exclusivement sur le PC Hôte.
 * À monter avec `key={question.id}` : chaque question repart d'un lecteur neuf.
 * - respecte clipStartSec / clipEndSec ;
 * - suit le volume général et la coupure (M) du soundManager ;
 * - baisse le volume pendant le suspense (`ducked`) et quand le narrateur parle ;
 * - fichier absent / illisible : `onError` → la question repasse en mode texte, sans plantage.
 */
export function HostAudio({ question, paused, ducked, onPlayingChange, onError }: {
  question: PublicQuestion;
  paused: boolean;
  ducked: boolean;
  onPlayingChange: (playing: boolean) => void;
  onError: () => void;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const { muted, volume, voiceDucked } = useSound();
  const [failed, setFailed] = useState(false);
  const url = question.audioUrl ?? null;
  const start = Math.max(0, question.clipStartSec ?? 0);
  const end = question.clipEndSec != null && question.clipEndSec > start ? question.clipEndSec : null;

  /* On ne signale que les vrais changements (évite les écritures Firebase en rafale). */
  const reported = useRef<boolean | null>(null);
  const callbacks = useRef({ onPlayingChange, onError });
  useEffect(() => {
    callbacks.current = { onPlayingChange, onError };
  });
  const report = useCallback((playing: boolean) => {
    if (reported.current === playing) return;
    reported.current = playing;
    callbacks.current.onPlayingChange(playing);
  }, []);

  const finished = useRef(false);
  const started = useRef(false);

  const play = useCallback((fromStart: boolean) => {
    const a = audio.current;
    if (!a || failed) return;
    if (fromStart) {
      finished.current = false;
      try {
        a.currentTime = start;
      } catch {
        /* métadonnées pas encore chargées : corrigé dans onLoadedMetadata */
      }
    }
    a.play().catch(() => report(false));
  }, [failed, start, report]);

  const pause = useCallback(() => {
    audio.current?.pause();
    report(false);
  }, [report]);

  // Volume général, coupure et atténuation pendant le suspense.
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    a.muted = muted;
    a.volume = Math.min(1, Math.max(0, volume * (ducked ? 0.35 : 1) * (voiceDucked ? VOICE_DUCK : 1)));
  }, [muted, volume, ducked, voiceDucked]);

  // Lancement automatique, pause repas et reprise.
  useEffect(() => {
    const a = audio.current;
    if (!a || !url || failed) return;
    if (paused) {
      a.pause();
      return;
    }
    if (!started.current) {
      started.current = true;
      play(true);
    } else if (a.paused && !finished.current) {
      play(false);
    }
  }, [paused, url, failed, play]);

  // Nettoyage : on arrête la lecture au changement de question (le lecteur est démonté).
  // Ne pas vider `src` ici : en développement, React rejoue les effets (StrictMode).
  useEffect(() => {
    const a = audio.current;
    return () => a?.pause();
  }, []);

  // Extrait qui ne charge pas (réseau lent, URL morte) : repli en mode texte au bout de 8 s.
  const loaded = useRef(false);
  const fail = useCallback(() => {
    if (failed) return;
    setFailed(true);
    report(false);
    callbacks.current.onError();
  }, [failed, report]);
  useEffect(() => {
    if (!url || failed || paused) return;
    const t = setTimeout(() => {
      if (!loaded.current) fail();
    }, LOAD_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [url, failed, paused, fail]);

  if (!url) return null;
  if (failed) return <span className="text-sm opacity-70" title="Fichier introuvable ou illisible">🔇 Extrait indisponible — mode texte</span>;
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-white/5 py-0.5 pl-3 pr-0.5 mini:pl-0.5">
      <audio
        ref={audio}
        src={url}
        preload="auto"
        onCanPlay={() => {
          loaded.current = true;
        }}
        onLoadedMetadata={(e) => {
          const a = e.currentTarget;
          if (a.currentTime < start) a.currentTime = start;
        }}
        onTimeUpdate={(e) => {
          if (end !== null && e.currentTarget.currentTime >= end) {
            finished.current = true;
            pause();
          }
        }}
        onEnded={() => {
          finished.current = true;
          report(false);
        }}
        onPause={() => report(false)}
        onPlaying={() => report(true)}
        onError={fail}
      />
      <span className="text-sm opacity-70 mini:hidden">🎵 Extrait</span>
      <button className="btn-ghost px-3 py-1.5" onClick={() => play(true)} title="Relancer l'extrait depuis le début">▶ <span className="mini:hidden">Relancer</span><span className="hidden mini:inline">Extrait</span></button>
      <button className="btn-ghost px-3 py-1.5" onClick={pause} title="Mettre l'extrait en pause">⏸ <span className="mini:hidden">Pause</span></button>
    </div>
  );
}
