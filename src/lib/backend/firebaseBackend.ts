import { initializeApp } from 'firebase/app';
import { getDatabase, ref, onValue, get, set, update, remove } from 'firebase/database';
import type { Backend } from './types';

export function createFirebaseBackend(config: Record<string, string>): Backend {
  const app = initializeApp(config);
  const db = getDatabase(app);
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
  };
}
