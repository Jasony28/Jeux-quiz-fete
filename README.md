# 🎄 La Grande Soirée de Noël

Party game familial multijoueur, façon jeux télévisés :
**1 PC hôte branché sur la TV** (`/host`) + **2 à 12 smartphones** comme manettes (`/play?room=CODE`).
Aucune application à installer et aucun compte à créer.

> **Phase 1 (socle jouable)** : Lobby 2–12 joueurs (QR code, avatars uniques ou selfie, générations, équipes, bots `+1` / `+4`),
> menu des 4 modes, moteur Quiz **Cash / Carré / Duo + bonus vitesse**, validation approximative (fuzzy) et
> arbitrage par l'hôte, alternance des épreuves du Quiz Musique, pause repas, arrivée tardive et reconnexion automatique.
>
> **Phase 2 (Noël en famille complet)** : les 4 types de manches (`vote_classic`, `vote_double`, `free_text`, `dossier`),
> justifications en bulles, 3 jokers, réactions emoji en direct sur la TV et trophées de fin.

> 👉 **Pour mettre le jeu en ligne pas à pas, suivez [GUIDE.md](GUIDE.md).**

## Démarrage rapide

```bash
npm install
cp .env.example .env    # puis remplir la config Firebase (facultatif pour tester)
npm run dev             # http://localhost:5173
npm test                # tests des utilitaires de calcul
npm run build           # build statique dans dist/
npm run configure       # assistant : colle la config Firebase et écrit .env
npm run deploy          # build + mise en ligne Firebase Hosting + règles
```

**Sans Firebase** (`.env` vide), l'appli tourne en **mode local** : l'état est partagé entre les onglets d'un
même navigateur. Ouvrez `/host` dans un onglet, puis `/play?room=CODE` dans d'autres onglets, ou ajoutez des bots.
Les onglets partagent la session : pour inscrire un 2ᵉ joueur dans le même navigateur, utilisez une fenêtre de
navigation privée ou les bots.

## Configuration Firebase (pour jouer avec de vrais téléphones)

1. Créez un projet sur <https://console.firebase.google.com>, puis une **Realtime Database**
   (région `europe-west1` conseillée).
2. Ajoutez une application Web et copiez sa config dans `.env` (voir `.env.example`).
3. Publiez les règles de `database.rules.json` (console > Realtime Database > Règles, ou
   `firebase deploy --only database`).

Pour développer sans projet Firebase, l'émulateur officiel fonctionne aussi :
`VITE_FIREBASE_EMULATOR=127.0.0.1:9000` (avec `firebase emulators:start --only database`).

> Les règles sont volontairement ouvertes sur `rooms/{CODE}` (jeu familial, compte facultatif) mais valident le
> format du code de salle, des joueurs et des réponses. Les salles ne contiennent aucune donnée sensible.

### Comptes joueurs (Google ou invité)

Les joueurs jouent en **invité** (profil gardé sur l'appareil) ou se connectent avec **Google** (profil retrouvé sur
tous leurs appareils). Le nom, la photo, l'avatar, la couleur et la génération se modifient dans **👤 Mon compte** (`/compte`).
Dans la console Firebase :

1. **Authentication > Sign-in method** : activer **Google**.
2. **Authentication > Settings > Domaines autorisés** : ajouter le domaine du site (ex. `jasony28.github.io`).
3. **Realtime Database > Règles** : ajouter le bloc `profiles` de `database.rules.json`. Sans lui, la connexion marche
   mais le profil reste sur l'appareil.

`profiles/{uid}` n'est lisible et modifiable que par son propriétaire ; l'adresse e-mail n'y est jamais enregistrée.
« Effacer mon profil » n'efface que les données du jeu, pas l'utilisateur Firebase Authentication.
Tests avec les émulateurs : `VITE_FIREBASE_EMULATOR=127.0.0.1:9000` et `VITE_FIREBASE_AUTH_EMULATOR=127.0.0.1:9099`.

## Déploiement

Recommandé : **Firebase Hosting** (`npm run deploy`, voir [GUIDE.md](GUIDE.md)) — le site et les règles de la
base sont publiés ensemble. Autres hébergements statiques possibles : **Vercel** (`vercel.json`), **Netlify** (`public/_redirects`) ou **GitHub Pages**
(`dist/404.html` est généré au build pour les routes `/host` et `/play`). Pensez à définir les variables
`VITE_FIREBASE_*` dans l'interface de l'hébergeur.

## 🎪 Grande Soirée : les jeux s'enchaînent

Au menu, **🎪 Grande Soirée** lance tout le programme d'un seul clic : choisissez 30 min, 1 h ou 2 h.

- Le programme est proposé selon la durée (30 min : Culture G → Musique → Bêtisier → Bluff → finale) ; touchez un jeu
  pour l'ajouter ou le retirer. Le nombre de questions est calculé selon la durée et le nombre de joueurs (estimation).
