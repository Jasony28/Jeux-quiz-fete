import { describe, expect, it } from 'vitest';
import { NARRATOR_LINES } from '../../config/narratorLines';
import {
  MAX_READING_MS, cleanSpeech, estimateSpeechMs, fillLine, joinNames, questionText, voiceScore,
} from '../../host/narrator/narrator';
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

  it('5 à 8 variantes par moment clé', () => {
    for (const [key, list] of Object.entries(NARRATOR_LINES)) {
      expect(list.length, key).toBeGreaterThanOrEqual(5);
      expect(list.length, key).toBeLessThanOrEqual(8);
    }
  });
});
