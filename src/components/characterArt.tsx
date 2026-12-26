/**
 * Dessins du personnage. Repère commun : tête centrée en (100, 88), rayon ≈ 44 (bord des chapeaux vers y = 60),
 * torse de y = 134 à 208, jambes jusqu'à 268, sol à 284. Main droite en (154, 172).
 */
import type { ReactNode } from 'react';
import type { Look } from '../utils/look';

const OR = '#ffcf5c';
const ROUGE = '#c62f3f';
const BLANC = '#fbf7ee';
const NOIR = '#22242c';
const star = (cx: number, cy: number, r: number) =>
  `M${Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI * i) / 5 - Math.PI / 2;
    const k = i % 2 ? r * 0.45 : r;
    return `${(cx + k * Math.cos(a)).toFixed(1)} ${(cy + k * Math.sin(a)).toFixed(1)}`;
  }).join('L')}Z`;
const heart = (x: number, y: number, s: number) =>
  `M${x} ${y + s * 0.9}C${x - s * 1.5} ${y - s * 0.1} ${x - s * 0.8} ${y - s * 1.1} ${x} ${y - s * 0.35}C${x + s * 0.8} ${y - s * 1.1} ${x + s * 1.5} ${y - s * 0.1} ${x} ${y + s * 0.9}Z`;
const Dots = ({ at, r = 4, fill = OR }: { at: number[][]; r?: number; fill?: string | string[] }) => (
  <>{at.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={r} fill={Array.isArray(fill) ? fill[i % fill.length] : fill} />)}</>
);
const LIGHTS = ['#ff6b62', OR, '#45c98a', '#6cb8e6'];
/** Dôme posé sur le crâne, base des bonnets et casquettes. */
const DOME = 'M55 64C54 26 78 16 100 16S146 26 145 64Z';

/* ---- Chapeaux ------------------------------------------------------ */

