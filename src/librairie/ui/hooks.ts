/** Petits outils React et mises en forme, partagés par toute l'interface. */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Session } from '../net/session';
import type { GameEvent } from '../sim/types';
import type { Play } from './play';

/** Redessine quand la partie change, sans dépasser quelques fois par seconde. */
export function useTick(session: Session, every = 160) {
  const [, redraw] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = session.subscribe(() => { timer ??= setTimeout(() => { timer = null; redraw((n) => n + 1); }, every); });
    return () => { off(); if (timer) clearTimeout(timer); };
  }, [session, every]);
}
export const useUi = (play: Play) => useSyncExternalStore(play.subscribe, play.getUi);

/** Compte les changements d'une valeur, pour relancer une animation. */
export function useFlash<T>(value: T): number {
  const last = useRef(value);
  const [n, bump] = useState(0);
  useEffect(() => { if (last.current !== value) { last.current = value; bump((k) => k + 1); } }, [value]);
  return n;
}

export interface Note extends GameEvent { key: number; /** Qui parle, même s'il est parti entre-temps. */ who?: { name: string; color: string } }
/** Messages récents de la partie, effacés tout seuls. */
export function useNews(session: Session, keep: (e: GameEvent) => number | null, max: number): Note[] {
  const [list, setList] = useState<Note[]>([]);
  const filter = useRef(keep);
  useEffect(() => { filter.current = keep; });
  useEffect(() => {
    let key = 0;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const off = session.onEvent((e) => {
      const ms = filter.current(e);
      if (!ms) return;
      const p = session.state.players[e.by ?? ''];
      const note: Note = { ...e, key: key++, ...(p ? { who: { name: p.name, color: p.color } } : {}) };
      setList((l) => [...l.filter((x) => x.t !== note.t || x.k === 'chat'), note].slice(-max));
      const timer = setTimeout(() => { timers.delete(timer); setList((l) => l.filter((x) => x.key !== note.key)); }, ms);
      timers.add(timer);
    });
    return () => { off(); timers.forEach(clearTimeout); };
  }, [session, max]);
  return list;
}

/** Lettre d'une touche selon le clavier : Z en Belgique, W ailleurs. */
const AZERTY: Record<string, string> = { KeyW: 'Z', KeyA: 'Q', KeyS: 'S', KeyD: 'D', Escape: 'Échap', Space: 'Espace', ShiftLeft: 'Maj', Enter: 'Entrée' };
let layout: Map<string, string> | null = null;
void (navigator as unknown as { keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> } }).keyboard?.getLayoutMap?.().then((m) => { layout = m; }).catch(() => {});
export const keyName = (code: string) => (code.startsWith('Key') && layout?.get(code)?.toUpperCase()) || AZERTY[code] || code.replace('Key', '');

export const heure = (minute: number) => `${Math.floor(minute / 60)} h ${String(Math.floor(minute % 60)).padStart(2, '0')}`;
export const pluriel = (n: number, mot: string, many = `${mot}s`) => `${n} ${n > 1 ? many : mot}`;
/** Nombre à la française : « 4,5 ». */
export const virgule = (n: number, digits = 1) => n.toFixed(digits).replace('.', ',');
