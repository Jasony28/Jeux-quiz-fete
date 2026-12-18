/** Abstraction minimale de la base temps réel (Firebase RTDB ou mode local). */
export interface Backend {
  readonly kind: 'firebase' | 'local';
  subscribe(path: string, cb: (value: unknown) => void): () => void;
  get(path: string): Promise<unknown>;
  set(path: string, value: unknown): Promise<void>;
  /** Mise à jour multi-chemins relative à `path` (ex. { "players/p1/score": 10 }). */
  update(path: string, patch: Record<string, unknown>): Promise<void>;
  remove(path: string): Promise<void>;
  /** Décalage (ms) entre l'horloge locale et celle du serveur. */
  subscribeServerOffset(cb: (offsetMs: number) => void): () => void;
  /** État de la connexion au serveur (true = connecté). */
  subscribeConnected(cb: (connected: boolean) => void): () => void;
  /**
   * Présence : écrit { online: true } à `path` tant que cet appareil est connecté,
   * et { online: false, at: heure serveur } dès qu'il se déconnecte (même brutalement).
   */
  trackPresence(path: string): () => void;
}
