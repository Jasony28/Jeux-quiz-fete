import { initializeApp } from 'firebase/app';
import {
  connectDatabaseEmulator, getDatabase, ref, onValue, get, set, update, remove, onDisconnect, serverTimestamp,
} from 'firebase/database';
import type { Backend } from './types';

export function createFirebaseBackend(config: Record<string, string>, emulator?: string): Backend {
  const app = initializeApp(config);
  const db = getDatabase(app);
  // Développement / tests : VITE_FIREBASE_EMULATOR=127.0.0.1:9000
  if (emulator) {
    const [host, port] = emulator.split(':');
    connectDatabaseEmulator(db, host, Number(port));
  }
  return {
    kind: 'firebase',
    subscribe(path, cb) {
      return onValue(ref(db, path), (snap) => cb(snap.val()));
    },
    async get(path) {
      return (await get(ref(db, path))).val();
    },
    set: (path, value) => set(ref(db, path), value),
    update: (path, patch) => update(ref(db, path), patch),
    remove: (path) => remove(ref(db, path)),
    subscribeServerOffset(cb) {
      return onValue(ref(db, '.info/serverTimeOffset'), (snap) => cb(Number(snap.val()) || 0));
    },
    subscribeConnected(cb) {
      return onValue(ref(db, '.info/connected'), (snap) => cb(snap.val() === true));
    },
    trackPresence(path) {
      const target = ref(db, path);
      const offline = { online: false, at: serverTimestamp() };
      // À chaque (re)connexion : on programme le « hors ligne » côté serveur, puis on se déclare en ligne.
      const unsub = onValue(ref(db, '.info/connected'), (snap) => {
        if (snap.val() !== true) return;
        onDisconnect(target).set(offline).then(() => set(target, { online: true })).catch(() => {});
      });
      return () => {
        unsub();
        onDisconnect(target).cancel().catch(() => {});
        set(target, offline).catch(() => {});
      };
    },
  };
}
