import { useMemo } from 'react';
import { AVATARS } from '../config/gameConfig';
import { themedAvatar } from '../config/themes';
import { currentTheme } from '../lib/theme';
import type { Player } from '../types';
import { Garland } from './Decor';

export const avatarEmoji = (id: string) => themedAvatar(AVATARS.find((a) => a.id === id) ?? AVATARS[0], currentTheme()).emoji;

/** Couleur d'un joueur éclaircie : son prénom reste lisible de loin sur le fond sombre. */
export const nameColor = (color?: string) => `color-mix(in oklab, ${color ?? '#fff8e8'} 52%, #fff8e8)`;

/** Boule de Noël à la couleur du joueur. `size` : en pixels, ou en unité CSS (ex. « 6vh ») pour suivre la taille de l'écran. */
export function Avatar({ player, size = 56, dim = false }: { player: Pick<Player, 'avatar' | 'color' | 'photo'>; size?: number | string; dim?: boolean }) {
  return (
    <div
      className="boule grid shrink-0 place-items-center rounded-full"
      style={{
        // Taille en px convertie en rem : elle suit l'écran TV (voir useTvScale dans pages/Host.tsx).
        width: typeof size === 'number' ? `${size / 16}rem` : size,
        height: typeof size === 'number' ? `${size / 16}rem` : size,
        fontSize: typeof size === 'number' ? `${(size * 0.55) / 16}rem` : `calc(${size} * 0.55)`,
        ['--c' as string]: player.color, opacity: dim ? 0.35 : 1,
      }}
    >
      {player.photo ? <img src={player.photo} alt="" /> : <span>{avatarEmoji(player.avatar)}</span>}
    </div>
  );
}

/** Chrono en sucre d'orge : orange puis rouge dans les 10 dernières secondes. */
export function TimerBar({ endsAt, totalMs, now, paused, remaining }: {
  endsAt: number | null; totalMs: number; now: number; paused: boolean; remaining: number | null;
}) {
  // Pendant la lecture du narrateur, le chrono reste plein.
  const left = Math.min(totalMs, Math.max(0, paused ? remaining ?? 0 : (endsAt ?? now) - now));
  const secs = Math.ceil(left / 1000);
  const pct = Math.min(100, (left / totalMs) * 100);
  const color = secs <= 5 ? 'sucre-fin' : secs <= 10 ? 'sucre-vite' : '';
  const text = secs <= 5 ? 'text-canneberge' : secs <= 10 ? 'text-orange-400' : 'text-or';
  return (
    <div className="flex items-center gap-4">
      <div className="h-6 flex-1 overflow-hidden rounded-full bg-black/35 p-1 ring-1 ring-white/15">
        <div className={`sucre h-full rounded-full ${color} transition-[width] duration-200 ease-linear`} style={{ width: `${pct}%` }} />
      </div>
      <div className={`w-24 text-center text-5xl font-black leading-none tabular-nums ${text} ${secs <= 5 && !paused ? 'animate-pulse' : ''}`}>
        {secs}
      </div>
    </div>
  );
}

export function Snow({ enabled, count = 40 }: { enabled: boolean; count?: number }) {
  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: Math.random() * 100,
        duration: 8 + Math.random() * 12,
        delay: -Math.random() * 20,
        size: 4 + Math.random() ** 2 * 12,
        drift: (Math.random() - 0.5) * 120,
        key: i,
      })),
    [count],
  );
  if (!enabled) return null;
  return (
    <>
      {flakes.map((f) => (
        <span
          key={f.key}
          className="snowflake"
          style={{
            left: `${f.left}vw`, width: f.size, height: f.size, opacity: 0.45 + f.size / 32, animationDuration: `${f.duration}s`, animationDelay: `${f.delay}s`,
            ['--drift' as string]: `${f.drift}px`,
          }}
        />
      ))}
    </>
  );
}

export function Confetti({ count = 120 }: { count?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        key: i,
        left: Math.random() * 100,
        color: ['#e6b85c', '#d94e4e', '#3ca374', '#fdf7ea', '#2e86ab'][i % 5],
        duration: 3 + Math.random() * 4,
        delay: Math.random() * 2.5,
      })),
    [count],
  );
  return (
    <>
      {pieces.map((p) => (
        <span
          key={p.key}
          className="confetti"
          style={{ left: `${p.left}vw`, background: p.color, animationDuration: `${p.duration}s`, animationDelay: `${p.delay}s` }}
        />
      ))}
    </>
  );
}

export const formatPts = (n: number) => `${n > 0 ? '+' : ''}${n} pts`;

export function PauseOverlay({ big = false, onResume }: { big?: boolean; onResume?: () => void }) {
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-sapin/90 backdrop-blur">
      <Garland className="absolute inset-x-0 top-0" />
      <div className="text-center">
        <div className={big ? 'text-[10rem]' : 'text-7xl'}>🍽️</div>
        <div className={`font-display font-bold text-or ${big ? 'text-7xl' : 'text-4xl'}`}>Pause repas</div>
        <div className={`mt-2 opacity-80 ${big ? 'text-3xl' : 'text-lg'}`}>Bon appétit ! On reprend juste après.</div>
        {onResume && (
          <button className="btn-or mt-8 px-8 py-4 text-2xl" onClick={onResume}>
            ▶ Reprendre <span className="kbd bg-sapin/20">P</span>
          </button>
        )}
      </div>
    </div>
  );
}
