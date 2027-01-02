/** État complet d'une librairie. Tout est en JSON simple : sauvegardé tel quel et envoyé aux autres joueurs. */
import type { Character } from '../../utils/look';
import type { WeatherId } from '../data/calendar';
import type { CityId } from '../data/cities';
import type { FurnitureId } from '../data/furniture';
import type { CustomerType } from '../data/people';
import type { StaffRole } from '../data/progression';
import type { LicenceId } from '../data/products';
import type { ProjectId } from '../data/square';
import type { JobId, SignId } from '../data/team';

/** Montants en centimes. */
export type Cents = number;
/** Quart de tour : 0 = face à la rue (+z), 1 = +x, 2 = −z, 3 = −x. */
export type Quarter = 0 | 1 | 2 | 3;

export interface ShopInfo { id: string; name: string; city: CityId; /** Date du jour 1 (AAAA-MM-JJ). */ start: string; seed: string }

export type Phase = 'matin' | 'ouvert' | 'soir' | 'bilan';
export interface Env {
  day: number;
  phase: Phase;
  /** Heure affichée, en minutes depuis minuit. */
  minute: number;
  /** Secondes simulées depuis la création : sert d'horloge à tous les déplacements. */
  clock: number;
  weather: WeatherId;
  /** Heure (clock) du dernier passage de la camionnette. */
  van: number;
  nextCustomer: number;
  /** Rayon mis en vitrine aujourd'hui (compétence « Vitrine du jour »). */
  promo: LicenceId | null;
  /** Évènement du jour : clients du groupe déjà arrivés, ou contrôle déjà passé. */
  rush: number;
  /** Visites du jour sur la place : « projet:joueur ». */
  visits: string[];
}

export interface Eco { money: Cents; xp: number; /** Dernier niveau annoncé. */ lvl: number; /** Réputation, 0 à 100. */ rep: number; licences: LicenceId[]; size: number; /** Jours de crédit restants. */ loan: number; /** Réassort automatique du matin (compétence « Bras droit »). */ auto: boolean; /** Points de compétence échangés contre de l'argent. */ cashed: number }

export interface Slot { p: string | null; n: number }
export interface Furniture { id: string; t: FurnitureId; x: number; z: number; r: Quarter; s: Slot[] }

export type BoxPlace = { k: 'sol'; x: number; y: number; z: number; r: number } | { k: 'main'; by: string } | { k: 'rack'; f: string; i: number };
/** `c` : nombre de cartons portés l'un sur l'autre (1 si absent). */
export interface Box { id: string; p: string; n: number; at: BoxPlace; c?: number; /** Jour où il est passé de main en main. */ day?: number }

export type ParcelPlace = { k: 'etagere'; f: string; i: number } | { k: 'main'; by: string };
export interface Parcel { id: string; n: number; at: ParcelPlace; /** Client venu le chercher. */ for: string | null }

/** Trajet : points [x, z, x, z…] parcourus à `v` m/s depuis l'heure `t0`. La position se recalcule partout à l'identique. */
export interface Move { pts: number[]; t0: number; v: number }
export interface Mover { x: number; z: number; /** Orientation à l'arrivée (radians). */ a: number; move: Move | null }
export interface Bubble { t: string; at: number; /** Ton de la bulle. */ k: 'dit' | 'content' | 'fache' | 'pense' }

export interface Wish { p: string; n: number; /** Déjà allé voir en rayon. */ seen?: boolean }
export type Ask = { k: 'produit'; p: string } | { k: 'colis'; n: number };
export type CustomerStep = 'cherche' | 'regarde' | 'lit' | 'file' | 'caisse' | 'part' | 'fuit';
export interface Customer extends Mover {
  id: string;
  name: string;
  look: number;
  type: CustomerType;
  birth: string;
  step: CustomerStep;
  wishes: Wish[];
  bag: string[];
  /** Emplacement visé. */
  target: { f: string; i: number } | null;
  ask: Ask | null;
  mood: number;
  /** Heure (clock) de la prochaine action. */
  next: number;
  /** Heure d'arrivée dans la file. */
  queued: number;
  thief: boolean;
  /** Le client lisait sans payer ; déjà rappelé à l'ordre. */
  shooed: boolean;
  say: Bubble | null;
  /** Ce qui s'est mal passé, pour l'avis : produit absent, trop cher… */
  gripe: { k: 'missing' | 'pricey' | 'slow' | 'change'; p?: string } | null;
}

export type TillStep = 'vide' | 'scan' | 'demande' | 'paiement';
export interface Till {
  id: string;
  /** Joueur ou employé à la caisse. */
  by: string | null;
  c: string | null;
  step: TillStep;
  items: { p: string; s: boolean }[];
  ask: Ask | null;
  /** Carte d'identité demandée. */
  card: boolean;
  pay: 'carte' | 'liquide' | null;
  due: Cents;
  given: Cents;
  since: number;
  queue: string[];
  /** Prochaine action d'un caissier employé. */
  next: number;
}

