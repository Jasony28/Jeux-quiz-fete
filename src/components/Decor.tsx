import { useMemo } from 'react';
import { currentTheme } from '../lib/theme';

/* Décor de la soirée, selon le thème : tout est purement décoratif (aria-hidden, aucun clic). */

const BULBS = ['#ff5a52', '#ffcf5c', '#4fd08a', '#6cc4ff', '#ff9a4d'];

/** Guirlande lumineuse accrochée en haut de l'écran. Elle suit la taille du texte (rem). */
export function Garland({ className = '' }: { className?: string }) {
  if (currentTheme() === 'anniversaire') return <Bunting className={className} />;
  return (
    <div aria-hidden className={`pointer-events-none flex h-[1.9rem] justify-center overflow-hidden ${className}`}>
      {Array.from({ length: 24 }, (_, i) => (
        <svg key={i} viewBox="0 0 200 38" className="h-full shrink-0" style={{ width: '10rem' }}>
          <path d="M0,2 Q100,30 200,2" fill="none" stroke="#0a2a22" strokeWidth="3" />
          {[0, 1, 2, 3, 4].map((k) => {
            const t = (k + 0.5) / 5;
            const x = 200 * t;
            const y = 2 + 56 * t * (1 - t);
            const color = BULBS[(i * 5 + k) % BULBS.length];
            return (
              <g key={k} className="bulb" style={{ animationDelay: `${-((i * 5 + k) % 4) * 0.7}s` }}>
                <circle cx={x} cy={y + 11} r="13" fill={color} opacity=".22" />
                <rect x={x - 3} y={y} width="6" height="5" rx="1" fill="#d9a441" />
                <path d={`M${x},${y + 4} c6,2 7,10 0,16 c-7,-6 -6,-14 0,-16`} fill={color} />
              </g>
            );
          })}
        </svg>
      ))}
    </div>
  );
}

/** Fanions d'anniversaire. */
function Bunting({ className }: { className: string }) {
  return (
    <div aria-hidden className={`pointer-events-none flex h-[1.9rem] justify-center overflow-hidden ${className}`}>
      {Array.from({ length: 24 }, (_, i) => (
        <svg key={i} viewBox="0 0 200 38" className="h-full shrink-0" style={{ width: '10rem' }}>
          {[0, 1, 2, 3, 4].map((k) => {
            const y = 2 + 28 * ((k + 0.5) / 5) * (1 - (k + 0.5) / 5);
            return <path key={k} d={`M${k * 40 + 4},${y} h32 l-16,28Z`} fill={BULBS[(i * 5 + k) % BULBS.length]} />;
          })}
          <path d="M0,2 Q100,16 200,2" fill="none" stroke="#fff8e8" strokeWidth="3" />
        </svg>
      ))}
    </div>
  );
}

