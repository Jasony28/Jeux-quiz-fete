import type { GameMode, ShowState, ShowStep } from '../types';

/** « Grande Soirée » : plusieurs jeux enchaînés, scores cumulés, un seul champion. */
export const SHOW_MINUTES = [30, 60, 120] as const;
/** Ordre de passage : on alterne quiz et jeux de rire. */
export const SHOW_ORDER: GameMode[] = ['culture_g', 'musique', 'estimation', 'betisier', 'dessins', 'famille', 'rap', 'bluff', 'generations', 'selfies', 'photos'];
export const FINALE_QUESTIONS = 3;
/** Jeux à petits scores : leurs points sont doublés pour peser autant que les quiz. */
const BOOSTED: GameMode[] = ['famille', 'betisier', 'bluff', 'selfies', 'photos'];
export const showBoost = (mode: GameMode) => (BOOSTED.includes(mode) ? 2 : 1);

export interface ShowContext {
  /** Joueurs actifs. */
  players: number;
  /** Têtes utilisables pour « Qui se cache là ? ». */
  selfies: number;
  photosPerPlayer: number;
  /** Pause après chaque réponse (0 = manuel, compté comme 15 s). */
  autoAdvanceSeconds: number;
}

/** Peut-on jouer à ce jeu maintenant ? Sinon, pourquoi. */
export function showBlocker(mode: GameMode, ctx: ShowContext): string | null {
  if (mode === 'selfies' && ctx.selfies < 3) return '3 selfies minimum';
  if ((mode === 'bluff' || mode === 'photos') && ctx.players < 2) return '2 joueurs minimum';
  return null;
}

export function defaultGames(minutes: number, ctx: ShowContext): GameMode[] {
  const wanted: GameMode[] = ['culture_g', 'musique', 'betisier', 'bluff'];
  if (minutes >= 60) wanted.push('estimation', 'famille');
  if (minutes >= 120) wanted.push('dessins', 'generations', 'selfies');
  return SHOW_ORDER.filter((m) => wanted.includes(m) && !showBlocker(m, ctx));
}

/** Durée fixe d'un jeu et durée d'une question (secondes, estimations). */
function timing(mode: GameMode, ctx: ShowContext): { fixed: number; each: number; count?: number } {
  const n = Math.max(2, ctx.players);
  const after = (ctx.autoAdvanceSeconds || 15) + 3;
  switch (mode) {
    case 'betisier': return { fixed: 30, each: 60 + 7 * n + after };
    case 'bluff': return { fixed: 130, each: 22 + after, count: n };
    case 'selfies': return { fixed: 30, each: 20 + after, count: Math.ceil(ctx.selfies * 1.5) };
    case 'photos': return { fixed: 150, each: 22 + after, count: n * ctx.photosPerPlayer };
    case 'musique':
    case 'rap':
    case 'dessins': return { fixed: 30, each: 34 + after };
    default: return { fixed: 30, each: 27 + after };
  }
}

/** Programme : les jeux choisis, avec un nombre de questions calculé pour tenir dans la durée, puis la finale. */
export function buildShow(minutes: number, games: GameMode[], ctx: ShowContext): { steps: ShowStep[]; minutes: number } {
  const list = SHOW_ORDER.filter((m) => games.includes(m) && !showBlocker(m, ctx));
  const quiz = timing('culture_g', ctx);
  // Finale : 3 questions, les mises et le podium.
  const finale = quiz.fixed + FINALE_QUESTIONS * quiz.each + 65;
  const times = list.map((m) => timing(m, ctx));
  const locked = finale + times.reduce((s, t) => s + t.fixed + (t.count ?? 0) * t.each, 0);
  const free = times.filter((t) => t.count === undefined).length;
  const share = free ? Math.max(0, minutes * 60 - locked) / free : 0;
  let total = finale;
  const steps: ShowStep[] = list.map((mode, i) => {
    const t = times[i];
    let count = t.count ?? Math.min(20, Math.max(2, Math.round(share / t.each)));
    // Le Quiz Générations pose autant de questions à chacune des 4 générations.
    if (mode === 'generations') count = Math.min(20, Math.max(4, Math.round(count / 4) * 4));
    total += t.fixed + count * t.each;
    return { mode, count };
  });
  steps.push({ mode: 'culture_g', count: FINALE_QUESTIONS, finale: true });
  return { steps, minutes: Math.round(total / 60) };
}

export const currentStep = (show: ShowState | null | undefined) => show?.steps[show.index] ?? null;
/** Jeu suivant de la soirée (null : on est à la finale, ou hors « Grande Soirée »). */
export const nextStep = (show: ShowState | null | undefined) => show?.steps[show.index + 1] ?? null;