/** `keepHair` : accessoire léger, les cheveux restent entiers en dessous. */
export const HATS: Record<string, { art: ReactNode; keepHair?: boolean }> = {
  'tete-bonnet': { art: <>
    <path d="M56 62C52 22 92 4 122 14C148 22 160 48 158 72C150 52 140 44 132 44L144 62Z" fill={ROUGE} />
    <path d="M122 14C148 22 160 48 158 72C150 52 140 44 132 44Z" fill="#9c2030" />
    <rect x="49" y="52" width="102" height="18" rx="9" fill={BLANC} /><circle cx="158" cy="76" r="11" fill={BLANC} />
  </> },
  'tete-pompon': { art: <>
    <path d={DOME} fill="#2f7fa8" /><path d="M57 44L70 34 83 44 96 34 109 44 122 34 135 44 144 38" fill="none" stroke={BLANC} strokeWidth="5" strokeLinejoin="round" />
    <rect x="51" y="52" width="98" height="17" rx="7" fill="#1f5f82" /><path d="M64 53v15M76 53v15M88 53v15M100 53v15M112 53v15M124 53v15M136 53v15" stroke="#ffffff33" strokeWidth="3" />
    <circle cx="100" cy="10" r="14" fill={BLANC} />
  </> },
  'tete-casquette': { art: <>
    <path d="M55 62C54 28 76 20 98 20S142 28 143 62Z" fill="#d64545" /><path d="M99 20C92 32 90 48 90 62" stroke="#00000033" strokeWidth="3" fill="none" />
    <path d="M96 56C124 50 160 52 176 66C168 74 126 68 96 68Z" fill="#a52d35" /><circle cx="99" cy="20" r="5" fill="#a52d35" />
  </> },
  'tete-bob': { art: <><path d="M62 54L70 22Q100 14 130 22L138 54Z" fill="#e8d9a8" /><path d="M60 50Q100 42 140 50L158 72Q100 56 42 72Z" fill="#d6c284" /><path d="M63 47Q100 39 137 47" stroke="#3f8f62" strokeWidth="7" fill="none" /></> },
  'tete-anniversaire': { keepHair: true, art: <><path d="M72 54L104 -14 132 52Q102 62 72 54Z" fill="#8f5cc2" /><path d="M82 34L124 30M91 14L115 11" stroke={OR} strokeWidth="6" /><Dots at={[[96, 46], [118, 44], [104, 23]]} fill={LIGHTS} /><path d={star(104, -14, 12)} fill={OR} /></> },
  'tete-beret': { art: <><path d="M46 52C40 26 84 14 118 20C156 24 162 46 148 56C120 46 76 50 58 62C52 60 48 58 46 52Z" fill="#2b3350" /><path d="M58 62C76 50 120 46 148 56L145 63C120 54 80 58 60 68Z" fill="#1b2138" /><path d="M102 20l4 -10" stroke="#1b2138" strokeWidth="5" strokeLinecap="round" /></> },
  'tete-paille': { art: <><path d="M66 54V24Q100 16 134 24V54Z" fill="#f0d795" /><path d="M66 42Q100 34 134 42V56H66Z" fill="#b8283a" /><ellipse cx="100" cy="58" rx="62" ry="11" fill="#e2c272" /><path d="M66 55Q100 62 134 55V48Q100 55 66 48Z" fill="#b8283a" /></> },
  'tete-toque': { art: <><path d="M64 60V36C44 32 46 2 70 6C78 -10 122 -10 130 6C154 2 156 32 136 36V60Z" fill="#fff" /><path d="M84 40V22M100 40V18M116 40V22" stroke="#d5dbe0" strokeWidth="4" strokeLinecap="round" /><path d="M64 50H136V64Q100 70 64 64Z" fill="#e8ecef" /></> },
  'tete-lapin': { keepHair: true, art: <><path d="M80 48C58 20 60 -24 72 -24S94 14 92 46Z" fill={BLANC} /><path d="M82 40C68 18 68 -10 73 -10S88 16 87 40Z" fill="#f4a9bc" /><path d="M120 48C142 20 144 -12 130 -18S106 14 108 46Z" fill={BLANC} /><path d="M118 40C132 18 134 -2 129 -5S112 16 113 40Z" fill="#f4a9bc" /><path d="M58 66C62 38 138 38 142 66" fill="none" stroke="#e08aa2" strokeWidth="6" /></> },
  'tete-chat': { keepHair: true, art: <><path d="M58 56L60 12 92 38Z" fill={NOIR} /><path d="M65 46L66 24 83 38Z" fill="#f4a9bc" /><path d="M142 56L140 12 108 38Z" fill={NOIR} /><path d="M135 46L134 24 117 38Z" fill="#f4a9bc" /></> },
  'tete-bois': { keepHair: true, art: <><path d="M78 46C70 30 62 22 52 -10M66 22L42 16M58 6L74 -8M122 46C130 30 138 22 148 -10M134 22L158 16M142 6L126 -8" stroke="#8a5a34" strokeWidth="9" strokeLinecap="round" fill="none" /><path d="M58 66C62 38 138 38 142 66" fill="none" stroke={ROUGE} strokeWidth="6" /><Dots at={[[86, 44], [114, 44]]} r={5} /></> },
  'tete-melon': { art: <><path d="M62 58C58 14 142 14 138 58Z" fill="#33363f" /><path d="M61 46H139V58H61Z" fill="#11131a" /><path d="M40 56C52 70 148 70 160 56C156 50 150 54 142 56Q100 64 58 56C50 54 44 50 40 56Z" fill="#33363f" /></> },
  'tete-casque': { keepHair: true, art: <><path d="M52 88C44 18 156 18 148 88" fill="none" stroke="#2b2e38" strokeWidth="11" /><rect x="40" y="74" width="20" height="38" rx="10" fill="#e2505a" /><rect x="140" y="74" width="20" height="38" rx="10" fill="#e2505a" /></> },
  'tete-helice': { art: <><path d="M55 62C54 28 76 20 100 20S146 28 145 62Z" fill="#3d7fd0" /><path d="M100 20C80 26 76 48 76 62H124C124 48 120 26 100 20Z" fill={OR} /><path d="M50 58Q100 48 150 58L152 68Q100 58 48 68Z" fill="#d64545" /><path d="M100 20V4" stroke="#444" strokeWidth="4" /><g className="perso-helice"><ellipse cx="80" cy="3" rx="21" ry="6" fill="#45c98a" /><ellipse cx="120" cy="3" rx="21" ry="6" fill="#ff6b62" /></g></> },
  'tete-cowboy': { art: <><path d="M62 58C62 22 74 8 86 14Q100 22 114 14C126 8 138 22 138 58Z" fill="#9b6234" /><path d="M62 46Q100 54 138 46V58H62Z" fill="#5b3417" /><path d="M24 44C40 62 66 56 100 56S160 62 176 44C178 66 140 72 100 72S22 66 24 44Z" fill="#83502a" /><path d={star(100, 54, 8)} fill={OR} /></> },
  'tete-sombrero': { art: <><path d="M70 54C76 0 124 0 130 54Z" fill="#e8b44c" /><path d="M74 36L84 28 94 36 104 28 114 36 126 28" fill="none" stroke="#c62f3f" strokeWidth="5" /><path d="M14 48C24 74 176 74 186 48C178 40 164 54 100 54S22 40 14 48Z" fill="#d99a2e" /><path d="M24 56C60 72 140 72 176 56" fill="none" stroke="#1f8a62" strokeWidth="5" strokeDasharray="8 7" /></> },
  'tete-fleurs': { keepHair: true, art: <><path d="M55 64C62 40 138 40 145 64" fill="none" stroke="#3f8f62" strokeWidth="8" />{[[56, 62], [74, 49], [100, 44], [126, 49], [144, 62]].map(([x, y], i) => <g key={i}><Dots at={[[x - 7, y], [x + 7, y], [x, y - 7], [x, y + 7]]} r={6} fill={['#ff8fa8', '#fff8e8', '#c79bf0'][i % 3]} /><circle cx={x} cy={y} r="5" fill={OR} /></g>)}</> },
  'tete-cadeau': { art: <><rect x="58" y="12" width="84" height="48" rx="4" fill="#1b7a56" /><rect x="50" y="8" width="100" height="17" rx="4" fill="#24996d" /><path d="M92 8H108V60H92Z" fill={OR} /><path d="M100 8C70 -26 60 2 100 8C140 2 130 -26 100 8Z" fill="none" stroke={OR} strokeWidth="8" /></> },
  'tete-pirate': { art: <><path d="M34 58C40 26 62 34 74 14Q100 -4 126 14C138 34 160 26 166 58C130 42 70 42 34 58Z" fill="#23252e" /><path d="M34 58C70 42 130 42 166 58" fill="none" stroke={OR} strokeWidth="5" /><circle cx="100" cy="24" r="10" fill={BLANC} /><rect x="95" y="30" width="10" height="8" rx="2" fill={BLANC} /><Dots at={[[96, 23], [104, 23]]} r={2.6} fill={NOIR} /></> },
  'tete-hautforme': { art: <><path d="M68 56L62 -14Q100 -22 138 -14L132 56Z" fill="#2a2c36" /><path d="M67 36Q100 44 133 36L132 54Q100 62 68 54Z" fill="#b8283a" /><ellipse cx="100" cy="-14" rx="38" ry="6" fill="#3d404d" /><path d="M40 54C54 70 146 70 160 54C140 58 130 60 100 60S60 58 40 54Z" fill="#2a2c36" /></> },
  'tete-viking': { art: <><path d="M58 40C34 38 24 18 32 -8C40 10 54 16 66 24Z" fill="#f1e6cd" /><path d="M142 40C166 38 176 18 168 -8C160 10 146 16 134 24Z" fill="#f1e6cd" /><path d={DOME} fill="#98a3ad" /><path d="M94 16H106V62H94ZM53 52H147V66H53Z" fill="#c08a3a" /><Dots at={[[64, 59], [82, 59], [118, 59], [136, 59], [100, 30]]} r={3} fill="#f7dfa0" /></> },
  'tete-sorcier': { art: <><path d="M62 58C74 28 84 0 118 -26C116 -10 128 -8 140 -2C126 0 122 10 138 58Z" fill="#4a3a8c" /><path d="M64 48Q100 58 135 46L139 58H60Z" fill={OR} /><path d="M30 60C60 50 140 50 170 60C150 76 50 76 30 60Z" fill="#392c70" /><path d={star(98, 30, 8)} fill={OR} /><path d={star(114, 8, 6)} fill={OR} /></> },
  'tete-dinde': { art: <><ellipse cx="100" cy="60" rx="62" ry="10" fill="#dfe6ea" /><path d="M56 48C52 10 148 4 146 48C140 66 62 66 56 48Z" fill="#b86a26" /><path d="M76 26C90 14 112 14 122 22" stroke="#e09a4c" strokeWidth="7" strokeLinecap="round" fill="none" /><path d="M136 34L162 14" stroke="#b86a26" strokeWidth="17" strokeLinecap="round" /><path d="M162 14L172 5" stroke={BLANC} strokeWidth="9" strokeLinecap="round" /><path d="M66 36L42 16" stroke="#a65d1f" strokeWidth="17" strokeLinecap="round" /><path d="M42 16L33 8" stroke={BLANC} strokeWidth="9" strokeLinecap="round" /><Dots at={[[62, 56], [138, 56], [100, 60]]} r={6} fill={['#45c98a', '#d64545', '#45c98a']} /></> },
  'tete-sapin': { art: <><path d="M100 -24L124 8H112L136 34H122L146 62H54L78 34H64L88 8H76Z" fill="#1f8a5a" /><Dots at={[[88, 22], [112, 28], [78, 50], [100, 46], [124, 52], [103, 2]]} r={5} fill={LIGHTS} /><path d={star(100, -22, 11)} fill={OR} /></> },
  'tete-licorne': { keepHair: true, art: <><path d="M88 46L104 -24 116 44Z" fill="#ffe3a1" /><path d="M91 32L114 26M95 16L111 11M98 1L108 -3" stroke="#e39ac0" strokeWidth="5" /><path d="M64 48L60 20 82 38ZM136 48L140 20 118 38Z" fill={BLANC} /></> },
  'tete-aureole': { keepHair: true, art: <g className="perso-flotte"><ellipse cx="100" cy="14" rx="40" ry="11" fill="none" stroke="#fff1b8" strokeWidth="15" opacity=".35" /><ellipse cx="100" cy="14" rx="40" ry="11" fill="none" stroke={OR} strokeWidth="7" /></g> },
  'tete-astronaute': { keepHair: true, art: <><circle cx="100" cy="82" r="62" fill="#bfe6ff" opacity=".25" /><circle cx="100" cy="82" r="62" fill="none" stroke="#eef2f5" strokeWidth="9" /><path d="M62 54C72 38 84 32 96 30" stroke="#fff" strokeWidth="7" strokeLinecap="round" fill="none" opacity=".8" /><rect x="66" y="134" width="68" height="13" rx="6" fill="#cfd7dd" /><path d="M150 44L166 22" stroke="#cfd7dd" strokeWidth="5" /><circle cx="167" cy="20" r="6" fill="#ff6b62" /></> },
  'tete-glace': { keepHair: true, art: <><path d="M56 60L48 18 72 38 80 0 96 34 104 -14 116 34 130 2 134 38 154 18 144 60Q100 50 56 60Z" fill="#a9e4ff" /><path d="M80 0L84 48 96 34ZM104 -14L106 46 116 34ZM130 2L126 48 134 38Z" fill="#e9faff" /><Dots at={[[74, 52], [100, 48], [126, 52]]} r={4} fill="#4aa9e0" /></> },
  'tete-couronne': { keepHair: true, art: <><path d="M56 62L46 14 74 36 100 2 126 36 154 14 144 62Q100 52 56 62Z" fill={OR} /><path d="M56 62L53 48Q100 38 147 48L144 62Q100 52 56 62Z" fill="#d9952b" /><Dots at={[[46, 12], [100, 0], [154, 12]]} r={7} fill={['#e2505a', '#6cb8e6', '#e2505a']} /><Dots at={[[76, 51], [100, 48], [124, 51]]} r={5} fill={['#45c98a', '#e2505a', '#45c98a']} /></> },
};

