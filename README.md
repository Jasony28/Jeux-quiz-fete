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
>
> **Phase 3 (prêt pour le soir J)** : bruitages synthétisés (Web Audio API, aucun fichier son), vibrations sur
> les téléphones, validateur des fichiers de questions (`npm run check:data`), présence en temps réel
> (téléphone déconnecté signalé sur la TV) et mode « émulateur » pour une répétition avec de vrais téléphones.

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

## Importer vos vraies questions

1. Remplacez les fichiers de `src/data/` (`culture_g.json`, `generations.json`, `musique.json`,
   `noel_famille.json`) par vos versions complètes, en gardant le format ci-dessous.
2. Déposez les extraits audio du Quiz Musique dans `public/audio/` et référencez-les par `"audioUrl": "/audio/xxx.mp3"`.
3. Lancez **`npm run check:data`** : le rapport liste le nombre de questions par fichier, les **erreurs**
   (id en double, champ manquant, mauvaise réponse identique à la bonne, fichier audio introuvable, trou `___`
   absent des paroles…) et les **avertissements** (question trop longue pour la TV, moins de 3 questions pour
   une génération…). Le build n'est pas bloqué par les avertissements, mais corrigez toutes les erreurs.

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

- **Bonus vitesse** (bonnes réponses exactes, triées par heure serveur) :
  `round(200 × (1 − rang / max(1, joueursActifs − 1)) / 10) × 10`.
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

## Design system & cadrage

- Tokens centralisés dans `src/index.css` (`@theme`) : vert sapin nuit `#0e241d`, crème `#fdf7ea`, or `#e6b85c`,
  canneberge `#d94e4e`, vert succès `#3ca374`, bleu glacier `#2e86ab`. Difficultés : **Cash = or**, **Carré = bleu**, **Duo = vert**.
- Polices auto-hébergées (fonctionnent sans Internet) : **Outfit** (titres / questions) et **Plus Jakarta Sans** (interface).
  Tous les chronos, compteurs et scores sont en chiffres tabulaires.
- **TV `/host`** : `h-screen w-screen overflow-hidden`, marge de sécurité HDMI `4vw / 3vh`, 3 zones fixes
  (barre haute : mode + Q x/y · chrono · icônes ; centre `flex-1 min-h-0` ; bandeau joueurs 1 rangée ≤ 6, 2 × 6 au-delà).
  Les blocs à contenu variable sont enveloppés dans `<AutoFit>` qui réduit légèrement le contenu au lieu de faire défiler.
- **Mobile `/play`** : `h-[100dvh]`, zones de sécurité iOS/Android, seule la zone centrale défile, bouton principal
  toujours ancré en bas, boutons ≥ 52 px, champs ≥ 16 px (pas de zoom Safari). Raccourci TV `N` : neige on/off.
- `prefers-reduced-motion` : animations réduites, neige et confettis masqués.

## Stress-test « pires cas » (à désactiver le soir J)

12 bots aux prénoms de **14 lettres** (`Jean-Alexandre`, `Marie-Caroline`…), question de ~170 caractères, 4 choix longs,
paroles longues, 12 justifications de 40 caractères, 12 réponses libres de 60 caractères, scores `12 450 pts` / `0 pt` / `−150 pts`.

- **Aperçu instantané** (aucune écriture en base, sélecteur de phase flottant en bas à gauche) :
  `/host?stressTest=1&view=lobby&players=12` — vues : `lobby`, `lobby-empty`, `menu`, `intro`, `intro-music`,
  `question-quiz`, `question-music`, `question-vote`, `question-free-write`, `question-free-vote`, `suspense`,
  `reveal-quiz`, `reveal-vote`, `reveal-double`, `reveal-free`, `leaderboard`, `final`, `pause`.
- **Manette** : `/play?stressTest=1&view=vote&players=12` — vues : `join`, `code`, `full`, `reconnect`, `waiting`,
  `intro`, `difficulty`, `cash`, `carre`, `duo`, `music`, `vote`, `vote-double`, `vote-comment`, `free-write`,
  `free-vote`, `submitted`, `suspense`, `reveal-quiz`, `reveal-vote`, `leaderboard`, `pause`.
- **Partie réelle stressée** : `/host?stressTest=1` → bouton **Stress-test 12 bots** dans le Lobby ; les questions
  sont remplacées par les questions « pires cas » et les bots écrivent des textes de longueur maximale.
- **Le soir J** : n'utilisez pas `?stressTest=1`, ou désactivez-le définitivement avec
  `STRESS_TEST_ALLOWED = false` dans `src/config/gameConfig.ts`.

