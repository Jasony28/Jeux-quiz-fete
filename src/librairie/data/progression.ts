/** Niveaux, agrandissements, employés et réglages d'équilibrage (montants en centimes). */

export const START_MONEY = 45000;

/** 1 seconde réelle = 1 minute de jeu : une journée dure 12 minutes. */
export const OPEN_AT = 7 * 60;
export const CLOSE_AT = 19 * 60;
export const MORNING_AT = 6 * 60 + 30;

/** XP totale pour atteindre un niveau. */
export function xpForLevel(level: number): number {
  const n = level - 1;
  return Math.round(90 * n + 50 * n * n + 3 * n * n * n);
}
export function levelOf(xp: number): number {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level++;
  return level;
}

/** `crowd` : clients qui tiennent dans le magasin en même temps. */
export const EXTENSIONS: { width: number; price: number; level: number; rent: number; crowd: number; name: string }[] = [
  { width: 7.5, price: 0, level: 1, rent: 0, crowd: 12, name: 'Petite librairie de quartier' },
  { width: 11, price: 90000, level: 5, rent: 1500, crowd: 16, name: 'On casse le mur du coiffeur' },
  { width: 14.5, price: 240000, level: 10, rent: 2600, crowd: 20, name: 'L’ancienne mercerie' },
  { width: 18, price: 500000, level: 16, rent: 4000, crowd: 24, name: 'Tout le pâté de maisons' },
];

export type StaffRole = 'caissier' | 'rayonniste' | 'vigile' | 'etalagiste';
export const STAFF_ROLES: Record<StaffRole, { name: string; icon: string; desc: string; wage: number; hire: number; level: number; max: number }> = {
  caissier: { name: 'Aide à la caisse', icon: '🧾', desc: 'Encaisse quand personne n’est à la caisse.', wage: 6500, hire: 8000, level: 6, max: 2 },
  rayonniste: { name: 'Aide en rayon', icon: '📦', desc: 'Remplit les rayons avec les cartons de la réserve et du trottoir.', wage: 6000, hire: 8000, level: 7, max: 2 },
  vigile: { name: 'Vigile', icon: '🕶️', desc: 'Surveille la porte : il attrape les voleurs et rappelle à l’ordre les lecteurs gratuits.', wage: 7000, hire: 15000, level: 12, max: 1 },
  etalagiste: { name: 'Étalagiste', icon: '🎀', desc: 'Redresse, époussette et décore : +5 d’ambiance, et des clients qui prennent un article de plus.', wage: 7500, hire: 18000, level: 15, max: 1 },
};
/** Vitesse d'un employé selon son ancienneté (jours travaillés). */
export const staffSpeed = (days: number) => 1 + Math.min(0.5, days * 0.04);

export const LOAN = { amount: 150000, days: 20, daily: 8500, level: 2 };

export const DELIVERY_FEE = 490;
export const FREE_DELIVERY_FROM = 15000;
/** Secondes entre la commande et l'arrivée de la camionnette. */
export const DELIVERY_SECONDS = 35;

/** Repris chaque soir : part du prix d'achat remboursée sur les journaux invendus. */
export const UNSOLD_REFUND = 0.9;

export const MAX_PLAYERS = 6;
/** Joueurs qui amènent du monde en plus du premier : après le quatrième, on est juste plus nombreux pour s'en occuper. */
export const coopExtra = (players: number) => Math.max(0, Math.min(3, players - 1));
/** Clients en plus par joueur supplémentaire. */
export const COOP_CROWD = 0.3;
/** Clients de plus en même temps pour chaque joueur supplémentaire. */
export const COOP_ROOM = 4;

export const PARCEL_FEE = 70;
export const MINOR_FINE = 25000;

/** Loyer et électricité de base. */
export const BASE_POWER = 400;
