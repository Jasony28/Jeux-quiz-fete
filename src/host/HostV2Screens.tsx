import { useEffect, useMemo, useRef, useState } from 'react';
import { BET_SECONDS } from '../config/gameConfig';
import { serverNow, useServerNow } from '../lib/hooks';
import { sortedPlayers } from '../lib/room';
import type { ModifierId, RoomState } from '../types';
import { themeById } from '../config/themes';
import { currentTheme, tx } from '../lib/theme';
import { wheelEvent } from '../utils/modifiers';
import { hashSeed } from '../utils/shuffle';
import { soundManager } from '../utils/soundManager';
import { Avatar, TimerBar, nameColor } from '../components/ui';

const eventOf = (id: ModifierId) => wheelEvent(id)!;

/** Angle final : le centre du segment gagnant s'arrête sous le pointeur (en haut). */
export function wheelFinalAngle(count: number, resultIndex: number, seed: number): number {
  const seg = 360 / count;
  const jitter = ((seed % 1000) / 1000 - 0.5) * seg * 0.6;
  return 360 * 6 - (resultIndex + 0.5) * seg + jitter;
}

function polar(r: number, deg: number) {
  const a = ((deg - 90) * Math.PI) / 180;
  return [r * Math.cos(a), r * Math.sin(a)];
}

/** Angle courant (degrés) d'un élément tourné en CSS. */
function currentAngle(el: Element): number {
  const t = getComputedStyle(el).transform;
  if (!t || t === 'none') return 0;
  const m = t.match(/matrix\(([^)]+)\)/);
  if (!m) return 0;
  const [a, b] = m[1].split(',').map(Number);
  return (Math.atan2(b, a) * 180) / Math.PI;
}

/* ------------------------------------------------------------------ */
/* Roue du Père Noël                                                   */
/* ------------------------------------------------------------------ */

