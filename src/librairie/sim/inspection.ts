/** Le contrôle du commerce : l'inspectrice regarde le sol et les rayons. */
import { shortEuros } from './money';
import { DEPTH } from './space';
import { allSlots, emit, level } from './state';
import type { GameState } from './types';

/** Note sur 100 : des rayons garnis, et pas un carton qui traîne dans le magasin. */
export function inspectionScore(s: GameState): number {
  const slots = allSlots(s).filter(({ slot }) => slot.p);
  const empty = slots.filter(({ slot }) => !slot.n).length;
  const mess = Object.values(s.boxes).filter((b) => b.at.k === 'sol' && b.at.z > 0 && b.at.z < DEPTH).length;
  return Math.max(0, Math.round(100 - (slots.length ? (empty / slots.length) * 90 : 60) - mess * 9));
}

export function inspect(s: GameState) {
  const score = inspectionScore(s);
  if (score >= 75) {
    const prize = (60 + level(s) * 12) * 100;
    s.eco.money += prize;
    s.stats.other += prize;
    s.eco.xp += 30;
    s.eco.rep = Math.min(100, s.eco.rep + 4);
    emit(s, 'bravo', { v: prize, t: `L’inspectrice est ravie (${score} sur 100) : prime de ${shortEuros(prize)} et +30 XP.` });
  } else if (score >= 45) emit(s, 'info', { t: `L’inspectrice note ${score} sur 100 : « C’est correct. » Ni prime, ni remarque.` });
  else {
    s.eco.rep = Math.max(0, s.eco.rep - 4);
    emit(s, 'alerte', { t: `L’inspectrice note ${score} sur 100 : cartons au sol ou rayons vides, ça se sait dans le quartier.` });
  }
}
