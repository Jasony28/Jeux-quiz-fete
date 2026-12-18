# 🎄 La Grande Soirée de Noël

Party game familial multijoueur, façon jeux télévisés :
**1 PC hôte branché sur la TV** (`/host`) + **2 à 12 smartphones** comme manettes (`/play?room=CODE`).
Aucune application à installer et aucun compte à créer.

> **Phase 1 (socle jouable)** : Lobby 2–12 joueurs (QR code, avatars uniques, générations, duos, bots `+1` / `+4`),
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

> Les règles sont volontairement ouvertes sur `rooms/{CODE}` (jeu familial, pas de compte) mais valident le
> format du code de salle, des joueurs et des réponses. Les salles ne contiennent aucune donnée sensible.

## Déploiement

Recommandé : **Firebase Hosting** (`npm run deploy`, voir [GUIDE.md](GUIDE.md)) — le site et les règles de la
base sont publiés ensemble. Autres hébergements statiques possibles : **Vercel** (`vercel.json`), **Netlify** (`public/_redirects`) ou **GitHub Pages**
(`dist/404.html` est généré au build pour les routes `/host` et `/play`). Pensez à définir les variables
`VITE_FIREBASE_*` dans l'interface de l'hébergeur.

## Comment jouer

| Touche (PC hôte) | Action |
| --- | --- |
| `Espace` | Suivant (lobby → menu, révélation → question suivante…). Par défaut, le jeu enchaîne tout seul 15 s après la réponse (réglage « Après la réponse » : Auto 10/15/20 s ou Manuel) |
| `P` | Pause repas / reprise (le chrono est mis en pause) |
| `R` | Clore la question et révéler maintenant |
| `M` | Couper / remettre **tout** le son (bruitages + extraits), mémorisé sur le PC |
| `F` | Plein écran |

Une question se clôt automatiquement dès que **tous les joueurs actifs ont répondu** ou à la fin du chrono
(30 / 45 / 60 / 90 s). Après la révélation d'un quiz, l'hôte peut cliquer **✓ Accepter quand même** /
**✗ Refuser** sur les réponses Cash : les bonus vitesse et contre-génération de toute la question sont recalculés.