export function HostWheel({ room }: { room: RoomState }) {
  const w = room.meta.wheel;
  const now = useServerNow(250);
  const wheelRef = useRef<HTMLDivElement>(null);
  const segments = w?.segments ?? [];
  const final = w ? wheelFinalAngle(segments.length, w.resultIndex, hashSeed(String(w.spinStartedAt))) : 0;
  const [angle, setAngle] = useState(0);
  const [duration, setDuration] = useState(0);

  // Lance la rotation (ou affiche directement la position finale si la page est rechargée après coup).
  useEffect(() => {
    if (!w) return;
    const remaining = w.spinStartedAt + w.spinMs - serverNow();
    if (remaining <= 50) {
      setDuration(0);
      setAngle(final);
      return;
    }
    const id = requestAnimationFrame(() => {
      setDuration(remaining);
      setAngle(final);
    });
    return () => cancelAnimationFrame(id);
  }, [w, final]);

  // Cliquetis : un « tic » à chaque segment qui passe sous le pointeur.
  useEffect(() => {
    if (!w || !duration || !segments.length) return;
    const seg = 360 / segments.length;
    let last: number | null = null;
    let total = 0;
    let prev = 0;
    let raf = 0;
    const end = performance.now() + duration + 150;
    const loop = () => {
      const el = wheelRef.current;
      if (el) {
        const a = currentAngle(el);
        let d = a - prev;
        if (d < -180) d += 360;
        if (d > 180) d -= 360;
        total += d;
        prev = a;
        const slot = Math.floor(total / seg);
        if (last !== null && slot !== last) soundManager.play('wheelTick');
        last = slot;
      }
      if (performance.now() < end) raf = requestAnimationFrame(loop);
      else soundManager.play('wheelStop');
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [w, duration, segments.length]);

  const paths = useMemo(() => {
    const n = segments.length;
    const seg = 360 / n;
    return segments.map((id, i) => {
      const [x1, y1] = polar(250, i * seg);
      const [x2, y2] = polar(250, (i + 1) * seg);
      const mid = (i + 0.5) * seg;
      const [lx, ly] = polar(165, mid);
      return { id, d: `M0,0 L${x1},${y1} A250,250 0 ${seg > 180 ? 1 : 0} 1 ${x2},${y2} Z`, lx, ly, mid };
    });
  }, [segments]);

  if (!w) return null;
  const stopped = now >= w.spinStartedAt + w.spinMs;
  const ev = eventOf(segments[w.resultIndex]);

  return (
    <div className="flex h-full items-center justify-center gap-12 p-8 [@media(max-height:820px)]:gap-8 [@media(max-height:820px)]:p-4">
      <div className="relative aspect-square h-[min(calc(78*var(--vh)),40rem)]">
        {/* Pointeur */}
        <div className="absolute left-1/2 top-0 z-10 -translate-x-1/2 -translate-y-1 text-6xl drop-shadow-lg">🔻</div>
        <div
          ref={wheelRef}
          className="h-full w-full"
          style={{
            transform: `rotate(${angle}deg)`,
            transition: duration ? `transform ${duration}ms cubic-bezier(0.12, 0.75, 0.12, 1)` : 'none',
          }}
        >
          <svg viewBox="-280 -280 560 560" className="h-full w-full drop-shadow-2xl">
            <circle r="263" fill="#0c2a2b" stroke="#b8283a" strokeWidth="26" />
            <circle r="276" fill="none" stroke="#ffcf5c" strokeWidth="4" />
            {Array.from({ length: 32 }, (_, i) => {
              const [bx, by] = polar(263, i * 11.25);
              return <circle key={i} className="bulb" cx={bx} cy={by} r="6.5" fill={i % 2 ? '#ffe9a8' : '#fff8e8'} style={{ animationDelay: `${(i % 2) * -1.4}s`, animationDuration: '1.4s' }} />;
            })}
            {paths.map((p, i) => {
              const e = eventOf(p.id);
              return (
                <g key={`${p.id}-${i}`}>
                  <path d={p.d} fill={e.color} stroke="#fff8e8" strokeWidth="3" />
                  <g transform={`translate(${p.lx} ${p.ly}) rotate(${p.mid})`}>
                    <text textAnchor="middle" y="-6" fontSize="44">{e.emoji}</text>
                    <text textAnchor="middle" y="34" fontSize="22" fontWeight="900" fill="#fff" stroke="#0c2a2b" strokeWidth="4" paintOrder="stroke">{e.short}</text>
                  </g>
                </g>
              );
            })}
          </svg>
        </div>
        <div className="absolute left-1/2 top-1/2 grid h-[16%] w-[16%] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[6px] border-creme bg-or text-[calc(3.5*var(--vh))]">{currentTheme() === 'noel' ? '🎅' : themeById(currentTheme()).emoji}</div>
      </div>
      <div className="flex w-[34rem] max-w-[40vw] flex-col gap-4">
        <div className="font-display text-6xl leading-none text-balance text-or [@media(max-height:820px)]:text-4xl">🎡 {tx('Roue du Père Noël')}</div>
        {stopped ? (
          <div className="card animate-pop flex flex-col gap-3 p-6" style={{ boxShadow: `0 0 0 4px ${ev.color}` }}>
            <div className="text-7xl">{ev.emoji}</div>
            <div className="font-display text-5xl leading-tight">{ev.label}</div>
            <div className="text-2xl opacity-90">{ev.desc}</div>
            <div className="text-lg text-or">Pour la question {w.target + 1} / {room.meta.totalQuestions}</div>
          </div>
        ) : (
          <div className="text-3xl opacity-80">La roue tourne… quel sort pour la prochaine question ? 🤞</div>
        )}
        <div className="text-lg opacity-60"><span className="kbd">Espace</span> pour continuer</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Finale Tout ou Rien : mises                                         */
/* ------------------------------------------------------------------ */

export function HostBet({ room, now }: { room: RoomState; now: number }) {
  const bets = room.bets ?? {};
  const players = sortedPlayers(room).filter(([, p]) => p.active);
  const count = players.filter(([id]) => bets[id]).length;
  return (
    <div className="flex h-full flex-col gap-6 p-8 [@media(max-height:820px)]:gap-3 [@media(max-height:820px)]:py-4 mini:gap-2! mini:p-2!">
      <div className="text-center">
        <div className="animate-pop font-display text-8xl leading-none text-or [@media(max-height:820px)]:text-5xl">💣 Finale Tout ou Rien</div>
        <div className="mt-4 text-3xl [@media(max-height:820px)]:mt-2 [@media(max-height:820px)]:text-2xl">
          Misez de <b>0 à 100 %</b> de votre score sur vos téléphones… <b>avant</b> de découvrir la dernière question !
        </div>
        <div className="mt-2 text-2xl opacity-80 [@media(max-height:820px)]:text-xl">
          ✅ Bonne réponse : vous <b className="text-or">gagnez votre mise</b> · ❌ Mauvaise : vous la <b className="text-canneberge">perdez</b>
        </div>
      </div>
      <div className={`grid flex-1 auto-rows-min content-center gap-3 ${players.length > 6 ? 'grid-cols-4' : 'grid-cols-3'} mini:gap-1.5 portrait:grid-cols-2!`}>
        {players.map(([id, p]) => {
          const done = !!bets[id];
          return (
            <div key={id} className={`flex items-center gap-3 rounded-2xl px-4 py-3 transition ${done ? 'bg-or/25 ring-2 ring-or' : 'bg-sapin/75 ring-1 ring-white/10'}`}>
              <Avatar player={p} size={48} dim={!done} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-2xl font-extrabold" style={{ color: nameColor(p.color) }}>{p.name}</div>
                <div className="text-xl font-bold tabular-nums">{room.settings.hideLeaderboardBeforeFinal ? '•••' : `${p.score} pts`}</div>
              </div>
              <div className="text-2xl">{done ? '🔒' : '🤔'}</div>
            </div>
          );
        })}
      </div>
      <div className="text-center text-2xl"><span className="font-bold text-or">{count}</span> / {players.length} mises</div>
      <TimerBar
        endsAt={room.meta.phaseEndsAt}
        totalMs={BET_SECONDS * 1000}
        now={now}
        paused={room.meta.paused}
        remaining={room.meta.remainingMsOnPause}
      />
    </div>
  );
}
