import { initializeApp } from 'firebase/app';
import {
  connectDatabaseEmulator, getDatabase, get, onDisconnect, onValue, ref, remove, set, update,
} from 'firebase/database';
import type { Backend } from './types';

export function createFirebaseBackend(config: Record<string, string>, emulator?: string): Backend {
  const app = initializeApp(config);
  const db = getDatabase(app);
  // Tests locaux : VITE_FIREBASE_EMULATOR=127.0.0.1:9000 (firebase emulators:start --only database).
  if (emulator) {
    const [host, port] = emulator.split(':');
    connectDatabaseEmulator(db, host === 'auto' ? location.hostname : host, Number(port) || 9000);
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
    setOnDisconnect: (path, value) => onDisconnect(ref(db, path)).set(value),
  };
}
