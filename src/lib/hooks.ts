import { useEffect, useRef, useState } from 'react';
import type { RoomState } from '../types';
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

/** Connexion au serveur, avec un délai de grâce pour ne pas afficher d'alerte au chargement. */
export function useConnected(graceMs = 2500): boolean {
  const [connected, setConnected] = useState(true);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = backend.subscribeConnected((c) => {
      clearTimeout(timer);
      if (c) setConnected(true);
      else timer = setTimeout(() => setConnected(false), graceMs);
    });
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, [graceMs]);
  return connected;
}

export function useLatest<T>(value: T) {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}