/* ---- Visage -------------------------------------------------------- */

const verres = (stroke: string, fill: string, left: ReactNode, right: ReactNode) => (
  <g fill={fill} stroke={stroke} strokeWidth="4.5">{left}{right}<path d="M96 88Q100 84 104 88M66 88L56 84M134 88L144 84" fill="none" /></g>
);
export const GLASSES: Record<string, ReactNode> = {
  rondes: verres('#4a3524', '#ffffff40', <circle cx="81" cy="90" r="15" />, <circle cx="119" cy="90" r="15" />),
  carrees: verres(NOIR, '#ffffff40', <rect x="66" y="78" width="30" height="23" rx="5" />, <rect x="104" y="78" width="30" height="23" rx="5" />),
  'lunettes-clown': <><circle cx="100" cy="101" r="13" fill="#e2323f" /><circle cx="96" cy="96" r="4" fill="#fff" opacity=".7" /></>,
  'lunettes-renne': <><circle cx="100" cy="101" r="21" fill="#ff5a4a" opacity=".3" className="perso-lueur" /><circle cx="100" cy="101" r="11" fill="#f0382c" /><circle cx="97" cy="97" r="4" fill="#ffd8d0" /></>,
  'lunettes-3d': <><path d="M58 76H142V104H108L100 95 92 104H58Z" fill={BLANC} /><rect x="64" y="81" width="29" height="17" fill="#ff4a45d0" /><rect x="107" y="81" width="29" height="17" fill="#35a7f0d0" /></>,
  'lunettes-soleil': <><path d="M62 78H97Q98 106 80 106 62 106 62 78ZM138 78H103Q102 106 120 106 138 106 138 78Z" fill="#15171f" /><path d="M56 80H144" stroke="#15171f" strokeWidth="6" /><path d="M70 84L78 96M111 84L119 96" stroke="#fff" strokeWidth="4" opacity=".45" strokeLinecap="round" /></>,
  'lunettes-pirate': <><path d="M57 66L143 90" stroke={NOIR} strokeWidth="5" /><path d="M66 78Q82 72 98 82 98 106 81 106 65 104 66 78Z" fill={NOIR} /></>,
  'lunettes-coeur': <><path d={heart(80, 90, 17)} fill="#ff5d86" stroke="#d12c5c" strokeWidth="4" /><path d={heart(120, 90, 17)} fill="#ff5d86" stroke="#d12c5c" strokeWidth="4" /><path d="M94 86H106" stroke="#d12c5c" strokeWidth="4" /></>,
  'lunettes-etoile': <><path d={star(79, 90, 22)} fill="#5a3b8f" stroke={OR} strokeWidth="4" strokeLinejoin="round" /><path d={star(121, 90, 22)} fill="#5a3b8f" stroke={OR} strokeWidth="4" strokeLinejoin="round" /></>,
  'lunettes-moustache': <>{GLASSES_ROUND()}<path d="M100 88C90 92 88 106 100 107S110 92 100 88Z" fill="#f0a884" /><path d="M100 106C86 102 72 106 66 116 80 122 94 120 100 112 106 120 120 122 134 116 128 106 114 102 100 106Z" fill="#2b1d16" /></>,
  'lunettes-ski': <><path d="M54 84H146" stroke="#d64545" strokeWidth="13" /><rect x="58" y="74" width="84" height="34" rx="16" fill="#f5f7f9" /><rect x="64" y="79" width="72" height="24" rx="11" fill="#f08a24" /><path d="M72 98L86 82H98L82 101Z" fill="#fff" opacity=".45" /></>,
  'lunettes-monocle': <><circle cx="119" cy="90" r="16" fill="#ffffff45" stroke={OR} strokeWidth="5" /><path d="M134 96C146 112 142 128 136 142" fill="none" stroke={OR} strokeWidth="3" strokeDasharray="4 3" /></>,
  'lunettes-heros': <path fillRule="evenodd" d="M54 76Q78 70 100 80 122 70 146 76 146 106 118 106 106 106 100 97 94 106 82 106 54 106 54 76ZM72 91a10 7 0 1 0 20 0a10 7 0 1 0 -20 0M108 91a10 7 0 1 0 20 0a10 7 0 1 0 -20 0" fill="#b8283a" />,
  'lunettes-pixel': <><path d="M54 78H146V86H138V94H130V102H112V94H104V86H96V94H88V102H70V94H62V86H54Z" fill="#101218" /><path d="M70 86H78V94H70ZM78 94H86V98H78ZM112 86H120V94H112ZM120 94H128V98H120Z" fill="#fff" /></>,
  'lunettes-laser': <><path d="M52 78H148V100Q100 112 52 100Z" fill="#20232d" /><path d="M60 88H140" stroke="#ff2f55" strokeWidth="13" opacity=".35" className="perso-lueur" /><path d="M60 88H140" stroke="#ff4d6d" strokeWidth="6" strokeLinecap="round" /><path d="M84 88H112" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></>,
};
function GLASSES_ROUND() {
  return verres(NOIR, '#ffffff40', <circle cx="81" cy="90" r="15" />, <circle cx="119" cy="90" r="15" />);
}

