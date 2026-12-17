import { GENERATIONS } from '../config/gameConfig';
import { DATA } from '../data';
import type { GameMode, QuizQuestion, Settings } from '../types';
import { alternateMusicTypes } from './musicOrder';
import { shuffle } from './shuffle';

const take = <T,>(list: T[], count: number) => (count > 0 ? list.slice(0, count) : list);

/** Construit la liste ordonnée des ids de questions d'une partie. */
export function buildPlaylist(mode: GameMode, settings: Settings): string[] {
  switch (mode) {
    case 'culture_g':
      return take(shuffle(DATA.culture_g), settings.questionCount).map((q) => q.id);
    case 'musique':
      return take(alternateMusicTypes(shuffle(DATA.musique)), settings.questionCount).map((q) => q.id);
    case 'generations': {
      // N questions par génération, puis mélange en alternant les générations.
      const packs = GENERATIONS.map((g) =>
        take(shuffle(DATA.generations.filter((q) => q.generation === g.id)), settings.perGenerationCount),
      );
      const out: QuizQuestion[] = [];
      const order = shuffle(packs.map((_, i) => i));
      while (packs.some((p) => p.length)) for (const i of order) if (packs[i].length) out.push(packs[i].shift()!);
      return out.map((q) => q.id);
    }
    case 'famille': {
      // Les 4 types de manches mélangés, filtrés par intensité, sans deux types identiques d'affilée si possible.
      const pool = take(shuffle(DATA.famille.filter((q) => settings.intensities.includes(q.intensity))), settings.questionCount);
      const out: typeof pool = [];
      while (pool.length) {
        const i = pool.findIndex((q) => q.type !== out[out.length - 1]?.type);
        out.push(pool.splice(i === -1 ? 0 : i, 1)[0]);
      }
      return out.map((q) => q.id);
    }
  }
}

/** Ordre aléatoire mais déterministe des propositions Carré / Duo. */
export function buildOptions(q: QuizQuestion, seed: string) {
  return {
    carreOptions: shuffle([q.answer, ...q.wrongOptions.slice(0, 3)], `${seed}:carre:${q.id}`),
    duoOptions: shuffle([q.answer, q.duoWrongOption], `${seed}:duo:${q.id}`),
  };
}
