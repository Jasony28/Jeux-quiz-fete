/**
 * Voix naturelle intégrée au jeu (synthèse neuronale Piper, voix « Siwis »).
 *
 * Tout tourne dans le navigateur du PC Hôte, sans compte ni clé :
 *  - phonémiseur espeak-ng compilé en WebAssembly (public/tts/piper_phonemize.*) ;
 *  - moteur onnxruntime-web (public/tts/ort-wasm-simd-threaded.{mjs,wasm}, copiés de node_modules) ;
 *  - modèle de voix ONNX (≈ 60-70 Mo) exécuté par onnxruntime-web : version récente
 *    depuis Hugging Face, sinon copie locale public/tts/fr-siwis-medium.onnx.
 * Le modèle est téléchargé une seule fois puis gardé dans le Cache Storage du navigateur.
 * En cas d'échec (vieux navigateur…), le narrateur retombe sur la voix du système.
 */

export const PIPER_VOICE_URI = 'piper:fr-siwis';
export const PIPER_VOICE_NAME = 'Voix naturelle du jeu (Siwis)';

export type PiperStatus = 'idle' | 'loading' | 'ready' | 'error';

type OrtModule = typeof import('onnxruntime-web/wasm');
type OrtSession = Awaited<ReturnType<OrtModule['InferenceSession']['create']>>;
type PhonemizeModule = { callMain: (args: string[]) => void };
type PhonemizeFactory = (opts: Record<string, unknown>) => Promise<PhonemizeModule>;

interface VoiceConfig {
  audio: { sample_rate: number };
  espeak: { voice: string };
  inference: { noise_scale: number; length_scale: number; noise_w: number };
  phoneme_id_map: Record<string, number[]>;
}

/**
 * Phonèmes → identifiants avec la table PROPRE au modèle (le phonémiseur WebAssembly
 * renvoie aussi des identifiants, mais pour une table plus récente).
 * Format Piper : début « ^ », chaque phonème suivi du remplissage « _ », fin « $ ».
 * Les phonèmes inconnus du modèle sont ignorés (comme dans Piper).
 */
export function phonemesToIds(phonemes: string[], map: Record<string, number[]>): number[] {
  const pad = map._ ?? [0];
  const ids = [...(map['^'] ?? [1]), ...pad];
  for (const ph of phonemes) {
    const id = map[ph];
    if (id) ids.push(...id, ...pad);
  }
  ids.push(...(map.$ ?? [2]));
  return ids;
}

const base = () => `${import.meta.env.BASE_URL}tts/`;
const MODEL_CACHE = 'gsn-voix-naturelle-v1';

/**
 * Sources de la voix, dans l'ordre : version récente publiée par le projet Piper
 * (prononce correctement les voyelles nasales « an, on, in »), puis copie
 * hébergée avec le jeu (ancienne version) si Hugging Face est inaccessible.
 */
function voiceSources() {
  const hf = 'https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/fr/fr_FR/siwis/medium/fr_FR-siwis-medium.onnx';
  return [
    { label: 'Siwis (Hugging Face)', model: hf, config: `${hf}.json` },
    { label: 'Siwis (copie locale)', model: `${base()}fr-siwis-medium.onnx`, config: `${base()}fr-siwis-medium.onnx.json` },
  ];
}

export function piperSupported(): boolean {
  return typeof window !== 'undefined' && typeof WebAssembly === 'object' && typeof fetch === 'function';
}