/* ---- Cou ----------------------------------------------------------- */

const echarpe = (a: string, b?: string) => <>
  <path d="M112 144L126 194 108 198 100 148Z" fill={a} />{b && <path d="M107 164L117 161M111 180L121 177" stroke={b} strokeWidth="7" />}
  <path d="M66 134Q100 152 134 134L136 148Q100 166 64 148Z" fill={a} />{b && <path d="M78 139L76 154M94 144V158M112 143L114 157M127 138L130 151" stroke={b} strokeWidth="7" />}
</>;
export const NECKS: Record<string, ReactNode> = {
  'cou-echarpe': echarpe('#d23c48'),
  'cou-rayee': echarpe('#1f8a62', BLANC),
  'cou-papillon': <><path d="M100 146L76 134V160ZM100 146L124 134V160Z" fill="#d23c48" /><circle cx="100" cy="147" r="7" fill="#96202f" /></>,
  'cou-cravate': <><path d="M92 138H108L104 150H96Z" fill="#23507a" /><path d="M96 150H104L112 190 100 202 88 190Z" fill="#2f6fa6" /><path d="M92 176L108 166M90 188L110 176" stroke={OR} strokeWidth="4" /></>,
  'cou-bandana': <><path d="M66 136Q100 148 134 136L102 174Z" fill="#c62f3f" /><Dots at={[[84, 147], [100, 150], [116, 147], [93, 158], [107, 158]]} r={3} fill="#fff" /></>,
  'cou-grelots': <><path d="M68 136Q100 158 132 136" fill="none" stroke={ROUGE} strokeWidth="7" /><Dots at={[[76, 145], [92, 152], [108, 152], [124, 145]]} r={7} /></>,
  'cou-fleurs': <Dots at={[[66, 140], [70, 152], [78, 163], [89, 171], [101, 173], [113, 170], [123, 162], [130, 151], [134, 140]]} r={8} fill={['#ff8fa8', '#ffcf5c', '#ff6b62', '#c79bf0']} />,
  'cou-guirlande': <><path d="M66 138Q72 170 100 172T134 138" fill="none" stroke="#1f6b48" strokeWidth="5" /><g className="perso-lueur"><Dots at={[[68, 150], [76, 162], [90, 171], [106, 172], [121, 164], [131, 151]]} r={6} fill={LIGHTS} /></g></>,
  'cou-medaille': <><path d="M80 138L100 176 120 138" fill="none" stroke="#2f6fd0" strokeWidth="8" /><circle cx="100" cy="184" r="15" fill={OR} stroke="#d9952b" strokeWidth="3" /><text x="100" y="191" textAnchor="middle" fontSize="19" fontWeight="900" fill="#8a5a10">1</text></>,
  'cou-chaine': <><path d="M72 138Q76 178 100 182T128 138" fill="none" stroke={OR} strokeWidth="9" strokeDasharray="11 3" /><path d={star(100, 188, 15)} fill={OR} stroke="#c98a22" strokeWidth="2" /></>,
  'cou-diamant': <><path d="M70 138Q100 170 130 138" fill="none" stroke="#dfe9f2" strokeWidth="5" /><Dots at={[[76, 144], [87, 151], [113, 151], [124, 144]]} r={5} fill="#c9f0ff" /><path d="M88 156H112L118 164 100 184 82 164Z" fill="#8fdcff" /><path d="M88 156L95 164 100 184 105 164 112 156M82 164H118" stroke="#fff" strokeWidth="2" fill="none" /></>,
};

/* ---- Pulls --------------------------------------------------------- */