export interface Staff extends Mover {
  id: string;
  name: string;
  role: StaffRole;
  look: number;
  days: number;
  task: { k: 'caisse'; f: string } | { k: 'carton'; box: string; f: string; i: number; stage: 0 | 1 | 2 } | null;
  next: number;
  say: Bubble | null;
}

export type Hold = { k: 'box'; id: string } | { k: 'parcel'; id: string } | null;
export interface PlayerState {
  id: string;
  name: string;
  color: string;
  character: Character | null;
  hold: Hold;
  /** Comptoir occupé. */
  till: string | null;
  online: boolean;
  /** Frites avalées : vitesse en plus jusqu'à cette heure (clock). */
  fries: number;
  say: Bubble | null;
  /** Poste choisi, à plusieurs. */
  job: JobId | null;
  /** Dernier signe fait à l'équipe, et le repère qui va avec. */
  sign: SignState | null;
  /** Jour dont on a fini de lire le bilan. */
  ready: number;
}
/** `at` : heure du signe (clock) ; `to` : à qui on tend la main ; `ok` : il a tapé dedans. */
export interface SignState { id: SignId; at: number; t: string; x?: number; y?: number; z?: number; to?: string; ok?: boolean }

export interface Order { id: string; lines: [p: string, boxes: number][]; /** Heure d'arrivée (clock). */ at: number; cost: Cents }

/** Commande du quartier : à déposer dans le vélo cargo du coursier avant la fin du jour `due`. */
export interface Request { id: string; who: string; lines: { p: string; n: number; got: number }[]; due: number; cash: Cents; xp: number }

/** Décoration choisie : papier peint, sol et façade ; `owned` : tout ce qui a été acheté. */
export interface Decor { wall: string; floor: string; front: string; owned: string[] }

export interface PlayerStats { name: string; put: number; served: number; caught: number; recycled: number; passed: number; loaded: number; shooed: number; signs: number; tips: Cents }
export interface DayStats {
  sales: Cents;
  /** Prix d'achat des articles vendus. */
  goods: Cents;
  bought: Cents;
  invest: Cents;
  refund: Cents;
  commission: Cents;
  lossChange: Cents;
  fines: Cents;
  stolen: Cents;
  other: Cents;
  served: number;
  lost: number;
  /** Passants qui n'ont pas pu entrer : magasin plein. */
  full: number;
  visitors: number;
  items: number;
  fast: number;
  earlyPapers: number;
  recycled: number;
  caught: number;
  parcels: number;
  /** Pourboires, en centimes (déjà comptés dans `other`). */
  tips: Cents;
  requests: number;
  fries: number;
  shooed: number;
  /** Cartons passés de main en main, et mains tapées. */
  passes: number;
  fives: number;
  /** Réputation au début de la journée. */
  rep0: number;
  byLicence: Record<string, Cents>;
  sold: Record<string, number>;
  missing: Record<string, number>;
  players: Record<string, PlayerStats>;
}
export interface DayReport {
  day: number; sales: Cents; goods: Cents; refund: Cents; commission: Cents; rent: Cents; power: Cents; wages: Cents; loan: Cents; bought: Cents; invest: Cents; fines: Cents; stolen: Cents;
  unsold: Cents; other: Cents; lossChange: Cents; net: Cents; money: Cents; served: number; lost: number; full: number; visitors: number; rep: number; repChange: number; goalsDone: number; best: string | null; missing: string[]; star: string | null;
  /** Titre de chacun, à plusieurs. */
  team: Award[];
}
export interface Award { name: string; color: string; icon: string; title: string; text: string }
export interface DayPoint { day: number; sales: Cents; net: Cents; served: number; rep: number; money: Cents }

export interface Review { id: string; name: string; stars: number; text: string; day: number }
export interface Goal { k: string; n: number; arg?: string; xp: number; cash: Cents; done: boolean }

export type EventKind =
  | 'cloche' | 'bip' | 'encaisse' | 'pose' | 'prend' | 'lache' | 'recycle' | 'camion' | 'niveau' | 'info' | 'bravo' | 'alerte' | 'chat' | 'ouvre' | 'ferme' | 'achat' | 'vol' | 'attrape' | 'frites'
  | 'objectif' | 'meuble' | 'jour' | 'trophee' | 'apprend' | 'pourboire' | 'coursier' | 'evenement' | 'visite' | 'fanfare' | 'signe' | 'passe' | 'tope' | 'defi' | 'arrive' | 'depart';
