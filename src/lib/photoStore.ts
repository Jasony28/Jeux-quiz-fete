import { useEffect, useState, useSyncExternalStore } from 'react';
import { PHOTO_PREFIX } from '../utils/betisier';

/**
 * Photos de l'hôte pour le Grand Bêtisier.
 * Elles restent sur cet appareil (IndexedDB du navigateur) : rien n'est envoyé
 * en ligne, les téléphones ne reçoivent que l'énoncé.
 */

const DB_NAME = 'gsn-photos';
const STORE = 'photos';
/** Côté le plus long après redimensionnement (px). */
const MAX_SIDE = 1600;
export const MAX_PHOTOS = 60;

interface PhotoRecord {
  id: string;
  blob: Blob;
  addedAt: number;
}

let ids: string[] = [];
let loaded = false;
const urls = new Map<string, string>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB indisponible'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => {
      db.close();
      resolve(req ? req.result : undefined);
    };
    t.onerror = () => {
      db.close();
      reject(t.error);
    };
  });
}

/** Relit la liste des photos (ordre d'ajout). */
export async function loadPhotos(): Promise<string[]> {
  try {
    const all = ((await tx('readonly', (s) => s.getAll() as IDBRequest<PhotoRecord[]>)) ?? []) as PhotoRecord[];
    ids = all.sort((a, b) => a.addedAt - b.addedAt).map((r) => r.id);
  } catch {
    ids = [];
  }
  loaded = true;
  emit();
  return ids;
}

/** Liste synchrone (après loadPhotos). */
export const photoIds = () => ids;

/** Réduit la photo (JPEG, 1600 px max.) : plus légère à stocker et à afficher. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Conversion impossible'))), 'image/jpeg', 0.85),
  );
}

/** Ajoute des photos ; renvoie le nombre ajouté et le nombre refusé (format illisible, limite atteinte). */
export async function addPhotos(files: File[]): Promise<{ added: number; failed: number }> {
  let added = 0;
  let failed = 0;
  for (const file of files) {
    if (ids.length + added >= MAX_PHOTOS || !file.type.startsWith('image/')) {
      failed++;
      continue;
    }
    try {
      const blob = await shrink(file);
      const id = `${PHOTO_PREFIX}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      await tx('readwrite', (s) => s.put({ id, blob, addedAt: Date.now() + added } satisfies PhotoRecord));
      added++;
    } catch {
      failed++;
    }
  }
  await loadPhotos();
  return { added, failed };
}

export async function removePhoto(id: string) {
  await tx('readwrite', (s) => s.delete(id));
  const url = urls.get(id);
  if (url) URL.revokeObjectURL(url);
  urls.delete(id);
  await loadPhotos();
}

export async function clearPhotos() {
  await tx('readwrite', (s) => s.clear());
  for (const url of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
  await loadPhotos();
}

/** Adresse affichable d'une photo (null si elle n'est pas sur cet appareil). */
export async function photoUrl(id: string): Promise<string | null> {
  const cached = urls.get(id);
  if (cached) return cached;
  try {
    const rec = (await tx('readonly', (s) => s.get(id) as IDBRequest<PhotoRecord | undefined>)) as PhotoRecord | undefined;
    if (!rec) return null;
    const url = URL.createObjectURL(rec.blob);
    urls.set(id, url);
    return url;
  } catch {
    return null;
  }
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Liste des photos, à jour (chargée au premier appel). */
export function usePhotoIds(): string[] {
  const list = useSyncExternalStore(subscribe, () => ids);
  useEffect(() => {
    if (!loaded) void loadPhotos();
  }, []);
  return list;
}

/** Adresse d'une photo (« photo:… ») ou d'une image du jeu (chemin dans public/). */
export function useImageUrl(src: string | null | undefined): string | null | undefined {
  const isPhoto = !!src && src.startsWith(PHOTO_PREFIX);
  const [state, setState] = useState<{ src: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!src || !isPhoto) return;
    let alive = true;
    void photoUrl(src).then((url) => alive && setState({ src, url }));
    return () => {
      alive = false;
    };
  }, [src, isPhoto]);
  if (!src) return null;
  if (!isPhoto) return `${import.meta.env.BASE_URL}${src}`;
  // undefined = en cours de chargement.
  return state?.src === src ? state.url : undefined;
}
