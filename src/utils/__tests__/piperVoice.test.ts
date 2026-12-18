import { describe, expect, it } from 'vitest';
import config from '../../../public/tts/fr-siwis-medium.onnx.json';
import { encodeWav, phonemesToIds, splitSentences } from '../../host/narrator/piperVoice';

describe('voix naturelle (Piper)', () => {
  it('convertit les phonèmes avec la table du modèle (identique à Piper)', () => {
    // « Bravo ! » phonémisé par espeak-ng : b ʁ a v ˈ o !
    const ids = phonemesToIds(['b', 'ʁ', 'a', 'v', 'ˈ', 'o', '!'], config.phoneme_id_map);
    expect(ids).toEqual([1, 0, 15, 0, 94, 0, 14, 0, 34, 0, 120, 0, 27, 0, 4, 0, 2]);
  });

  it('ignore les phonèmes inconnus du modèle', () => {
    const ids = phonemesToIds(['b', 'ɔ', '\u0303'], config.phoneme_id_map);
    expect(ids).toEqual([1, 0, 15, 0, 54, 0, 2]);
  });

  it('découpe en phrases et recolle les morceaux trop courts', () => {
    expect(splitSentences('Bravo ! Vous gagnez cent points. Question suivante ?')).toEqual([
      'Bravo ! Vous gagnez cent points.',
      'Question suivante ?',
    ]);
    expect(splitSentences('Sans ponctuation')).toEqual(['Sans ponctuation']);
  });

  it('encode un WAV 16 bits mono valide', () => {
    const wav = new DataView(encodeWav(new Float32Array([0, 1, -1, 0.5]), 22050));
    expect(wav.byteLength).toBe(44 + 8);
    expect(String.fromCharCode(wav.getUint8(0), wav.getUint8(1), wav.getUint8(2), wav.getUint8(3))).toBe('RIFF');
    expect(wav.getUint32(24, true)).toBe(22050);
    expect(wav.getInt16(46, true)).toBe(32767);
    expect(wav.getInt16(48, true)).toBe(-32768);
  });
});
