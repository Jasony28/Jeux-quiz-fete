import { GENERATIONS } from '../config/gameConfig';
import { fitsTheme } from '../config/themes';
import { DATA } from '../data';
import type { EstimationQuestion, GameMode, MusicType, QuizQuestion, Settings } from '../types';
import { MUSIC_TYPE_ORDER, RAP_TYPE_ORDER, TOON_TYPE_ORDER, alternateMusicTypes } from './musicOrder';
import { type HistoryStorage, pickFresh } from './questionHistory';
import { shuffle } from './shuffle';
import { buildBetisierPlaylist, pickThemed } from './betisier';

/** Répartit `total` places en tourniquet entre des paquets de tailles `sizes`. */
export function spreadCount(total: number, sizes: number[]): number[] {
  const out = sizes.map(() => 0);
  let left = Math.min(total, sizes.reduce((a, b) => a + b, 0));
  while (left > 0) {
    for (let i = 0; i < sizes.length && left > 0; i++) {
      if (out[i] < sizes[i]) {
        out[i]++;
        left--;
      }
    }
  }
  return out;
}

/** Hors Noël, les questions de Noël restent dans la boîte. */
const inTheme = <T extends QuizQuestion | EstimationQuestion>(list: T[], settings: Settings) =>
  list.filter((q) => fitsTheme(`${q.category ?? ''} ${q.question}`, settings.theme));

/**
 * Construit la liste ordonnée des ids de questions d'une partie.
 * Tirage Fisher–Yates + mémoire des questions déjà jouées (voir questionHistory).
 */
export function buildPlaylist(mode: GameMode, settings: Settings, storage?: HistoryStorage): string[] {
  switch (mode) {
    case 'culture_g':
      return pickFresh(mode, inTheme(DATA.culture_g, settings), settings.questionCount, storage).map((q) => q.id);

    case 'musique':
    case 'rap':
    case 'dessins': {
      // Chaque sous-paquet (une épreuve : artiste, titre… ou générique, personnage…) est tiré séparément, puis on alterne.
      const types: MusicType[] = mode === 'musique' ? MUSIC_TYPE_ORDER : mode === 'rap' ? RAP_TYPE_ORDER : TOON_TYPE_ORDER;
      const buckets = types.map((t) => inTheme<QuizQuestion>(DATA[mode], settings).filter((q) => (q.musicType ?? types[0]) === t));
      const counts = settings.questionCount > 0
        ? spreadCount(settings.questionCount, buckets.map((b) => b.length))
        : buckets.map((b) => b.length);
      const picked = buckets.flatMap((b, i) => (counts[i] > 0 ? pickFresh(mode, b, counts[i], storage) : []));
      return alternateMusicTypes(picked, types).map((q) => q.id);
    }

    case 'generations': {
      // N questions par génération, puis mélange en alternant les générations.
      const packs = GENERATIONS.map((g) =>
        pickFresh(mode, inTheme(DATA.generations, settings).filter((q) => q.generation === g.id), settings.perGenerationCount, storage),
      );
      const out: QuizQuestion[] = [];
      const order = shuffle(packs.map((_, i) => i));
      while (packs.some((p) => p.length)) for (const i of order) if (packs[i].length) out.push(packs[i].shift()!);
      return out.map((q) => q.id);
    }

    case 'famille': {
      // Les 4 types de manches mélangés, filtrés par intensité, sans deux types identiques d'affilée si possible.
      const eligible = DATA.famille.filter((q) => settings.intensities.includes(q.intensity));
      const pool = pickThemed(mode, eligible, settings.questionCount, settings, storage);
      const out: typeof pool = [];
      while (pool.length) {
        const i = pool.findIndex((q) => q.type !== out[out.length - 1]?.type);
        out.push(pool.splice(i === -1 ? 0 : i, 1)[0]);
      }
      return out.map((q) => q.id);
    }

    case 'estimation':
      return pickFresh(mode, inTheme(DATA.estimation, settings), settings.questionCount, storage).map((q) => q.id);

    case 'photos':
    case 'selfies':
    case 'bluff':
      // Construites par le moteur : photos envoyées pendant la partie, selfies des joueurs, ou questions distribuées.
      return [];

    case 'betisier':
      // Les photos de l'hôte sont ajoutées par le moteur (elles sont sur l'appareil Hôte).
      return buildBetisierPlaylist(settings, [], storage);
  }
}

/**
 * Ordre aléatoire des propositions Carré / Duo. La graine doit changer à chaque
 * partie (code de salle + manche + heure) : la bonne réponse n'est donc jamais
 * figée en position 1, ni d'une partie à l'autre.
 */
export function buildOptions(q: QuizQuestion, seed: string) {
  return {
    carreOptions: shuffle([q.answer, ...q.wrongOptions.slice(0, 3)], `${seed}:carre:${q.id}`),
    duoOptions: shuffle([q.answer, q.duoWrongOption], `${seed}:duo:${q.id}`),
  };
}