**Son (PC hôte uniquement, rien ne sort des téléphones)** : les navigateurs bloquent le son tant qu'on n'a pas cliqué.
Cliquez sur **🔈 Activer le son** dans la barre du bas (ou n'importe où sur la page : le son se débloque au premier clic).
Bruitages synthétisés (Web Audio API, aucun fichier) : validation d'un joueur, tic-tac des 10 dernières secondes,
roulement de tambour, bonne / mauvaise réponse, chambrage contre-génération, réactions emoji, fanfare du podium.
Le curseur de la barre du bas règle le volume global (bruitages + extraits).

**Fiabilité le jour J** :
- Chaque téléphone signale sa présence. Un téléphone déconnecté apparaît avec 📵 sur la TV ; au bout de 10 s,
  il n'est plus attendu pour clore la question (batterie vide, appli fermée…). Il revient tout seul en rouvrant la page.
- Sur le téléphone, un bandeau « Connexion perdue… » s'affiche si le réseau décroche ; une réponse refusée par le
  serveur peut être renvoyée.
- Un seul écran Hôte pilote la partie : un 2ᵉ onglet `/host` (ou un 2ᵉ PC) passe en lecture seule, avec un bouton
  « Prendre la main ici ». Un rafraîchissement du PC Hôte reprend la main immédiatement.

**Ambiance** : musique de fond en clochettes (« Jingle Bells », domaine public) dans le lobby, le menu et pendant la
pause repas (bouton 🎶 de la barre du bas). Confettis quand quelqu'un trouve, flèches ▲▼ de progression au classement,
podium dévoilé marche par marche (3ᵉ, 2ᵉ, puis le vainqueur couronné sous les projecteurs avec fanfare).

**Pas de répétition** : le PC hôte mémorise les questions déjà jouées (`localStorage`, clé `usedQuestionIds_{mode}`).
Une question ne revient qu'une fois toutes les autres du paquet posées ; ensuite un nouveau cycle commence
automatiquement, re-mélangé. Le bouton **↺ Réinitialiser l'historique des questions** du menu remet tout à zéro.
Les propositions Carré / Duo sont re-mélangées à chaque question.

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
    │   ├── culture_g.json  generations.json  musique.json  noel_famille.json
    │   └── index.ts
    ├── lib/
    │   ├── backend/             # Firebase RTDB ou mode local (même interface)
    │   ├── room.ts              # création de salle, sessions, helpers joueurs
    │   └── hooks.ts             # useRoom, heure serveur, Wake Lock
    ├── utils/
    │   ├── speedBonus.ts        # bonus vitesse dynamique + rangs (égalités)
    │   ├── fuzzyMatch.ts        # normalisation + Levenshtein
    │   ├── scoring.ts           # résultats quiz / vote, recalcul après arbitrage
    │   ├── musicOrder.ts        # alternance artiste → titre → paroles → année
    │   ├── playlist.ts          # construction des parties, options Carré/Duo mélangées
    │   ├── questionHistory.ts   # historique « déjà jouée » + tirage sans répétition
    │   ├── soundManager.ts      # bruitages Web Audio, mute / volume, déblocage du son
    │   └── shuffle.ts           # mélange Fisher–Yates (déterministe avec graine)
    ├── host/                    # écran TV : moteur (machine à états, bots), écrans, audio
    ├── player/                  # manette mobile : inscription, réponses
    ├── components/ui.tsx        # avatar, chrono, neige, confettis, pause
    └── pages/                   # routes /, /host, /play
```

## Format des fichiers de questions (`src/data/`)

**Quiz** (`culture_g.json`, `generations.json`, `musique.json`) :

```jsonc
{
  "id": "mus_10",                       // unique sur tous les fichiers
  "category": "Cinéma",                 // facultatif
  "question": "En quelle année est sorti « Like a Prayer » de Madonna ?",
  "answer": "1989",
  "acceptedAnswers": ["…"],             // synonymes acceptés en Cash (facultatif)
  "wrongOptions": ["1986", "1991", "1984"],  // 3 mauvaises réponses pour le Carré
  "duoWrongOption": "1991",             // mauvaise réponse pour le Duo
  "numeric": true,                      // facultatif : déduit si la réponse est un nombre
  "hint": "…",                          // indice affiché (facultatif)
  "group": "like-a-prayer",             // facultatif : 2 questions du même groupe (même chanson…) jamais dans la même partie

  "generation": "gen_80_90",            // generations.json uniquement

  "musicType": "annee",                 // musique.json : artiste | titre | paroles | annee
  "lyrics": "Dans les grands _____ verts", // type paroles : le trou est « _____ »
  "yearTolerance": 1,                   // type annee : ±N ans = moitié des points en Cash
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

## Noël en famille : déroulé et jokers

- **Vote / Dossier** : chacun désigne un joueur, avec une justification facultative (40 caractères) affichée en
  bulles à la révélation (sans le nom en mode anonyme).
- **Double Vote** : vote personnel, puis pronostic sur qui aura la majorité.
- **Réponse libre** : chacun écrit (60 caractères), puis les réponses s'affichent anonymement sur la TV
  (2 colonnes jusqu'à 6, 3 colonnes au-delà) et tout le monde vote pour la meilleure — impossible de voter pour
  la sienne. Les auteurs sont révélés ensuite.
- **Jokers** (un seul par manche, chacun utilisable une fois par joueur, désactivables dans le menu) :
  - ✌️ *Double Vote ×2* : ton vote compte double dans le décompte.
  - 🛡️ *Bouclier de Noël* : si la manche te rapporte 0, tu gagnes quand même 50 pts (100 en finale).
  - 🃏 *Coup de Poker* : manche gagnante → points ×2 ; manche à 0 → −75 pts (−150 en finale).
- **Réactions** : 6 emojis sur chaque téléphone (1 envoi / 0,5 s), qui s'envolent sur la TV et disparaissent après 5 s.
- **Trophées de fin** (calculés depuis l'historique de la partie) : Le Télépathe, L'Ennemi Public n°1,
  L'Ange de la Maison, Le Mouton Noir, Le Sniper Familial, Le Couple Fusionnel / Les Deux Étrangers
  (duos de 2 joueurs), La Plume du Réveillon, Le Rapide / L'Escargot.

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
- **Tolérance d'année** (Cash, épreuve *annee*) : moitié des points de base, sans bonus vitesse.
- **Noël en famille** (tout ×2 en manche finale) :

| Action | Normale | Finale |
| --- | --- | --- |
| Vote dans la majorité (égalités incluses) | +100 | +200 |
| Pronostic exact (`vote_double`) | +150 | +300 |
| Vote reçu sur une réponse libre | +60 / vote | +120 / vote |
| Bonus rapidité (si dans la majorité) | +10 à +30 | +20 à +60 |
| Coup de Poker réussi / raté | ×2 / −75 | ×2 / −150 |
| Abstention | 0 (badge Endormi) | 0 |

## Feuille de route

- ~~Bruitages Web Audio API~~ (fait), ~~banque de questions enrichie~~ (fait : 66 cartes famille, 56 Générations,
  53 Culture G, 51 Musique).
- Test grandeur nature Wi-Fi / 4G.