/** Charge un script classique une seule fois (le phonémiseur expose une fonction globale). */
function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Chargement impossible : ${src}`));
    document.head.appendChild(s);
  });
}

/** Encode des échantillons flottants en WAV 16 bits mono. */
export function encodeWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const str = (o: number, t: string) => [...t].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  str(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return view.buffer;
}

/** Découpe un texte en phrases (synthèse plus rapide et intonation plus juste). */
export function splitSentences(text: string): string[] {
  const parts = text.match(/[^.!?…]+[.!?…]*\s*/g) ?? [text];
  const out: string[] = [];
  for (const p of parts.map((x) => x.trim()).filter(Boolean)) {
    // Recolle les morceaux trop courts (« Bravo ! ») à la phrase suivante.
    if (out.length && out[out.length - 1].length < 12) out[out.length - 1] += ` ${p}`;
    else out.push(p);
  }
  return out;
}

class PiperVoice {
  status: PiperStatus = 'idle';
  progress = 0;
  private loading: Promise<void> | null = null;
  private ort: OrtModule | null = null;
  private session: OrtSession | null = null;
  private config: VoiceConfig | null = null;
  private factory: PhonemizeFactory | null = null;
  /** Une seule inférence à la fois (onnxruntime-web n'aime pas les appels concurrents). */
  private chain: Promise<unknown> = Promise.resolve();
  private cache = new Map<string, Promise<Blob>>();
  private listeners = new Set<() => void>();

  onChange(cb: () => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
  private set(status: PiperStatus, progress = this.progress) {
    this.status = status;
    this.progress = progress;
    for (const l of this.listeners) l();
  }

  /** Télécharge et prépare la voix (une seule fois). */
  load(): Promise<void> {
    if (!piperSupported()) {
      this.set('error');
      return Promise.reject(new Error('WebAssembly indisponible'));
    }
    if (this.loading) return this.loading;
    this.set('loading', 0);
    this.loading = (async () => {
      const [ort] = await Promise.all([import('onnxruntime-web/wasm'), loadScript(`${base()}piper_phonemize.js`)]);
      ort.env.wasm.numThreads = 1; // GitHub Pages n'active pas l'isolation cross-origin
      ort.env.wasm.wasmPaths = base(); // ort-wasm-simd-threaded.{mjs,wasm} servis depuis public/tts
      this.ort = ort;
      this.factory = (window as unknown as { createPiperPhonemize: PhonemizeFactory }).createPiperPhonemize;
      let lastError: unknown = null;
      for (const src of voiceSources()) {
        try {
          const config = (await fetch(src.config).then((r) => {
            if (!r.ok) throw new Error(`HTTP ${r.status} pour ${src.config}`);
            return r.json();
          })) as VoiceConfig;
          const model = await this.download(src.model);
          this.config = config;
          this.session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
          await this.infer('Bonjour.', 1); // vérifie le modèle (et prépare le moteur)
          this.set('ready', 1);
          return;
        } catch (e) {
          lastError = e;
          console.warn(`[narrateur] voix « ${src.label} » indisponible`, e);
          this.session = null;
        }
      }
      throw lastError;
    })().catch((e) => {
      console.warn('[narrateur] voix naturelle indisponible, voix du système utilisée', e);
      this.loading = null;
      this.set('error');
      throw e;
    });
    return this.loading;
  }

  /** Télécharge le modèle, gardé ensuite dans le stockage du navigateur (Cache Storage). */
  private async download(url: string): Promise<Uint8Array> {
    let store: Cache | null = null;
    try {
      store = typeof caches !== 'undefined' ? await caches.open(MODEL_CACHE) : null;
      const hit = await store?.match(url);
      if (hit) return new Uint8Array(await hit.arrayBuffer());
    } catch {
      store = null;
    }
    const bytes = await this.fetchWithProgress(url);
    try {
      await store?.put(url, new Response(bytes.slice().buffer, { headers: { 'Content-Type': 'application/octet-stream' } }));
    } catch {
      /* stockage plein : tant pis, on retéléchargera */
    }
    return bytes;
  }

  private async fetchWithProgress(url: string): Promise<Uint8Array> {
    const res = await fetch(url);
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} pour ${url}`);
    const total = Number(res.headers.get('Content-Length') ?? 0) || 69_795_191;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    let lastEmit = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.length;
      const p = Math.min(0.99, loaded / total);
      if (p - lastEmit > 0.02) {
        lastEmit = p;
        this.set('loading', p);
      }
    }
    const out = new Uint8Array(loaded);
    let o = 0;
    for (const c of chunks) {
      out.set(c, o);
      o += c.length;
    }
    return out;
  }

  /** Phonémiseur créé une seule fois puis réutilisé (les appels sont déjà sérialisés par `chain`). */
  private phonemizer: Promise<PhonemizeModule> | null = null;
  private onPhonemes: ((line: string) => void) | null = null;

  private async phonemize(text: string): Promise<number[]> {
    this.phonemizer ??= this.factory!({
      print: (line: string) => this.onPhonemes?.(line),
      printErr: () => {},
      locateFile: (f: string) => `${base()}${f}`,
    });
    const m = await this.phonemizer;
    const voice = this.config!.espeak.voice;
    let line = '';
    this.onPhonemes = (l) => {
      line ||= l;
    };
    try {
      m.callMain(['-l', voice, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']);
    } finally {
      this.onPhonemes = null;
    }
    if (!line) throw new Error('phonémisation vide');
    const phonemes = (JSON.parse(line) as { phonemes: string[] }).phonemes;
    return phonemesToIds(phonemes, this.config!.phoneme_id_map);
  }

  private async infer(text: string, rate: number): Promise<Float32Array> {
    const ort = this.ort!;
    const cfg = this.config!;
    const ids = await this.phonemize(text);
    const feeds = {
      input: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
      input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
      scales: new ort.Tensor('float32', Float32Array.from([
        cfg.inference.noise_scale,
        cfg.inference.length_scale / Math.max(0.5, rate),
        cfg.inference.noise_w,
      ]), [3]),
    };
    const out = await this.session!.run(feeds);
    return out.output.data as Float32Array;
  }

  /** Synthétise un texte en WAV (résultat mis en cache par texte + vitesse). */
  synthesize(text: string, rate: number): Promise<Blob> {
    const key = `${rate.toFixed(2)}|${text}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const job = (async () => {
      await this.load();
      const sr = this.config!.audio.sample_rate;
      const pause = new Float32Array(Math.round(sr * 0.18));
      const pieces: Float32Array[] = [];
      for (const sentence of splitSentences(text)) {
        const run = this.chain.then(() => this.infer(sentence, rate));
        this.chain = run.catch(() => {});
        if (pieces.length) pieces.push(pause);
        pieces.push(await run);
      }
      const all = new Float32Array(pieces.reduce((n, p) => n + p.length, 0));
      let o = 0;
      for (const p of pieces) {
        all.set(p, o);
        o += p.length;
      }
      return new Blob([encodeWav(all, sr)], { type: 'audio/wav' });
    })();
    this.cache.set(key, job);
    job.catch(() => this.cache.delete(key));
    if (this.cache.size > 80) this.cache.delete(this.cache.keys().next().value!);
    return job;
  }
}

export const piperVoice = new PiperVoice();
