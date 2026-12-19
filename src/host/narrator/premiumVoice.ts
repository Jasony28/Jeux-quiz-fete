/**
 * Voix premium du narrateur : « Fred » (ElevenLabs), via la fonction Firebase
 * `narratorTts` (functions/index.js). La clé ElevenLabs reste sur le serveur :
 * le PC Hôte n'envoie que le texte et le code de la partie.
 *
 * Si la fonction n'est pas déployée, refuse (partie locale, plafond atteint…)
 * ou ne répond pas, le narrateur repasse sur la voix naturelle intégrée (Piper)
 * et réessaie Fred 30 s plus tard.
 */

export const PREMIUM_VOICE_URI = 'premium:fred';
export const PREMIUM_VOICE_NAME = 'Fred, animateur (voix premium ElevenLabs)';

export type PremiumStatus = 'idle' | 'ok' | 'error';

const CACHE_NAME = 'gsn-voix-premium-v1';
const VOICE = 'fred';
const RETRY_MS = 30_000;

/** URL de la fonction : VITE_TTS_URL, sinon déduite du projet Firebase. */
export function premiumUrl(): string | null {
  const env = import.meta.env;
  if (env.VITE_TTS_URL) return env.VITE_TTS_URL as string;
  const project = env.VITE_FIREBASE_PROJECT_ID as string | undefined;
  return project ? `https://europe-west1-${project}.cloudfunctions.net/narratorTts` : null;
}

class PremiumVoice {
  status: PremiumStatus = 'idle';
  private room: string | null = null;
  /** Après un échec, nouvel essai au bout de RETRY_MS (panne passagère, partie pas encore enregistrée…). */
  private retryAt = 0;
  private cache = new Map<string, Promise<Blob>>();
  private listeners = new Set<() => void>();

  onChange(cb: () => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
  private set(status: PremiumStatus) {
    if (status === 'error') this.retryAt = Date.now() + RETRY_MS;
    if (this.status === status) return;
    this.status = status;
    for (const l of this.listeners) l();
  }

  /** Code de la partie en cours (exigé par le serveur). */
  setRoom(code: string | null) {
    this.room = code && /^[A-Z]{4}$/.test(code) ? code : null;
  }

  /** Utilisable maintenant ? (URL connue, partie connue, pas d'échec dans la session). */
  available(): boolean {
    return typeof fetch === 'function' && !!premiumUrl() && !!this.room && (this.status !== 'error' || Date.now() >= this.retryAt);
  }

  synthesize(text: string, rate: number): Promise<Blob> {
    const speed = Math.min(1.2, Math.max(0.7, rate));
    const key = `${VOICE}|${speed.toFixed(2)}|${text}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const job = this.fetchAudio(text, speed, key);
    this.cache.set(key, job);
    job.catch(() => this.cache.delete(key));
    if (this.cache.size > 150) this.cache.delete(this.cache.keys().next().value!);
    return job;
  }

  private async fetchAudio(text: string, speed: number, key: string): Promise<Blob> {
    const url = premiumUrl();
    if (!url || !this.room) throw new Error('voix premium indisponible');
    // Phrases déjà générées : gardées sur le PC (aucun crédit dépensé deux fois).
    const cacheKey = `${url}?k=${encodeURIComponent(key)}`;
    let store: Cache | null = null;
    try {
      store = typeof caches !== 'undefined' ? await caches.open(CACHE_NAME) : null;
      const saved = await store?.match(cacheKey);
      if (saved) return await saved.blob();
    } catch {
      store = null;
    }
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, room: this.room, voice: VOICE, speed }),
      });
    } catch (e) {
      this.set('error');
      throw e;
    }
    if (!res.ok) {
      // 400 = phrase refusée (trop longue…) : on n'abandonne pas la voix pour autant.
      if (res.status !== 400) this.set('error');
      throw new Error(`voix premium : HTTP ${res.status}`);
    }
    const blob = await res.blob();
    this.set('ok');
    try {
      await store?.put(cacheKey, new Response(blob, { headers: { 'Content-Type': 'audio/mpeg' } }));
    } catch {
      /* stockage plein */
    }
    return blob;
  }
}

export const premiumVoice = new PremiumVoice();
