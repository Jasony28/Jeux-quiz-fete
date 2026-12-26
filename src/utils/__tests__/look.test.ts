import { describe, expect, it } from 'vitest';
import { HAIR_COLORS, SKINS, cleanCharacter, defaultCharacter, detectLook, randomCharacter } from '../look';

type Rgb = [number, number, number];
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;

/** Faux portrait : fond gris-bleu, visage, casque de cheveux, plus ou moins long. */
function portrait(skin: string, hair: string | null, { long = false, beard = false } = {}) {
  const size = 100;
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const face = ((x - 50) / 25) ** 2 + ((y - 52) / 38) ** 2 < 1;
      const mane = ((x - 50) / 42) ** 2 + ((y - 40) / 40) ** 2 < 1;
      let c: Rgb = [120, 140, 170];
      if (hair && mane && y < 45) c = rgb(hair);
      if (hair && long && Math.abs(x - 50) < 42 && y >= 30) c = rgb(hair);
      if (face && (y > 27 || !hair)) c = rgb(skin);
      if (hair && beard && face && y > 74) c = rgb(hair);
      data.set([...c, 255], (y * size + x) * 4);
    }
  return { data, width: size, height: size };
}

describe('personnage depuis une photo', () => {
  it('retrouve chaque teinte de peau', () => {
    for (const skin of SKINS) expect(detectLook(portrait(skin, '#1d1714')).skin).toBe(skin);
  });
  it('retrouve les couleurs de cheveux naturelles', () => {
    for (const hair of HAIR_COLORS.slice(0, 9)) expect(detectLook(portrait('#f6cfae', hair)).hairColor).toBe(hair);
  });
  it('distingue court, long et chauve', () => {
    expect(detectLook(portrait('#f6cfae', '#3d271b')).hair).toBe('court');
    expect(detectLook(portrait('#f6cfae', '#3d271b', { long: true })).hair).toBe('long');
    expect(detectLook(portrait('#f6cfae', null)).hair).toBe('chauve');
  });
  it('voit une barbe', () => {
    expect(detectLook(portrait('#f6cfae', '#3d271b', { beard: true })).beard).toBe('courte');
    expect(detectLook(portrait('#f6cfae', '#3d271b')).beard).toBe('aucune');
  });
});

describe('personnage reçu du réseau', () => {
  it('remplace tout ce qui est inconnu', () => {
    expect(cleanCharacter(null)).toEqual(defaultCharacter());
    const c = cleanCharacter({ look: { hair: 'pirate', skin: 'url(x)' }, gear: { tete: 'dos-cape', main: '<script>' } });
    expect(c.look).toEqual(defaultCharacter().look);
    expect(c.gear).toEqual({});
  });
  it('garde un personnage valide', () => {
    for (let i = 0; i < 50; i++) {
      const c = randomCharacter();
      expect(cleanCharacter(c)).toEqual(c);
    }
  });
});
