/** Calendrier belge : dates, météo, fêtes et titres des journaux. */
import { type Rnd, pickOne, seeded, weighted } from '../sim/rng';
import type { LicenceId, Tag } from './products';
import type { CityId } from './cities';

/* ---- Dates -------------------------------------------------------------- */

export interface GameDate { y: number; m: number; d: number; /** 0 = dimanche */ wd: number; iso: string; /** « MM-DD » */ md: string }

const DAY_MS = 86400000;
const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const fromMs = (ms: number): GameDate => {
  const t = new Date(ms);
  const iso = t.toISOString().slice(0, 10);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), wd: t.getUTCDay(), iso, md: iso.slice(5) };
};
const toMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
/** Jour de jeu n° `day` (1 = ouverture du magasin). */
export const dateOf = (start: string, day: number): GameDate => fromMs(toMs(start) + (day - 1) * DAY_MS);
export const dateLabel = (d: GameDate) => `${WEEKDAYS[d.wd]} ${d.d === 1 ? '1er' : d.d} ${MONTHS[d.m - 1]}`;
export const daysBetween = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / DAY_MS);
/** Une nouvelle partie commence le lundi qui suit la vraie date. */
export function nextMonday(iso: string): string {
  let ms = toMs(iso);
  while (new Date(ms).getUTCDay() !== 1) ms += DAY_MS;
  return new Date(ms).toISOString().slice(0, 10);
}
/** Âge à une date donnée. */
export function ageOn(birth: string, today: string): number {
  const years = Number(today.slice(0, 4)) - Number(birth.slice(0, 4));
  return today.slice(5) >= birth.slice(5) ? years : years - 1;
}

const isoOf = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
const shift = (iso: string, days: number) => new Date(toMs(iso) + days * DAY_MS).toISOString().slice(0, 10);
/** n-ième jour de la semaine du mois (n négatif : depuis la fin). */
function nthWeekday(y: number, m: number, wd: number, n: number): string {
  if (n > 0) {
    const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    return isoOf(y, m, 1 + ((wd - first + 7) % 7) + (n - 1) * 7);
  }
  const last = new Date(Date.UTC(y, m, 0));
  return isoOf(y, m, last.getUTCDate() - ((last.getUTCDay() - wd + 7) % 7));
}
export function easter(y: number): string {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 19 * l) / 433);
  const month = Math.floor((h + l - 7 * m + 90) / 25);
  return isoOf(y, month, (h + l - 7 * m + 33 * month + 19) % 32);
}

/* ---- Météo -------------------------------------------------------------- */

export type WeatherId = 'soleil' | 'nuages' | 'pluie' | 'drache' | 'neige' | 'canicule' | 'brouillard';
export interface Weather { id: WeatherId; name: string; icon: string; traffic: number; boost: Partial<Record<Tag, number>> }

export const WEATHER: Record<WeatherId, Weather> = {
  soleil: { id: 'soleil', name: 'Grand soleil', icon: '☀️', traffic: 1.1, boost: { chaud: 1.5, pluie: 0.3 } },
  nuages: { id: 'nuages', name: 'Gris, comme d’habitude', icon: '☁️', traffic: 1, boost: {} },
  pluie: { id: 'pluie', name: 'Pluie', icon: '🌧️', traffic: 0.92, boost: { pluie: 4, chaud: 0.7 } },
  drache: { id: 'drache', name: 'Drache nationale', icon: '⛈️', traffic: 0.78, boost: { pluie: 9, chaud: 0.5, tele: 1.5 } },
  neige: { id: 'neige', name: 'Neige', icon: '❄️', traffic: 0.82, boost: { froid: 2.6, chaud: 0.4, pluie: 1.4 } },
  canicule: { id: 'canicule', name: 'Canicule', icon: '🥵', traffic: 0.95, boost: { chaud: 3.4, froid: 0.4, pluie: 0.1 } },
  brouillard: { id: 'brouillard', name: 'Brouillard', icon: '🌫️', traffic: 0.94, boost: { froid: 1.4 } },
};