/** `base` / `sleeve` absents : couleur du joueur. `emoji` : motif au milieu du pull (voir shop.ts). */
export const TOPS: Record<string, { base?: string; sleeve?: string; deco?: ReactNode; front?: ReactNode }> = {
  'haut-uni': {},
  'haut-raye': { deco: <path d="M60 154H140M60 176H140M60 198H140" stroke="#fff" strokeWidth="9" opacity=".75" /> },
  'haut-mariniere': { base: BLANC, sleeve: BLANC, deco: <path d="M60 152H140M60 164H140M60 176H140M60 188H140M60 200H140" stroke="#23407a" strokeWidth="5" /> },
  'haut-flocons': { base: '#2a5f96', sleeve: '#2a5f96', deco: <><path d="M60 158H140M60 196H140" stroke="#fff" strokeWidth="3" strokeDasharray="4 6" />{[78, 100, 122].map((x) => <path key={x} d={`M${x} 168V186M${x - 8} 172L${x + 8} 182M${x + 8} 172L${x - 8} 182`} stroke="#fff" strokeWidth="3" strokeLinecap="round" />)}</> },
  'haut-sapin': { base: '#b8283a', sleeve: '#b8283a', deco: <path d="M60 148L68 156 76 148 84 156 92 148 100 156 108 148 116 156 124 148 132 156 140 148M60 200H140" stroke="#fff" strokeWidth="4" fill="none" /> },
  'haut-renne': { base: '#1b7a56', sleeve: '#1b7a56', deco: <path d="M60 148L68 156 76 148 84 156 92 148 100 156 108 148 116 156 124 148 132 156 140 148M60 200H140" stroke={OR} strokeWidth="4" fill="none" /> },
  'haut-raclette': { base: '#e2952e', sleeve: '#c47a1c', deco: <Dots at={[[74, 152], [126, 156], [76, 196], [124, 198], [100, 150]]} r={4} fill="#b8283a" /> },
  'haut-losanges': { base: '#6b4b7e', sleeve: '#5a3d6b', deco: <><path d="M80 148L92 168 80 188 68 168ZM120 148L132 168 120 188 108 168Z" fill={OR} /><path d="M100 148L112 168 100 188 88 168Z" fill="#c4576a" /></> },
  'haut-foot': { base: '#2450a4', sleeve: '#c62f3f', deco: <><path d="M60 134H140V146H60Z" fill="#fff" opacity=".2" /><text x="100" y="193" textAnchor="middle" fontSize="38" fontWeight="900" fill="#fff">10</text></> },
  'haut-hawai': { base: '#13a08f', sleeve: '#13a08f', deco: <><Dots at={[[76, 158], [122, 152], [86, 190], [126, 186], [104, 170]]} r={9} fill={['#ff7f9f', '#ffcf5c', '#ff7f4a']} /><Dots at={[[76, 158], [122, 152], [86, 190], [126, 186], [104, 170]]} r={3} fill="#fff" /><path d="M100 134V210" stroke="#0a6b60" strokeWidth="3" /></> },
  'haut-lutin': { base: '#2c9a4b', sleeve: '#2c9a4b', deco: <path d="M56 188H144V200H56Z" fill={NOIR} />, front: <><path d="M68 134L78 156 89 142 100 160 111 142 122 156 132 134Q100 142 68 134Z" fill="#d23c48" /><rect x="91" y="185" width="18" height="17" rx="3" fill="none" stroke={OR} strokeWidth="5" /></> },
  'haut-cuir': { base: '#2c2422', sleeve: '#2c2422', deco: <><path d="M86 130L100 162 114 130Z" fill={BLANC} /><path d="M86 130L74 156 94 168 100 162ZM114 130L126 156 106 168 100 162Z" fill="#4a3d39" /><path d="M100 164V210" stroke="#c9ced3" strokeWidth="4" strokeDasharray="3 2" /></> },
  'haut-squelette': { base: '#14151b', sleeve: '#14151b', deco: <><path d="M100 144V204" stroke={BLANC} strokeWidth="6" /><path d="M78 154Q100 144 122 154M78 168Q100 158 122 168M80 182Q100 172 120 182M84 196Q100 188 116 196" stroke={BLANC} strokeWidth="5" fill="none" strokeLinecap="round" /></> },
  'haut-noel': { base: '#c62f3f', sleeve: '#c62f3f', deco: <><path d="M92 130H108V210H92Z" fill={BLANC} /><path d="M56 182H144V197H56Z" fill={NOIR} /></>, front: <><rect x="90" y="179" width="20" height="21" rx="3" fill="none" stroke={OR} strokeWidth="5" /><path d="M66 200Q100 210 134 200L136 214Q100 222 64 214Z" fill={BLANC} /></> },
  'haut-smoking': { base: '#1c1e27', sleeve: '#1c1e27', deco: <><path d="M82 130L100 184 118 130Z" fill="#fff" /><path d="M82 130L78 160 100 188 122 160 118 130 100 180Z" fill="#33363f" /><Dots at={[[100, 160], [100, 172], [100, 198]]} r={2.6} fill="#1c1e27" /></>, front: <path d="M100 142L84 134V152ZM100 142L116 134V152Z" fill="#101218" /> },
  'haut-heros': { base: '#2450a4', sleeve: '#2450a4', deco: <><path d="M72 146H128L122 172 100 190 78 172Z" fill={OR} stroke="#c62f3f" strokeWidth="5" /><path d="M106 150L90 170H100L94 184 112 164H102Z" fill="#c62f3f" /><path d="M56 194H144V204H56Z" fill={OR} /></> },
  'haut-licorne': { base: '#f7c9e0', sleeve: '#c79bf0', deco: <>{['#ff6b62', '#ffb14a', '#ffe36e', '#6fd39a', '#6cb8e6'].map((c, i) => <path key={c} d={`M60 ${192 + i * 4}H140`} stroke={c} strokeWidth="4.5" />)}</> },
  'haut-lumineux': { base: '#152c4d', sleeve: '#152c4d', deco: <><path d="M60 150Q80 164 100 150T140 150M60 174Q80 188 100 174T140 174M60 196Q80 208 100 196T140 196" stroke="#3f8f62" strokeWidth="3" fill="none" /><g className="perso-lueur"><Dots at={[[70, 155], [90, 156], [112, 145], [131, 153], [70, 179], [90, 180], [112, 169], [131, 177], [78, 201], [100, 196], [122, 192]]} r={5} fill={LIGHTS} /></g></> },
  'haut-armure': { base: '#f2bd45', sleeve: '#d9992b', deco: <><path d="M66 140Q100 176 134 140L130 176Q100 194 70 176Z" fill="#ffe08a" /><path d="M100 152V178M66 192Q100 204 134 192" stroke="#b47a1a" strokeWidth="4" fill="none" /></>, front: <><circle cx="70" cy="146" r="13" fill="#ffe08a" stroke="#b47a1a" strokeWidth="3" /><circle cx="130" cy="146" r="13" fill="#ffe08a" stroke="#b47a1a" strokeWidth="3" /></> },
};

/* ---- Bas ----------------------------------------------------------- */

