import type { BluffQuestion, BluffTask, RoomState } from '../types';
import { normalize, phonetic } from './fuzzyMatch';
import { shuffle } from './shuffle';

/** Il faut au moins un auteur et un joueur à piéger. */
export const MIN_BLUFF_PLAYERS = 2;

/** Identifiant d'une manche : « bluff:<auteur>:<n° de sa question> ». */
export const bluffId = (playerId: string, n: number) => `bluff:${playerId}:${n}`;
export function parseBluffId(id: string): { playerId: string; n: number } | null {
  const [prefix, playerId, n] = id.split(':');
  return prefix === 'bluff' && playerId ? { playerId, n: Number(n) || 0 } : null;
}

/** Même présentation pour la vérité et les mensonges : ni la majuscule ni le point ne doivent trahir. */
export function tidyLie(text: string): string {
  const s = text.replace(/\s+/g, ' ').trim().replace(/^[«"“\s]+|[»"”\s]+$/g, '').replace(/[\s.…]+$/, '');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Deux réponses que les joueurs prendraient pour la même (accents, article, orthographe). */
export function sameAnswer(a: string, b: string): boolean {
  const x = normalize(a);
  const y = normalize(b);
  if (!x || !y) return tidyLie(a) === tidyLie(b);
  if (x === y || x.replace(/\s/g, '') === y.replace(/\s/g, '')) return true;
  const px = phonetic(x);
  return px.length >= 4 && !/\d/.test(x + y) && px === phonetic(y);
}

/** Ce qui ne va pas avec ces deux mensonges (null = tout va bien). */
export function lieError(truth: string, lies: string[]): string | null {
  const list = lies.map(tidyLie);
  if (list.some((l) => !l)) return 'Il faut deux mensonges !';
  if (list.some((l) => sameAnswer(l, truth))) return 'Ça, c’est la vraie réponse ! Invente autre chose.';
  if (sameAnswer(list[0], list[1])) return 'Tes deux mensonges se ressemblent trop.';
  return null;
}

/** Une question différente par joueur, `per` fois. `questions` doit en contenir assez. */
export function dealBluff(playerIds: string[], questions: BluffQuestion[], per: number): Record<string, BluffTask[]> {
  const out: Record<string, BluffTask[]> = {};
  playerIds.forEach((pid, i) => {
    out[pid] = questions.slice(i * per, (i + 1) * per)
      .map((q) => ({ id: q.id, prompt: q.prompt, category: q.category, truth: tidyLie(q.truth) }));
  });
  return out;
}

/** Chaque tour passe tous les auteurs dans un ordre différent, jamais deux fois de suite le même. */
export function buildBluffPlaylist(tasks: Record<string, BluffTask[]>): string[] {
  const out: string[] = [];
  let last: string | null = null;
  const rounds = Math.max(0, ...Object.values(tasks).map((t) => t.length));
  for (let n = 0; n < rounds; n++) {
    const authors = shuffle(Object.keys(tasks).filter((id) => tasks[id][n]));
    if (authors.length > 1 && authors[0] === last) authors.push(authors.shift()!);
    out.push(...authors.map((id) => bluffId(id, n)));
    last = authors.at(-1) ?? last;
  }
  return out;
}

/** Mensonges écrits par un joueur pour sa question n° `n`. */
export function writtenLies(room: RoomState, playerId: string, n: number): string[] {
  const l = room.bluffLies?.[playerId]?.[`n${n}`];
  return l ? [l.a, l.b].map((x) => tidyLie(x ?? '')).filter(Boolean) : [];
}
export const liesDone = (room: RoomState, playerId: string) =>
  (room.bluffTasks?.[playerId] ?? []).filter((_, n) => writtenLies(room, playerId, n).length === 2).length;
/** Le joueur a écrit tous ses mensonges. */
export const bluffReady = (room: RoomState, playerId: string) => liesDone(room, playerId) >= (room.bluffTasks?.[playerId]?.length ?? 0);

/**
 * Les 3 propositions d'une question, mélangées. Un mensonge manquant (ou égal à la vérité)
 * est remplacé par une fausse réponse toute prête, qui ne rapporte rien à l'auteur.
 */
export function bluffOptions(task: BluffTask, lies: string[], decoys: string[], seed: string) {
  const texts = [task.truth];
  const add = (list: string[]) => {
    const kept: string[] = [];
    for (const l of list.map(tidyLie)) {
      if (texts.length >= 3 || !l || texts.some((t) => sameAnswer(t, l))) continue;
      texts.push(l);
      kept.push(l);
    }
    return kept;
  };
  const own = add(lies);
  add(decoys);
  const options = shuffle(texts, seed).map((text, i) => ({ id: `o${i + 1}`, text }));
  const idOf = (text: string) => options.find((o) => o.text === text)!.id;
  return { options, truthId: idOf(task.truth), lieIds: own.map(idOf) };
}

/** L'auteur ne répond pas à sa propre question. */
export const bluffAuthor = (room: RoomState | null | undefined) =>
  room?.currentQuestion?.kind === 'bluff' ? room.currentQuestion.authorId ?? null : null;
