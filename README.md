# 🎄 La Grande Soirée de Noël

Party game familial multijoueur, façon jeux télévisés :
**1 PC hôte branché sur la TV** (`/host`) + **2 à 12 smartphones** comme manettes (`/play?room=CODE`).
Aucune application à installer et aucun compte à créer.

> **Phase 1 (socle jouable)** : Lobby 2–12 joueurs (QR code, avatars uniques, générations, duos, bots `+1` / `+4`),
> menu des 4 modes, moteur Quiz **Cash / Carré / Duo + bonus vitesse**, validation approximative (fuzzy) et
> arbitrage par l'hôte, alternance des épreuves du Quiz Musique, vote classique de *Noël en famille*,
> pause repas, arrivée tardive et reconnexion automatique.

## Démarrage rapide

```bash
npm install
cp .env.example .env    # puis remplir la config Firebase (facultatif pour tester)
npm run dev             # http://localhost:5173
npm test                # tests des utilitaires de calcul
npm run build           # build statique dans dist/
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

> Les règles sont volontairement ouvertes sur `rooms/{CODE}` (jeu familial, pas de compte) mais valident le
> format du code de salle, des joueurs et des réponses. Les salles ne contiennent aucune donnée sensible.

## Déploiement

Hébergement statique : **Vercel** (`vercel.json`), **Netlify** (`public/_redirects`) ou **GitHub Pages**
(`dist/404.html` est généré au build pour les routes `/host` et `/play`). Pensez à définir les variables
`VITE_FIREBASE_*` dans l'interface de l'hébergeur.

## Comment jouer

| Touche (PC hôte) | Action |
| --- | --- |
| `Espace` | Suivant (lobby → menu, révélation → question suivante…) |
| `P` | Pause repas / reprise (le chrono est mis en pause) |
| `R` | Clore la question et révéler maintenant |
| `M` | Couper / remettre le son des extraits |
| `F` | Plein écran |

Une question se clôt automatiquement dès que **tous les joueurs actifs ont répondu** ou à la fin du chrono
(30 / 45 / 60 / 90 s). Après la révélation d'un quiz, l'hôte peut cliquer **✓ Accepter quand même** /
**✗ Refuser** sur les réponses Cash : les bonus vitesse et contre-génération de toute la question sont recalculés.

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
    │   └── shuffle.ts           # mélange (déterministe avec graine)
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

  "generation": "gen_80_90",            // generations.json uniquement

  "musicType": "annee",                 // musique.json : artiste | titre | paroles | annee
  "lyrics": "Dans les grands _____ verts", // type paroles : le trou est « _____ »
  "yearTolerance": 1,                   // type annee : ±N ans = moitié des points en Cash
  "audioUrl": "/audio/like-a-prayer.mp3",   // ou null : jouable en mode texte
  "clipStartSec": 30, "clipEndSec": 45
}
```

Les extraits MP3 se placent dans `public/audio/` et ne sont joués que sur le PC hôte.

**Noël en famille** (`noel_famille.json`) :

```json
{ "id": "fam_01", "type": "vote_classic", "intensity": "doux", "prompt": "Qui est le plus susceptible de… ?" }
```

`type` : `vote_classic` (Phase 1) — `vote_double`, `free_text`, `dossier` arrivent en Phase 2.
`intensity` : `doux`, `epice` ou `dossiers`.

## Barème

| | Cash | Carré | Duo |
| --- | --- | --- | --- |
| Base | 500 | 300 | 100 |

- **Bonus vitesse** (bonnes réponses exactes, triées par heure serveur) :
  `round(200 × (1 − rang / max(1, joueursActifs − 1)) / 10) × 10`.
- **Contre-génération** : +100 pour une bonne réponse sur une question d'une autre génération que la sienne.
- **Tolérance d'année** (Cash, épreuve *annee*) : moitié des points de base, sans bonus vitesse.
- **Vote classique** : +100 si dans la majorité (égalités incluses), bonus rapidité +10 à +30, tout ×2 en finale.

## Feuille de route

- **Phase 2** : `vote_double`, `free_text` anonyme, `dossier`, justifications, 3 Jokers, réactions emoji,
  trophées de fin.
- **Phase 3** : bruitages Web Audio API, import des vrais fichiers JSON complets, test grandeur nature Wi-Fi / 4G.