/** Chances par mois, dans l'ordre soleil, nuages, pluie, drache, neige, canicule, brouillard. */
const CLIMATE: number[][] = [
  [2, 5, 4, 2, 3, 0, 2], [2, 5, 4, 2, 2, 0, 2], [3, 5, 4, 2, 0.5, 0, 1], [4, 5, 3, 2, 0, 0, 0.5], [5, 5, 3, 2, 0, 0.3, 0], [6, 4, 2, 2, 0, 1, 0],
  [6, 4, 2, 2.5, 0, 2, 0], [6, 4, 2, 2, 0, 2, 0], [4, 5, 3, 2, 0, 0.5, 1], [3, 5, 4, 2.5, 0, 0, 2], [1, 5, 5, 3, 0.5, 0, 3], [1.5, 5, 4, 2, 2, 0, 2],
];
const WEATHER_IDS: WeatherId[] = ['soleil', 'nuages', 'pluie', 'drache', 'neige', 'canicule', 'brouillard'];

export function weatherOf(seed: string, start: string, day: number): WeatherId {
  const d = dateOf(start, day);
  // Il drache toujours le 21 juillet : c'est la tradition.
  if (d.md === '07-21') return 'drache';
  const rnd = seeded(`${seed}:meteo:${day}`);
  return weighted(WEATHER_IDS, (w) => CLIMATE[d.m - 1][WEATHER_IDS.indexOf(w)], rnd) ?? 'nuages';
}
/** Prévision pour `day`, annoncée la veille : juste 5 fois sur 6. */
export function forecastOf(seed: string, start: string, day: number): WeatherId {
  const rnd = seeded(`${seed}:prevision:${day}`);
  if (rnd() < 5 / 6) return weatherOf(seed, start, day);
  return weatherOf(`${seed}:bis`, start, day);
}

/* ---- Fêtes -------------------------------------------------------------- */

export interface Feast {
  id: string;
  name: string;
  icon: string;
  date: (year: number) => string;
  /** La demande monte ce nombre de jours avant la date. */
  before: number;
  after?: number;
  boost: Partial<Record<Tag | LicenceId, number>>;
  traffic?: number;
  city?: CityId;
  /** Conseil affiché dans la tablette. */
  tip: string;
}

const fixed = (m: number, d: number) => (y: number) => isoOf(y, m, d);
const fromEaster = (days: number) => (y: number) => shift(easter(y), days);
/** Premier dimanche à partir de cette date. */
const sundayFrom = (m: number, d: number) => (y: number) => { const iso = isoOf(y, m, d); return shift(iso, (7 - new Date(toMs(iso)).getUTCDay()) % 7); };