const LEGS = 'M71 200H129L126 266H103L100 222 97 266H74Z';
const SKIRT = 'M70 198H130L144 240Q100 252 56 240Z';
/** `skirt` : jambes nues sous une jupe ; `short` : jambes nues sous le genou. */
export const BOTTOMS: Record<string, { fill: string; shape?: 'short' | 'skirt'; deco?: ReactNode }> = {
  'bas-jean': { fill: '#3a5a8c', deco: <path d="M82 206V262M118 206V262" stroke="#e8b45c" strokeWidth="2" strokeDasharray="4 3" /> },
  'bas-short': { fill: '#f08a4a', shape: 'short', deco: <Dots at={[[80, 212], [92, 226], [110, 212], [120, 228]]} r={5} fill="#ffe36e" /> },
  'bas-lutin': { fill: BLANC, deco: <path d="M68 214H132M68 230H132M68 246H132M68 262H132" stroke="#2c9a4b" strokeWidth="8" /> },
  'bas-jogging': { fill: '#5b616e', deco: <path d="M77 200L79 268M123 200L121 268" stroke="#fff" strokeWidth="5" /> },
  'bas-ecossais': { fill: '#a92c3a', deco: <><path d="M80 200V268M92 200V268M108 200V268M120 200V268M66 216H134M66 238H134M66 258H134" stroke="#1d3a5f" strokeWidth="5" opacity=".7" /><path d="M86 200V268M114 200V268M66 227H134M66 248H134" stroke={OR} strokeWidth="2" /></> },
  'bas-jupe': { fill: '#7d4aa6', shape: 'skirt', deco: <path d="M84 198L76 246M95 198L92 250M106 198L109 250M117 198L125 246" stroke="#5a3180" strokeWidth="3" /> },
  'bas-noel': { fill: '#c62f3f', deco: <path d="M70 262H130" stroke={BLANC} strokeWidth="14" /> },
  'bas-tutu': { fill: '#ff9fc4', shape: 'skirt', deco: <><path d="M52 236Q60 222 68 236T84 238 100 240 116 238 132 236 148 236V254H52Z" fill="#ffc9de" /><Dots at={[[84, 212], [102, 218], [118, 210]]} r={3} fill="#fff" /></> },
  'bas-camouflage': { fill: '#6d7a45', deco: <><Dots at={[[80, 210], [116, 222], [88, 246], [122, 256]]} r={9} fill="#46532c" /><Dots at={[[96, 216], [82, 230], [112, 242], [122, 206]]} r={6} fill="#a59a63" /></> },
  'bas-kilt': { fill: '#1f6b4a', shape: 'skirt', deco: <><path d="M76 198L66 250M92 198L90 250M108 198L110 250M124 198L134 250M50 212H150M50 230H150" stroke="#12324f" strokeWidth="6" opacity=".8" /><path d="M84 198L78 250M116 198L122 250M50 221H150" stroke={OR} strokeWidth="2" /><path d="M90 204H110V222L100 230 90 222Z" fill="#5b3417" /></> },
  'bas-galaxie': { fill: '#33206b', deco: <><circle cx="82" cy="222" r="14" fill="#a23fb0" opacity=".6" /><circle cx="118" cy="246" r="15" fill="#2e86d0" opacity=".6" /><Dots at={[[78, 208], [92, 216], [84, 240], [112, 212], [122, 226], [110, 256], [88, 258]]} r={2.2} fill="#fff" /></> },
  'bas-or': { fill: '#f2bd45', deco: <path d="M82 204V264M110 204V264" stroke="#fff0b8" strokeWidth="6" opacity=".8" /> },
};
export const LEG_PATH = LEGS;
export const SKIRT_PATH = SKIRT;
export const SHORT_PATH = 'M71 200H129L130 236H103L100 222 97 236H70Z';

/* ---- Pieds (dessinés pour le pied gauche, l'autre est son miroir) --- */

const shoe = (fill: string, extra?: ReactNode) => <><path d="M73 262H98V282Q98 285 94 285H66Q60 285 61 278Q63 270 73 268Z" fill={fill} />{extra}</>;
export const SHOES: Record<string, ReactNode> = {
  base: shoe('#4a3428', <path d="M61 282H98" stroke="#2b1c14" strokeWidth="5" />),
  'pieds-bottes': shoe('#6b4424', <><rect x="71" y="244" width="28" height="24" rx="4" fill="#6b4424" /><rect x="69" y="242" width="32" height="8" rx="4" fill={BLANC} /><path d="M61 283H98" stroke="#33200f" strokeWidth="5" /></>),
  'pieds-baskets': shoe('#e2323f', <><path d="M60 282H99" stroke="#fff" strokeWidth="7" /><path d="M76 268L84 274M80 264L88 270" stroke="#fff" strokeWidth="3" /></>),
  'pieds-chaussettes': <><path d="M74 250H98V280H64Q60 272 74 268Z" fill="#fff" /><path d="M74 256H98" stroke="#d64545" strokeWidth="4" /><path d="M59 284H100" stroke="#23507a" strokeWidth="7" strokeLinecap="round" /><path d="M66 280Q78 262 92 280" stroke="#23507a" strokeWidth="8" fill="none" /></>,
  'pieds-lapin': <><path d="M66 262C54 240 62 236 70 256M78 260C74 236 84 236 84 258" fill="#f4c6d2" stroke={BLANC} strokeWidth="5" /><ellipse cx="78" cy="273" rx="21" ry="13" fill={BLANC} /><circle cx="58" cy="272" r="4" fill="#f08aa2" /><Dots at={[[66, 268], [76, 267]]} r={2.4} fill={NOIR} /></>,
  'pieds-lutin': <><path d="M74 258H98V284H70C50 286 44 268 54 262C54 272 62 272 74 268Z" fill="#2c9a4b" /><path d="M72 256H100L96 266 90 260 84 268 78 260Z" fill="#d23c48" /><circle cx="54" cy="260" r="6" fill={OR} /></>,
  'pieds-palmes': <><path d="M76 262H98V280L40 288 50 270Z" fill="#17a3b8" /><path d="M88 274L48 282M88 270L54 274" stroke="#0c6f80" strokeWidth="3" /></>,
  'pieds-patins': <>{shoe('#fff', <rect x="73" y="246" width="25" height="24" rx="4" fill="#fff" />)}<path d="M80 250L92 256M80 258L92 264" stroke="#6cb8e6" strokeWidth="3" /><path d="M56 292Q52 292 52 287M56 292H102M70 285V292M92 285V292" stroke="#aab6c0" strokeWidth="4" fill="none" /></>,
  'pieds-skis': <>{shoe('#3a3f4c', <rect x="73" y="248" width="25" height="22" rx="4" fill="#3a3f4c" />)}<path d="M24 280Q30 289 42 289H112" stroke="#e2323f" strokeWidth="7" fill="none" strokeLinecap="round" /></>,
  'pieds-rollers': <>{shoe('#8f5cc2', <><rect x="73" y="246" width="25" height="24" rx="4" fill="#8f5cc2" /><path d="M73 256H98" stroke={OR} strokeWidth="5" /></>)}<Dots at={[[66, 289], [77, 289], [88, 289], [98, 289]]} r={5} fill="#ff8fa8" /></>,
  'pieds-fusee': <>{shoe('#dfe6ea', <path d="M61 280H98" stroke="#d64545" strokeWidth="6" />)}<path className="perso-lueur" d="M68 286L73 304 79 290 84 310 89 290 95 302 97 286Z" fill="#ff8a2a" /></>,
  'pieds-or': shoe('#f2bd45', <><rect x="71" y="240" width="28" height="28" rx="4" fill="#f2bd45" /><path d="M78 244V266" stroke="#fff3c4" strokeWidth="5" /><path d="M61 283H98" stroke="#b47a1a" strokeWidth="5" /></>),
};

