import { GENERATIONS } from '../config/gameConfig';
import { DATA } from '../data';
import type { GameMode, QuizQuestion, Settings } from '../types';
import { MUSIC_TYPE_ORDER, alternateMusicTypes } from './musicOrder';
import { pickRandomQuestions } from './questionHistory';
import { shuffle } from './shuffle';

/**
 * Construit la liste ordonnée des ids de questions d'une partie.
 * Les questions déjà jouées (historique localStorage du PC Hôte) ne reviennent
 * qu'une fois le paquet épuisé.
 */
export function buildPlaylist(mode: GameMode, settings: Settings): string[] {
  switch (mode) {
    case 'culture_g':
      return pickRandomQuestions(mode, DATA.culture_g, settings.questionCount).map((q) => q.id);

    case 'musique': {
      // Chaque sous-paquet (artiste, titre, paroles, annee) est tiré et mélangé séparément,
      // puis on alterne artiste → titre → paroles → annee.
      const buckets = MUSIC_TYPE_ORDER.map((t) => DATA.musique.filter((q) => (q.musicType ?? 'artiste') === t));
      const total = settings.questionCount > 0 ? Math.min(settings.questionCount, DATA.musique.length) : DATA.musique.length;
      const quotas = buckets.map(() => 0);
      for (let given = 0; given < total; ) {
        let progressed = false;
        for (let i = 0; i < buckets.length && given < total; i++) {
          if (quotas[i] < buckets[i].length) {
            quotas[i]++;
            given++;
            progressed = true;
          }
        }
        if (!progressed) break;
      }
      const groups = new Set<string>();
      const picked: QuizQuestion[][] = buckets.map(() => []);
      // Ordre de tirage aléatoire : aucun type n'est favorisé pour les questions d'un même groupe.
      for (const i of shuffle(buckets.map((_, i) => i))) {
        if (quotas[i]) picked[i] = pickRandomQuestions(mode, buckets[i], quotas[i], groups);
      }
      return alternateMusicTypes(picked.flat()).map((q) => q.id);
    }

    case 'generations': {
      // N questions par génération, puis mélange en alternant les générations.
      const groups = new Set<string>();
      const packs = GENERATIONS.map((g) =>
        pickRandomQuestions(mode, DATA.generations.filter((q) => q.generation === g.id), settings.perGenerationCount, groups),
      );
      const out: QuizQuestion[] = [];
      const order = shuffle(packs.map((_, i) => i));
      while (packs.some((p) => p.length)) for (const i of order) if (packs[i].length) out.push(packs[i].shift()!);
      return out.map((q) => q.id);
    }

    case 'famille': {
      // Les 4 types de manches mélangés, filtrés par intensité, sans deux types identiques d'affilée si possible.
      const pool = pickRandomQuestions(
        mode,
        DATA.famille.filter((q) => settings.intensities.includes(q.intensity)),
        settings.questionCount,
      );
      const out: typeof pool = [];
      while (pool.length) {
        const i = pool.findIndex((q) => q.type !== out[out.length - 1]?.type);
        out.push(pool.splice(i === -1 ? 0 : i, 1)[0]);
      }
      return out.map((q) => q.id);
    }
  }
}

/**
 * Propositions Carré (4) et Duo (2) dans un ordre aléatoire, tiré à chaque question
 * (la bonne réponse change de position d'une partie à l'autre).
 * Une graine rend l'ordre reproductible (tests).
 */
export function buildOptions(q: QuizQuestion, seed?: string) {
  return {
    carreOptions: shuffle([q.answer, ...q.wrongOptions.slice(0, 3)], seed ? `${seed}:carre:${q.id}` : undefined),
    duoOptions: shuffle([q.answer, q.duoWrongOption], seed ? `${seed}:duo:${q.id}` : undefined),
  };
}
