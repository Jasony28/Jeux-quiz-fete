# 🎙️ Voix premium « Fred » (ElevenLabs) — mise en service

Le narrateur parle avec la voix **Fred** (animateur radio, bibliothèque ElevenLabs).
La clé ElevenLabs n'est **jamais** dans le site : elle est gardée par une petite
fonction Firebase (`functions/index.js`, nom `narratorTts`, région `europe-west1`).

Tant que la fonction n'est pas en ligne (ou si elle refuse / ne répond pas), le jeu
utilise automatiquement la voix naturelle gratuite intégrée (Piper), puis réessaie
Fred 30 s plus tard. Rien ne casse.

## Une seule fois (≈ 10 minutes, faisable sur téléphone)

1. **Formule Blaze** : console Firebase → projet → en bas à gauche « Spark » →
   *Passer à Blaze*. Conseillé : une alerte budgétaire à 5 €. Coût réel attendu :
   quelques centimes par mois (le paiement ElevenLabs est à part).
2. **Clé ElevenLabs** : elevenlabs.io → Developers → API Keys → *Create API key*
   (permission *Text to Speech*). Copiez-la, ne la collez nulle part ailleurs.
3. **Cloud Shell** : ouvrez https://shell.cloud.google.com (même compte Google que
   Firebase) et collez :

   ```bash
   git clone -b claude/gracious-einstein-qgt9e3 https://github.com/Jasony28/Jeux-quiz-fete.git && cd Jeux-quiz-fete/functions && npm ci && cd ..
   npx -y firebase-tools@latest functions:secrets:set ELEVENLABS_API_KEY --project gestion-budgetaire-71b1d
   ```

   Collez la clé ElevenLabs quand elle est demandée (elle ne s'affiche pas, c'est normal),
   répondez `y` si on vous propose d'activer une API. Puis :

   ```bash
   npx -y firebase-tools@latest deploy --only functions --project gestion-budgetaire-71b1d
   ```

   Si Firebase dit que vous n'êtes pas connecté : `npx -y firebase-tools@latest login --no-localhost`,
   ouvrez le lien, copiez le code affiché dans Cloud Shell, puis relancez la commande.

C'est tout : le jeu trouve la fonction tout seul
(`https://europe-west1-gestion-budgetaire-71b1d.cloudfunctions.net/narratorTts`).

## Garde-fous (la fonction est publique)

- n'accepte que les appels du site du jeu (et de `localhost`) ;
- exige le code d'une partie existante créée il y a moins de 48 h ;
- 400 caractères max par phrase ;
- plafonds : 12 000 caractères par partie et 20 000 par jour (compteurs dans
  `ttsUsage/` de la base, invisibles des joueurs).

Par défaut le présentateur ne lit que les questions : environ 900 crédits ElevenLabs par
partie de 12 questions (environ 3 000 en mode « Fred dit tout », réglable dans le panneau 🎙️ Narrateur) ; chaque phrase
déjà dite est gardée sur le PC Hôte (Cache Storage) et sur le serveur, donc jamais
payée deux fois.

## Changer de voix ou de plafonds

`functions/index.js` : `VOICES`, `DEFAULT_VOICE`, `MAX_PER_ROOM_PER_DAY`, `MAX_PER_DAY`,
puis relancer la commande `deploy` ci-dessus.

## Tester en local

`functions/.secret.local` (ignoré par git) : `ELEVENLABS_API_KEY=...`, puis
`npx firebase-tools emulators:start --only functions,database --project demo-gsn`
et lancer le site avec
`VITE_TTS_URL=http://127.0.0.1:5001/demo-gsn/europe-west1/narratorTts`.
