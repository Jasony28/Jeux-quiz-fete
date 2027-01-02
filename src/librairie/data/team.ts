/** Jouer à plusieurs : les signes qu'on se fait et le poste de chacun. */

export type SignId = 'ici' | 'remplir' | 'caisse' | 'voleur' | 'aide' | 'ok' | 'bravo' | 'coucou' | 'tope';
/** Ce que fait le personnage pendant qu'il fait signe. */
export type SignGesture = 'salut' | 'montre' | 'bravo' | 'tope';
/** `mark` : un repère se plante à l'endroit visé, et toute l'équipe le voit à travers les murs. */
export interface Sign { id: SignId; icon: string; label: string; text: string; gesture: SignGesture; mark: boolean }

/** Les huit signes de la roue, dans le sens des aiguilles d'une montre en partant du haut. */
export const SIGNS: Sign[] = [
  { id: 'ici', icon: '👉', label: 'Regarde ici', text: 'Regarde ici !', gesture: 'montre', mark: true },
  { id: 'remplir', icon: '📦', label: 'À remplir', text: 'Il faut remplir ici !', gesture: 'montre', mark: true },
  { id: 'caisse', icon: '🧾', label: 'À la caisse', text: 'Quelqu’un à la caisse !', gesture: 'montre', mark: true },
  { id: 'voleur', icon: '🚨', label: 'Au voleur', text: 'Au voleur !', gesture: 'montre', mark: true },
  { id: 'aide', icon: '🙋', label: 'Un coup de main', text: 'J’ai besoin d’un coup de main !', gesture: 'salut', mark: true },
  { id: 'ok', icon: '👍', label: 'Ça marche', text: 'Ça marche !', gesture: 'salut', mark: false },
  { id: 'bravo', icon: '🎉', label: 'Bravo', text: 'Bravo l’équipe !', gesture: 'bravo', mark: false },
  { id: 'coucou', icon: '👋', label: 'Coucou', text: 'Coucou !', gesture: 'salut', mark: false },
];
/** Main levée, en attendant que l'autre tape dedans : pas dans la roue, on vise son ami. */
const FIVE: Sign = { id: 'tope', icon: '✋', label: 'Tope là', text: 'Tope là !', gesture: 'tope', mark: false };
export const findSign = (id: string): Sign | undefined => (id === 'tope' ? FIVE : SIGNS.find((x) => x.id === id));

/** Durée d'un geste, d'un repère et d'une main levée, en secondes. */
export const GESTURE_TIME = 2.4;
export const MARK_TIME = 9;
export const FIVE_TIME = 6;
/** Super-vitesse gagnée par le premier « Tope là ! » de la journée entre deux joueurs. */
export const FIVE_BOOST = 30;

export type JobId = 'caisse' | 'rayon' | 'livraison' | 'accueil';
export interface Job { id: JobId; icon: string; name: string; text: string }
/** Un avantage par poste, à partir de deux joueurs. On en change quand on veut. */
export const JOBS: Job[] = [
  { id: 'caisse', icon: '🧾', name: 'Caisse', text: 'À ta caisse, les clients patientent 30 % de plus et laissent des pourboires plus gros.' },
  { id: 'rayon', icon: '📚', name: 'Rayons', text: 'Tu ranges les articles 40 % plus vite.' },
  { id: 'livraison', icon: '📦', name: 'Livraisons', text: 'Tu portes un carton de plus et tu marches 10 % plus vite.' },
  { id: 'accueil', icon: '🛎️', name: 'Accueil', text: 'Il vient 8 % de clients en plus, et un voleur attrapé te rapporte le double d’XP.' },
];
export const findJob = (id: string | null | undefined): Job | undefined => JOBS.find((x) => x.id === id);
export const JOB_PATIENCE = 1.3;
export const JOB_TIP = 1.5;
export const JOB_HANDS = 0.4;
export const JOB_LEGS = 0.1;
export const JOB_CROWD = 0.08;