export const FEASTS: Feast[] = [
  { id: 'nouvel-an', name: 'Nouvel An', icon: '🎆', date: fixed(1, 1), before: 3, boost: { noel: 2, cadeau: 1.3 }, tip: 'Cartes de vœux et chocolats.' },
  { id: 'rois', name: 'Fête des Rois', icon: '👑', date: fixed(1, 6), before: 2, boost: { bonbons: 1.3, enfant: 1.3 }, tip: 'Les enfants chantent aux portes : prévois des bonbons.' },
  { id: 'valentin', name: 'Saint-Valentin', icon: '💘', date: fixed(2, 14), before: 8, boost: { valentin: 5, cadeau: 1.6, chocolaterie: 1.8, fleurs: 2.6 }, tip: 'Cartes, pralines et roses rouges.' },
  { id: 'carnaval', name: 'Carnaval', icon: '🎭', date: fromEaster(-47), before: 5, boost: { enfant: 1.5, bonbons: 1.6, jouets: 1.3, pains: 1.3 }, traffic: 1.1, tip: 'Bonbons, jouets et couques.' },
  { id: 'poisson', name: 'Poisson d’avril', icon: '🐟', date: fixed(4, 1), before: 2, boost: { enfant: 1.4, papeterie: 1.3 }, tip: 'Papier collant et enfants en folie.' },
  { id: 'paques', name: 'Pâques', icon: '🐣', date: fromEaster(0), before: 14, boost: { paques: 4, enfant: 1.3, chocolaterie: 1.5 }, tip: 'Les cloches arrivent : des œufs !' },
  { id: 'communions', name: 'Communions', icon: '🕊️', date: fixed(5, 8), before: 14, after: 6, boost: { communion: 3, cadeau: 1.3, loisirs: 1.3 }, tip: 'Cartes de félicitations et petits cadeaux.' },
  { id: 'meres', name: 'Fête des Mères', icon: '💐', date: (y) => nthWeekday(y, 5, 0, 2), before: 7, boost: { cadeau: 2.2, chocolaterie: 1.8, cartes: 2, fleurs: 2.8 }, tip: 'Cartes, pralines et un océan de fleurs.' },
  { id: 'peres', name: 'Fête des Pères', icon: '👔', date: (y) => nthWeekday(y, 6, 0, 2), before: 7, boost: { peres: 4, cadeau: 1.6, cartes: 1.7, bd: 1.5, hightech: 1.4 }, tip: 'Cartes, BD, cravates et gadgets.' },
  { id: 'doudou', name: 'Le Doudou', icon: '🐉', date: fromEaster(56), before: 4, after: 1, boost: { boissons: 2, touriste: 1.8, bonbons: 1.4 }, traffic: 1.4, city: 'mons', tip: 'Toute la ville est dehors : boissons et souvenirs.' },
  { id: 'examens', name: 'Examens de juin', icon: '📝', date: fixed(6, 20), before: 14, after: 3, boost: { ecole: 1.8, boissons: 1.4, cafe: 1.6 }, tip: 'Bics, cahiers et café serré.' },
  { id: 'ommegang', name: 'Ommegang', icon: '🏰', date: fixed(7, 2), before: 3, after: 1, boost: { touriste: 2 }, traffic: 1.25, city: 'bruxelles', tip: 'Cartes-vues et souvenirs.' },
  { id: 'nationale', name: 'Fête nationale', icon: '🇧🇪', date: fixed(7, 21), before: 6, boost: { national: 6, touriste: 1.4, pluie: 1.5, royal: 2 }, traffic: 1.15, tip: 'Drapeaux… et parapluies, évidemment.' },
  { id: 'outremeuse', name: '15 août en Outremeuse', icon: '🥳', date: fixed(8, 15), before: 3, boost: { boissons: 2, bonbons: 1.5 }, traffic: 1.4, city: 'liege', tip: 'Boissons à volonté.' },
  { id: 'rentree', name: 'Rentrée des classes', icon: '🎒', date: (y) => nthWeekday(y, 8, 1, -1), before: 14, after: 12, boost: { ecole: 4.5, papeterie: 1.5 }, traffic: 1.1, tip: 'LE moment de la papeterie : lattes, fardes, plumiers.' },
  { id: 'procession', name: 'Grande Procession', icon: '⛪', date: (y) => nthWeekday(y, 9, 0, 2), before: 3, boost: { touriste: 2 }, traffic: 1.3, city: 'tournai', tip: 'Cartes-vues et boissons.' },
  { id: 'wallonie', name: 'Fêtes de Wallonie', icon: '🐓', date: (y) => nthWeekday(y, 9, 0, 3), before: 4, after: 1, boost: { boissons: 1.9, touriste: 1.5 }, traffic: 1.35, city: 'namur', tip: 'Boissons fraîches et souvenirs.' },
  { id: 'velo', name: '24 heures vélo', icon: '🚲', date: (y) => nthWeekday(y, 10, 3, 3), before: 3, after: 1, boost: { boissons: 2.5, bonbons: 1.5 }, traffic: 1.4, city: 'lln', tip: 'Boissons, chips et chiques à la menthe.' },
  { id: 'halloween', name: 'Halloween', icon: '🎃', date: fixed(10, 31), before: 8, boost: { enfant: 1.7, bonbons: 2 }, tip: 'Des bonbons, encore des bonbons.' },
  { id: 'toussaint', name: 'Toussaint', icon: '🕯️', date: fixed(11, 1), before: 3, boost: { cartes: 1.4, fleurs: 3 }, tip: 'Cartes et chrysanthèmes.' },
  { id: 'nicolas', name: 'Saint-Nicolas', icon: '🎅', date: fixed(12, 6), before: 16, boost: { nicolas: 4, enfant: 1.8, jouets: 1.8, collection: 1.5, jeux: 1.5 }, traffic: 1.15, tip: 'Spéculoos, jouets, nic-nacs et chocolat.' },
  { id: 'noel', name: 'Noël', icon: '🎄', date: fixed(12, 25), before: 16, boost: { noel: 3.5, cadeau: 2.4, bd: 1.5, romans: 1.5, jeux: 2, loisirs: 1.5, hightech: 1.6 }, traffic: 1.15, tip: 'Cadeaux, jeux, cartes de vœux et piles.' },
  { id: 'soldes', name: 'Soldes d’hiver', icon: '🏷️', date: fixed(1, 3), before: 1, after: 11, boost: { boissons: 1.15, cafe: 1.4 }, traffic: 1.08, tip: 'Les rues sont pleines de sacs, et les gens ont soif.' },
  { id: 'blocus', name: 'Blocus de janvier', icon: '🤯', date: fixed(1, 15), before: 9, after: 7, boost: { ecole: 1.6, boissons: 1.6, cafe: 1.9, bonbons: 1.3 }, city: 'lln', tip: 'Café, sucre et surligneurs : la ville entière étudie.' },
  { id: 'chandeleur', name: 'Chandeleur', icon: '🥞', date: fixed(2, 2), before: 3, boost: { bonbons: 1.25, enfant: 1.3, boissons: 1.2 }, tip: 'Soirée crêpes : tout ce qui est sucré part vite.' },
  { id: 'rosenmontag', name: 'Rosenmontag', icon: '🎉', date: fromEaster(-48), before: 3, after: 1, boost: { bonbons: 2, enfant: 1.5, boissons: 1.7, allemand: 1.5 }, traffic: 1.4, city: 'eupen', tip: 'Le cortège lance des bonbons : ceux qui n’en attrapent pas en achètent.' },
  { id: 'gilles', name: 'Mardi gras des Gilles', icon: '🥁', date: fromEaster(-47), before: 4, after: 1, boost: { boissons: 2.2, touriste: 2, bonbons: 1.5, pains: 1.8, souvenirs: 2 }, traffic: 1.6, city: 'binche', tip: 'Tambours dès l’aube, oranges au vol et des milliers de curieux.' },
  { id: 'livre', name: 'Journée du livre', icon: '📖', date: fixed(4, 23), before: 4, boost: { romans: 2.2, bd: 1.8, loisirs: 1.3 }, tip: 'Un livre et une rose : remplis la bibliothèque.' },
  { id: 'travail', name: 'Fête du Travail', icon: '🌱', date: fixed(5, 1), before: 4, boost: { fleurs: 2.5, cartes: 1.2 }, tip: 'Le muguet se vend comme des petits pains.' },
  { id: 'iris', name: 'Fête de l’Iris', icon: '💠', date: fixed(5, 8), before: 2, boost: { touriste: 1.6, boissons: 1.5 }, traffic: 1.15, city: 'bruxelles', tip: 'Concerts et familles en balade : boissons et cartes-vues.' },
  { id: 'musique', name: 'Fête de la musique', icon: '🎶', date: fixed(6, 21), before: 2, boost: { boissons: 1.6, glaces: 1.5 }, traffic: 1.12, tip: 'Une fanfare à chaque coin de rue, et tout le monde a soif.' },
  { id: 'crevettes', name: 'Fête des crevettes', icon: '🦐', date: (y) => nthWeekday(y, 6, 0, -1), before: 2, boost: { touriste: 1.8, boissons: 1.7, glaces: 1.8 }, traffic: 1.4, city: 'cote', tip: 'Cortège, chevaux dans la mer et cartes-vues.' },
  { id: 'soldes-ete', name: 'Soldes d’été', icon: '🏷️', date: fixed(7, 1), before: 0, after: 11, boost: { boissons: 1.2, glaces: 1.4 }, traffic: 1.08, tip: 'Du monde en ville : boissons fraîches et glaces.' },
  { id: 'francos', name: 'Les Francofolies', icon: '🎤', date: fixed(7, 18), before: 2, after: 2, boost: { boissons: 2, touriste: 1.6, hightech: 1.5 }, traffic: 1.45, city: 'spa', tip: 'Festival : boissons, piles et chargeurs.' },
  { id: 'gentse', name: 'Fêtes de Gand', icon: '🎡', date: fixed(7, 19), before: 2, after: 7, boost: { boissons: 2, touriste: 1.7, bonbons: 1.3 }, traffic: 1.45, city: 'gand', tip: 'Dix jours sans dormir : boissons et de quoi tenir debout.' },
  { id: 'madeleine', name: 'Tour de la Madeleine', icon: '🎺', date: sundayFrom(7, 19), before: 3, boost: { boissons: 2, national: 1.5, pains: 1.6 }, traffic: 1.35, city: 'charleroi', tip: 'Les marcheurs passent avec fifres et tambours, et ils ont soif.' },
  { id: 'baignoires', name: 'Régate de baignoires', icon: '🛁', date: fixed(8, 15), before: 3, boost: { boissons: 1.9, touriste: 1.8, glaces: 1.8 }, traffic: 1.45, city: 'dinant', tip: 'On descend la Meuse en baignoire. Oui, vraiment. Prévois des boissons.' },
  { id: 'sansvoiture', name: 'Dimanche sans voiture', icon: '🚲', date: (y) => nthWeekday(y, 9, 0, 3), before: 1, boost: { boissons: 1.8, glaces: 1.8, enfant: 1.3 }, traffic: 1.3, city: 'bruxelles', tip: 'Toute la ville est à vélo, et tout le monde s’arrête.' },
  { id: 'roi', name: 'Fête du Roi', icon: '👑', date: fixed(11, 15), before: 3, boost: { royal: 2.6, national: 1.8 }, tip: 'La presse royale et les mugs à couronne.' },
  { id: 'martin', name: 'Sankt Martin', icon: '🏮', date: fixed(11, 11), before: 4, boost: { enfant: 1.7, bonbons: 1.7, allemand: 1.3 }, traffic: 1.25, city: 'eupen', tip: 'Le cortège des lanternes : bonbons et bricolages.' },
  { id: 'armistice', name: 'Armistice', icon: '🎗️', date: fixed(11, 11), before: 1, boost: { fleurs: 1.6, quotidiens: 1.3 }, tip: 'Des fleurs pour le monument, et le journal.' },
  { id: 'vendredifou', name: 'Vendredi fou', icon: '🛍️', date: (y) => nthWeekday(y, 11, 5, 4), before: 1, after: 2, boost: { hightech: 2, jeux: 1.8, jouets: 1.4, cadeau: 1.3 }, traffic: 1.12, tip: 'Tout le monde court après une promo : gadgets et jeux.' },
  { id: 'eloi', name: 'Saint-Éloi', icon: '⚒️', date: fixed(12, 1), before: 2, boost: { boissons: 1.7, tabac: 1.2, pains: 1.5 }, traffic: 1.12, city: 'charleroi', tip: 'Les ateliers font la fête : boissons et pistolets.' },
  { id: 'noix', name: 'Foire aux noix', icon: '🌰', date: (y) => nthWeekday(y, 12, 6, 2), before: 3, after: 1, boost: { touriste: 1.9, souvenirs: 1.6, cafe: 1.7 }, traffic: 1.4, city: 'bastogne', tip: 'Des véhicules anciens, des noix et des doigts gelés : café !' },
];

