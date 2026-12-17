import { useEffect, useRef } from 'react';
import type { PublicQuestion } from '../types';

/**
 * Lecture des extraits MP3 — exclusivement sur le PC Hôte.
 * Si audioUrl est null, la question reste jouable en mode texte/indices.
 */
export function HostAudio({ question, active, muted, onPlayingChange }: {
  question: PublicQuestion | null | undefined;
  active: boolean;
  muted: boolean;
  onPlayingChange: (playing: boolean) => void;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const url = question?.audioUrl ?? null;
  const start = question?.clipStartSec ?? 0;
  const end = question?.clipEndSec ?? null;

  const replay = () => {
    const a = audio.current;
    if (!a) return;
    a.currentTime = start;
    a.play().then(() => onPlayingChange(true)).catch(() => onPlayingChange(false));
  };
  const pause = () => {
    audio.current?.pause();
    onPlayingChange(false);
  };

  const startedFor = useRef<string | null>(null);
  useEffect(() => {
    const a = audio.current;
    if (!url || !a) return;
    if (!active) {
      a.pause();
      return;
    }
    if (startedFor.current !== question?.id) {
      startedFor.current = question?.id ?? null;
      replay();
    } else if (a.paused && !a.ended) {
      a.play().then(() => onPlayingChange(true)).catch(() => onPlayingChange(false));
    }
  }, [url, active, question?.id]);

  if (!url) return null;
  return (
    <div className="flex items-center gap-2">
      <audio
        ref={audio}
        src={url}
        muted={muted}
        preload="auto"
        onTimeUpdate={(e) => end !== null && e.currentTarget.currentTime >= end && pause()}
        onEnded={() => onPlayingChange(false)}
        onPause={() => onPlayingChange(false)}
        onPlaying={() => onPlayingChange(true)}
      />
      <button className="btn-ghost px-3 py-2 text-sm" onClick={replay}>▶ Relancer l'extrait</button>
      <button className="btn-ghost px-3 py-2 text-sm" onClick={pause}>⏸ Pause audio</button>
    </div>
  );
}
