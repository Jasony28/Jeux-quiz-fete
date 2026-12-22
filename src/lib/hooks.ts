import { useEffect, useRef, useState } from 'react';
import type { RoomState } from '../types';
import { type FinalStep, finalProgress } from '../utils/finale';
import { backend } from './backend';
import { hydrateRoom, roomPath } from './room';

/** État temps réel d'une salle. `undefined` = chargement, `null` = inexistante. */
export function useRoom(code: string | null): RoomState | null | undefined {
  const [room, setRoom] = useState<RoomState | null | undefined>(undefined);
  useEffect(() => {
    if (!code) return;
    setRoom(undefined);
    return backend.subscribe(roomPath(code), (v) => setRoom(hydrateRoom(v)));
  }, [code]);
  return code ? room : null;
}

/** Décalage horloge serveur (Firebase .info/serverTimeOffset). */
let serverOffset = 0;
backend.subscribeServerOffset((o) => (serverOffset = o));
export const serverNow = () => Date.now() + serverOffset;

/** Re-rend le composant régulièrement et renvoie l'heure serveur. */
export function useServerNow(intervalMs = 200): number {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const id = setInterval(() => setNow(serverNow()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Étape du podium à suspense (null hors de l'écran final). `delay` : léger retard, pour laisser la TV annoncer d'abord. */
export function useFinalStep(room: RoomState | null | undefined, delay = 0): FinalStep | null {
  const [tick, setTick] = useState(0);
  const progress = room ? finalProgress(room, serverNow() - delay) : null;
  const step = progress?.step ?? null;
  const nextIn = progress?.nextIn ?? null;
  useEffect(() => {
    if (nextIn === null) return;
    const id = setTimeout(() => setTick((t) => t + 1), nextIn + 20);
    return () => clearTimeout(id);
    // Un seul minuteur par étape : `nextIn` change à chaque rendu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, room?.meta.finalAt, tick]);
  return step;
}

/** Garde l'écran allumé (Wake Lock API, protégé par try/catch). */
export function useWakeLock() {
  const lock = useRef<{ release: () => Promise<void> } | null>(null);
  useEffect(() => {
    const request = async () => {
      try {
        const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
        if (nav.wakeLock && document.visibilityState === 'visible') lock.current = await nav.wakeLock.request('screen');
      } catch {
        /* non supporté ou refusé : sans gravité */
      }
    };
    request();
    document.addEventListener('visibilitychange', request);
    return () => {
      document.removeEventListener('visibilitychange', request);
      lock.current?.release().catch(() => {});
    };
  }, []);
}

export function useLatest<T>(value: T) {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}
