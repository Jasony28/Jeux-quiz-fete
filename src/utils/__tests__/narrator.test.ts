import { describe, expect, it } from 'vitest';
import { NARRATOR_LINES } from '../../config/narratorLines';
import {
  MAX_READING_MS, cleanSpeech, estimateSpeechMs, fillLine, joinNames, narrator, questionText, voiceScore,
} from '../../host/narrator/narrator';
import { pickTease, updateStreaks } from '../../host/narrator/useNarrator';
import { DEFAULT_NARRATOR_SETTINGS } from '../../host/narrator/narrator';
import type { PlayerResult } from '../../types';

const res = (p: Partial<PlayerResult>) => ({ correct: false, asleep: false, chambrage: false, jokerUsed: null, ...p }) as PlayerResult;
const NAMES = { a: 'Mamie', b: 'Lucas', c: 'Chloé', d: 'Tonton' };
import type { PublicQuestion } from '../../types';

describe('narrateur', () => {
  it('nettoie le texte lu : emojis, trous, symboles', () => {
    expect(cleanSpeech('🎤 Trouve l’artiste ! 🎄')).toBe('Trouve l’artiste !');
    expect(cleanSpeech('Dans les grands _____ verts')).toBe('Dans les grands, bip, verts');
    expect(cleanSpeech('Points ×2 : +200 pts')).toBe('Points fois 2 : +200 points');
    expect(cleanSpeech('L’Ennemi Public n°1 « surprise »')).toBe('L’Ennemi Public numéro 1 surprise');
    expect(cleanSpeech('👨‍👩‍👧 🇫🇷')).toBe('');
  });

  it('remplit les variables des répliques', () => {
    expect(fillLine('Bravo {name}, {score} points', { name: 'Mamie', score: 1200 })).toBe('Bravo Mamie, 1200 points');
    expect(fillLine('Bravo {name}')).toBe('Bravo ');
    expect(joinNames(['A', 'B', 'C'])).toBe('A, B et C');
    expect(joinNames(['A'])).toBe('A');
  });

  it('estime la durée de lecture (plafond géré par le moteur)', () => {
    const short = estimateSpeechMs('Qui chante Thriller ?');
    const long = estimateSpeechMs('mot '.repeat(60));
    expect(short).toBeGreaterThan(1000);
    expect(short).toBeLessThan(3000);
    expect(long).toBeGreaterThan(MAX_READING_MS);
    expect(estimateSpeechMs('mot '.repeat(26), 2)).toBeLessThan(estimateSpeechMs('mot '.repeat(26), 1));
    expect(estimateSpeechMs('🎄')).toBe(0);
  });

  it('ne lit pas la question pendant un extrait musical', () => {
    const q = { id: 'x', mode: 'musique', kind: 'quiz', prompt: 'Complète', lyrics: 'Il était un _____', eligible: {} } as PublicQuestion;
    expect(questionText(q)).toBe('Complète Il était un _____');
    expect(questionText({ ...q, audioUrl: 'https://x/y.m4a' })).toBe('');
  });

  it('préfère les voix françaises naturelles', () => {
    expect(voiceScore({ name: 'Microsoft Denise Online (Natural) - French', lang: 'fr-FR' }))
      .toBeGreaterThan(voiceScore({ name: 'eSpeak French', lang: 'fr-FR' }));
    expect(voiceScore({ name: 'Google français', lang: 'fr-FR' })).toBeGreaterThan(voiceScore({ name: 'Thomas', lang: 'fr-CA' }) - 100);
    expect(voiceScore({ name: 'Samantha', lang: 'en-US' })).toBe(-1);
  });

  it('au moins 5 variantes par moment clé, sans doublon', () => {
    for (const [key, list] of Object.entries(NARRATOR_LINES)) {
      expect(list.length, key).toBeGreaterThanOrEqual(5);
      expect(new Set(list).size, key).toBe(list.length);
    }
  });

  it('beaucoup de vannes différentes pour les mauvaises réponses', () => {
    expect(NARRATOR_LINES.wrongOne.length).toBeGreaterThanOrEqual(25);
    expect(NARRATOR_LINES.wrongMany.length).toBeGreaterThanOrEqual(12);
    for (const l of NARRATOR_LINES.wrongOne) expect(l).toContain('{name}');
    for (const l of NARRATOR_LINES.wrongMany) expect(l).toContain('{names}');
  });

  it('aucune répétition avant d’avoir entendu toutes les vannes', () => {
    const n = NARRATOR_LINES.wrongOne.length;
    const heard = Array.from({ length: n }, () => narrator.line('wrongOne', { name: 'Mamie' }).text);
    expect(new Set(heard).size).toBe(n);
    // Et pas deux fois de suite la même au changement de « sac ».
    for (let k = 0; k < 200; k++) {
      const a = narrator.line('test').text;
      const b = narrator.line('test').text;
      expect(a).not.toBe(b);
    }
  });
});

describe('vannes du narrateur', () => {
  it('vanne le seul joueur qui s’est trompé', () => {
    const t = pickTease({ a: res({ correct: true }), b: res({}) }, NAMES);
    expect(t).toEqual({ key: 'wrongOne', vars: { name: 'Lucas' } });
  });

  it('vanne un groupe (3 prénoms max.)', () => {
    const t = pickTease({ a: res({ correct: true }), b: res({}), c: res({}), d: res({}) }, { ...NAMES, e: 'Papi' });
    expect(t?.key).toBe('wrongMany');
    expect(t?.vars.names.split(/, | et /).length).toBe(3);
  });

  it('priorités : poker perdu > joker double > génération', () => {
    expect(pickTease({ a: res({ correct: true }), b: res({ jokerUsed: 'double' }), c: res({ jokerUsed: 'poker' }) }, NAMES)?.key).toBe('pokerLost');
    expect(pickTease({ a: res({ correct: true }), b: res({ jokerUsed: 'double' }), c: res({ chambrage: true }) }, NAMES)?.key).toBe('doubleLost');
    expect(pickTease({ a: res({ correct: true }), b: res({}), c: res({ chambrage: true }) }, NAMES)).toEqual({ key: 'chambrage', vars: { name: 'Chloé' } });
  });

  it('série de 3 erreurs', () => {
    const streaks = new Map<string, number>();
    const round = { a: res({ correct: true }), b: res({}) };
    for (let i = 0; i < 3; i++) updateStreaks(round, streaks);
    expect(pickTease(round, NAMES, streaks)).toEqual({ key: 'wrongStreak', vars: { name: 'Lucas' } });
    updateStreaks({ b: res({ correct: true }) }, streaks);
    expect(streaks.get('b')).toBe(0);
  });

  it('endormi si personne ne s’est trompé', () => {
    expect(pickTease({ a: res({ correct: true }), b: res({ asleep: true }) }, NAMES)).toEqual({ key: 'asleep', vars: { name: 'Lucas' } });
  });

  it('rien si tout le monde a juste ; personne n’a trouvé = réplique dédiée', () => {
    expect(pickTease({ a: res({ correct: true }), b: res({ correct: true }) }, NAMES)).toBeNull();
    expect(pickTease({ a: res({}), b: res({}) }, NAMES)).toBeNull();
  });
});

describe('économie de crédits', () => {
  it('par défaut, le présentateur ne lit que les questions', () => {
    expect(DEFAULT_NARRATOR_SETTINGS.scope).toBe('questions');
  });
});