- Les scores partent de zéro et s'additionnent. Les jeux à petits scores (En famille, Bêtisier, Bluff, photos, selfies)
  comptent double pour peser autant que les quiz.
- Entre deux jeux : classement et annonce du suivant (20 s au moins, ou `Espace`). **⏭ Jeu suivant** abandonne le jeu en cours.
- Dernier jeu : la **grande finale**, 3 questions puis les mises « Tout ou Rien ». Trophées et export portent sur toute la soirée.
- Code : `src/utils/show.ts` (programme), `meta/show` (jeu en cours).

## 🎨 Thèmes

**Noël, Nouvel An, Anniversaire** ou **Toute l'année**, à choisir dans le lobby ou au menu, même en cours de soirée. Le thème change
le décor, les couleurs, les textes et les répliques sur la TV et tous les téléphones. Une nouvelle salle prend celui de la
date (Noël en décembre, Nouvel An du 31 décembre au 6 janvier, neutre sinon).

Hors Noël, les questions de Noël sont écartées au lancement d'un jeu. Pour réserver une question à un thème dans
`noel_famille.json` ou `betisier.json` : `"only": "nouvel_an"` (ou `"anniversaire"`, `"noel"`, `"neutre"`).
Code : `src/config/themes.ts` (textes), `src/index.css` (couleurs), `src/components/Decor.tsx` (décor).

## 🧹 Fin de soirée : rien ne reste en ligne

- **🧹 Terminer la soirée** (podium, lobby ou menu) efface la salle du serveur : scores, réponses et selfies.
  Faites la photo souvenir avant.
- **Nouvelle salle** efface aussi l'ancienne.
- Page de la TV fermée, rechargée ou coupée d'Internet pendant le podium : le serveur efface les selfies tout seul.
- Page fermée à un autre moment : la salle reste (pour pouvoir reprendre la partie). Elle est effacée quand `/host` est rouvert
  sur le même navigateur plus de 24 h après sa création, sauf si une partie est à reprendre.

## Comment jouer

| Touche (PC hôte) | Action |
| --- | --- |
| `Espace` | Suivant (lobby → menu, révélation → question suivante…). Par défaut, le jeu enchaîne tout seul 15 s après la réponse (réglage « Après la réponse » : Auto 10/15/20 s ou Manuel) |
| `P` | Pause repas / reprise (le chrono est mis en pause) |
| `R` | Clore la question et révéler maintenant |
| `M` | Couper / remettre **tout** le son (effets + extraits), mémorisé d'une partie à l'autre |
| `W` | Lancer la **Roue du Père Noël** pour la question suivante (bannière, révélation ou classement) |
| `N` | **Narrateur** ON / OFF (indépendant de `M`) |
| `F` | Plein écran |

Une question se clôt automatiquement dès que **tous les joueurs actifs ont répondu** ou à la fin du chrono
(30 / 45 / 60 / 90 s). Après la révélation d'un quiz, l'hôte peut cliquer **✓ Accepter quand même** /
**✗ Refuser** sur les réponses Cash : les bonus vitesse et contre-génération de toute la question sont recalculés.

### 🧍 Personnages et boutique

Chaque joueur a un **personnage en 3D**, visible dans la salle d'attente et sur le podium. Dans « Mon perso » (accueil, salle d'attente ou `/boutique`) :

- **Mon look** : visage dessiné, vraie tête (selfie) ou avatar. « Depuis ma photo » devine peau et cheveux **sur le téléphone** (`src/utils/look.ts`) ; tout se retouche à la main.
- **Boutique** : 169 objets (`src/config/shop.ts`) payés avec les pièces 🪙 gagnées à la fin de chaque partie.

**Économie** (`src/utils/economy.ts`) : une partie n'est payée qu'une fois. Simulation (famille de 6, 5 parties par soirée) : environ 48 🪙 par partie, 240 par soirée. En « Grande Soirée », chaque jeu terminé est payé, même si l'hôte arrête avant la fin. Un objet commun coûte dès 60, un rare dès 250, un épique dès 700, un légendaire dès 2000. Pour revoir le tableau après un changement de prix :

```bash
VITE_ECONOMY=1 npx vitest run src/utils/__tests__/economy.test.ts --reporter=verbose --disable-console-intercept
```

**Google** : pour retrouver ses pièces sur un autre appareil, il faut publier `database.rules.json` (bloc `wallets`) dans la console Firebase. Sans ça, elles restent sur le téléphone.

**3D et fluidité** (`src/components/character3d/`) : un seul moteur pour tout l'écran, chargé à la demande ; seuls les personnages qui bougent sont redessinés, les autres sont de simples images. 60 images/s au maximum, pause hors écran, netteté réduite si l'appareil ne suit pas, et dessin 2D (`CharacterSvg.tsx`) sans WebGL.

### 🚨 Tricheur

