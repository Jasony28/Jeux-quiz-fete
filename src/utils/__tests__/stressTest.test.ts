import { describe, expect, it } from 'vitest';
import {
  HOST_VIEWS, PLAY_VIEWS, STRESS_COMMENTS, STRESS_FREE_TEXTS, STRESS_NAMES, STRESS_QUIZ, buildHostStressRoom, buildPlayStressRoom,
} from '../../dev/stressTest';
import { NAME_MAX_LENGTH } from '../../config/gameConfig';

describe('stress-test « pires cas »', () => {
  it('12 prénoms de 14 caractères exacts', () => {
    expect(STRESS_NAMES).toHaveLength(12);
    for (const n of STRESS_NAMES) expect([...n]).toHaveLength(NAME_MAX_LENGTH);
  });
  it('12 justifications de 40 car. et 12 réponses libres de 60 car.', () => {
    expect(STRESS_COMMENTS.map((c) => c.length)).toEqual(Array(12).fill(40));
    expect(STRESS_FREE_TEXTS.map((c) => c.length)).toEqual(Array(12).fill(60));
  });
  it('question longue de 150 à 180 caractères avec 4 choix', () => {
    const q = STRESS_QUIZ[0];
    expect(q.question.length).toBeGreaterThanOrEqual(150);
    expect(q.question.length).toBeLessThanOrEqual(180);
    expect([q.answer, ...q.wrongOptions]).toHaveLength(4);
  });
  it('chaque scénario se construit avec 5 et 12 joueurs', () => {
    for (const n of [5, 12]) {
      for (const v of HOST_VIEWS) expect(buildHostStressRoom(v, n).meta).toBeTruthy();
      for (const v of PLAY_VIEWS) expect(buildPlayStressRoom(v, n).meta).toBeTruthy();
    }
  });
});
