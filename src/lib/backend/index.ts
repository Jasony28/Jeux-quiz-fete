import type { Backend } from './types';
import { createFirebaseBackend } from './firebaseBackend';
import { createLocalBackend } from './localBackend';

export type { Backend };

const env = import.meta.env;
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: env.VITE_FIREBASE_DATABASE_URL,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
} as Record<string, string>;
const emulator = env.VITE_FIREBASE_EMULATOR as string | undefined;

const forceLocal =
  env.VITE_BACKEND === 'local' ||
  (typeof location !== 'undefined' && new URLSearchParams(location.search).get('backend') === 'local');

export const backend: Backend =
  !forceLocal && firebaseConfig.databaseURL ? createFirebaseBackend(firebaseConfig, emulator) : createLocalBackend();
