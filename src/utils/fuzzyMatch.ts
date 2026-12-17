const LEADING_ARTICLES = /^(?:(?:le|la|les|un|une)\s+|(?:l|d)'\s*)/;

/** Minuscules, sans accents, sans ponctuation, sans article initial. */
export function normalize(input: string): string {
  let s = input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘`´]/g, "'")
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .trim();
  s = s.replace(LEADING_ARTICLES, '');
  s = s
    .replace(/&/g, ' et ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Fautes tolérées selon la longueur de la réponse attendue (≈ 1 faute sur 4 lettres) :
 * ≤ 3 lettres : 0 · 4–5 : 1 · 6–8 : 2 · 9–12 : 3 · au-delà : 4.
 */
export function allowedTypos(length: number): number {
  if (length <= 3) return 0;
  if (length <= 5) return 1;
  if (length <= 8) return 2;
  if (length <= 12) return 3;
  return 4;
}

/**
 * Clé « phonétique » simplifiée (français + noms anglais courants) pour accepter
 * les réponses écrites comme elles se prononcent : Michel Jakson, Stromaé, Bohémian Rapsodie…
 */
export function phonetic(normalized: string): string {
  return normalized
    .split(' ')
    .map((w) => {
      let k = w
        .replace(/ph/g, 'f')
        .replace(/th/g, 't')
        .replace(/sh|sch/g, 'ch')
        .replace(/qu|ck|q/g, 'k')
        .replace(/c(?=[eiy])/g, 's')
        .replace(/c/g, 'k')
        .replace(/w/g, 'v')
        .replace(/y/g, 'i')
        .replace(/z/g, 's')
        .replace(/eau|au/g, 'o')
        .replace(/ou/g, 'u')
        .replace(/ae|ai|ei|ee|ea/g, 'e')
        .replace(/(?<!c)h/g, '')
        .replace(/(.)\1+/g, '$1');
      if (k.length > 3) k = k.replace(/(er|ez|et)$/, 'e').replace(/[stdx]$/, '').replace(/e$/, '');
      return k;
    })
    .join('');
}

export const isNumericAnswer = (s: string) => /^\s*-?\d+([.,]\d+)?\s*$/.test(s);

/** Distance entre une saisie et une réponse : la meilleure des comparaisons (texte, sans espaces, phonétique). */
function closeness(guess: string, candidate: string): { ok: boolean; dist: number } {
  const g2 = guess.replace(/\s/g, '');
  const c2 = candidate.replace(/\s/g, '');
  const d = Math.min(levenshtein(candidate, guess), levenshtein(c2, g2));
  const pg = phonetic(guess);
  const pc = phonetic(candidate);
  const dp = levenshtein(pc, pg);
  const ok = d <= allowedTypos(c2.length) || (pc.length >= 3 && dp <= allowedTypos(pc.length));
  return { ok, dist: Math.min(d, dp) };
}

export function fuzzyMatch(
  input: string,
  answer: string,
  acceptedAnswers: string[] = [],
  opts: { numeric?: boolean; wrongOptions?: string[] } = {},
): boolean {
  const guess = normalize(input);
  if (!guess) return false;
  const numeric = opts.numeric ?? isNumericAnswer(answer);
  const candidates = [answer, ...acceptedAnswers].map(normalize).filter(Boolean);

  if (numeric) {
    const g = guess.replace(/\s/g, '');
    return candidates.some((c) => c.replace(/\s/g, '') === g);
  }
  if (candidates.includes(guess)) return true;

  const results = candidates.map((c) => closeness(guess, c));
  if (!results.some((r) => r.ok)) return false;

  // Garde-fou : refusée si la saisie ressemble autant ou plus à une mauvaise proposition.
  const best = Math.min(...results.filter((r) => r.ok).map((r) => r.dist));
  const wrong = (opts.wrongOptions ?? []).map(normalize).filter((w) => w && !candidates.includes(w));
  return !wrong.some((w) => w === guess || closeness(guess, w).dist <= best);
}
