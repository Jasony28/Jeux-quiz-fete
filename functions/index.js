/**
 * Voix premium du narrateur (ElevenLabs) — fonction Firebase.
 *
 * La clé ElevenLabs reste ici, côté serveur (secret ELEVENLABS_API_KEY dans
 * Secret Manager). Le PC Hôte envoie le texte à lire ; la fonction renvoie un MP3.
 *
 * Garde-fous contre les abus (la fonction est publique) :
 *  - seuls les sites du jeu peuvent l'appeler (CORS) ;
 *  - il faut le code d'une partie existante, créée il y a moins de 48 h ;
 *  - 400 caractères max par phrase ;
 *  - plafonds de caractères par partie et par jour (compteurs dans la base).
 */
import { initializeApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';
import { defineSecret } from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/v2/https';

initializeApp();

const ELEVENLABS_API_KEY = defineSecret('ELEVENLABS_API_KEY');

/** Voix autorisées (bibliothèque ElevenLabs, voix françaises). */
const VOICES = {
  fred: 'Q8X0Kxovj3a14eDLmt2l', // Fred - Radio Host
  nicolas: 'aQROLel5sQbj1vuIVi6B', // Nicolas - Narrator
  claire: '6vTyAgAT8PncODBcLjRf', // Claire - Warm, Pretty and Charming
  audrey: 'McVZB9hVxVSk3Equu8EH', // Audrey - Energetic Commercial
};
const DEFAULT_VOICE = 'fred';
const MODEL_ID = 'eleven_multilingual_v2';

const MAX_TEXT = 400;
const MAX_PER_ROOM_PER_DAY = 12000;
const MAX_PER_DAY = 20000;
const ROOM_MAX_AGE_MS = 48 * 3600 * 1000;

const ALLOWED_ORIGINS = [/^https:\/\/jasony28\.github\.io$/i, /^http:\/\/localhost(:\d+)?$/, /^http:\/\/127\.0\.0\.1(:\d+)?$/];

/** Petit cache mémoire (une instance garde les phrases déjà générées). */
const memo = new Map();
const MEMO_MAX = 200;

function today() {
  return new Date().toISOString().slice(0, 10);
}

/** Réserve `n` caractères dans les compteurs du jour ; false si un plafond est atteint. */
async function reserve(room, n) {
  const ref = getDatabase().ref(`ttsUsage/${today()}`);
  const res = await ref.transaction((day) => {
    const d = day ?? { total: 0, rooms: {} };
    d.rooms ??= {};
    const roomUsed = d.rooms[room] ?? 0;
    if (d.total + n > MAX_PER_DAY || roomUsed + n > MAX_PER_ROOM_PER_DAY) return; // annule
    d.total += n;
    d.rooms[room] = roomUsed + n;
    return d;
  });
  return res.committed;
}

/** Rend les caractères réservés si la synthèse a échoué. */
async function refund(room, n) {
  await getDatabase()
    .ref(`ttsUsage/${today()}`)
    .transaction((d) => {
      if (!d) return d;
      d.total = Math.max(0, (d.total ?? 0) - n);
      if (d.rooms?.[room]) d.rooms[room] = Math.max(0, d.rooms[room] - n);
      return d;
    })
    .catch(() => {});
}

export const narratorTts = onRequest(
  {
    region: 'europe-west1',
    secrets: [ELEVENLABS_API_KEY],
    cors: ALLOWED_ORIGINS,
    maxInstances: 3,
    concurrency: 20,
    memory: '256MiB',
    timeoutSeconds: 30,
  },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'POST uniquement' });
      return;
    }
    const origin = req.get('origin') ?? '';
    if (!ALLOWED_ORIGINS.some((re) => re.test(origin))) {
      res.status(403).json({ error: 'origine refusée' });
      return;
    }
    const body = typeof req.body === 'object' && req.body ? req.body : {};
    const text = String(body.text ?? '').replace(/\s+/g, ' ').trim();
    const room = String(body.room ?? '');
    const voiceKey = Object.hasOwn(VOICES, body.voice) ? body.voice : DEFAULT_VOICE;
    const speed = Math.min(1.2, Math.max(0.7, Number(body.speed) || 1));

    if (!text || text.length > MAX_TEXT) {
      res.status(400).json({ error: `texte vide ou trop long (${MAX_TEXT} max.)` });
      return;
    }
    if (!/^[A-Z]{4}$/.test(room)) {
      res.status(400).json({ error: 'code de partie invalide' });
      return;
    }

    const key = `${voiceKey}|${speed.toFixed(2)}|${text}`;
    const cached = memo.get(key);
    if (cached) {
      res.set('Content-Type', 'audio/mpeg').set('Cache-Control', 'public, max-age=31536000').send(cached);
      return;
    }

    const createdAt = (await getDatabase().ref(`rooms/${room}/meta/createdAt`).get()).val();
    if (typeof createdAt !== 'number' || Date.now() - createdAt > ROOM_MAX_AGE_MS) {
      res.status(403).json({ error: 'partie inconnue ou trop ancienne' });
      return;
    }
    if (!(await reserve(room, text.length))) {
      res.status(429).json({ error: 'plafond de caractères atteint pour aujourd’hui' });
      return;
    }

    let r;
    try {
      r = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${VOICES[voiceKey]}?output_format=mp3_44100_128`,
      {
        method: 'POST',
        headers: { 'xi-api-key': ELEVENLABS_API_KEY.value(), 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
        body: JSON.stringify({
          text,
          model_id: MODEL_ID,
          voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.25, use_speaker_boost: true, speed },
        }),
      },
      );
    } catch (e) {
      console.error('ElevenLabs injoignable', e);
      await refund(room, text.length);
      res.status(502).json({ error: 'ElevenLabs injoignable' });
      return;
    }
    if (!r.ok) {
      const detail = (await r.text()).slice(0, 300);
      console.error('ElevenLabs', r.status, detail);
      await refund(room, text.length);
      res.status(r.status === 401 ? 502 : r.status === 429 ? 429 : 502).json({ error: `ElevenLabs ${r.status}` });
      return;
    }
    const audio = Buffer.from(await r.arrayBuffer());
    memo.set(key, audio);
    if (memo.size > MEMO_MAX) memo.delete(memo.keys().next().value);
    res.set('Content-Type', 'audio/mpeg').set('Cache-Control', 'public, max-age=31536000').send(audio);
  },
);
