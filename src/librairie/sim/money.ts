/** Argent à la belge : centimes, arrondi légal à 5 cents, rendu de monnaie et nombres en toutes lettres. */
import type { Cents } from './types';

/** « 1 234,50 € » */
export function euros(cents: Cents, sign = false): string {
  const abs = Math.abs(Math.round(cents));
  const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+$)/g, '\u202f');
  const s = `${whole},${String(abs % 100).padStart(2, '0')}\u00a0€`;
  return cents < 0 ? `−${s}` : sign ? `+${s}` : s;
}
/** Sans les centimes quand ils sont nuls : « 90 € ». */
export const shortEuros = (cents: Cents, sign = false) => (Math.round(cents) % 100 ? euros(cents, sign) : euros(cents, sign).replace(',00', ''));

/** En Belgique, un paiement en liquide s'arrondit aux 5 cents les plus proches. */
export const roundCash = (cents: Cents): Cents => Math.round(cents / 5) * 5;

/** Pièces et billets du tiroir-caisse (pas de 1 ni 2 cents : l'arrondi les a tués). */
export const COINS: Cents[] = [5, 10, 20, 50, 100, 200];
export const BILLS: Cents[] = [500, 1000, 2000, 5000];

/** Somme tendue par un client : l'appoint, un peu de monnaie ou un billet. */
export function cashGiven(due: Cents, rnd: () => number): Cents {
  const r = rnd();
  if (r < 0.14) return due;
  const bills = [500, 1000, 2000, 5000].filter((b) => b >= due);
  if (!bills.length) return Math.ceil(due / 5000) * 5000;
  // Souvent le plus petit billet qui suffit, parfois un gros ; ou un euro rond.
  if (r < 0.3 && due > 200) return Math.ceil(due / 100) * 100 === due ? bills[0] : Math.ceil(due / 100) * 100;
  return bills[Math.min(bills.length - 1, r > 0.84 ? 1 : 0)];
}

const UNITS = [
  'zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf',
];
const TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'septante', 'quatre-vingts', 'nonante'];

/** 0 à 9999 en toutes lettres, avec septante et nonante. */
export function belgianNumber(n: number): string {
  if (n >= 1000) {
    const t = Math.floor(n / 1000);
    return `${t > 1 ? `${belgianNumber(t)} ` : ''}mille${n % 1000 ? ` ${belgianNumber(n % 1000)}` : ''}`;
  }
  if (n >= 100) {
    const h = Math.floor(n / 100);
    const rest = n % 100;
    return `${h > 1 ? `${UNITS[h]} ` : ''}cent${h > 1 && !rest ? 's' : ''}${rest ? ` ${belgianNumber(rest)}` : ''}`;
  }
  if (n < 20) return UNITS[n];
  const [t, u] = [Math.floor(n / 10), n % 10];
  if (!u) return TENS[t];
  if (u === 1 && t !== 8) return `${TENS[t]} et un`;
  return `${t === 8 ? 'quatre-vingt' : TENS[t]}-${UNITS[u]}`;
}

/** « septante-deux euros nonante » */
export function spokenPrice(cents: Cents): string {
  const e = Math.floor(cents / 100);
  const c = Math.round(cents % 100);
  if (!e) return `${belgianNumber(c)} cents`;
  return `${belgianNumber(e)} euro${e > 1 ? 's' : ''}${c ? ` ${belgianNumber(c)}` : ''}`;
}
