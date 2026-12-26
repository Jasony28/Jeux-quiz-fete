import { useId } from 'react';
import { getItem } from '../config/shop';
import { type CharacterProps, boxOf, cssSize } from './characterFrame';
import { DEFAULT_LOOK, faceMode } from '../utils/look';
import {
  BACKS, BACK_STRAPS, BEARDS, BOTTOMS, EYES, FIXED_EFFECTS, FLOAT_SPOTS, GLASSES, HAIRS, HATS, LEG_PATH, MOUTHS, NECKS, SHOES, SHORT_PATH, SKIRT_PATH, TOPS,
} from './characterArt';
import { avatarEmoji } from './ui';

/** Version dessinée (2D), en secours si l'appareil ne sait pas faire de 3D. */
export function CharacterSvg({ player, height = 200, pose = 'repos', zoom, className = '', label }: CharacterProps) {
  const uid = useId();
  const look = { ...DEFAULT_LOOK, ...player.character?.look };
  const gear = player.character?.gear ?? {};
  const face = faceMode(player.character?.look, !!player.photo);
  const { skin, hairColor } = look;
  const hat = HATS[gear.tete ?? ''];
  const top = TOPS[gear.haut ?? ''] ?? {};
  const topEmoji = getItem(gear.haut)?.emoji;
  const bottom = BOTTOMS[gear.bas ?? ''] ?? BOTTOMS['bas-jean'];
  const shoes = SHOES[gear.pieds ?? ''] ?? SHOES.base;
  const held = getItem(gear.main)?.emoji;
  const pet = getItem(gear.animal)?.emoji;
  const effect = getItem(gear.effet)?.emoji;
  const glasses = GLASSES[gear.lunettes ?? ''] ?? (face === 'dessin' ? GLASSES[look.vue] : null);
  const hair = face === 'dessin' ? HAIRS[look.hair] : {};
  const base = top.base ?? player.color;
  const sleeve = top.sleeve ?? base;
  const { box, crop } = boxOf(zoom);
  const dance = gear.danse ?? 'danse-saut';
  const motion = pose === 'danse' ? `perso-${dance}` : pose === 'bravo' ? 'perso-bravo' : 'perso-repos';
  const armsUp = pose !== 'repos';

  return (
    <svg
      viewBox={box.join(' ')} className={`perso shrink-0 ${className}`} style={cssSize(height, box)}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
    >
      <defs>
        <clipPath id={`${uid}t`}><path d="M71 140Q100 130 129 140L135 206Q100 214 65 206Z" /></clipPath>
        <clipPath id={`${uid}l`}><path d={bottom.shape === 'skirt' ? SKIRT_PATH : bottom.shape === 'short' ? SHORT_PATH : LEG_PATH} /></clipPath>
        <clipPath id={`${uid}h`}><rect x="0" y="54" width="200" height="200" /></clipPath>
        <clipPath id={`${uid}p`}><circle cx="100" cy="88" r="46" /></clipPath>
      </defs>
      {FIXED_EFFECTS[gear.effet ?? '']}
      {!crop && <ellipse cx="100" cy="286" rx="56" ry="8" fill="#000" opacity=".28" />}
      <g className={crop ? undefined : motion}>
        {BACKS[gear.dos ?? '']}
        {hair.back && <g clipPath={hat && !hat.keepHair ? `url(#${uid}h)` : undefined}>{hair.back(hairColor)}</g>}

        {/* Jambes */}
        {bottom.shape && <path d={LEG_PATH} fill={skin} />}
        <g clipPath={`url(#${uid}l)`}><rect x="40" y="190" width="120" height="90" fill={bottom.fill} />{bottom.deco}</g>
        {shoes}
        <g transform="translate(200 0) scale(-1 1)">{shoes}</g>

        {/* Bras gauche (à l'écran), derrière le torse */}
        <g className={armsUp ? 'perso-bras' : undefined}>
          <path d={armsUp ? 'M76 148Q52 144 40 116' : 'M76 148Q58 164 55 188'} stroke={sleeve} strokeWidth="18" strokeLinecap="round" fill="none" />
          <circle cx={armsUp ? 37 : 54} cy={armsUp ? 106 : 197} r="10" fill={skin} />
        </g>
        <path d="M124 148Q142 162 150 172" stroke={sleeve} strokeWidth="18" strokeLinecap="round" fill="none" />

        {/* Torse */}
        <rect x="90" y="120" width="20" height="24" fill={skin} />
        <g clipPath={`url(#${uid}t)`}>
          <rect x="55" y="125" width="90" height="95" fill={base} />{top.deco}
          <path d="M129 130L137 210H121Q128 176 120 136Z" fill="#000" opacity=".1" />
        </g>
        {topEmoji && <text x="100" y="188" textAnchor="middle" fontSize="33">{topEmoji}</text>}
        {top.front}
        {BACK_STRAPS[gear.dos ?? '']}

        {/* Tête */}
        <g className={crop ? undefined : 'perso-tete'}>
          {face === 'dessin' && <>
            <circle cx="55" cy="93" r="9" fill={skin} /><circle cx="145" cy="93" r="9" fill={skin} />
            {look.shape === 'carre' ? <rect x="56" y="44" width="88" height="89" rx="30" fill={skin} />
              : <ellipse cx="100" cy={look.shape === 'ovale' ? 90 : 88} rx={look.shape === 'ovale' ? 42 : 46} ry={look.shape === 'ovale' ? 49 : 45} fill={skin} />}
            <circle cx="70" cy="106" r="7" fill="#ff5d5d" opacity=".22" /><circle cx="130" cy="106" r="7" fill="#ff5d5d" opacity=".22" />
            {BEARDS[look.beard]?.(hairColor)}
            <path d="M97 101Q100 105 104 101" stroke="#00000045" strokeWidth="3.5" fill="none" strokeLinecap="round" />
            {EYES[look.eyes]}{MOUTHS[look.mouth]}
            {hair.front && <g clipPath={hat && !hat.keepHair ? `url(#${uid}h)` : undefined}>{hair.front(hairColor)}</g>}
          </>}
          {face === 'photo' && <>
            <circle cx="100" cy="88" r="49" fill={player.color} />
            <image href={player.photo!} x="54" y="42" width="92" height="92" clipPath={`url(#${uid}p)`} preserveAspectRatio="xMidYMid slice" />
          </>}
          {face === 'avatar' && <text x="100" y="118" textAnchor="middle" fontSize="84">{avatarEmoji(player.avatar)}</text>}
          {glasses}
          {hat?.art}
        </g>
        {NECKS[gear.cou ?? '']}

        {/* Main droite et objet, devant tout */}
        {held && <text x="166" y="178" textAnchor="middle" fontSize="46">{held}</text>}
        <circle cx="153" cy="176" r="10" fill={skin} />
      </g>
      {pet && !crop && <text className="perso-animal" x="18" y="284" textAnchor="middle" fontSize="54">{pet}</text>}
      {effect && !crop && FLOAT_SPOTS.map(([x, y], i) => (
        <text key={i} className="perso-flotte" style={{ animationDelay: `${-i * 0.7}s` }} x={x} y={y + 8} textAnchor="middle" fontSize={i % 2 ? 20 : 26}>{effect}</text>
      ))}
    </svg>
  );
}