## Tester sur un vrai téléphone

- **Aperçus stress-test (sans Firebase)** : `npm run dev`, puis sur le téléphone (même Wi-Fi) ouvrez l'adresse
  *Network* affichée par Vite, ex. `http://192.168.1.20:5173/play?stressTest=1&view=vote&players=12`.
- **Android en USB** : activez *Options pour les développeurs > Débogage USB*, branchez le téléphone, puis
  `adb reverse tcp:5173 tcp:5173` et ouvrez `http://localhost:5173/...` dans Chrome sur le téléphone.
  Sur le PC, `chrome://inspect` permet d'inspecter la page du téléphone.
- **iPhone** : Réglages > Safari > Avancé > *Inspecteur web*, puis Safari sur Mac > menu Développement.
- **Partie complète PC + téléphones** : le mode local ne partage l'état qu'entre onglets d'un même navigateur ;
  pour jouer avec de vrais téléphones, configurez Firebase (`.env`).

## Bruitages & vibrations

- La TV joue des bruitages synthétisés (arrivée d'un joueur, début de question, tic-tac des 10 dernières secondes,
  réponse reçue, roulement de tambour, révélation, fanfare, réactions). Les navigateurs bloquent le son tant
  qu'on n'a pas cliqué : cliquez sur **« Activer le son »** (en haut à droite) au début de la soirée.
- Bouton haut-parleur (ou touche **M**) = couper tout le son de la TV ; menu > *Bruitages (TV)* = garder les
  extraits musicaux mais couper les bruitages. Le volume baisse tout seul pendant un extrait du Quiz Musique.
- Les téléphones Android vibrent à chaque nouvelle question et au résultat (iPhone : pas d'API de vibration).

## Test grandeur nature (répétition avant le soir J)

**Sans projet Firebase** (PC + vrais téléphones sur le même Wi-Fi) — nécessite Java 21+ :

```bash
npx firebase-tools@14 emulators:start --only database --project demo-noel
```

```bash
npm run dev:lan
```

Ouvrez `/host` sur le PC **via son adresse Wi-Fi** (l'adresse *Network* affichée par Vite, ex.
`http://192.168.1.20:5173/host`) pour que le QR code soit joignable par les téléphones. Autorisez les ports
5173 et 9000 dans le pare-feu du PC si besoin.

**Avec Firebase** (configuration réelle, y compris en 4G) : `npm run build`, déployez, et testez sur l'URL publique.

Checklist (à faire une fois en conditions réelles, TV branchée) :

- [ ] 4 téléphones ou plus rejoignent via le QR code ; au moins un en **4G** (Wi-Fi coupé).
- [ ] Couper le Wi-Fi d'un téléphone pendant une question : le téléphone affiche « Reconnexion… », la TV
  affiche une pastille rouge sur son avatar (« Hors ligne » dans le lobby). Le remettre : la réponse part.
- [ ] Verrouiller un téléphone 1 min puis le rouvrir : il revient sur la bonne question sans se réinscrire.
- [ ] Recharger la page d'un téléphone en pleine question : retour direct sur la question.
- [ ] Le son de la TV (bruitages + extraits musique) passe bien sur les enceintes ; volume réglé.
- [ ] Mettre en pause (touche **P**) puis reprendre : le chrono repart d'où il était.
- [ ] `npm run check:data` sans erreur avec les vraies questions.
- [ ] Le soir J : `STRESS_TEST_ALLOWED = false` dans `src/config/gameConfig.ts`.

> Bon à savoir : si un téléphone perd le réseau sans prévenir (tunnel, mode avion brutal), Firebase peut mettre
> jusqu'à ~1 minute à le marquer « hors ligne » sur la TV. Les réponses envoyées hors connexion sont mises en
> attente et partent dès le retour du réseau (si le chrono n'est pas écoulé).

Test automatisé équivalent effectué sur émulateur (TV + 4 téléphones en Wi-Fi, 4G, 4G faible et 3G lente,
coupures et rechargement) : inscription en 0,3 s (Wi-Fi) à 7 s (3G lente, premier chargement), question reçue
au même instant sur tous les téléphones, coupures détectées et rattrapées, aucune erreur JavaScript.

## Feuille de route

- ~~Phase 3~~ : bruitages, validateur de données, présence temps réel et test réseau — fait. Reste à déposer les
  vrais fichiers de questions complets et à faire la répétition en conditions réelles (checklist ci-dessus).
