import { describe, expect, it } from 'vitest';
import { AVATARS, GENERATIONS, NAME_MAX_LENGTH, PLAYER_COLORS } from '../../config/gameConfig';
import { PROFILE_PHOTO_MAX, cleanProfile, firstName } from '../profile';

describe('profil joueur', () => {
  it('garde un profil valide', () => {
    const p = { name: 'Mamie Jo', avatar: AVATARS[1].id, color: PLAYER_COLORS[2], generation: GENERATIONS[0].id, photo: 'data:image/jpeg;base64,AAAA' };
    expect(cleanProfile(p)).toEqual(p);
  });
  it('écarte les données inconnues ou invalides', () => {
    expect(cleanProfile(null)).toEqual({});
    expect(cleanProfile({ name: '  ', avatar: 'dragon', color: 'red', generation: 'x', photo: 'https://ailleurs/x.jpg', email: 'a@b.c' })).toEqual({});
    expect(cleanProfile({ photo: `data:image/jpeg;base64,${'A'.repeat(PROFILE_PHOTO_MAX)}` })).toEqual({});
    expect(cleanProfile({ name: 'x'.repeat(50) }).name).toHaveLength(NAME_MAX_LENGTH);
  });
  it('ne prend que le prénom du compte Google', () => {
    expect(firstName('Marie Dupont')).toBe('Marie');
    expect(firstName(null)).toBe('');
  });
});