/* ---- Dos ----------------------------------------------------------- */

const cape = (fill: string, lining: string, extra?: ReactNode) => <><path d="M72 136C56 176 36 226 30 264Q100 288 170 264C164 226 144 176 128 136Z" fill={fill} /><path d="M80 150C70 190 60 230 56 268Q100 280 144 268C140 230 130 190 120 150Z" fill={lining} />{extra}</>;
const mirror = (half: ReactNode) => <>{half}<g transform="translate(200 0) scale(-1 1)">{half}</g></>;
export const BACKS: Record<string, ReactNode> = {
  'dos-sac': <><rect x="50" y="136" width="100" height="74" rx="20" fill="#e07a3f" /><rect x="42" y="166" width="22" height="38" rx="9" fill="#b85a26" /><rect x="136" y="166" width="22" height="38" rx="9" fill="#b85a26" /></>,
  'dos-cape': cape('#d23c48', '#96202f'),
  'dos-hotte': <><path d="M44 130H156L146 214H54Z" fill="#b07a3e" /><path d="M46 146H154M48 164H152M50 182H150M52 200H148" stroke="#7d5226" strokeWidth="4" /><rect x="34" y="104" width="34" height="30" fill="#45c98a" /><path d="M51 104V134" stroke={OR} strokeWidth="6" /><rect x="130" y="110" width="30" height="24" fill="#c79bf0" /><path d="M145 110V134" stroke="#fff" strokeWidth="5" /></>,
  'dos-guitare': <><path d="M58 210L146 104" stroke="#6b4424" strokeWidth="13" /><path d="M142 98L160 108 150 92Z" stroke="#3d2412" strokeWidth="10" fill="none" /><circle cx="50" cy="214" r="31" fill="#d98a3a" /><circle cx="68" cy="188" r="23" fill="#d98a3a" /></>,
  'dos-vampire': cape('#17181f', '#8f1f30', <path d="M70 146L46 96 78 118ZM130 146L154 96 122 118Z" fill="#17181f" stroke="#8f1f30" strokeWidth="4" />),
  'dos-papillon': mirror(<><path d="M92 164C60 96 6 92 6 130S50 178 92 172Z" fill="#f08a24" stroke={NOIR} strokeWidth="6" /><path d="M92 172C50 172 24 196 32 222S82 212 94 184Z" fill="#ffb14a" stroke={NOIR} strokeWidth="6" /><Dots at={[[34, 128], [54, 146], [52, 204]]} r={7} fill="#fff" /></>),
  'dos-ange': mirror(<path d="M90 160C66 104 22 92 4 104 10 118 16 122 24 126 14 130 14 138 30 144 22 150 26 158 42 162 40 172 60 184 90 176Z" fill="#fff" stroke="#cfe0ea" strokeWidth="4" strokeLinejoin="round" />),
  'dos-jetpack': <>{[56, 144].map((x) => <g key={x}><path className="perso-lueur" d={`M${x - 11} 208L${x} 256 ${x + 11} 208Z`} fill="#ff8a2a" /><path d={`M${x - 5} 208L${x} 234 ${x + 5} 208Z`} fill="#ffe36e" /><rect x={x - 17} y="138" width="34" height="68" rx="15" fill="#c6d0d8" /><path d={`M${x - 17} 158A17 22 0 0 1 ${x + 17} 158Z`} fill="#d64545" /><path d={`M${x - 11} 204H${x + 11}V213H${x - 11}Z`} fill="#4a5260" /></g>)}</>,
  'dos-dragon': mirror(<><path d="M92 158L38 82 2 110C16 118 16 134 10 146 26 142 36 150 36 166 48 158 60 164 64 180L92 178Z" fill="#7b2f8f" /><path d="M92 158L38 82M88 162L10 146M90 168L36 166" stroke="#4c1a5c" strokeWidth="6" strokeLinecap="round" /></>),
  'dos-royale': cape('#7a1f4a', '#5b1437', <><path d="M30 264Q100 288 170 264L172 278Q100 302 28 278Z" fill={BLANC} /><path d="M58 142Q100 122 142 142L136 160Q100 144 64 160Z" fill={BLANC} /><Dots at={[[48, 276], [74, 283], [100, 285], [126, 283], [152, 276]]} r={4} fill={NOIR} /></>),
};
/** Bretelles et attaches, dessinées par-dessus le pull. */
export const BACK_STRAPS: Record<string, ReactNode> = {
  'dos-sac': <path d="M80 136V184M120 136V184" stroke="#b85a26" strokeWidth="8" />,
  'dos-hotte': <path d="M80 136V184M120 136V184" stroke="#7d5226" strokeWidth="8" />,
  'dos-jetpack': <path d="M80 136L88 186M120 136L112 186M84 170H116" stroke="#4a5260" strokeWidth="7" fill="none" />,
  'dos-guitare': <path d="M78 136L128 196" stroke="#3d2412" strokeWidth="7" />,
};

/* ---- Effets -------------------------------------------------------- */

export const FIXED_EFFECTS: Record<string, ReactNode> = {
  'effet-projecteur': <><path d="M80 -30H120L196 288H4Z" fill="#fff3b8" opacity=".28" /><ellipse cx="100" cy="284" rx="96" ry="15" fill="#fff3b8" opacity=".55" /></>,
  'effet-arcenciel': <>{['#ff6b62', '#ffb14a', '#ffe36e', '#6fd39a', '#6cb8e6', '#a98be0'].map((c, i) => <path key={c} d={`M${-2 + i * 8} 284V130A${102 - i * 8} ${102 - i * 8} 0 0 1 ${202 - i * 8} 130V284`} fill="none" stroke={c} strokeWidth="8" opacity=".8" />)}</>,
  'effet-dore': <g className="perso-lueur"><ellipse cx="100" cy="150" rx="100" ry="148" fill={OR} opacity=".16" /><ellipse cx="100" cy="150" rx="80" ry="126" fill={OR} opacity=".22" /><ellipse cx="100" cy="150" rx="60" ry="104" fill="#fff0b8" opacity=".3" />{[[10, 60], [188, 80], [6, 190], [192, 210], [40, 10], [160, 6]].map(([x, y]) => <path key={x} d={star(x, y, 9)} fill={OR} />)}</g>,
};
/** Emojis flottant autour du personnage. */
export const FLOAT_SPOTS = [[4, 60], [192, 44], [0, 150], [198, 130], [14, 232], [188, 224], [34, 2], [164, -4]] as const;