export interface ActiveFeast { feast: Feast; /** Jours restants (0 = aujourd'hui, négatif = passé). */ inDays: number }

/** Fêtes qui influencent la journée `iso`. */
export function feastsOn(iso: string, cityId: string): ActiveFeast[] {
  const year = Number(iso.slice(0, 4));
  return FEASTS.filter((f) => !f.city || f.city === cityId).flatMap((feast) =>
    [year, year + 1].flatMap((y) => {
      const inDays = daysBetween(iso, feast.date(y));
      return inDays <= feast.before && inDays >= -(feast.after ?? 0) ? [{ feast, inDays }] : [];
    }));
}

/** Prochaines fêtes, de la plus proche à la plus lointaine. */
export function nextFeasts(iso: string, cityId: string, horizon = 45): ActiveFeast[] {
  const year = Number(iso.slice(0, 4));
  return FEASTS.filter((f) => !f.city || f.city === cityId)
    .flatMap((feast) => [year, year + 1].map((y) => ({ feast, inDays: daysBetween(iso, feast.date(y)) })))
    .filter((f) => f.inDays >= 0 && f.inDays <= horizon)
    .sort((a, b) => a.inDays - b.inDays);
}

/** Multiplicateur de demande d'une fête : il monte à l'approche du jour J. */
export function feastStrength({ feast, inDays }: ActiveFeast): number {
  if (inDays < 0) return 0.6;
  return 0.35 + 0.65 * (1 - inDays / (feast.before + 1));
}