/** Feu d'artifice : des traits qui s'écartent du centre. */
function Firework({ x, y, size, color, delay }: { x: number; y: number; size: number; color: string; delay: number }) {
  return (
    <svg viewBox="-50 -50 100 100" className="firework" style={{ left: `${x}%`, top: `${y}%`, width: `${size}vmin`, color, animationDelay: `${delay}s` }}>
      {Array.from({ length: 16 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 22.5})`}>
          <path d={`M0,${i % 2 ? -18 : -12} V${i % 2 ? -44 : -32}`} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cy={i % 2 ? -47 : -36} r="1.6" fill="#fff8e8" />
        </g>
      ))}
    </svg>
  );
}
const FIREWORKS = [
  { x: 14, y: 14, size: 34, color: '#ffcf5c', delay: 0 }, { x: 78, y: 10, size: 40, color: '#ff7ac0', delay: -1.4 },
  { x: 48, y: 4, size: 28, color: '#7fd6ff', delay: -2.6 }, { x: 30, y: 26, size: 22, color: '#c69bff', delay: -3.7 },
  { x: 64, y: 28, size: 24, color: '#ff9a4d', delay: -4.6 },
];

const TOWERS = [90, 150, 70, 190, 120, 230, 100, 165, 80, 210, 135, 95, 180, 115, 245, 85, 155, 110, 200, 130];

/** Nouvel An : la ville illuminée. */
function Skyline() {
  return (
    <>
      {TOWERS.map((h, i) => <rect key={`b${i}`} x={i * 82 - 20} y={400 - h * 1.35} width="66" height="420" fill="#2b2a6b" />)}
      {TOWERS.map((_, i) => {
        const h = TOWERS[(i * 7 + 3) % TOWERS.length];
        const [x, y] = [i * 82, 410 - h];
        return (
          <g key={i}>
            <rect x={x} y={y} width="74" height="420" fill="#15143d" />
            {Array.from({ length: Math.floor(h / 26) * 3 }, (__, k) => ((i * 5 + k * 7) % 4 ? (
              <rect key={k} className={(i + k) % 5 ? undefined : 'bulb'} x={x + 12 + (k % 3) * 20} y={y + 14 + Math.floor(k / 3) * 26} width="10" height="13" rx="1" fill="#ffd977" opacity=".8" />
            ) : null))}
          </g>
        );
      })}
    </>
  );
}

const BALLOONS = [
  { x: 4, y: 30, s: 13, c: '#ff6fa5', d: 0 }, { x: 11, y: 48, s: 11, c: '#ffcf5c', d: -2 }, { x: 18, y: 26, s: 10, c: '#6cc4ff', d: -4 },
  { x: 77, y: 24, s: 11, c: '#a06cff', d: -1 }, { x: 84, y: 44, s: 13, c: '#4fd08a', d: -3 }, { x: 91, y: 28, s: 12, c: '#ff9a4d', d: -5 },
];
function Balloons() {
  return (
    <>
      {BALLOONS.map((b) => (
        <svg key={b.x} viewBox="0 0 60 150" className="balloon" style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.s}vmin`, animationDelay: `${b.d}s` }}>
          <path d="M30,72 Q22,100 32,118 T30,150" fill="none" stroke="#fff8e8" strokeWidth="1.2" opacity=".6" />
          <path d="M30,2 C48,2 58,17 58,34 C58,54 40,68 30,70 C20,68 2,54 2,34 C2,17 12,2 30,2Z M25,75 L30,69 L35,75Z" fill={b.c} />
          <ellipse cx="19" cy="22" rx="6" ry="10" fill="#fff" opacity=".35" transform="rotate(25 19 22)" />
        </svg>
      ))}
    </>
  );
}

/** Anniversaire et thème neutre : des collines, avec un gâteau pour l'anniversaire. */
function Hills({ cake }: { cake: boolean }) {
  return (
    <>
      <path d="M0,250 Q220,130 480,220 T960,190 T1600,170 V420 H0Z" fill="var(--colline-1)" />
      <path d="M0,320 Q300,230 700,300 T1240,270 T1600,300 V420 H0Z" fill="var(--colline-2)" />
      {cake && (
        <g transform="translate(800 350)">
          <rect x="-150" y="-70" width="300" height="80" rx="12" fill="#ff8fb8" />
          <rect x="-105" y="-135" width="210" height="70" rx="12" fill="#fff1d6" />
          <path d="M-150,-58 q0,-14 14,-14 h272 q14,0 14,14 q-18,26 -37,0 q-19,28 -38,0 q-19,26 -38,0 q-19,28 -37,0 q-19,26 -38,0 q-19,28 -37,0 q-19,26 -38,0 q-19,24 -37,0Z" fill="#fff8e8" />
          <path d="M-105,-122 q0,-14 14,-14 h182 q14,0 14,14 q-17,24 -35,0 q-17,26 -35,0 q-17,24 -35,0 q-17,26 -35,0 q-17,24 -35,0 q-17,24 -35,0Z" fill="#ff6fa5" />
          {[-70, -35, 0, 35, 70].map((x, i) => (
            <g key={x}>
              <rect x={x - 4} y="-172" width="8" height="38" rx="2" fill={BULBS[i]} />
              <path className="bulb" d={`M${x},-196 q11,14 0,22 q-11,-8 0,-22`} fill="#ffcf5c" />
            </g>
          ))}
        </g>
      )}
      <path d="M0,380 Q420,330 900,372 T1600,356 V420 H0Z" fill="var(--colline-3)" />
    </>
  );
}

