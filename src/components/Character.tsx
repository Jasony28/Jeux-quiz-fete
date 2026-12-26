import { useEffect, useRef, useState } from 'react';
import { CharacterSvg } from './CharacterSvg';
import type { Engine, View } from './character3d/engine';
import { type CharacterProps, boxOf, cssSize } from './characterFrame';

/** Moteur 3D, téléchargé au premier personnage affiché. `null` : l'appareil ne sait pas faire de 3D. */
let engine: Promise<Engine | null> | null = null;
const getEngine = () => (engine ??= import('./character3d/engine').then(({ Engine: E }) => new E()).catch(() => null));

const pixels = (el: HTMLElement) => {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  return [Math.round(el.clientWidth * dpr), Math.round(el.clientHeight * dpr)] as const;
};

/** Personnage en 3D : animé (danse, podium, atelier) ou simple photo du modèle, bien plus légère. */
export function Character(props: CharacterProps) {
  const { player, height = 200, pose = 'repos', zoom, className = '', label, live = pose !== 'repos', turnable = false } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<ReturnType<Engine['add']> | null>(null);
  const yaw = useRef(0);
  const [flat, setFlat] = useState(false);
  // Une chaîne plutôt que l'objet : la salle entière est recréée à chaque message reçu.
  const key = JSON.stringify([player.avatar, player.color, player.photo ?? null, player.character ?? null]);
  const latest = useRef<Pick<View, 'player' | 'pose' | 'zoom'>>({ player, pose, zoom });
  latest.current = { player, pose, zoom };

  useEffect(() => {
    if (!live || flat) return;
    let alive = true;
    let seen: IntersectionObserver | undefined;
    let used: Engine | null = null;
    const lost = () => setFlat(true);
    void getEngine().then((e) => {
      const el = canvas.current;
      if (!alive || !el) return;
      if (!e || e.lost) return setFlat(true);
      used = e;
      e.onLost.add(lost);
      handle.current = e.add({ canvas: el, ...latest.current, yaw: yaw.current, visible: true });
      // Hors de l'écran (page défilée) : on ne le dessine pas.
      seen = new IntersectionObserver(([entry]) => handle.current?.update({ visible: entry.isIntersecting }));
      seen.observe(el);
    });
    return () => {
      alive = false;
      used?.onLost.delete(lost);
      seen?.disconnect();
      handle.current?.remove();
      handle.current = null;
    };
  }, [live, flat]);

  useEffect(() => { handle.current?.update(latest.current); }, [key, pose, zoom]);

  useEffect(() => {
    if (live || flat) return;
    let alive = true;
    let done = '';
    const el = canvas.current!;
    const shoot = async () => {
      const [w, h] = pixels(el);
      if (!w || !h || done === `${w}x${h}`) return;
      done = `${w}x${h}`;
      const e = await getEngine();
      const shot = alive && e ? await e.shoot(latest.current.player, zoom, w, h) : null;
      if (!alive || done !== `${w}x${h}`) return;
      if (!shot) return setFlat(true);
      el.width = w;
      el.height = h;
      el.getContext('2d')!.drawImage(shot, 0, 0);
    };
    // Suit la taille de l'écran TV, sans refaire une photo à chaque pixel.
    let timer = 0;
    const size = new ResizeObserver(() => { clearTimeout(timer); timer = window.setTimeout(shoot, done ? 250 : 0); });
    size.observe(el);
    return () => {
      alive = false;
      clearTimeout(timer);
      size.disconnect();
    };
  }, [live, flat, key, zoom]);

  if (flat) return <CharacterSvg {...props} />;
  const { box } = boxOf(zoom);
  const turn = turnable ? {
    onPointerDown: (e: React.PointerEvent) => e.currentTarget.setPointerCapture(e.pointerId),
    onPointerMove: (e: React.PointerEvent) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      yaw.current += e.movementX * 0.012;
      handle.current?.update({ yaw: yaw.current });
    },
  } : {};
  return (
    <canvas
      // Un même canvas ne peut pas passer de l'image à l'animation sans garder l'ancien dessin.
      key={live ? 'live' : 'photo'} ref={canvas} className={`block shrink-0 ${turnable ? 'cursor-grab touch-pan-y' : ''} ${className}`} style={cssSize(height, box)}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} {...turn}
    />
  );
}