Pendant une partie, l'hôte clique sur **🚨 Tricheur** en bas de l'écran et désigne le joueur. Il continue à jouer, mais il est
retiré du classement final (podium, équipes, trophées, photo souvenir, export) et cité « hors classement ». C'est annulable,
même sur l'écran final. La sanction s'efface quand les scores sont remis à 0.

### Questions sans répétition

Les questions sont tirées au hasard (mélange Fisher–Yates) et le PC hôte **retient celles déjà jouées**
(`localStorage`, clé `usedQuestionIds_{mode}`) : une question n'est pas reposée tant que tout son paquet
n'a pas été joué. Paquet épuisé : les dernières questions jamais jouées sont prises d'abord, complétées par
les plus anciennes, puis un nouveau cycle démarre. Le Quiz Musique tire chaque épreuve (artiste, titre,
paroles) séparément avant de les alterner, le Quiz Rap (artiste, titre, paroles, culture rap) et le Quiz Dessins animés (générique, personnage, réplique) aussi ; l'ordre des propositions Carré / Duo change à chaque partie.
Le menu affiche, pour chaque mode, le nombre de questions jamais jouées et un bouton
**↺ Réinitialiser l'historique des questions** (à utiliser après des parties de test).

### Son

Tous les bruitages sont joués **uniquement sur le PC hôte** (Web Audio, aucun fichier) : validation d'un
joueur, tic-tac des 10 dernières secondes, roulement de tambour du suspense, bonne / mauvaise réponse,
chambrage contre-génération, réactions emoji, transitions et fanfare finale. Les navigateurs bloquent le son
tant qu'on n'a pas cliqué : bouton **🔊 Activer le son** dans le lobby (le son se débloque aussi au premier
clic ou à la première touche). Le curseur en bas à droite règle le volume général (effets + extraits).
Extraits du Quiz Musique : boutons **▶ Relancer / ⏸ Pause** ; un extrait introuvable ou qui ne charge pas
en 8 s fait repasser la question en mode texte, sans bloquer la partie.

### 🎙️ Narrateur vocal (PC Hôte uniquement)

Un présentateur lit les questions, annonce les manches, commente les résultats et appelle les joueurs par leur
prénom (accueil des nouveaux joueurs, plus rapide félicité, chambrage contre-génération, leader, podium).

- **Voix premium « Fred »** (ElevenLabs, par défaut quand elle est en ligne) : la clé reste sur le serveur, dans une
  fonction Firebase (`functions/index.js`) ; le PC Hôte n'envoie que le texte. Mise en service et garde-fous :
  [`docs/VOIX_FRED.md`](docs/VOIX_FRED.md).
- **Ce que dit le présentateur** (panneau 🎙️, économie de crédits ElevenLabs) : *Seulement les questions* (par défaut :
  aucune annonce ni vanne, ≈ 900 crédits par partie de 12 questions), *Fred lit les questions et la voix gratuite dit
  le reste*, ou *Fred dit tout* (≈ 3 000 crédits par partie).
- **Vannes** (modes « reste » et « tout ») : Fred chambre gentiment les joueurs qui se trompent, par leur prénom (erreur seule ou en groupe, série
  de 3 erreurs, poker perdu, joker double gâché, sa propre génération ratée, joueur endormi, lanterne rouge).
  Jusqu'à 30 variantes par situation, tirées sans répétition.
- **Voix naturelle intégrée** (secours gratuit) : synthèse neuronale Piper, voix française « Siwis », calculée
  directement dans le navigateur du PC Hôte (WebAssembly + onnxruntime-web), sans compte ni clé. Le modèle
  (≈ 60-70 Mo) est téléchargé une seule fois à l'ouverture de `/host` puis gardé dans le Cache Storage :
  d'abord la version récente sur Hugging Face, sinon la copie locale `public/tts/` (crédits et licences :
  `public/tts/LISEZMOI.md`). Code : `src/host/narrator/piperVoice.ts`.
- **Repli automatique** sur la voix du navigateur (Web Speech API, voix ⭐ naturelles présélectionnées) si la
  voix intégrée ne peut pas se charger ; on peut aussi choisir une voix du système dans le panneau.