function Fir({ x, y, s, fill, snow }: { x: number; y: number; s: number; fill: string; snow: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-5" y="-14" width="10" height="16" fill="#2b2320" />
      <path d="M0,-70 L42,-10 Q0,2 -42,-10Z M0,-100 L34,-42 Q0,-32 -34,-42Z M0,-128 L25,-74 Q0,-66 -25,-74Z" fill={fill} />
      <path d="M0,-128 L13,-100 Q6,-104 2,-97 Q-5,-104 -13,-100Z M-34,-42 L-23,-61 Q-16,-50 -7,-52 Q-18,-40 -34,-42Z M42,-10 L28,-30 Q18,-18 8,-20 Q24,-4 42,-10Z" fill={snow} />
    </g>
  );
}

const BACK_TREES = [40, 105, 170, 262, 330, 455, 520, 600, 1085, 1150, 1230, 1300, 1395, 1460, 1540];

function House({ x, y, s, flip = false }: { x: number; y: number; s: number; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <ellipse cx="0" cy="4" rx="120" ry="16" fill="#ffcf5c" opacity=".16" />
      <rect x="32" y="-118" width="17" height="40" fill="#6b3a34" />
      <rect x="29" y="-124" width="23" height="9" rx="4" fill="#e8f2f4" />
      {[0, 1, 2].map((i) => <circle key={i} className="smoke" cx="41" cy="-130" r="8" fill="#cfe0e4" style={{ animationDelay: `${-i * 2}s` }} />)}
      <rect x="-62" y="-58" width="124" height="60" fill="#7c3b36" />
      <path d="M-78,-54 L0,-112 L78,-54Z" fill="#4c2927" />
      <path d="M-84,-50 Q-80,-60 -70,-66 L0,-118 L70,-66 Q80,-60 84,-50 Q72,-44 64,-54 Q52,-44 42,-60 Q24,-56 14,-76 Q0,-68 -14,-76 Q-24,-56 -42,-60 Q-52,-44 -64,-54 Q-72,-44 -84,-50Z" fill="#edf5f6" />
      <g className="window-glow">
        <rect x="-48" y="-42" width="26" height="24" rx="2" fill="#ffd977" />
        <rect x="22" y="-42" width="26" height="24" rx="2" fill="#ffd977" />
      </g>
      <path d="M-35,-42 v24 M-48,-30 h26 M35,-42 v24 M22,-30 h26" stroke="#4c2927" strokeWidth="2.5" />
      <path d="M-12,2 v-32 a12,12 0 0 1 24,0 v32Z" fill="#1d5a45" />
      <circle cx="0" cy="-24" r="6" fill="none" stroke="#ff5a52" strokeWidth="3" />
    </g>
  );
}

/**
 * Paysage de nuit fixé derrière toute la page. `calm` : décor bas et sombre,
 * pour les écrans de jeu où il faut d'abord lire.
 */
