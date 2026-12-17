#!/usr/bin/env node
/**
 * Assistant de configuration Firebase.
 *   npm run configure
 * Collez le bloc `const firebaseConfig = {...}` copié depuis la console Firebase,
 * puis l'URL de la Realtime Database. Le script écrit .env et .firebaserc.
 */
import { createInterface } from 'node:readline';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const rl = createInterface({ input: process.stdin, output: process.stdout });
const lines = [];
const ask = (q) => new Promise((res) => rl.question(q, res));

console.log('\n🎄 Configuration Firebase — La Grande Soirée de Noël\n');
console.log('1) Collez votre bloc « const firebaseConfig = { ... } » puis appuyez sur Entrée :\n');

rl.on('line', function onLine(line) {
  lines.push(line);
  if (!/}\s*;?\s*$/.test(line)) return;
  rl.off('line', onLine);
  finish().catch((e) => {
    console.error('❌', e.message);
    process.exit(1);
  });
});

async function finish() {
  const text = lines.join('\n');
  const field = (k) => text.match(new RegExp(`${k}\\s*:\\s*["'\`]([^"'\`]+)["'\`]`))?.[1] ?? '';
  const cfg = {
    apiKey: field('apiKey'),
    authDomain: field('authDomain'),
    databaseURL: field('databaseURL'),
    projectId: field('projectId'),
    storageBucket: field('storageBucket'),
    messagingSenderId: field('messagingSenderId'),
    appId: field('appId'),
  };
  if (!cfg.apiKey || !cfg.projectId) throw new Error('apiKey ou projectId introuvable dans le texte collé.');

  if (!cfg.databaseURL) {
    console.log('\nℹ️  Pas de databaseURL dans ce bloc (normal si la Realtime Database a été créée après l’application).');
    console.log('   Firebase > Realtime Database > Données : copiez l’URL affichée en haut (https://…firebasedatabase.app ou …firebaseio.com).');
    cfg.databaseURL = (await ask(`\n2) URL de la Realtime Database [https://${cfg.projectId}-default-rtdb.europe-west1.firebasedatabase.app] : `)).trim()
      || `https://${cfg.projectId}-default-rtdb.europe-west1.firebasedatabase.app`;
  }
  if (!/^https:\/\/.+(firebasedatabase\.app|firebaseio\.com)\/?$/.test(cfg.databaseURL))
    throw new Error(`URL de base invalide : ${cfg.databaseURL}`);
  cfg.databaseURL = cfg.databaseURL.replace(/\/$/, '');

  const env = [
    '# Généré par « npm run configure »',
    `VITE_FIREBASE_API_KEY=${cfg.apiKey}`,
    `VITE_FIREBASE_AUTH_DOMAIN=${cfg.authDomain}`,
    `VITE_FIREBASE_DATABASE_URL=${cfg.databaseURL}`,
    `VITE_FIREBASE_PROJECT_ID=${cfg.projectId}`,
    `VITE_FIREBASE_STORAGE_BUCKET=${cfg.storageBucket}`,
    `VITE_FIREBASE_MESSAGING_SENDER_ID=${cfg.messagingSenderId}`,
    `VITE_FIREBASE_APP_ID=${cfg.appId}`,
    '',
  ].join('\n');
  if (existsSync('.env') && readFileSync('.env', 'utf8') !== env) writeFileSync('.env.backup', readFileSync('.env'));
  writeFileSync('.env', env);
  // Prioritaire sur .env.production (config du site GitHub Pages) lors de « npm run deploy ».
  writeFileSync('.env.production.local', env);
  writeFileSync('.firebaserc', JSON.stringify({ projects: { default: cfg.projectId } }, null, 2) + '\n');
  console.log(`\n✅ .env, .env.production.local et .firebaserc écrits pour le projet « ${cfg.projectId} ».`);
  console.log('   Étapes suivantes :  npm run dev   (test sur ce PC)   puis   npm run deploy   (mise en ligne)\n');
  rl.close();
}
