/** L'arbre de compétences : cinq branches, un point par niveau et par trophée. */

export type BranchId = 'caisse' | 'rayons' | 'commerce' | 'equipe' | 'quartier';
export interface Branch { id: BranchId; name: string; icon: string; desc: string }
export const BRANCHES: Branch[] = [
  { id: 'caisse', name: 'Caisse', icon: '🧾', desc: 'Encaisser plus vite, et avec le sourire.' },
  { id: 'rayons', name: 'Rayons', icon: '📦', desc: 'Porter, ranger et recycler sans s’essouffler.' },
  { id: 'commerce', name: 'Commerce', icon: '💶', desc: 'Acheter moins cher, vendre mieux.' },
  { id: 'equipe', name: 'Équipe', icon: '🧑‍🤝‍🧑', desc: 'Des collègues rapides, nombreux et prévoyants.' },
  { id: 'quartier', name: 'Quartier', icon: '🏘️', desc: 'Devenir l’adresse que tout le monde connaît.' },
];

export interface Skill {
  id: string;
  branch: BranchId;
  name: string;
  icon: string;
  /** Place dans la branche : colonne de 0 à 2 (1 = au milieu), rangée à partir de 0. */
  at: [col: number, row: number];
  /** Compétences à connaître d'abord (un rang suffit ; une seule de la liste suffit aussi). */
  needs: string[];
  /** Points par rang. */
  cost: number;
  /** Valeur à chaque rang : sa longueur donne le nombre de rangs. */
  steps: number[];
  /** Ce que ça donne, pour la valeur d'un rang. */
  text: (v: number) => string;
}

const pct = (v: number) => `${Math.round(v * 100)} %`;
const eur = (cents: number) => `${(cents / 100).toFixed(2).replace('.', ',').replace(',00', '')} €`;
type Row = [id: string, name: string, icon: string, at: [number, number], needs: string[], steps: number[], text: (v: number) => string, cost?: number];
const branch = (id: BranchId, rows: Row[]): Skill[] => rows.map(([sid, name, icon, at, needs, steps, text, cost = 1]) => ({ id: sid, branch: id, name, icon, at, needs, steps, text, cost }));

