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

/** 0 faute sous 4 caractères, 1 faute pour 4–7, 2 fautes dès 8. */
export function allowedTypos(length: number): number {
  if (length >= 8) return 2;
  if (length >= 4) return 1;
  return 0;
}

export const isNumericAnswer = (s: string) => /^\s*-?\d+([.,]\d+)?\s*$/.test(s);

export function fuzzyMatch(
  input: string,
  answer: string,
  acceptedAnswers: string[] = [],
  opts: { numeric?: boolean } = {},
): boolean {
  const guess = normalize(input);
  if (!guess) return false;
  const numeric = opts.numeric ?? isNumericAnswer(answer);
  const candidates = [answer, ...acceptedAnswers].map(normalize).filter(Boolean);

  if (numeric) {
    const g = guess.replace(/\s/g, '');
    return candidates.some((c) => c.replace(/\s/g, '') === g);
  }
  return candidates.some((c) => {
    if (c === guess) return true;
    if (c.replace(/\s/g, '') === guess.replace(/\s/g, '')) return true;
    return levenshtein(c, guess) <= allowedTypos(c.length);
  });
}
