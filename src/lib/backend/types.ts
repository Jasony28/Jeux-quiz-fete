/** Abstraction minimale de la base temps réel (Firebase RTDB ou mode local). */
export interface Backend {
  readonly kind: 'firebase' | 'local';
  subscribe(path: string, cb: (value: unknown) => void): () => void;
  get(path: string): Promise<unknown>;
  set(path: string, value: unknown): Promise<void>;
  /** Mise à jour multi-chemins relative à `path` (ex. { "players/p1/score": 10 }). */
  update(path: string, patch: Record<string, unknown>): Promise<void>;
  remove(path: string): Promise<void>;
  /**
   * Le serveur effacera ces chemins si cette page se ferme ou perd la connexion.
   * Renvoie la fonction qui annule.
   */
  eraseOnDisconnect(paths: string[]): () => void;
  /** Ajoute un enfant sous une clé unique générée (Firebase push : jamais de collision). */
  push(path: string, value: unknown): Promise<void>;
  /** Décalage (ms) entre l'horloge locale et celle du serveur. */
  subscribeServerOffset(cb: (offsetMs: number) => void): () => void;
}
