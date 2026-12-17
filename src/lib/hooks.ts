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

export function useLatest<T>(value: T) {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}

/** Connexion temps réel au serveur (Firebase `.info/connected`), combinée à navigator.onLine. */
export function useConnected(): boolean {
  const [connected, setConnected] = useState(true);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    // Laisse 1,5 s à la première connexion avant d'afficher « Reconnexion… ».
    let first = true;
    const t = setTimeout(() => (first = false), 1500);
    const unsub = backend.subscribeConnected((c) => { if (c || !first) setConnected(c); });
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => { clearTimeout(t); unsub(); window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);
  return connected && online;
}

/**
 * Présence d'un joueur : `online: true` tant que le téléphone est connecté ;
 * le serveur écrit `online: false` tout seul si la connexion tombe (onDisconnect).
 */
export function usePresence(roomPathStr: string, playerId: string | null, enabled = true) {
  useEffect(() => {
    if (!playerId || !enabled) return;
    const path = `${roomPathStr}/players/${playerId}/online`;
    return backend.subscribeConnected((c) => {
      if (!c) return;
      backend.setOnDisconnect(path, false).then(() => backend.set(path, true)).catch(() => {});
    });
  }, [roomPathStr, playerId, enabled]);
}
