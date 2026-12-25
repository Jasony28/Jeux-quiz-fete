# 🎄 Guide : mettre le jeu en ligne (≈ 15 minutes)

Ce guide part de zéro. Il vous faut un PC avec **Node.js 20+** (<https://nodejs.org>, version LTS)
et un compte Google.

---

## Étape 1 — Créer un projet Firebase dédié au jeu

> ⚠️ N'utilisez pas un projet existant (par exemple une appli de budget) : les règles du jeu
> bloqueraient sa base de données.

1. Allez sur <https://console.firebase.google.com> → **Ajouter un projet**.
2. Nom : par exemple `soiree-noel`. Google Analytics : **désactivé** (inutile ici). → **Créer le projet**.

## Étape 2 — Créer la Realtime Database (et pas « Firestore »)

1. Menu de gauche : **Créer** (ou *Build*) → **Realtime Database** → **Créer une base de données**.
2. Emplacement : **Belgique (europe-west1)** → Suivant.
3. Règles de sécurité : **Démarrer en mode verrouillé** → **Activer**.
4. En haut de l'onglet **Données**, une URL s'affiche, du type
   `https://soiree-noel-default-rtdb.europe-west1.firebasedatabase.app` → **copiez-la**.

## Étape 3 — Déclarer l'application Web

1. Roue dentée ⚙️ (à côté de « Vue d'ensemble du projet ») → **Paramètres du projet**.
2. En bas, **Vos applications** → icône **`</>`** (Web).
3. Surnom : `soiree-noel`. **Ne cochez pas** Firebase Hosting ici. → **Enregistrer l'application**.
4. Firebase affiche un bloc `const firebaseConfig = { ... };` → **copiez ce bloc**.

## Étape 4 — Configurer le projet sur votre PC

Dans un terminal, dans le dossier du jeu :

```bash
npm install
npm run configure
```

- Collez le bloc `firebaseConfig` copié à l'étape 3, puis **Entrée**.
- Quand il vous demande l'URL de la Realtime Database, collez celle de l'étape 2, puis **Entrée**.

Le script crée le fichier `.env` (et `.firebaserc`). Rien d'autre à modifier.

## Étape 5 — Tester sur votre PC

```bash
npm run dev
```

Ouvrez <http://localhost:5173/host>. La barre en bas de l'écran doit indiquer **Firebase**.

- ⚠️ « **Firebase refuse l'accès** » : les règles ne sont pas encore publiées → l'étape 6 les publie.
  (Pour tester avant, collez le contenu de `database.rules.json` dans Realtime Database → **Règles** → **Publier**.)
- ⚠️ « **Firebase ne répond pas** » : l'URL de la base est fausse → relancez `npm run configure`.

Pour tester avec un vrai téléphone sur le même Wi-Fi, ouvrez sur le téléphone l'adresse « Network »
affichée par `npm run dev` (ex. `http://192.168.1.20:5173/play`). Le QR code, lui, ne fonctionnera
vraiment qu'une fois le site en ligne (étape 6).

## Étape 6 — Mettre en ligne (site + règles en une commande)

```bash
npm run firebase -- login      # une seule fois : connexion à votre compte Google
npm run deploy
```

À la fin, Firebase affiche l'adresse du jeu : **`https://soiree-noel.web.app`** (selon le nom du projet).

- Si Firebase demande d'activer Hosting : dans la console, **Créer → Hosting → Commencer**, puis relancez
  `npm run deploy` (pas besoin de suivre les commandes qu'il propose).
- Après chaque modification (nouvelles questions, etc.) : `npm run deploy` à nouveau.

---

## Le soir de la fête

1. **PC branché sur la TV** (HDMI) : ouvrez `https://<votre-projet>.web.app/host`, puis touche **F** (plein écran).
2. **Chaque invité** scanne le QR code avec l'appareil photo de son téléphone (ou va sur
   `…web.app/play` et tape le code à 4 lettres).
3. **Espace** pour passer au menu, choisissez un jeu, **Lancer**.

| Touche | Action |
| --- | --- |
| `Espace` | Suivant (sinon le jeu enchaîne tout seul après la réponse, réglable dans le menu) |
| `P` | Pause repas |
| `R` | Révéler tout de suite |
| `M` | Couper / remettre tout le son |
| `W` | Lancer la Roue du Père Noël (effet pour la question suivante) |
| `N` | Narrateur ON / OFF |
| `F` | Plein écran |

Astuces :
- Un téléphone qui se verrouille ou se recharge **retrouve sa place** tout seul.
- Un retardataire peut scanner à tout moment : il joue dès la question suivante.
- Testez la veille avec les boutons **+1 bot / +4 bots** du lobby.
- Le PC hôte doit rester sur la page : un rafraîchissement reprend la même salle. Si la partie a été perdue,
  un bandeau **▶ Reprendre la partie en cours** la restaure en pause (touche **P** pour repartir).
- À la fin, **📸 Exporter le résumé** télécharge une page souvenirs à imprimer ou à envoyer à la famille.
- Les règles Firebase ont changé en v2 (mises de la finale) : republiez-les avec `npm run deploy`
  (ou collez `database.rules.json` dans Realtime Database > Règles).
- Cliquez sur **🎄 Démarrer la soirée** dans le lobby (son + narrateur), puis réglez le volume de la TV (les téléphones restent muets).
- **Narrateur** : une voix naturelle est intégrée au jeu, rien à installer. Ouvrez l'écran Hôte quelques minutes avant
  la soirée (connexion internet) : la voix se télécharge une seule fois (≈ 1 min), ensuite elle démarre en 1-2 s.
  Bouton **🎙️ Narrateur** en bas de l'écran : état du téléchargement, voix, vitesse, *Tester la voix*.
- Si vous avez fait des parties de test, cliquez sur **↺ Réinitialiser l'historique des questions** dans le menu
  juste avant le réveillon : toutes les questions redeviennent « jamais jouées ».

## Plusieurs quiz à la suite

Menu → **🎯 Multi-quiz** → touchez les jeux dans l'ordre où vous voulez y jouer → Lancer. Chaque quiz a son
classement, et le classement total de tous les quiz s'affiche à la fin.

## Le Grand Bêtisier avec vos photos

Avant la soirée, sur l'ordinateur qui affiche la TV : menu → **🤡 Le Grand Bêtisier** → **➕ Ajouter des photos**
(photos de famille, de soirées, d'animaux…). Elles restent sur cet ordinateur et ne sont jamais mises en ligne.
Survolez une miniature puis ✕ pour en retirer une.

## Les équipes

Dans le lobby, chacun touche **Créer une équipe** ou **Rejoindre** sur son téléphone (2 à 5 joueurs, facultatif).
Le score d'équipe est la moyenne par joueur. Il faut au moins 2 équipes pour avoir un classement.

## Qui se cache là ?

Menu → **🕵️ Qui se cache là ?** → Lancer. Il faut au moins 3 joueurs avec un selfie : à l'inscription, ou plus tard
avec le bouton « 🤳 Ajouter mon selfie » du téléphone (tant que la partie n'est pas lancée).

## À qui la photo ?

Menu → **📸 À qui la photo ?** → Lancer. Chacun choisit ses photos sur son téléphone (bouton « Choisir dans ma
galerie »). Conseil à donner aux joueurs : des photos surprenantes (elles rapportent des points si personne ne
devine), mais pas trop privées : elles s'affichent en grand sur la TV.

## Ajouter vos propres questions

Remplacez les fichiers de `src/data/` (`culture_g.json`, `generations.json`, `musique.json`,
`noel_famille.json`, `betisier.json`) en respectant le format décrit dans le `README.md`, puis `npm run deploy`.
Extraits musicaux : ajoutez `"itunesId"` (identifiant iTunes du morceau, voir le `README.md`) — l'extrait officiel est joué automatiquement sur la TV. Le son sort de l'ordinateur hôte : vérifiez le bouton 🔊 en bas de l'écran et le volume de la TV.
