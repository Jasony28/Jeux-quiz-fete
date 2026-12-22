import { type CropView, cropSide } from '../utils/crop';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { PHOTO_PREFIX } from '../utils/betisier';

/** Photos de « À qui la photo ? ». */
export const GUESS_PREFIX = 'guess:';

/**
 * Photos gardées sur l'appareil Hôte (IndexedDB du navigateur) :
 * - Grand Bêtisier : photos chargées par l'hôte, jamais mises en ligne ;
 * - « À qui la photo ? » : photos envoyées par les téléphones, effacées du serveur
 *   dès que l'hôte les a récupérées.
 */

export const MAX_PHOTOS = 60;

interface PhotoRecord {
  id: string;
  blob: Blob;
  addedAt: number;
  /** « À qui la photo ? » : joueur propriétaire (connu de l'hôte seulement). */
  owner?: string;
}

/** Réduit une image (JPEG) : plus légère à stocker, à envoyer et à afficher. */
export async function shrinkImage(file: Blob, maxSide = 1600, quality = 0.85): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Conversion impossible'))), 'image/jpeg', quality),
  );
}

/** Photo prête à recadrer (orientation corrigée, 1200 px au plus pour rester fluide). */
export async function loadSelfieSource(file: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * k));
  canvas.height = Math.max(1, Math.round(bitmap.height * k));
  const g = canvas.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

/** Selfie d'un joueur : carré recadré, léger (≈ 20 Ko) car envoyé à tous les écrans. */
export function selfieDataUrl(source: HTMLCanvasElement, view: CropView, side = 320): string {
  const crop = cropSide(source.width, source.height, view.zoom);
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const g = canvas.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(source, view.x - crop / 2, view.y - crop / 2, crop, crop, 0, 0, side, side);
  return canvas.toDataURL('image/jpeg', 0.8);
}

/** Magasin de photos dans IndexedDB (une base par usage). */
function createPhotoStore(dbName: string) {
  let ids: string[] = [];
  let records = new Map<string, Omit<PhotoRecord, 'blob'>>();
  let loaded = false;
  const urls = new Map<string, string>();
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());

  const openDb = (): Promise<IDBDatabase> =>
    new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB indisponible'));
      const req = indexedDB.open(dbName, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('photos', { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

  async function tx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const t = db.transaction('photos', mode);
      const req = fn(t.objectStore('photos'));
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

  const store = {
    /** Relit la liste (ordre d'ajout). */
    async load(): Promise<string[]> {
      try {
        const all = ((await tx('readonly', (st) => st.getAll() as IDBRequest<PhotoRecord[]>)) ?? []) as PhotoRecord[];
        all.sort((a, b) => a.addedAt - b.addedAt);
        ids = all.map((r) => r.id);
        records = new Map(all.map(({ blob: _b, ...r }) => [r.id, r]));
      } catch {
        ids = [];
        records = new Map();
      }
      loaded = true;
      emit();
      return ids;
    },
    /** Liste synchrone (après load). */
    ids: () => ids,
    /** Propriétaire d'une photo (« À qui la photo ? »). */
    owner: (id: string) => records.get(id)?.owner ?? null,
    get loaded() {
      return loaded;
    },
    /** Enregistre une image déjà réduite. */
    async put(id: string, blob: Blob, owner?: string) {
      await tx('readwrite', (st) => st.put({ id, blob, owner, addedAt: Date.now() } satisfies PhotoRecord));
      await store.load();
    },
    async remove(id: string) {
      await tx('readwrite', (st) => st.delete(id));
      const url = urls.get(id);
      if (url) URL.revokeObjectURL(url);
      urls.delete(id);
      await store.load();
    },
    async clear() {
      await tx('readwrite', (st) => st.clear());
      for (const url of urls.values()) URL.revokeObjectURL(url);
      urls.clear();
      await store.load();
    },
    /** Adresse affichable (null si la photo n'est pas sur cet appareil). */
    async url(id: string): Promise<string | null> {
      const cached = urls.get(id);
      if (cached) return cached;
      try {
        const rec = (await tx('readonly', (st) => st.get(id) as IDBRequest<PhotoRecord | undefined>)) as PhotoRecord | undefined;
        if (!rec) return null;
        const url = URL.createObjectURL(rec.blob);
        urls.set(id, url);
        return url;
      } catch {
        return null;
      }
    },
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
  return store;
}

/** Bêtisier : photos chargées par l'hôte. */
export const betisierPhotos = createPhotoStore('gsn-photos');
/** « À qui la photo ? » : photos envoyées par les téléphones (récupérées par l'hôte). */
export const guessPhotos = createPhotoStore('gsn-guess-photos');

export const loadPhotos = () => betisierPhotos.load();
export const photoIds = () => betisierPhotos.ids();
export const removePhoto = (id: string) => betisierPhotos.remove(id);
export const clearPhotos = () => betisierPhotos.clear();

/** Ajoute des photos (Bêtisier) ; renvoie le nombre ajouté et le nombre refusé. */
export async function addPhotos(files: File[]): Promise<{ added: number; failed: number }> {
  let added = 0;
  let failed = 0;
  for (const file of files) {
    if (betisierPhotos.ids().length >= MAX_PHOTOS || !file.type.startsWith('image/')) {
      failed++;
      continue;
    }
    try {
      const blob = await shrinkImage(file);
      await betisierPhotos.put(`${PHOTO_PREFIX}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, blob);
      added++;
    } catch {
      failed++;
    }
  }
  return { added, failed };
}

/** Liste des photos du Bêtisier, à jour (chargée au premier appel). */
export function usePhotoIds(): string[] {
  const list = useSyncExternalStore(betisierPhotos.subscribe, betisierPhotos.ids);
  useEffect(() => {
    if (!betisierPhotos.loaded) void betisierPhotos.load();
  }, []);
  return list;
}

/** Adresse d'une photo (« photo:… ») ou d'une image du jeu (chemin dans public/). */
export function useImageUrl(src: string | null | undefined): string | null | undefined {
  const isPhoto = !!src && (src.startsWith(PHOTO_PREFIX) || src.startsWith(GUESS_PREFIX));
  const [state, setState] = useState<{ src: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!src || !isPhoto) return;
    let alive = true;
    const store = src.startsWith(GUESS_PREFIX) ? guessPhotos : betisierPhotos;
    void store.url(src).then((url) => alive && setState({ src, url }));
    return () => {
      alive = false;
    };
  }, [src, isPhoto]);
  if (!src) return null;
  if (!isPhoto) return `${import.meta.env.BASE_URL}${src}`;
  // undefined = en cours de chargement.
  return state?.src === src ? state.url : undefined;
}