export interface GameEvent { i: number; k: EventKind; /** Auteur. */ by?: string; /** À qui ça s'adresse. */ to?: string; x?: number; z?: number; /** Montant ou valeur. */ v?: number; t?: string }

export interface GameState {
  v: 1;
  shop: ShopInfo;
  env: Env;
  eco: Eco;
  prices: Record<string, Cents>;
  /** Journaux commandés chaque matin. */
  subs: Record<string, number>;
  furniture: Record<string, Furniture>;
  tills: Record<string, Till>;
  boxes: Record<string, Box>;
  parcels: Record<string, Parcel>;
  customers: Record<string, Customer>;
  staff: Record<string, Staff>;
  players: Record<string, PlayerState>;
  orders: Record<string, Order>;
  stats: DayStats;
  report: DayReport | null;
  history: DayPoint[];
  reviews: Review[];
  goals: Goal[];
  /** Défi d'équipe du jour, à partir de deux joueurs. */
  defi: Goal | null;
  /** Compétences apprises : rang de chacune. */
  skills: Record<string, number>;
  /** Trophées obtenus, avec le jour. */
  trophies: Record<string, number>;
  /** Totaux depuis l'ouverture, sans la journée en cours. */
  totals: Record<string, number>;
  requests: Request[];
  decor: Decor;
  /** Projets de la place : somme versée, et jour d'inauguration (0 tant que tout n'est pas payé). */
  square: Record<string, { paid: Cents; day: number }>;
  /** Titres trouvés dans la boîte à livres. */
  books: string[];
  /** Étape du tutoriel ; −1 = terminé. */
  tuto: number;
  events: GameEvent[];
  seq: { id: number; ev: number };
  /** Dernière commande traitée de chaque joueur. */
  acks: Record<string, number>;
}

/** Ce qu'un joueur peut faire. */
export type Command =
  | { k: 'take'; box: string }
  | { k: 'drop'; x: number; z: number; r: number }
  | { k: 'rack'; f: string; i: number }
  | { k: 'unrack'; f: string; i: number }
  | { k: 'put'; f: string; i: number }
  | { k: 'get'; f: string; i: number }
  | { k: 'unlabel'; f: string; i: number }
  | { k: 'trash' }
  | { k: 'open' }
  | { k: 'close' }
  | { k: 'endDay' }
  /** À plusieurs, on attend que tout le monde soit prêt, sauf avec `now`. */
  | { k: 'nextDay'; now?: boolean }
  | { k: 'price'; p: string; v: Cents }
  | { k: 'order'; lines: [p: string, boxes: number][] }
  | { k: 'sub'; p: string; n: number }
  | { k: 'build'; t: FurnitureId; x: number; z: number; r: Quarter }
  | { k: 'move'; f: string; x: number; z: number; r: Quarter }
  | { k: 'sell'; f: string }
  | { k: 'licence'; id: LicenceId }
  | { k: 'extend' }
  | { k: 'hire'; role: StaffRole }
  | { k: 'fire'; id: string }
  | { k: 'loan' }
  | { k: 'till'; f: string }
  | { k: 'leaveTill' }
  | { k: 'scan'; i: number }
  | { k: 'give'; p: string }
  | { k: 'askId' }
  | { k: 'refuse' }
  | { k: 'parcel'; id: string }
  | { k: 'parcelBack' }
  | { k: 'giveParcel'; f: string }
  | { k: 'card'; v: Cents }
  | { k: 'change'; v: Cents }
  | { k: 'shoo'; c: string }
  | { k: 'catch'; c: string }
  /** `all` : une tournée pour toute l'équipe. */
  | { k: 'fries'; all?: boolean }
  | { k: 'learn'; id: string }
  | { k: 'unlearn' }
  /** Arbre complet : échange les points qui restent contre de l'argent. */
  | { k: 'cashPoints' }
  | { k: 'merge'; box: string }
  | { k: 'load' }
  | { k: 'promo'; id: LicenceId | null }
  | { k: 'auto'; on: boolean }
  | { k: 'decor'; part: 'wall' | 'floor' | 'front'; id: string }
  | { k: 'fund'; id: ProjectId; v: Cents }
  | { k: 'visit'; id: ProjectId }
  | { k: 'rename'; name: string }
  | { k: 'skipTuto' }
  | { k: 'say'; t: string }
  | { k: 'sign'; id: SignId; x?: number; y?: number; z?: number; /** Article montré. */ p?: string }
  | { k: 'pass'; to: string }
  | { k: 'five'; to: string }
  | { k: 'job'; id: JobId | null };

export type Result = { ok: true } | { ok: false; why: string };
export const OK: Result = { ok: true };
export const no = (why: string): Result => ({ ok: false, why });