/* ---- Titres des journaux ------------------------------------------------ */

export interface Headline { title: string; lead: string; icon: string }

const WEATHER_NEWS: Record<WeatherId, [string, string][]> = {
  soleil: [['DEMAIN, DU SOLEIL !', 'Les météorologues demandent aux Belges de rester calmes.'], ['SORTEZ LES TRANSATS', 'Plein soleil demain sur tout le pays. Oui, tout le pays.']],
  nuages: [['GRIS DEMAIN', 'Un temps normal, selon les spécialistes du normal.'], ['CIEL COUVERT', 'Personne n’est surpris.']],
  pluie: [['PRENEZ UN PARAPLUIE', 'De la pluie attendue demain, surtout au-dessus de votre tête.'], ['AVERSES DEMAIN', 'Les bottes sont de sortie.']],
  drache: [['DRACHE EN VUE !', 'Il va tomber des cordes demain : stock de parapluies conseillé.'], ['ALERTE À LA DRACHE', 'Demain, même les canards resteront à la maison.']],
  neige: [['IL VA NEIGER !', 'Trois flocons annoncés, le pays se prépare au chaos.'], ['DEMAIN, TOUT BLANC', 'Les Ardennes jubilent, l’E411 beaucoup moins.']],
  canicule: [['CANICULE DEMAIN', 'Buvez de l’eau et cherchez l’ombre du beffroi.'], ['ON VA CUIRE', 'Boissons fraîches : les stocks fondent déjà.']],
  brouillard: [['PURÉE DE POIS', 'Demain, on n’y verra pas plus loin que son pistolet au fromage.'], ['BROUILLARD DEMAIN', 'Le beffroi a disparu. Enfin, on suppose.']],
};
const SILLY: [string, string, string][] = [
  ['LE GOUVERNEMENT EST PRESQUE FORMÉ', 'Il ne manque plus que les ministres.', '🏛️'],
  ['PÉNURIE DE SAUCE ANDALOUSE', 'Les fritkots passent à la tartare. Le pays retient son souffle.', '🍟'],
  ['ELLE RETROUVE SON CHAT AU FRITKOT', 'Il pesait onze kilos.', '🐈'],
  ['TRAVAUX TERMINÉS À TEMPS', 'Une enquête est ouverte.', '🚧'],
  ['DÉBAT : PISTOLET OU BAGUETTE ?', 'Les familles se déchirent.', '🥖'],
  ['IL RÉPARE SA TIRETTE TOUT SEUL', '« J’ai suivi mon instinct », confie-t-il.', '🧥'],
  ['LE TRAIN DE 8 H 04 ARRIVE À 8 H 04', 'Les navetteurs sous le choc.', '🚆'],
  ['RECORD DU MONDE DE GAUFRE', 'Trente-deux mètres, et pas une miette de reste.', '🧇'],
  ['UN PIGEON ÉLU MASCOTTE', 'Il refuse de commenter.', '🐦'],
  ['LES CHICONS, NOUVEL OR BLANC', 'Le cours du kilo s’envole.', '🥬'],
  ['IL GAGNE AU GRATTE & FRITE', 'Il offre un paquet à tout le quartier.', '🎟️'],
  ['SEPTANTE OU SOIXANTE-DIX ?', 'Les Français promettent d’y réfléchir.', '🔢'],
  ['LES DIABLES GAGNENT AUX TIRS AU BUT', 'Mamie Godelieve avait tout prédit.', '⚽'],
  ['ON A TESTÉ : DIX CUBERDONS D’AFFILÉE', 'Notre journaliste va mieux, merci.', '🟣'],
  ['ILS CREUSENT UNE PISCINE… ET EN TROUVENT UNE', 'La commune demande un permis pour les deux.', '🏊'],
  ['LE FROMAGE DÉPASSE LES BORNES', 'Un immeuble évacué, deux crackers portés disparus.', '🧀'],
  ['UNE MOUETTE VOLE UNE GAUFRE', '« Elle a pris celle au sucre », témoigne la victime.', '🧇'],
  ['LE ROND-POINT AURA SON ROND-POINT', 'Le ministre parle d’une avancée circulaire.', '🔄'],
  ['IL PARLE LES TROIS LANGUES NATIONALES', 'Surtout en même temps, précise sa femme.', '🗣️'],
  ['LA FRITE EST-ELLE UN LÉGUME ?', 'Les cantines attendent la réponse avec espoir.', '🥔'],
  ['LE BEFFROI SONNE TREIZE COUPS', 'Les habitants réclament leur heure.', '🔔'],
  ['CONCOURS DU PLUS GROS POTIRON', 'Le gagnant a dû démonter sa porte d’entrée.', '🎃'],
  ['UN ESCARGOT DOUBLE UN BUS', 'C’était à l’heure de pointe, sur le ring.', '🐌'],
  ['ENFIN UNE PLACE DE PARKING', 'Trois familles se relaient pour la garder.', '🅿️'],
  ['LES MOULES SONT ARRIVÉES', 'Et elles ont l’air en pleine forme.', '🦪'],
  ['UNE ÉCHARPE DE QUATRE CENTS MÈTRES', 'Mamie Godelieve avait oublié de s’arrêter.', '🧶'],
  ['LE PLUS VIEUX BIC DU PAYS ÉCRIT ENCORE', 'Il n’a jamais été rendu à son propriétaire.', '🖊️'],
  ['IL ATTEINT LE SOMMET DU PAYS', '694 mètres, et sans oxygène.', '⛰️'],
  ['UNE BOULE DE L’ATOMIUM LUSTRÉE', 'Il en reste huit.', '⚛️'],
  ['ON A RETROUVÉ LE SOLEIL', 'Il était à Arlon depuis mardi.', '🌤️'],
  ['LE CLUB DE PÉTANQUE RECRUTE', 'Patience exigée, mauvaise foi souhaitée.', '🎯'],
  ['LA BIBLIOTHÈQUE RÉCUPÈRE UN LIVRE', 'Il avait quarante-deux ans de retard.', '📚'],
  ['LES CANARDS OCCUPENT LA PISCINE', 'Ils ont pris un abonnement familial.', '🦆'],
  ['CHIPS GOÛT « PLUIE D’ÉTÉ »', 'Ça ne croque pas beaucoup.', '🌧️'],
  ['ELLE SE GARE DU PREMIER COUP', 'Toute la rue a applaudi.', '🚗'],
  ['UNE VACHE PREND L’AUTOROUTE', 'Elle respectait la limite de vitesse.', '🐄'],
  ['LE CARILLONNEUR JOUE DU ROCK', 'Les pigeons demandent une trêve.', '🎸'],
  ['DES VOISINS SE DISENT BONJOUR', 'Un phénomène encore mal compris.', '👋'],
  ['GROSSE PANNE DE FRITEUSES', 'Douze minutes sans frites : récit d’un drame.', '🍳'],
  ['ON RECHERCHE UN PARAPLUIE BLEU', 'Il ressemble à tous les autres.', '☂️'],
  ['LE PLUS PETIT MUSÉE DU PAYS', 'On y entre à deux, si on s’entend bien.', '🖼️'],
  ['SPÉCULOOS : UN O OU DEUX ?', 'Le pays se divise, les familles aussi.', '🍪'],
  ['IL TRAVERSE LE PAYS À VÉLO', 'Parti à midi, rentré pour souper.', '🚴'],
  ['LA COUQUE RÉSISTE ENCORE', 'Trois dents témoignent.', '🦷'],
  ['UN PIANO TROUVÉ AU GRENIER', 'Personne ne sait comment il y est monté.', '🎹'],
  ['ON INAUGURE UN BANC', 'Discours de quarante minutes, debout.', '🪑'],
  ['UN BELGE SUR DEUX EST D’ACCORD', 'L’autre n’a pas voulu répondre.', '📊'],
];

/** Une du jour : elle annonce la météo de demain ou une fête qui approche, sinon n'importe quoi. Chaque journal a la sienne. */
export function headlineOf(seed: string, start: string, day: number, cityId: string, paper = ''): Headline {
  const rnd: Rnd = seeded(`${seed}:une:${day}:${paper}`);
  const feast = nextFeasts(dateOf(start, day).iso, cityId, 6)[0];
  if (feast && rnd() < 0.5) {
    const when = feast.inDays === 0 ? 'C’EST AUJOURD’HUI' : feast.inDays === 1 ? 'C’EST DEMAIN' : `DANS ${feast.inDays} JOURS`;
    return { title: `${feast.feast.name.toUpperCase()} : ${when}`, lead: feast.feast.tip, icon: feast.feast.icon };
  }
  const tomorrow = forecastOf(seed, start, day + 1);
  if (rnd() < (tomorrow === 'nuages' ? 0.15 : 0.6)) {
    const [title, lead] = pickOne(WEATHER_NEWS[tomorrow], rnd);
    return { title, lead, icon: WEATHER[tomorrow].icon };
  }
  const [title, lead, icon] = pickOne(SILLY, rnd);
  return { title, lead, icon };
}