/* ---- Cheveux, barbe, yeux, bouche ---------------------------------- */

const CAP = 'M55 90C49 42 80 36 100 36S151 42 145 90C142 74 134 66 126 63 104 70 78 68 70 62 62 68 58 78 55 90Z';
const BANG = 'M55 92C50 46 76 36 100 36S150 46 145 92C140 72 124 60 100 60S60 72 55 92Z';
type Hair = { back?: (c: string) => ReactNode; front?: (c: string) => ReactNode };
const p = (d: string) => (c: string) => <path d={d} fill={c} />;
export const HAIRS: Record<Look['hair'], Hair> = {
  chauve: {},
  degarni: { front: (c) => <path d="M55 96C50 82 52 72 58 66 62 74 60 86 61 96ZM145 96C150 82 148 72 142 66 138 74 140 86 139 96Z" fill={c} /> },
  court: { front: p(CAP) },
  raie: { front: p('M55 92C48 44 84 30 110 37 140 38 151 60 145 92 143 76 136 68 130 64 106 70 88 64 80 52 76 66 62 74 55 92Z') },
  brosse: { front: p('M55 86L58 40Q100 22 142 40L145 86Q140 66 130 62H70Q60 66 55 86Z') },
  pics: { front: p('M55 88L45 58 60 58 54 34 76 42 80 14 97 34 108 10 119 34 140 18 138 44 156 42 145 88Q138 66 126 62H74Q62 66 55 88Z') },
  boucles: { front: (c) => <Dots at={[[58, 78], [60, 60], [72, 46], [88, 38], [105, 36], [122, 42], [136, 54], [143, 72], [80, 56], [98, 52], [116, 56]]} r={13} fill={c} /> },
  afro: { back: (c) => <circle cx="100" cy="68" r="64" fill={c} />, front: p(BANG) },
  carre: { back: p('M48 92C42 26 158 26 152 92L154 128Q144 140 132 134H68Q56 140 46 128Z'), front: p(BANG) },
  long: { back: p('M48 92C42 26 158 26 152 92L160 184Q148 196 130 186H70Q52 196 40 184Z'), front: p('M55 92C48 44 84 30 104 37 140 36 151 60 145 92 140 74 122 66 104 50 90 66 62 74 55 92Z') },
  queue: { back: (c) => <path d="M134 48C168 28 186 74 164 128 160 104 152 84 132 74Z" fill={c} />, front: p(CAP) },
  chignon: { back: (c) => <circle cx="100" cy="24" r="19" fill={c} />, front: p(CAP) },
  couettes: { back: (c) => <><path d="M60 66C24 48 18 98 34 134 46 118 56 104 62 88ZM140 66C176 48 182 98 166 134 154 118 144 104 138 88Z" fill={c} /><Dots at={[[56, 72], [144, 72]]} r={6} fill="#ff6b62" /></>, front: p('M55 90C49 42 80 36 100 36S151 42 145 90C140 72 118 66 100 46 82 66 60 72 55 90Z') },
  crete: { front: p('M84 62C76 34 82 2 96 -4 104 4 116 -2 118 12 124 28 122 48 116 62Q100 56 84 62Z') },
};

const MOUSTACHE = 'M100 103C88 98 76 102 72 110 84 115 94 113 100 108 106 113 116 115 128 110 124 102 112 98 100 103Z';
export const BEARDS: Record<Look['beard'], ((c: string) => ReactNode) | null> = {
  aucune: null,
  moustache: p(MOUSTACHE),
  bouc: (c) => <><path d={MOUSTACHE} fill={c} /><path d="M88 122Q100 118 112 122 110 142 100 144 90 142 88 122Z" fill={c} /></>,
  courte: (c) => <path fillRule="evenodd" d="M56 92C58 104 66 108 76 105 88 98 112 98 124 105 134 108 142 104 144 92 148 124 126 138 100 138S52 124 56 92ZM86 112Q100 106 114 112 110 122 100 122T86 112Z" fill={c} />,
  longue: (c) => <path fillRule="evenodd" d="M55 92C58 104 66 108 76 105 88 98 112 98 124 105 134 108 142 104 145 92 152 130 128 166 100 176 72 166 48 130 55 92ZM86 112Q100 106 114 112 110 122 100 122T86 112Z" fill={c} />,
};

const eye = (x: number) => <><ellipse cx={x} cy="90" rx="5.5" ry="7" fill="#22242c" /><circle cx={x + 2} cy="87" r="2.2" fill="#fff" /></>;
const arc = (x: number) => <path d={`M${x - 8} 92Q${x} 82 ${x + 8} 92`} stroke="#22242c" strokeWidth="4.5" fill="none" strokeLinecap="round" />;
export const EYES: Record<Look['eyes'], ReactNode> = {
  ronds: <>{eye(81)}{eye(119)}</>,
  rieurs: <>{arc(81)}{arc(119)}</>,
  cils: <>{eye(81)}{eye(119)}<path d="M74 86L67 81M76 82L71 75M126 86L133 81M124 82L129 75" stroke="#22242c" strokeWidth="3" strokeLinecap="round" /></>,
  clin: <>{eye(81)}{arc(119)}</>,
  fatigues: <>{eye(81)}{eye(119)}<path d="M72 87H90M110 87H128" stroke="#00000055" strokeWidth="5" /><path d="M75 101Q81 104 88 101M112 101Q119 104 125 101" stroke="#00000033" strokeWidth="3" fill="none" /></>,
};
export const MOUTHS: Record<Look['mouth'], ReactNode> = {
  sourire: <path d="M87 112Q100 124 113 112" stroke="#7c2b2b" strokeWidth="4.5" fill="none" strokeLinecap="round" />,
  rire: <><path d="M85 110H115Q113 128 100 128T85 110Z" fill="#7c2b2b" /><path d="M88 111H112V115H88Z" fill="#fff" /></>,
  langue: <><path d="M86 111Q100 122 114 111" stroke="#7c2b2b" strokeWidth="4.5" fill="none" strokeLinecap="round" /><path d="M100 117Q112 114 111 122 109 131 102 128Z" fill="#ff7d8f" /></>,
  coquin: <path d="M88 115Q102 121 114 108" stroke="#7c2b2b" strokeWidth="4.5" fill="none" strokeLinecap="round" />,
  boude: <path d="M89 118Q100 110 111 118" stroke="#7c2b2b" strokeWidth="4.5" fill="none" strokeLinecap="round" />,
};
