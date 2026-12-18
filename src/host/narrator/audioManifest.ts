/**
 * Surcouche MP3 facultative du narrateur.
 *
 * Par défaut le narrateur parle avec la voix du navigateur (Web Speech API).
 * Pour remplacer une réplique par un enregistrement, déposez le fichier dans
 * `public/audio/narrator/` et déclarez-le ici : clé = identifiant de la
 * réplique (`{moment}.{numéro de la variante}`, numéros à partir de 0, voir
 * src/config/narratorLines.ts), valeur = nom du fichier.
 *
 *   'lobby.0': 'bienvenue.mp3',
 *   'final.2': 'victoire.mp3',
 *
 * Seuls les fichiers déclarés sont chargés (aucune erreur 404 dans la console).
 * Les répliques contenant un prénom ou une réponse ({name}, {answer}…) sont
 * toujours lues par la voix du navigateur.
 */
export const NARRATOR_AUDIO: Record<string, string> = {};