export const SKILLS: Skill[] = [
  ...branch('caisse', [
    ['sourire', 'Grand sourire', '😄', [1, 0], [], [0.12, 0.24, 0.36], (v) => `Dans la file, les clients patientent ${pct(v)} plus longtemps.`],
    ['scan', 'Scan rapide', '🔦', [0, 1], ['sourire'], [2, 3], (v) => `Un clic ou la barre Espace scanne ${v} articles d’un coup.`],
    ['impulsion', 'Et avec ça ?', '🍬', [2, 1], ['sourire'], [0.12, 0.24, 0.36], (v) => `${pct(0.38 + v)} des clients craquent devant la colonne près de la caisse, au lieu de 38 %.`],
    ['sansfil', 'Terminal sans fil', '💳', [0, 2], ['scan'], [1], () => 'Carte : le montant s’écrit tout seul sur le terminal. Il reste à appuyer sur OK.'],
    ['pourboire', 'Gardez la monnaie', '🪙', [2, 2], ['impulsion'], [0.2, 0.35, 0.5], (v) => `Un client content laisse un pourboire ${pct(v)} du temps.`],
    ['monnaie', 'Calcul mental', '🧮', [1, 3], ['sansfil', 'pourboire'], [1], () => 'Liquide : la barre Espace prépare la monnaie exacte.'],
    ['eclair', 'Caisse éclair', '⚡', [1, 4], ['monnaie'], [20], (v) => `Un client compte comme « éclair » jusqu’à ${v} s au lieu de 15, et chacun rapporte 4 XP de plus.`, 3],
  ]),
  ...branch('rayons', [
    ['jambes', 'Bonnes jambes', '👟', [1, 0], [], [0.07, 0.14, 0.21], (v) => `Toute l’équipe marche et court ${pct(v)} plus vite.`],
    ['mains', 'Mains agiles', '🙌', [0, 1], ['jambes'], [0.25, 0.5, 0.8], (v) => `Tu remplis les rayons ${pct(v)} plus vite en gardant E enfoncé.`],
    ['bras', 'Bras costauds', '💪', [2, 1], ['jambes'], [2, 3], (v) => `Porte jusqu’à ${v} cartons du même article : vise le suivant pour les regrouper.`],
    ['oeil', 'Œil du libraire', '👀', [0, 2], ['mains'], [0.3], (v) => `Une pastille rouge signale les emplacements remplis à moins de ${pct(v)}.`],
    ['tri', 'Tri champion', '♻️', [2, 2], ['bras'], [50, 100], (v) => `Chaque carton vide jeté dans la bulle rapporte ${eur(v)}.`],
    ['etalage', 'Bel étalage', '✨', [0, 3], ['oeil'], [0.07, 0.14, 0.21], (v) => `Rayons bien garnis : jusqu’à ${pct(v)} des clients prennent un article de plus.`],
    ['range', 'Livraison rangée', '🚚', [2, 3], ['tri'], [1], () => 'Le livreur range tes commandes sur les rayonnages libres de la réserve.'],
    ['plume', 'Carton plume', '🪶', [1, 4], ['etalage', 'range'], [1], () => 'Un carton que tu finis de vider part tout seul au recyclage.', 3],
  ]),
  ...branch('commerce', [
    ['negociation', 'Négociation', '🤝', [1, 0], [], [0.03, 0.06, 0.1], (v) => `Tes commandes coûtent ${pct(v)} de moins.`],
    ['camionnette', 'Camionnette pressée', '🏎️', [0, 1], ['negociation'], [22, 12], (v) => `Une commande arrive en ${v} secondes au lieu de 35.`],
    ['marge', 'Beau parleur', '🗣️', [2, 1], ['negociation'], [0.04, 0.08, 0.12], (v) => `Les clients acceptent des prix ${pct(v)} plus hauts sans râler.`],
    ['port', 'Bon client', '📦', [0, 2], ['camionnette'], [7500, 1], (v) => (v > 1 ? `Livraison offerte dès ${eur(v)} de commande au lieu de 150 €.` : 'La livraison est toujours offerte.')],
    ['invendus', 'Ami de l’éditeur', '📰', [2, 2], ['marge'], [0.95, 1], (v) => `Les journaux invendus sont repris à ${pct(v)} au lieu de 90 %.`],
    ['bail', 'Bail négocié', '📜', [1, 3], ['port', 'invendus'], [0.1, 0.2], (v) => `Le loyer baisse de ${pct(v)}.`],
    ['vitrine', 'Vitrine du jour', '🎯', [1, 4], ['bail'], [1.7], (v) => `Chaque jour, mets un rayon en vitrine : on le demande ${v.toFixed(1).replace('.', ',')} fois plus.`, 3],
  ]),
  ...branch('equipe', [
    ['recrutement', 'Bouche-à-oreille', '📣', [1, 0], [], [0.5, 1], (v) => (v < 1 ? 'Engager quelqu’un coûte deux fois moins cher.' : 'Engager quelqu’un ne coûte plus rien.')],
    ['formation', 'Formation', '🎓', [0, 1], ['recrutement'], [0.08, 0.16, 0.25], (v) => `Tes employés travaillent ${pct(v)} plus vite.`],
    ['contrat', 'Contrats malins', '✍️', [2, 1], ['recrutement'], [0.08, 0.16, 0.25], (v) => `Les salaires baissent de ${pct(v)}.`],
    ['prevoyance', 'Prévoyance', '🔎', [0, 2], ['formation'], [0.8], (v) => `Les rayonnistes remplissent dès qu’un emplacement descend sous ${pct(v)}, au lieu de 55 %.`],
    ['grande', 'Grande équipe', '🧑‍🤝‍🧑', [2, 2], ['contrat'], [1, 2], (v) => `${v} place${v > 1 ? 's' : ''} de plus pour chaque métier.`],
    ['adjoint', 'Bras droit', '🗂️', [1, 3], ['prevoyance', 'grande'], [0.6], (v) => `Chaque matin, il fait livrer de quoi tenir la journée, d’après les ventes de la veille, avec au plus ${pct(v)} de la caisse.`, 3],
  ]),
  ...branch('quartier', [
    ['adresse', 'Bonne adresse', '📍', [1, 0], [], [0.04, 0.08, 0.12], (v) => `Il passe ${pct(v)} de clients en plus.`],
    ['accueil', 'Accueil chaleureux', '☕', [0, 1], ['adresse'], [3, 6, 9], (v) => `Les clients entrent de meilleure humeur (+${v} points).`],
    ['lynx', 'Œil de lynx', '🕵️', [2, 1], ['adresse'], [0.35, 0.7], (v) => `Il y a ${pct(v)} de voleurs en moins.`],
    ['gout', 'Goût du beau', '🖼️', [0, 2], ['accueil'], [6, 12], (v) => `La décoration peut monter jusqu’à ${24 + v} points d’ambiance au lieu de 24.`],
    ['fernand', 'Copain de Fernand', '🍟', [2, 2], ['lynx'], [175, 0], (v) => (v ? `Fernand te fait ses frites à ${eur(v)}, et elles durent 135 s.` : 'Fernand t’offre tes frites, et elles durent 180 s.')],
    ['coursier', 'Fournisseur officiel', '🚲', [0, 3], ['gout'], [0.15, 0.3], (v) => `Les commandes du quartier rapportent ${pct(v)} de plus.`],
    ['relais', 'Point relais modèle', '🏤', [2, 3], ['fernand'], [30, 60], (v) => `Chaque colis remis rapporte ${eur(70 + v)} au lieu de 0,70 €.`],
    ['legende', 'Institution du quartier', '🏆', [1, 4], ['coursier', 'relais'], [70], (v) => `Ta réputation ne descend plus sous ${v}, et il passe encore 8 % de clients en plus.`, 3],
  ]),
];

const byId = new Map(SKILLS.map((x) => [x.id, x]));
export const findSkill = (id: string) => byId.get(id);
/** Prix pour tout oublier et redistribuer ses points. */
export const UNLEARN_PRICE = 10000;
/** Arbre complet : ce que vaut chaque point en plus (centimes). */
export const POINT_CASH = 50000;
/** Ce que « Institution du quartier » ajoute au passage. */
export const LEGEND_TRAFFIC = 0.08;
