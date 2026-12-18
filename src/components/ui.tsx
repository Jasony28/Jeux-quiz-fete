import { useState, useSyncExternalStore } from 'react';
import { AVATARS } from '../config/gameConfig';
import type { Player } from '../types';

const SHORT_QUERY = '(max-height: 860px)';
const subscribeShort = (cb: () => void) => {
  const mq = window.matchMedia(SHORT_QUERY);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};
/** Écran TV de faible hauteur (ex. 1366×768) : tailles réduites pour que tout tienne sans défiler. */
export function useShortScreen(): boolean {
  return useSyncExternalStore(subscribeShort, () => window.matchMedia(SHORT_QUERY).matches, () => false);
}

export const avatarEmoji = (id: string) => AVATARS.find((a) => a.id === id)?.emoji ?? '🎅';

export function Avatar({ player, size = 56, dim = false }: { player: Pick<Player, 'avatar' | 'color'>; size?: number; dim?: boolean }) {
  return (
    <div
      className="grid shrink-0 place-items-center rounded-full ring-4"
      style={{
        width: size, height: size, fontSize: size * 0.55, background: `${player.color}33`,
        ['--tw-ring-color' as string]: player.color, opacity: dim ? 0.35 : 1,
      }}
    >
      {avatarEmoji(player.avatar)}
    </div>
  );
}

/** Chrono visuel : orange puis rouge dans les 10 dernières secondes. */
export function TimerBar({ endsAt, totalMs, now, paused, remaining }: {
  endsAt: number | null; totalMs: number; now: number; paused: boolean; remaining: number | null;
}) {
  const left = Math.max(0, paused ? remaining ?? 0 : (endsAt ?? now) - now);
  const secs = Math.ceil(left / 1000);
  const pct = Math.min(100, (left / totalMs) * 100);
  const color = secs <= 5 ? 'bg-canneberge' : secs <= 10 ? 'bg-orange-400' : 'bg-or';
  const text = secs <= 5 ? 'text-canneberge' : secs <= 10 ? 'text-orange-400' : 'text-or';
  return (
    <div className="flex items-center gap-4">
      <div className="h-4 flex-1 overflow-hidden rounded-full bg-white/10">
        <div className={`h-full ${color} transition-[width] duration-200 ease-linear`} style={{ width: `${pct}%` }} />
      </div>
      <div className={`w-20 text-right font-mono text-4xl font-black tabular-nums ${text} ${secs <= 5 && !paused ? 'animate-pulse' : ''}`}>
        {secs}
      </div>
    </div>
  );
}

export function Snow({ enabled, count = 40 }: { enabled: boolean; count?: number }) {
  // Tirage aléatoire une seule fois (initialiseur d'état : pur pendant le rendu).
  const [flakes] = useState(() =>
      Array.from({ length: count }, (_, i) => ({
        left: Math.random() * 100,
        duration: 8 + Math.random() * 12,
        delay: -Math.random() * 20,
        size: 8 + Math.random() * 14,
        drift: (Math.random() - 0.5) * 120,
        key: i,
      })),
  );
  if (!enabled) return null;
  return (
    <>
      {flakes.map((f) => (
        <span
          key={f.key}
          className="snowflake"
          style={{
            left: `${f.left}vw`, fontSize: f.size, animationDuration: `${f.duration}s`, animationDelay: `${f.delay}s`,
            ['--drift' as string]: `${f.drift}px`,
          }}
        >
          ❄
        </span>
      ))}
    </>
  );
}

export function Confetti({ count = 120, delayMs = 0 }: { count?: number; delayMs?: number }) {
  const [pieces] = useState(() =>
      Array.from({ length: count }, (_, i) => ({
        key: i,
        left: Math.random() * 100,
        color: ['#e6b85c', '#d94e4e', '#3ca374', '#fdf7ea', '#2e86ab'][i % 5],
        duration: 3 + Math.random() * 4,
        delay: delayMs / 1000 + Math.random() * 2.5,
      })),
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
