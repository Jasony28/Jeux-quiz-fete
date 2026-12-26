/**
 * Extraits musicaux officiels de 30 s (API publique iTunes d'Apple).
 * Les extraits sont lus en streaming sur le PC hôte uniquement : aucun fichier
 * audio n'est stocké dans le projet.
 */
const CACHE_KEY = 'gsn_itunes_previews';

function load(): Record<string, string> {
  try {
    return JSON.parse(sessionStorage.getItem(CACHE_KEY) || '{}');
  } catch {
    return {};
  }
}

const cache: Record<string, string> = typeof sessionStorage !== 'undefined' ? load() : {};

export const getPreviewUrl = (itunesId: number | undefined | null) => (itunesId ? cache[itunesId] : undefined);

/** L'API iTunes ne renvoie qu'environ 200 morceaux par requête : au-delà, on découpe. */
const LOOKUP_BATCH = 150;

/** Récupère les URL d'extraits des morceaux demandés (par paquets de 150). */
export async function prefetchPreviews(ids: number[], timeoutMs = 6000): Promise<void> {
  const missing = [...new Set(ids)].filter((id) => !cache[id]);
  const batches: number[][] = [];
  for (let i = 0; i < missing.length; i += LOOKUP_BATCH) batches.push(missing.slice(i, i + LOOKUP_BATCH));
  await Promise.all(batches.map((batch) => fetchBatch(batch, timeoutMs)));
}

async function fetchBatch(ids: number[], timeoutMs: number): Promise<void> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`https://itunes.apple.com/lookup?id=${ids.join(',')}&country=FR&entity=song`, { signal: ctrl.signal });
    const data = (await res.json()) as { results?: { trackId: number; previewUrl?: string }[] };
    for (const r of data.results ?? []) if (r.previewUrl) cache[r.trackId] = r.previewUrl;
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    /* hors ligne ou service indisponible : les questions restent jouables en mode texte */
  } finally {
    clearTimeout(timer);
  }
}
