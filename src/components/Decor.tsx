import { useMemo } from 'react';

/* Décor de Noël : tout est purement décoratif (aria-hidden, aucun clic). */

const BULBS = ['#ff5a52', '#ffcf5c', '#4fd08a', '#6cc4ff', '#ff9a4d'];

/** Guirlande lumineuse accrochée en haut de l'écran. Elle suit la taille du texte (rem). */
export function Garland({ className = '' }: { className?: string }) {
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
      {moon && <div className="moon" />}
      {!calm && <div className="sleigh">🦌🦌🛷</div>}
      <svg className="ground" viewBox="0 0 1600 420" preserveAspectRatio="xMidYMax slice">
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
