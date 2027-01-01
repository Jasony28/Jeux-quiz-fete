/** Petites pièces communes à toute l'interface. */
import { type ButtonHTMLAttributes, type CSSProperties, type HTMLAttributes, type ReactNode, useEffect, useState } from 'react';
import { type FurnitureId, furnitureDef } from '../data/furniture';
import { product } from '../data/products';
import { facePhoto, furniturePhoto, productPhoto } from '../view/portraits';
import { keyName, virgule } from './hooks';

/** Bouton qui ne garde pas le clavier : Espace et Entrée restent au jeu. */
export function Btn({ tone = 'papier', className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'papier' | 'cobalt' | 'tomate' | 'jaune' | 'vert' | 'nu' }) {
  return <button type="button" onMouseDown={(e) => e.preventDefault()} {...rest} className={`lib-btn ${tone} ${className}`} />;
}
/** Champs à valider avec Entrée ou leur bouton. Pas de vrai <form> : une page intégrée dans une autre n'a pas toujours le droit d'en envoyer. */
export const Saisie = ({ onOk, ...rest }: HTMLAttributes<HTMLDivElement> & { onOk: () => void }) => (
  <div role="form" onKeyDown={(e) => { if (e.key !== 'Enter' || e.repeat || e.nativeEvent.isComposing || e.target instanceof HTMLButtonElement) return; e.preventDefault(); onOk(); }} {...rest} />
);
export const Touche = ({ code, children }: { code?: string; children?: ReactNode }) => <kbd className="lib-touche">{children ?? keyName(code!)}</kbd>;

const box = (size: number): CSSProperties => ({ width: `${size}em`, height: `${size}em` });
export const Photo = ({ p, day = 0, size = 3.4 }: { p: string; day?: number; size?: number }) => <img className="lib-photo" style={box(size)} src={productPhoto(p, day) || undefined} alt={product(p).name} draggable={false} />;
export const MeublePhoto = ({ t, size = 6 }: { t: FurnitureId; size?: number }) => <img className="lib-photo" style={box(size)} src={furniturePhoto(t) || undefined} alt={furnitureDef(t).name} draggable={false} />;
export function Visage({ look, size = 5 }: { look: number; size?: number }) {
  const [url, setUrl] = useState('');
  useEffect(() => { let on = true; void facePhoto(look).then((u) => { if (on) setUrl(u); }); return () => { on = false; }; }, [look]);
  return <span className="lib-visage" style={box(size)}>{url && <img src={url} alt="" draggable={false} />}</span>;
}

export const Etoiles = ({ value, label }: { value: number; label?: string }) => (
  <span className="lib-etoiles" role="img" aria-label={label ?? `${virgule(value)} étoiles sur 5`} style={{ '--v': `${Math.max(0, Math.min(5, value)) * 20}%` } as CSSProperties}>★★★★★</span>
);
export const Jauge = ({ value, tone = 'cobalt', label }: { value: number; tone?: 'cobalt' | 'vert' | 'tomate' | 'jaune'; label?: string }) => (
  <span className={`lib-jauge ${tone}`} role="progressbar" aria-valuenow={Math.round(value * 100)} aria-label={label}><i style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} /></span>
);

export function Pas({ value, onChange, min = 0, max = 20, step = 1, unit, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; unit?: string; label: string }) {
  const go = (n: number) => onChange(Math.max(min, Math.min(max, n)));
  return (
    <span className="lib-pas">
      <Btn aria-label={`Moins : ${label}`} disabled={value <= min} onClick={() => go(value - step)}>−</Btn>
      <output className={value ? 'plein' : ''}>{value}{unit && <small> {unit}</small>}</output>
      <Btn aria-label={`Plus : ${label}`} disabled={value >= max} onClick={() => go(value + step)}>+</Btn>
    </span>
  );
}
