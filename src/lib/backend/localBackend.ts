import type { Backend } from './types';

/**
 * Mode local (sans Firebase) : l'état est stocké dans localStorage et diffusé
 * aux autres onglets du même navigateur via BroadcastChannel.
 * Idéal pour développer / tester sur un seul PC (onglet /host + onglets /play).
 */
const STORAGE_KEY = 'gsn_local_db';
const CHANNEL = 'gsn_local_db';

type Tree = Record<string, unknown>;
type Listener = { path: string[]; cb: (v: unknown) => void; last: string };

const split = (path: string) => path.split('/').filter(Boolean);

function read(): Tree {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as Tree;
  } catch {
    return {};
  }
}

function getAt(tree: unknown, parts: string[]): unknown {
  let cur = tree;
  for (const p of parts) {
    if (cur === null || typeof cur !== 'object') return null;
    cur = (cur as Tree)[p];
  }
  return cur === undefined ? null : cur;
}

/** Nettoie comme Firebase : null supprime, objets vides disparaissent. */
function clean(value: unknown): unknown {
  if (value === null || value === undefined) return undefined;
  if (Array.isArray(value)) {
    const arr = value.map(clean);
    return arr.some((v) => v !== undefined) ? arr.map((v) => (v === undefined ? null : v)) : undefined;
  }
  if (typeof value === 'object') {
    const out: Tree = {};
    for (const [k, v] of Object.entries(value as Tree)) {
      const c = clean(v);
      if (c !== undefined) out[k] = c;
    }
    return Object.keys(out).length ? out : undefined;
  }
  return value;
}

function setAt(tree: Tree, parts: string[], value: unknown): Tree {
  if (parts.length === 0) return (clean(value) as Tree) ?? {};
  const [head, ...rest] = parts;
  const child = tree[head];
  const childTree = child && typeof child === 'object' && !Array.isArray(child) ? { ...(child as Tree) } : {};
  const next = rest.length === 0 ? clean(value) : clean(setAt(childTree, rest, value));
  const copy = { ...tree };
  if (next === undefined) delete copy[head];
  else copy[head] = next;
  return copy;
}

export function createLocalBackend(): Backend {
  const listeners = new Set<Listener>();
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL) : null;

  const notify = () => {
    const tree = read();
    for (const l of listeners) {
      const v = getAt(tree, l.path);
      const s = JSON.stringify(v);
      if (s !== l.last) {
        l.last = s;
        l.cb(v === undefined ? null : JSON.parse(s));
      }
    }
  };
  channel?.addEventListener('message', notify);
  if (typeof window !== 'undefined') window.addEventListener('storage', (e) => e.key === STORAGE_KEY && notify());

  const write = (mutate: (t: Tree) => Tree) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(mutate(read())));
    channel?.postMessage('changed');
    notify();
    return Promise.resolve();
  };

  return {
    kind: 'local',
    subscribe(path, cb) {
      const l: Listener = { path: split(path), cb, last: '' };
      listeners.add(l);
      const v = getAt(read(), l.path);
      l.last = JSON.stringify(v);
      queueMicrotask(() => cb(v));
      return () => listeners.delete(l);
    },
    get: async (path) => getAt(read(), split(path)),
    set: (path, value) => write((t) => setAt(t, split(path), value)),
    update: (path, patch) =>
      write((t) => {
        let cur = t;
        for (const [k, v] of Object.entries(patch)) cur = setAt(cur, [...split(path), ...split(k)], v);
        return cur;
      }),
    remove: (path) => write((t) => setAt(t, split(path), null)),
    subscribeServerOffset(cb) {
      queueMicrotask(() => cb(0));
      return () => {};
    },
    subscribeConnected(cb) {
      queueMicrotask(() => cb(true));
      return () => {};
    },
    trackPresence(path) {
      const parts = split(path);
      const goOffline = () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(setAt(read(), parts, { online: false, at: Date.now() })));
        channel?.postMessage('changed');
      };
      void write((t) => setAt(t, parts, { online: true }));
      if (typeof window !== 'undefined') window.addEventListener('pagehide', goOffline);
      return () => {
        if (typeof window !== 'undefined') window.removeEventListener('pagehide', goOffline);
        goOffline();
        notify();
      };
    },
  };
}
