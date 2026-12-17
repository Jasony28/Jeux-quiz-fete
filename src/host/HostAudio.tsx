import { useEffect, useRef, useState } from 'react';
import { Pause, RotateCcw, Volume2, VolumeX } from 'lucide-react';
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
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const url = question?.audioUrl ?? null;
  const start = question?.clipStartSec ?? 0;
  const end = question?.clipEndSec ?? null;

  const setState = (p: boolean) => {
    setPlaying(p);
    onPlayingChange(p);
  };
  const replay = () => {
    const a = audio.current;
    if (!a) return;
    a.currentTime = start;
    a.play().then(() => setState(true)).catch(() => setState(false));
  };
  const pause = () => {
    audio.current?.pause();
    setState(false);
  };

  useEffect(() => {
    if (url && active) replay();
    else audio.current?.pause();
  }, [url, active, question?.id]);

  if (!url) return null;
  return (
    <div className="flex w-full max-w-[34rem] items-center gap-3 rounded-full bg-encre/90 py-1.5 pr-4 pl-1.5 text-tv-xs text-creme">
      <audio
        ref={audio}
        src={url}
        muted={muted}
        preload="auto"
        onTimeUpdate={(e) => {
          const a = e.currentTarget;
          const stop = end ?? a.duration;
          if (stop && Number.isFinite(stop)) setProgress(Math.min(1, Math.max(0, (a.currentTime - start) / (stop - start))));
          if (end !== null && a.currentTime >= end) pause();
        }}
        onEnded={() => setState(false)}
      />
      <button className="btn-or h-9 shrink-0 rounded-full px-3" onClick={replay}>
        <RotateCcw className="size-4" /> Relancer
      </button>
      <button className="btn-ghost h-9 shrink-0 rounded-full px-3" onClick={pause} disabled={!playing}>
        <Pause className="size-4" /> Pause
      </button>
      <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-white/15">
        <div className="h-full rounded-full bg-or transition-[width] duration-200 ease-linear" style={{ width: `${progress * 100}%` }} />
      </div>
      {muted ? <VolumeX className="size-4 shrink-0 text-canneberge" /> : <Volume2 className={`size-4 shrink-0 ${playing ? 'text-or' : 'opacity-50'}`} />}
    </div>
  );
}
