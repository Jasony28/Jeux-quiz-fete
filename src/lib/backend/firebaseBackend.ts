import { initializeApp } from 'firebase/app';
import { connectDatabaseEmulator, getDatabase, ref, onDisconnect, onValue, get, set, update, remove, push } from 'firebase/database';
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
    eraseOnDisconnect(paths) {
      const pending = paths.map((p) => onDisconnect(ref(db, p)));
      for (const d of pending) d.remove().catch(() => {});
      return () => {
        for (const d of pending) d.cancel().catch(() => {});
      };
    },
    push: async (path, value) => {
      await push(ref(db, path), value);
    },
    subscribeServerOffset(cb) {
      return onValue(ref(db, '.info/serverTimeOffset'), (snap) => cb(Number(snap.val()) || 0));
    },
  };
}
