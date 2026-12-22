import { useEffect, useRef, useState } from 'react';
import { useServerNow } from '../lib/hooks';
import type { Player, RoomState } from '../types';
import { hashSeed } from '../utils/shuffle';
import { selfieEffect } from '../utils/selfies';
import { avatarEmoji } from './ui';

const SIDE = 480;

/** Portrait source : le selfie, ou l'avatar dessiné sur sa couleur (bots). */
function usePortrait(player: Player | undefined): CanvasImageSource | null {
  const [img, setImg] = useState<CanvasImageSource | null>(null);
  const photo = player?.photo;
  const avatar = player?.avatar;
  const color = player?.color;
  useEffect(() => {
    if (!avatar || !color) return;
    if (photo) {
      let alive = true;
      const el = new Image();
      el.onload = () => alive && setImg(el);
      el.src = photo;
      return () => {
        alive = false;
      };
    }
    const c = document.createElement('canvas');
    c.width = c.height = SIDE;
    const g = c.getContext('2d')!;
    g.fillStyle = color;
    g.fillRect(0, 0, SIDE, SIDE);
    g.font = `${SIDE * 0.7}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(avatarEmoji(avatar), SIDE / 2, SIDE * 0.54);
    setImg(c);
  }, [photo, avatar, color]);
  return img;
}

const sizeOf = (s: CanvasImageSource) => (s instanceof HTMLImageElement ? s.naturalWidth : SIDE);

/** Tête mystère : se dévoile peu à peu, entièrement visible vers la fin du chrono. */
export function MysteryFace({ room, playerId, totalMs, className = '' }: { room: RoomState; playerId: string; totalMs: number; className?: string }) {
  const now = useServerNow(60);
  const canvas = useRef<HTMLCanvasElement>(null);
  const portrait = usePortrait(room.players?.[playerId]);
  const { paused, remainingMsOnPause, phaseEndsAt } = room.meta;
  const id = room.currentQuestion?.id ?? '';
  const left = Math.min(totalMs, Math.max(0, paused ? remainingMsOnPause ?? 0 : (phaseEndsAt ?? now) - now));
  const p = Math.min(1, (totalMs - left) / (totalMs * 0.85));

  useEffect(() => {
    const g = canvas.current?.getContext('2d');
    if (!g || !portrait) return;
    const src = sizeOf(portrait);
    const effect = selfieEffect(id);
    if (effect === 'zoom') {
      // Départ très serré, sur un endroit du visage différent à chaque manche.
      const crop = src / 9 ** (1 - p);
      const h = hashSeed(id);
      const x = (src - crop) * (0.32 + (h % 37) / 100);
      const y = (src - crop) * (0.3 + ((h >> 6) % 41) / 100);
      g.imageSmoothingEnabled = true;
      g.drawImage(portrait, x, y, crop, crop, 0, 0, SIDE, SIDE);
      return;
    }
    // Mosaïque ou flou : image réduite à n×n points puis agrandie (sans ou avec lissage).
    const n = p >= 1 ? SIDE : Math.round(5 * 14 ** p);
    const small = document.createElement('canvas');
    small.width = small.height = n;
    const s = small.getContext('2d')!;
    s.imageSmoothingQuality = 'high';
    s.drawImage(portrait, 0, 0, n, n);
    g.imageSmoothingEnabled = effect === 'flou';
    g.imageSmoothingQuality = 'high';
    g.drawImage(small, 0, 0, SIDE, SIDE);
  }, [portrait, p, id]);

  return <canvas ref={canvas} width={SIDE} height={SIDE} role="img" aria-label="Tête mystère" className={`rounded-[2.5rem] bg-sapin shadow-2xl ring-8 ring-or ${className}`} />;
}
