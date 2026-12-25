/**
 * Compte joueur : connexion Google (facultative) ou invité.
 *
 * - Invité : le profil est gardé sur l'appareil (localStorage).
 * - Google : il est aussi enregistré dans `profiles/{uid}`, lisible par son seul propriétaire,
 *   pour être retrouvé sur un autre téléphone.
 *
 * firebase/auth est chargé à la demande : l'écran TV et la partie n'en dépendent jamais.
 */
import { useSyncExternalStore } from 'react';
import type { Auth, GoogleAuthProvider } from 'firebase/auth';
import { backend } from './backend';
import { type Profile, cleanProfile, firstName } from '../utils/profile';

export interface AccountState {
  /** `off` : connexion Google impossible (mode local ou service injoignable). */
  status: 'loading' | 'off' | 'guest' | 'google';
  email: string | null;
  uid: string | null;
  profile: Partial<Profile>;
}

type AuthModule = typeof import('firebase/auth');

const GUEST_KEY = 'gsn_profile';
const accountKey = (uid: string) => `gsn_profile_${uid}`;
const profilePath = (uid: string) => `profiles/${uid}`;

const readLocal = (key: string): Partial<Profile> => {
  try {
    return cleanProfile(JSON.parse(localStorage.getItem(key) || '{}'));
  } catch {
    return {};
  }
};
const writeLocal = (key: string, p: Partial<Profile>) => {
  try {
    localStorage.setItem(key, JSON.stringify(p));
  } catch {
    /* stockage plein ou bloqué : le profil sert quand même pour cette partie */
  }
};

let state: AccountState = { status: 'loading', email: null, uid: null, profile: {} };
const listeners = new Set<() => void>();
const setState = (next: AccountState) => {
  state = next;
  listeners.forEach((l) => l());
};

const guestState = (status: AccountState['status']): AccountState => ({ status, email: null, uid: null, profile: readLocal(GUEST_KEY) });

let auth: Auth | null = null;
let mod: AuthModule | null = null;
let provider: GoogleAuthProvider | null = null;
let started = false;

/** Au-delà, on n'attend plus Google : l'inscription en invité s'affiche. */
const AUTH_TIMEOUT_MS = 6000;

const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T> =>
  Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('délai dépassé')), ms))]);

async function start() {
  if (started) return;
  started = true;
  if (backend.kind !== 'firebase') return setState(guestState('off'));
  const giveUp = setTimeout(() => state.status === 'loading' && setState(guestState('off')), AUTH_TIMEOUT_MS);
  try {
    mod = await import('firebase/auth');
    const { getApp } = await import('firebase/app');
    auth = mod.getAuth(getApp());
    auth.languageCode = 'fr';
    const emulator = import.meta.env.VITE_FIREBASE_AUTH_EMULATOR;
    if (emulator) mod.connectAuthEmulator(auth, `http://${emulator}`, { disableWarnings: true });
    provider = new mod.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    mod.onAuthStateChanged(auth, async (user) => {
      clearTimeout(giveUp);
      if (!user) return setState(guestState('guest'));
      let profile = readLocal(accountKey(user.uid));
      try {
        const remote = await withTimeout(backend.get(profilePath(user.uid)), 4000);
        if (remote) profile = cleanProfile(remote);
      } catch {
        /* règles pas encore publiées ou hors ligne : profil de l'appareil */
      }
      if (auth?.currentUser?.uid !== user.uid) return; // déconnecté entre-temps
      // Première connexion : on reprend le profil invité de l'appareil, sinon le prénom Google.
      if (!profile.name) profile = { ...readLocal(GUEST_KEY), ...profile };
      if (!profile.name) profile.name = firstName(user.displayName);
      setState({ status: 'google', email: user.email, uid: user.uid, profile });
    });
  } catch {
    clearTimeout(giveUp);
    setState(guestState('off'));
  }
}

export function useAccount(): AccountState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      void start();
      return () => listeners.delete(l);
    },
    () => state,
  );
}

const ERRORS: Record<string, string> = {
  'auth/popup-blocked': 'Ton navigateur a bloqué la fenêtre Google. Autorise les pop-ups, ou joue en invité.',
  'auth/unauthorized-domain': 'La connexion Google n’est pas encore autorisée pour ce site. Joue en invité en attendant.',
  'auth/network-request-failed': 'Pas de connexion internet. Réessaie, ou joue en invité.',
  'auth/operation-not-supported-in-this-environment': 'Ouvre le jeu dans Safari ou Chrome pour te connecter, ou joue en invité.',
};

/** Ouvre la fenêtre Google. À appeler directement dans un clic (sinon Safari la bloque). Renvoie un message en cas d'échec. */
export async function signInWithGoogle(): Promise<string | null> {
  if (!mod || !auth || !provider) return 'Connexion Google indisponible pour le moment. Joue en invité.';
  try {
    await mod.signInWithPopup(auth, provider);
    return null;
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null;
    return ERRORS[code] ?? 'La connexion Google a échoué. Réessaie, ou joue en invité.';
  }
}

export const signOutGoogle = async () => {
  if (mod && auth) await mod.signOut(auth);
};

/**
 * Enregistre le profil (appareil + compte Google).
 * Renvoie false si le compte en ligne n'a pas pu être mis à jour.
 */
export async function saveProfile(next: Profile): Promise<boolean> {
  const profile = cleanProfile(next);
  const uid = state.uid;
  writeLocal(uid ? accountKey(uid) : GUEST_KEY, profile);
  setState({ ...state, profile });
  if (!uid) return true;
  try {
    await withTimeout(backend.set(profilePath(uid), profile), 5000);
    return true;
  } catch {
    return false;
  }
}

/**
 * Efface le profil du jeu. Le compte Google n'est volontairement PAS supprimé de Firebase :
 * le projet Firebase est partagé avec une autre application.
 */
export async function deleteProfile(): Promise<boolean> {
  const uid = state.uid;
  if (uid) {
    try {
      await withTimeout(backend.remove(profilePath(uid)), 5000);
    } catch {
      return false;
    }
    localStorage.removeItem(accountKey(uid));
  }
  localStorage.removeItem(GUEST_KEY);
  setState({ ...state, profile: {} });
  if (uid) await signOutGoogle();
  return true;
}