export function Scene({ calm = false, moon = true }: { calm?: boolean; moon?: boolean }) {
  const theme = currentTheme();
  const stars = useMemo(
    () => Array.from({ length: 46 }, (_, i) => ({
      x: (i * 61.8 + 7) % 100, y: (i * 37.7) % 58, r: 1 + (i % 3) * 0.8, d: -(i % 7) * 0.6,
    })),
    [],
  );
  return (
    <div aria-hidden className={`scene ${calm ? 'scene-calm' : ''}`}>
      {stars.map((s, i) => (
        <span key={i} className="star" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.r * 2, height: s.r * 2, animationDelay: `${s.d}s` }} />
      ))}
      {theme === 'noel' && moon && <div className="moon" />}
      {theme === 'noel' && !calm && <div className="sleigh">🦌🦌🛷</div>}
      {theme === 'nouvel_an' && !calm && FIREWORKS.map((f) => <Firework key={f.x} {...f} />)}
      {theme === 'anniversaire' && !calm && <Balloons />}
      <svg className="ground" viewBox="0 0 1600 420" preserveAspectRatio="xMidYMax slice">
        {theme === 'nouvel_an' ? <Skyline /> : theme !== 'noel' ? <Hills cake={theme === 'anniversaire'} /> : (<>
        <path d="M0,210 Q180,90 380,180 T800,150 T1210,170 T1600,120 V420 H0Z" fill="#1f5560" />
        <path d="M0,270 Q240,170 520,240 T1040,220 T1600,210 V420 H0Z" fill="#2b6a72" />
        {BACK_TREES.map((x, i) => (
          <Fir key={x} x={x} y={272 + (i % 3) * 9} s={0.62 + (i % 4) * 0.13} fill="#12423f" snow="#8fbcc2" />
        ))}
        <path d="M0,300 Q300,235 640,290 T1220,272 T1600,290 V420 H0Z" fill="#79aab3" />
        <House x={985} y={296} s={0.95} />
        <House x={700} y={300} s={0.62} flip />
        <Fir x={240} y={330} s={1.35} fill="#17574a" snow="#eef6f7" />
        <Fir x={390} y={322} s={0.95} fill="#1b6152" snow="#eef6f7" />
        <Fir x={845} y={318} s={0.8} fill="#1b6152" snow="#eef6f7" />
        <Fir x={1235} y={322} s={1.05} fill="#1b6152" snow="#eef6f7" />
        <Fir x={1400} y={338} s={1.5} fill="#17574a" snow="#eef6f7" />
        <path d="M0,350 Q360,290 760,342 T1600,326 V420 H0Z" fill="#d5e7ea" />
        <path d="M0,386 Q420,340 900,380 T1600,366 V420 H0Z" fill="#f3f9fa" />
        </>)}
      </svg>
    </div>
  );
}

/** Nœud de ruban posé sur un cadeau. */
export function Bow({ className = '', color = '#ffd977', dark = '#d99a2e' }: { className?: string; color?: string; dark?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 120 64" className={className}>
      <path d="M56,34 L34,62 L46,60 L50,64 L62,38Z M64,34 L86,62 L74,60 L70,64 L58,38Z" fill={dark} />
      <path d="M60,32 C40,-4 4,-4 6,22 C8,46 44,42 60,32Z M60,32 C80,-4 116,-4 114,22 C112,46 76,42 60,32Z" fill={color} />
      <path d="M52,30 C38,14 22,10 20,22 C20,32 40,34 52,30Z M68,30 C82,14 98,10 100,22 C100,32 80,34 68,30Z" fill={dark} />
      <rect x="50" y="22" width="20" height="20" rx="7" fill={color} />
    </svg>
  );
}

/** Cadeau qui tremble pendant le roulement de tambour. */
export function ShakingGift({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden className={`relative grid place-items-center ${className}`}>
      <div className="rays" />
      <svg viewBox="0 0 240 240" className="gift-shake relative h-full w-full">
        <ellipse cx="120" cy="226" rx="92" ry="10" fill="#000" opacity=".3" />
        <rect x="38" y="104" width="164" height="120" rx="8" fill="#c8323f" />
        <rect x="104" y="104" width="32" height="120" fill="#ffd977" />
        <g className="gift-lid">
          <rect x="60" y="92" width="120" height="18" fill="#fff3c4" />
          <rect x="26" y="70" width="188" height="38" rx="8" fill="#e04a50" />
          <rect x="102" y="70" width="36" height="38" fill="#ffe08a" />
          <g transform="translate(48 -2) scale(1.2)">
            <path d="M60,32 C40,-4 4,-4 6,22 C8,46 44,42 60,32Z M60,32 C80,-4 116,-4 114,22 C112,46 76,42 60,32Z" fill="#ffd977" />
            <path d="M52,30 C38,14 22,10 20,22 C20,32 40,34 52,30Z M68,30 C82,14 98,10 100,22 C100,32 80,34 68,30Z" fill="#d99a2e" />
            <path d="M44,58 L60,30 L76,58Z" fill="#d99a2e" />
            <rect x="49" y="22" width="22" height="22" rx="8" fill="#ffe08a" />
          </g>
        </g>
      </svg>
    </div>
  );
}
