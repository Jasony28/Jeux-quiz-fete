import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Coins, Columns2, Grid2x2, Pause, Play, Timer, type LucideIcon } from 'lucide-react';
import { AVATARS } from '../config/gameConfig';
import type { Difficulty, Player } from '../types';

export const avatarEmoji = (id: string) => AVATARS.find((a) => a.id === id)?.emoji ?? '🎅';

/** Avatar emoji dans une pastille de la couleur du joueur. `size` : px ou longueur CSS (ex. "clamp(...)"). */
export function Avatar({ player, size = 56, dim = false, className = '' }: {
  player: Pick<Player, 'avatar' | 'color'>; size?: number | string; dim?: boolean; className?: string;
}) {
  const s = typeof size === 'number' ? `${size}px` : size;
  return (
    <div
      className={`grid shrink-0 place-items-center rounded-full transition-opacity duration-300 ${className}`}
      style={{
        width: s, height: s, fontSize: `calc(${s} * 0.56)`, lineHeight: 1,
        background: `radial-gradient(circle at 35% 30%, ${player.color}55, ${player.color}22)`,
        boxShadow: `inset 0 0 0 2px ${player.color}`,
        opacity: dim ? 0.4 : 1,
      }}
    >
      <span className="translate-y-[3%]">{avatarEmoji(player.avatar)}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Scores : « 12 450 pts », « 0 pt », « −150 pts »                     */
/* ------------------------------------------------------------------ */

const nf = new Intl.NumberFormat('fr-FR');
const unit = (n: number) => (Math.abs(n) <= 1 ? 'pt' : 'pts');
/** Score total. */
export const formatScore = (n: number) => `${nf.format(n).replace('-', '−')}\u00a0${unit(n)}`;
/** Points gagnés / perdus (signé). */
export const formatPts = (n: number) => `${n > 0 ? '+' : ''}${nf.format(n).replace('-', '−')}\u00a0${unit(n)}`;
/** Nombre seul, avec espace des milliers. */
export const formatNumber = (n: number) => nf.format(n).replace('-', '−');
export const formatSeconds = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')}\u00a0s`;
export const ordinal = (n: number) => (n === 1 ? '1er' : `${n}e`);

/* ------------------------------------------------------------------ */
/* Difficultés Quiz : couleurs fixes Cash = Or, Carré = Bleu, Duo = Vert */
/* ------------------------------------------------------------------ */

export const DIFFICULTY: Record<Difficulty, { label: string; color: string; Icon: LucideIcon; desc: string }> = {
  cash: { label: 'Cash', color: '#e6b85c', Icon: Coins, desc: 'Sans aide, réponse libre' },
  carre: { label: 'Carré', color: '#2e86ab', Icon: Grid2x2, desc: '4 propositions' },
  duo: { label: 'Duo', color: '#3ca374', Icon: Columns2, desc: '2 propositions' },
};

export function DifficultyBadge({ d, className = '' }: { d: Difficulty; className?: string }) {
  const { label, color, Icon } = DIFFICULTY[d];
  return (
    <span className={`chip py-0.5 ${className}`} style={{ background: `${color}26`, color, boxShadow: `inset 0 0 0 1px ${color}66` }}>
      <Icon className="size-[1.1em]" strokeWidth={2.5} />
      {label}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Chrono                                                              */
/* ------------------------------------------------------------------ */

export function timeLeft(endsAt: number | null, now: number, paused: boolean, remaining: number | null) {
  return Math.max(0, paused ? remaining ?? 0 : (endsAt ?? now) - now);
}

const timerTone = (secs: number) =>
  secs <= 5 ? { bar: 'bg-canneberge', text: 'text-canneberge' }
    : secs <= 10 ? { bar: 'bg-alerte', text: 'text-alerte' }
      : { bar: 'bg-or', text: 'text-or' };

/** Chrono TV : or, puis orange (≤ 10 s) et rouge (≤ 5 s) avec légère pulsation. */
export function TimerBar({ endsAt, totalMs, now, paused, remaining }: {
  endsAt: number | null; totalMs: number; now: number; paused: boolean; remaining: number | null;
}) {
  const left = timeLeft(endsAt, now, paused, remaining);
  const secs = Math.ceil(left / 1000);
  const pct = Math.min(100, (left / totalMs) * 100);
  const tone = timerTone(secs);
  return (
    <div className="flex w-full items-center gap-3" role="timer" aria-label={`${secs} secondes restantes`}>
      {paused ? <Pause className="size-[1.4em] shrink-0 opacity-70" /> : <Timer className={`size-[1.4em] shrink-0 ${tone.text}`} />}
      <div className="h-[0.7em] flex-1 overflow-hidden rounded-full bg-white/10 ring-1 ring-white/5">
        <div className={`h-full rounded-full ${tone.bar} transition-[width,background-color] duration-200 ease-linear`} style={{ width: `${pct}%` }} />
      </div>
      <div className={`w-[2.6ch] text-right font-display font-extrabold tabular ${tone.text} ${secs <= 10 && !paused && secs > 0 ? 'animate-urgent' : ''}`}>
        {secs}
      </div>
    </div>
  );
}

/** Mini chrono mobile. */
export function MiniTimer({ endsAt, now, paused, remaining }: { endsAt: number | null; now: number; paused: boolean; remaining: number | null }) {
  const secs = Math.ceil(timeLeft(endsAt, now, paused, remaining) / 1000);
  const tone = timerTone(secs);
  return (
    <div aria-label={`${secs} secondes`} className={`flex shrink-0 items-center gap-1 font-display text-xl font-extrabold tabular ${tone.text} ${secs <= 10 && !paused && secs > 0 ? 'animate-urgent' : ''}`}>
      {paused ? <Pause className="size-5" /> : <Timer className="size-5" />}
      <span className="w-[2.2ch] text-right">{secs}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* AutoFit : réduit son contenu (scale) s'il dépasse — zéro scroll TV    */
/* ------------------------------------------------------------------ */

export function AutoFit({ children, className = '', align = 'center', minScale = 0.55 }: {
  children: ReactNode; className?: string; align?: 'center' | 'start'; minScale?: number;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const fit = () => {
      const s = Math.min(1, o.clientHeight / Math.max(1, i.scrollHeight), o.clientWidth / Math.max(1, i.scrollWidth));
      setScale(s > 0.995 ? 1 : Math.max(minScale, s));
    };
    const ro = new ResizeObserver(fit);
    ro.observe(o);
    ro.observe(i);
    fit();
    return () => ro.disconnect();
  }, [minScale]);
  return (
    <div ref={outer} className={`relative grid min-h-0 min-w-0 overflow-hidden ${align === 'center' ? 'place-items-center' : 'place-items-start center'} ${className}`}>
      <div
        ref={inner}
        data-autofit-scale={scale}
        className="w-full"
        // Réduit : ancré en haut et réduit depuis le haut → occupe exactement la hauteur disponible.
        style={scale < 1 ? { transform: `scale(${scale})`, transformOrigin: 'top center', alignSelf: 'start' } : undefined}
      >
        {children}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Neige & confettis                                                   */
/* ------------------------------------------------------------------ */

export function Snow({ enabled, count = 36 }: { enabled: boolean; count?: number }) {
  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: Math.random() * 100,
        duration: 12 + Math.random() * 14,
        delay: -Math.random() * 26,
        size: 6 + Math.random() * 12,
        drift: (Math.random() - 0.5) * 120,
        opacity: 0.12 + Math.random() * 0.22,
        key: i,
      })),
    [count],
  );
  if (!enabled) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {flakes.map((f) => (
        <span
          key={f.key}
          className="snowflake"
          style={{
            left: `${f.left}vw`, fontSize: f.size, opacity: f.opacity, animationDuration: `${f.duration}s`, animationDelay: `${f.delay}s`,
            ['--drift' as string]: `${f.drift}px`,
          }}
        >
          ❄
        </span>
      ))}
    </div>
  );
}

export function Confetti({ count = 110 }: { count?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        key: i,
        left: Math.random() * 100,
        color: ['#e6b85c', '#d94e4e', '#3ca374', '#fdf7ea', '#2e86ab'][i % 5],
        duration: 3.5 + Math.random() * 4,
        delay: Math.random() * 2.5,
      })),
    [count],
  );
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {pieces.map((p) => (
        <span
          key={p.key}
          className="confetti"
          style={{ left: `${p.left}vw`, background: p.color, animationDuration: `${p.duration}s`, animationDelay: `${p.delay}s` }}
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pause                                                               */
/* ------------------------------------------------------------------ */

export function PauseOverlay({ big = false, onResume }: { big?: boolean; onResume?: () => void }) {
  return (
    <div className="animate-fade fixed inset-0 z-40 grid place-items-center bg-sapin-deep/85 p-6 backdrop-blur-md">
      <div className="card-creme animate-pop flex max-w-[90vw] flex-col items-center gap-3 px-10 py-8 text-center" style={big ? { padding: '5vh 6vw' } : undefined}>
        <div className="grid place-items-center rounded-full bg-canneberge/12 p-4 text-canneberge">
          <Pause className={big ? 'size-[8vh]' : 'size-10'} strokeWidth={2.5} />
        </div>
        <div className={`font-display font-extrabold ${big ? 'text-tv-3xl' : 'text-3xl'}`}>Pause repas</div>
        <div className={`opacity-75 ${big ? 'text-tv-lg' : 'text-base'}`}>Bon appétit ! On reprend juste après.</div>
        {onResume && (
          <button className="btn-or mt-3 px-7 py-3 text-tv-lg" onClick={onResume}>
            <Play className="size-[1em]" fill="currentColor" /> Reprendre <span className="kbd bg-encre/15">P</span>
          </button>
        )}
      </div>
    </div>
  );
}

/** Petit indicateur de statut (pastille + texte). */
export function StatusDot({ tone = 'or' }: { tone?: 'or' | 'succes' | 'canneberge' }) {
  const c = { or: 'bg-or', succes: 'bg-succes', canneberge: 'bg-canneberge' }[tone];
  return <span className={`inline-block size-2 shrink-0 rounded-full ${c}`} />;
}