- **Panneau 🎙️ Narrateur** (bas de l'écran, mémorisé) : ON / OFF (touche `N`), choix de la voix, vitesse,
  *Tester la voix*, *Lire les questions*, *Attendre la fin de la lecture avant le chrono* (10 s max. ; le chrono
  reste plein sur la TV et les téléphones pendant la lecture).
- **Zéro cacophonie** : la voix se coupe à chaque changement de phase et sur `Espace`, `R`, `P`, `M`, `N` ; elle
  ne parle jamais pendant un extrait du Quiz Musique ni quand le son est coupé.
- Bouton **🎄 Démarrer la soirée** dans le lobby : débloque le son et lance l'accueil.
- Répliques : `src/config/narratorLines.ts` (5 à 8 variantes par moment). Enregistrements MP3 facultatifs :
  `public/audio/narrator/` + déclaration dans `src/host/narrator/audioManifest.ts`.
- Le code du narrateur est chargé uniquement par `/host` : les téléphones (`/play`) ne le téléchargent jamais.

### v2.0 : Roue du Père Noël, finale Tout ou Rien, souvenirs, sauvegarde

**🎡 Roue du Père Noël** (menu : *Off* / *Manuelle (W)* / *Auto toutes les 5 questions*). En manuel, l'hôte la lance
avec **W** ou le bouton 🎡 du bandeau ; en auto, elle tourne avant les questions 1, 6, 11… L'effet tiré s'applique à
la question suivante (affiché sur la TV et les téléphones). Elle n'est jamais lancée avant la finale Tout ou Rien.

| Effet | Modes | Règle |
| --- | --- | --- |
| 🌟 Points ×2 | tous | Les gains de la question sont doublés (les pertes ne le sont pas) |
| ⚡ Chrono Turbo | tous | 20 s pour répondre (ou le chrono normal s'il est plus court) |
| 🎁 Cadeau empoisonné | quiz | Le(s) premier(s) au classement mise(nt) 200 pts : +200 si juste, −200 sinon (même sans réponse). Sans effet si tout le monde est à égalité |
| 🧝 Immunité du Lutin | quiz | Le(s) dernier(s) au classement double(nt) ses points s'il(s) répond(ent) juste |
| 💰 Cash obligatoire | quiz | Pas de Carré ni de Duo : tout le monde répond en Cash |
| 🕶️ Vote anonyme | Noël en famille | Les votes et les justifications ne sont pas attribués sur la TV |
| 🔄 Échange de Noël | quiz | Le meilleur score de la question (départage : le plus rapide) échange son **total** avec le joueur juste devant lui au classement. Rien s'il est déjà premier |
| 😮‍💨 Tour normal | tous | Rien ne change |

**💣 Finale Tout ou Rien** (quiz, activée par défaut, désactivable dans le menu). Avant la dernière question, chacun
mise 0, 10, 25, 50, 75 ou 100 % (ou au curseur) de son score **sans voir la question** (25 s ; pas de mise = 0 %).
La question rapporte ses points habituels, plus la mise si la réponse est juste, ou moins la mise si elle est fausse
(ou sans réponse) : bonne réponse = mise doublée. La mise est calculée sur le score avant la question ; un score
nul ou négatif ne met rien en jeu.

**👥 Équipes** : dans le lobby (et au menu), chaque téléphone voit les joueurs connectés et peut créer, rejoindre ou
quitter une équipe de 2 à 5 joueurs. Le score d'équipe est la moyenne de ses joueurs actifs ; le classement des équipes
s'affiche à partir de 2 équipes d'au moins 2 joueurs. Stockage : `players/{id}/duoId` (nom) et `teamAt`.

**🥁 Podium à suspense** : 3e, 2e, roulement de tambour, 1er, puis meilleure équipe. Tout est déduit de `meta/finalAt`,
les téléphones attendent la TV. *Espace* affiche directement le résultat.

**📸 Photo souvenir** (écran final, TV et téléphones) : image JPEG avec le podium, toutes les têtes et la date.

**📄 Exporter le résumé** (écran final) : télécharge une page HTML autonome et imprimable (bouton *Imprimer / PDF*)
avec le podium, le classement et les trophées de chacun, les équipes (moyenne par joueur, votes identiques)
et les 3 meilleures justifications (celles qui visaient la personne la plus désignée). Le texte court est aussi copié
dans le presse-papier.

**💾 Sauvegarde automatique** : pendant une partie, le PC hôte enregistre l'état de la salle toutes les 5 s
(`localStorage`, clé `gsn_host_backup`). Si la partie a disparu au rechargement (navigateur fermé, nouvelle salle,
base effacée…), un bandeau **▶ Reprendre la partie en cours** la restaure, **en pause** avec le temps restant :
les téléphones retrouvent leur place, appuyez sur **P** pour repartir. *Ignorer* efface la sauvegarde.

## 📰 Ma Librairie belge (`/librairie`)

Un jeu à part, sans télé ni téléphone : vous tenez une librairie-presse belge **en 3D, à la première personne**, sur
ordinateur (clavier + souris), **seul ou jusqu'à 6 dans le même magasin**.

- **Une journée** (environ 12 minutes) : ranger les journaux du matin, remplir les rayons, ouvrir, encaisser
  (scanner, rendre la monnaie, carte), demander la carte d'identité pour le tabac et les billets à gratter, remettre les
  colis, puis clôturer et lire *Le Bilan du soir*. Un tutoriel accompagne le premier jour.
- **Progresser** : 25 rayons à débloquer (139 articles : bonbons, magazines, boissons, loterie, colis, BD, tabac,
  chocolaterie, fleurs, jeux de société…), 41 meubles à placer soi-même, 3 agrandissements, décor, employés, prix, avis
  des clients, prêt à la banque.
- **Arbre de compétences** (touche **C**) : 36 compétences en 5 branches (Caisse, Rayons, Commerce, Équipe, Quartier).
  Un point à chaque niveau, 1 à 3 par trophée (61 trophées) et un par projet de la place. On peut tout recommencer ; une fois
  l'arbre complet, les points en trop s'échangent contre de l'argent.
- **Le quartier** : 18 voisins passent commande (à déposer au vélo du coursier), 16 imprévus dans la rue, et un terrain
  vague à transformer en place : 10 projets à financer, de la boîte à livres (20 titres rares) à la Statue de la Frite.
- **La Belgique** : 14 villes avec leur clientèle, météo (attention à la drache), 44 fêtes (Saint-Nicolas, Fête
  nationale, rentrée…), fritkot, tram à Bruxelles. Les titres et les marques sont inventés.
- **Commandes** : ZQSD pour marcher, Maj pour courir, **E** ou clic pour agir, **Tab** pour la tablette, **B** pour
  aménager, **M** pour couper le son, **Échap** pour la pause et les réglages (souris, volumes, qualité de l'image).
- **Coop en ligne** : *Échap → Jouer à plusieurs* donne un code de 4 lettres et un lien. À plusieurs :
  - **V** fait signe (une pression devine le bon signe, maintenir ouvre la roue) et pose un repère que tout le monde voit ;
    **T** écrit un message ;
  - **E** sur un ami lui passe le carton qu'on porte, ou « Tope là ! » : 30 s de super-vitesse pour les deux ;
  - **K** choisit un poste (caisse, rayons, livraisons, accueil), chacun avec son avantage ;
  - un défi d'équipe chaque jour, un palmarès chaque soir, et le lendemain commence quand tout le monde est prêt.

  Plus on est, plus il vient de monde. Si l'hôte part, un autre joueur reprend la partie tout seul. Page rechargée ou
  coupure : le menu propose *Retrouver les autres* pendant 4 h, sans retaper le code. La partie passe par
  `rooms/{CODE}/lib`, avec les **mêmes règles Firebase** que le quiz, et s'efface quand tout le monde est parti.
- **Sauvegarde** : automatique, dans le navigateur (`localStorage`). Plusieurs librairies possibles.

Tout le décor, les emballages, les musiques et les sons sont fabriqués par le code : il n'y a aucun fichier à télécharger.
Pour ajouter un article, un meuble, une ville, une fête, une compétence ou un trophée, il suffit d'une ligne dans
`src/librairie/data/`. Les textes s'écrivent avec des espaces ordinaires : `scripts/espaces.ts` rend insécables ceux qui
précèdent « ? », « ! », « : » ou « % » au moment de construire le site.

`npm run build:librairie` prépare aussi une version **solo** sur une page à part (`dist-solo/`), sans connexion ni Firebase.

## Arborescence

```
├── .env.example                 # variables Firebase (VITE_FIREBASE_*)
├── database.rules.json          # règles Realtime Database
├── firebase.json / vercel.json  # déploiement
├── public/_redirects            # SPA Netlify
└── src/
    ├── config/gameConfig.ts     # constantes : joueurs max, chronos, avatars, couleurs, points…
    ├── types.ts                 # types partagés (schéma RTDB, questions, résultats)
    ├── data/                    # questions JSON (à remplacer par vos fichiers complets)
    │   ├── culture_g.json  generations.json  musique.json  noel_famille.json  dessins_animes.json  rap.json
    │   └── index.ts
    ├── lib/
    │   ├── backend/             # Firebase RTDB ou mode local (même interface)
    │   ├── room.ts              # création de salle, sessions, helpers joueurs
    │   ├── hostBackup.ts        # sauvegarde auto de la partie (reprise après rechargement)
    │   └── hooks.ts             # useRoom, heure serveur, Wake Lock
    ├── utils/
    │   ├── speedBonus.ts        # bonus vitesse dynamique + rangs (égalités)
    │   ├── fuzzyMatch.ts        # normalisation + Levenshtein
    │   ├── scoring.ts           # résultats quiz / vote, recalcul après arbitrage
    │   ├── musicOrder.ts        # alternance artiste → titre → paroles
    │   ├── playlist.ts          # construction des parties, options Carré/Duo mélangées
    │   ├── questionHistory.ts   # mémoire des questions déjà jouées (sans répétition)
    │   ├── soundManager.ts      # AudioContext unique : bruitages, volume, coupure
    │   ├── modifiers.ts         # effets de la roue, mises Tout ou Rien, Échange de Noël
    │   ├── exportSummary.ts     # page « souvenirs » imprimable
    │   └── shuffle.ts           # mélange Fisher–Yates (déterministe avec graine)
    ├── host/                    # écran TV : moteur (machine à états, bots), écrans, audio
    ├── player/                  # manette mobile : inscription, réponses
    ├── components/ui.tsx        # avatar, chrono, neige, confettis, pause
    ├── librairie/               # « Ma Librairie belge »
    │   ├── data/                # articles, meubles, villes, calendrier, clients, répliques
    │   ├── sim/                 # règles du jeu, sans affichage (testées avec vitest)
    │   ├── net/                 # coop (hôte, invités, reprise) et sauvegardes
    │   ├── view/                # monde 3D (three.js)
    │   ├── ui/                  # commandes, caisse, tablette, menus, sons
    │   └── solo/                # la même chose sur une page à part, sans connexion
    └── pages/                   # routes /, /host, /play, /librairie
```

## Format des fichiers de questions (`src/data/`)

**Quiz** (`culture_g.json`, `generations.json`, `musique.json`, `rap.json`, `dessins_animes.json`) :

```jsonc
{
  "id": "mus_10",                       // unique sur tous les fichiers
  "category": "Cinéma",                 // facultatif
  "question": "Qui chante « Like a Prayer » ?",
  "answer": "Madonna",
  "acceptedAnswers": ["…"],             // synonymes acceptés en Cash (facultatif)
  "wrongOptions": ["Cyndi Lauper", "Kylie Minogue", "Whitney Houston"],  // 3 mauvaises réponses pour le Carré
  "duoWrongOption": "Cyndi Lauper",            // mauvaise réponse pour le Duo
  "numeric": true,                      // facultatif : déduit si la réponse est un nombre
  "hint": "…",                          // indice affiché (facultatif)

  "generation": "gen_80_90",            // generations.json uniquement

  "musicType": "artiste",               // musique.json : artiste | titre | paroles · dessins_animes.json : generique | personnage | replique · rap.json : artiste | titre | paroles | culture_rap
  "lyrics": "Aux Champs-Élysées… à midi ou à _____", // type paroles : le trou est « _____ »
  "yearTolerance": 1,                   // réponse = une année (facultatif) : ±N ans = moitié des points en Cash (0 = ±2 ans par défaut)
  "itunesId": 83445997,                 // extrait officiel de 30 s (iTunes), joué sur la TV
  "audioQuestion": "Qui chante cette chanson ?", // question posée quand l'extrait est joué
  "audioUrl": "/audio/mon-fichier.mp3", // alternative : votre propre MP3 dans public/audio/
  "clipStartSec": 30, "clipEndSec": 45  // (pour audioUrl uniquement)
}
```

Les extraits ne sont joués que sur le PC hôte. Avec `itunesId`, l'extrait officiel de 30 s est lu en
streaming depuis Apple (aucun fichier stocké dans le projet). Pour trouver l'identifiant d'un morceau :
`https://itunes.apple.com/search?term=stromae+alors+on+danse&entity=song&country=FR` → champ `trackId`.
Sans connexion ou si l'extrait est indisponible, la question d'origine (`question`) est affichée en mode texte.

**Fautes d'orthographe (Cash)** : la réponse est acceptée si elle est proche de la bonne
(accents, articles, majuscules ignorés ; 1 faute jusqu'à 5 lettres, 2 jusqu'à 8, 3 jusqu'à 12…) ou si
elle *se prononce* pareil (« michel jakson », « tamagochi », « stromaé »). Une réponse qui correspond
à une des mauvaises propositions du Carré/Duo est toujours refusée. L'hôte peut toujours arbitrer.

**Noël en famille** (`noel_famille.json`) :

```json
{ "id": "fam_01", "type": "vote_classic", "intensity": "doux", "prompt": "Qui est le plus susceptible de… ?" }
```

- `type` : `vote_classic` (« Qui est le plus susceptible de… ? »), `vote_double` (vote + pronostic de la majorité),
  `free_text` (réponse libre anonyme puis vote) ou `dossier` (« Qui a déjà dit/fait… ? »).
- `intensity` : `doux`, `epice` ou `dossiers` — l'hôte coche les intensités voulues (cumulables) dans le menu.
- `answerPlayerName` (facultatif, type `dossier`) : prénom de la vraie personne, tel que le joueur l'a tapé comme pseudo
  (accents et majuscules ignorés). Si cette personne joue, la manche rapporte **+150** à ceux qui la désignent et la
  vraie réponse s'affiche sur la TV ; sinon la carte se joue au vote majoritaire classique.

  ```json
  { "id": "dos_11", "type": "dossier", "intensity": "dossiers", "prompt": "Qui a déjà raté le train de Noël ?", "answerPlayerName": "Tonton Marc" }
  ```

**Réglages par défaut** (cahier des charges) : 12 questions par partie (5 / 10 / 12 / 16 / 20 / toutes), 4 questions par
génération (3 / 4 / 5 / partie complète), bonus rapidité des votes désactivé, finale ×2.

## Noël en famille : déroulé et jokers

- **Vote / Dossier** : chacun désigne un joueur, avec une justification facultative (40 caractères) affichée en
  bulles à la révélation (sans le nom en mode anonyme).
- **Double Vote** : vote personnel, puis pronostic sur qui aura la majorité.
- **Réponse libre** : chacun écrit (60 caractères), puis les réponses s'affichent anonymement sur la TV
  (2 colonnes jusqu'à 6, 3 colonnes au-delà) et tout le monde vote pour la meilleure — impossible de voter pour
  la sienne. Les auteurs sont révélés ensuite.
- **Jokers** (un seul par manche, chacun utilisable une fois par joueur, désactivables dans le menu) :
  - ✌️ *Double Vote ×2* : ton vote compte double dans le décompte **et** tes points de la manche sont doublés.
  - 🛡️ *Bouclier de Noël* : « Intouchable » — si tu es le plus désigné (égalités incluses), +100 pts (+200 en finale).
  - 🃏 *Coup de Poker* : dans la majorité (ou bonne personne pour un dossier) → points ×2 ; sinon −75 pts (−150 en finale).
  - Jokers utilisables sur *Vote*, *Double Vote* et *Dossier* (pas sur la *Réponse libre*).
- **Réactions** : 6 emojis sur chaque téléphone (1 envoi / 0,5 s), qui s'envolent sur la TV et disparaissent après 5 s.
- **Trophées de fin** (calculés depuis l'historique de la partie) : Le Télépathe, L'Ennemi Public n°1,
  L'Ange de la Maison, Le Mouton Noir, Le Sniper Familial, Le Duo Fusionnel / Les Deux Étrangers
  (équipes de 2 joueurs), La Plume du Réveillon, Le Rapide / L'Escargot.

## 🤡 Le Grand Bêtisier : déroulé

Le mode « pour rire » : pas de bonne réponse, c'est le public qui juge.

1. **La TV affiche une phrase à trou**, par exemple « Le cadeau que personne n'ose ouvrir devant Mamie : ______ ».
   Certaines phrases citent un joueur de la partie (`{joueur}`, `{joueur2}` : pseudos tirés au hasard).
2. **Chacun complète sur son téléphone** (60 caractères). Le bouton **💡 Inspire-moi** donne des pistes, une à
   la fois : deux pistes propres à la phrase, puis des pistes générales (« exagère à fond », « fais un jeu de mots »…).
3. **Défilé** : la TV montre les réponses **une par une, insérées dans la phrase**, anonymes. Le narrateur peut lire
   chaque phrase complétée (panneau Narrateur, « Grand Bêtisier : lire chaque réponse »). `R` passe directement au vote.
4. **Vote** sur les téléphones (pas pour sa propre réponse), puis **révélation** : qui a écrit quoi, et qui a voté pour qui.

- **156 phrases** en 7 thèmes : Noël, Spécial invités, La pire idée, Pubs & titres, Dans leur tête, Inventions,
  et 🌶️ Piquant (20 phrases pour adultes, **désactivées par défaut** : case « Questions piquantes » dans le menu).
- **📸 Vos photos** (facultatif) : dans le menu du Bêtisier, « Ajouter des photos » ; chaque photo devient une manche
  « légende cette photo » (environ 1 manche sur 3). Les photos sont réduites et **restent sur l'ordinateur hôte**
  (IndexedDB du navigateur) : rien n'est mis en ligne, les téléphones reçoivent seulement l'énoncé.
- Fichier : `src/data/betisier.json` — `{ "id", "type": "phrase", "theme", "prompt" (avec « ______ »), "ideas": [2 pistes], "spicy"? }`.

## 🎯 L'Estimation : déroulé

« Combien de… ? » Chacun tape un nombre, sans voir ceux des autres. À la révélation : la réponse, une anecdote et tout le monde
du plus proche au plus loin.

- **Points** : 300, 200 et 100 pour les plus proches. Une place payée pour 2 joueurs, 3 au maximum ; à écart égal, mêmes points.
  Réponse exacte : +200. Tout ×2 en finale (hors Grande Soirée).
- Fichier : `src/data/estimation.json` — `{ "id", "category", "question", "value" (entier), "unit" ou "year": true, "note" }`.

## 🕵️ Qui se cache là ? : déroulé

Le selfie d'un joueur apparaît zoomé, en mosaïque ou flouté, et se dévoile en 30 s. Un seul essai par joueur.
Il faut au moins 3 joueurs avec selfie (les bots comptent, avec leur avatar). Chaque tête passe une fois et
environ la moitié repassent, pour qu'on ne puisse pas deviner par élimination. Les joueurs sans selfie peuvent
répondre mais ne sont jamais cachés. Pendant la question, les selfies sont remplacés par les avatars ailleurs à l'écran.

## 📸 À qui la photo ? : déroulé

1. **Dépôt** : au lancement, chaque joueur choisit 1 à 5 photos de sa galerie (réglage « Photos par joueur »,
   3 par défaut). Le téléphone montre un aperçu (✕ pour retirer), réduit les photos (1024 px, JPEG) puis les envoie.
   La TV affiche qui a fini (✅) ; la partie démarre quand tout le monde a envoyé ses photos (sans limite de temps),
   ou avec `Espace` (photos d'au moins 2 joueurs).
2. **Jeu** : les photos passent sur la TV dans un **ordre 100 % aléatoire**. Chacun choisit sur son téléphone à
   qui appartient la photo. Le propriétaire voit « 🤫 C'est TA photo » et choisit quelqu'un pour brouiller les
   pistes (son choix ne compte pas) : personne ne peut deviner en regardant qui a répondu.
3. **Révélation** après chaque photo : « C'était la photo de… », puis le choix de chaque joueur.

- **Points** : +100 pour le bon propriétaire ; le propriétaire gagne **+50 par joueur piégé** (tout ×2 en finale).
- **Vie privée** : une photo transite par la Realtime Database (`rooms/CODE/photoUploads`) quelques secondes ;
  le PC hôte la récupère (IndexedDB, base `gsn-guess-photos`) et l'efface aussitôt du serveur. Les photos de la
  partie précédente sont effacées du PC au lancement suivant. Le propriétaire de chaque photo n'est jamais
  écrit sur le serveur avant la révélation.

## 🤥 Le Grand Bluff : déroulé

1. **Mensonges** (2 min, +1 min par question en plus) : chaque joueur reçoit sur son téléphone une question **différente**
   avec sa vraie réponse, et invente **2 fausses réponses**. Un mensonge égal à la vérité est refusé.
   La TV affiche qui a fini ; `Espace` n'attend plus les retardataires (dès qu'un joueur a fini).
2. **Questions** : les questions passent une à une, avec 3 propositions (1 vraie, 2 fausses). Tout le monde répond,
   sauf l'auteur, qui garde son sérieux.
3. **Révélation** : la vérité, et qui est tombé dans quel mensonge.

- **Points** : +100 pour la vérité ; l'auteur gagne **+100 par joueur piégé**. Pas de finale ×2 (elle n'avantagerait
  que l'auteur de la dernière question).
- Réglage « Questions par joueur » : 1 (par défaut), 2 ou 3. Il faut au moins 2 joueurs.
- Pas écrit à temps ? Le jeu glisse des fausses réponses toutes prêtes (`decoys`), qui ne rapportent rien à l'auteur.
- Trophée : 🤥 Le Pinocchio d'or.
- Fichier : `src/data/bluff.json` — `{ "id", "category", "prompt", "truth" (courte), "decoys": [3 fausses réponses] }`.

## Barème

| | Cash | Carré | Duo |
| --- | --- | --- | --- |
| Base | 500 | 300 | 100 |

- **Bonus vitesse** (bonnes réponses exactes, triées par heure serveur), réglable dans le menu :
  `round((min + (max − min) × (1 − rang / max(1, joueursActifs − 1))) / 10) × 10`
  - **Doux** (par défaut) : 100 → 30 pts — même le plus lent garde un bonus, l'écart reste faible ;
  - **Fort** (cahier des charges) : 200 → 0 pts ;
  - **Aucun** : pas de bonus.
- **Contre-génération** : +100 pour une bonne réponse sur une question d'une autre génération que la sienne.
- **Tolérance d'année** (Cash, questions marquées `yearTolerance`) : ±N ans, moitié des points de base, sans bonus vitesse.
- **Noël en famille** (tout ×2 en manche finale) :

| Action | Normale | Finale |
| --- | --- | --- |
| Vote dans la majorité (égalités incluses) | +100 | +200 |
| Pronostic exact (`vote_double`) | +150 | +300 |
| Vote reçu sur une réponse libre | +60 / vote | +120 / vote |
| Dossier : bonne personne trouvée (`answerPlayerName`) | +150 | +300 |
| Bonus rapidité (si dans la majorité ; désactivé par défaut) | +10 à +30 | +20 à +60 |
| Double Vote ×2 | vote ×2 et points ×2 | vote ×2 et points ×2 |
| Bouclier de Noël (si le plus désigné) | +100 | +200 |
| Coup de Poker dans la majorité / hors majorité | ×2 / −75 | ×2 / −150 |
| Abstention | 0 (badge Endormi) | 0 |

- **Qui se cache là ?** : +100 pour la bonne tête + bonus rapidité ; +50 à la personne cachée par joueur piégé (×2 en finale).
- **À qui la photo ?** : +100 pour le bon propriétaire ; +50 au propriétaire par joueur piégé (×2 en finale).
- **Grand Bêtisier** : **+100 par vote reçu** (+200 en finale) ; **🏆 Carton plein +200** (+400 en finale) quand
  tous les autres votants ont choisi la même réponse (2 votants minimum).

## Feuille de route

- Fait : bruitages Web Audio API, narrateur vocal.
- Reste : test grandeur nature Wi-Fi / 4G.
