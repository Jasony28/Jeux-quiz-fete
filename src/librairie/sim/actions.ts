/** Ce que le joueur peut faire avec ce qu'il regarde : textes de l'aide et commandes à envoyer. */
import { furnitureDef } from '../data/furniture';
import { type Store, product } from '../data/products';
import { FRIES_PRICE, FRIES_SECONDS } from './commands';
import { euros, shortEuros } from './money';
import type { Target } from './pick';
import { capacity } from './space';
import { heldBox, priceOf, slotRefusal } from './state';
import type { Command, GameState } from './types';

export interface Action {
  label: string;
  cmd?: Command;
  /** Ouvre un écran au lieu d'envoyer une commande. */
  open?: 'prix' | 'chat';
  /** Garder le bouton enfoncé répète l'action. */
  hold?: boolean;
  /** Question posée avant d'agir. */
  sure?: string;
}
export interface Choice { title: string; detail: string; main: Action | null; alt: Action | null; /** Pourquoi rien n'est possible. */ why: string | null }

/** Rayons, en toutes lettres. */
export const STORE_NAMES: Record<Store, string> = { presse: 'journaux et magazines', sec: 'bonbons, papeterie, jouets…', froid: 'boissons fraîches', cartes: 'cartes', livres: 'BD et livres', comptoir: 'billets à gratter et tabac' };
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

export function choiceFor(s: GameState, pid: string, t: Target | null, yaw: number): Choice | null {
  const me = s.players[pid];
  if (!t || !me) return null;
  const box = heldBox(s, pid);
  const parcel = me.hold?.k === 'parcel' ? s.parcels[me.hold.id] : null;
  const say = (title: string, detail = '', main: Action | null = null, why: string | null = null, alt: Action | null = null): Choice => ({ title, detail, main, alt, why });

  switch (t.k) {
    case 'box': {
      const b = s.boxes[t.id];
      if (!b) return null;
      const p = product(b.p);
      const what = p.daily ? `Paquet de ${plural(b.n, 'journal').replace('journals', 'journaux')}` : b.n ? `Carton : ${plural(b.n, 'article')}` : 'Carton vide';
      if (box) return b.at.k === 'sol' ? say(p.name, what, { label: 'Empiler dessus', cmd: { k: 'drop', x: b.at.x, z: b.at.z, r: b.at.r } }) : say(p.name, what, null, 'La place est prise.');
      if (parcel) return say(p.name, what, null, 'Tu as déjà les mains pleines.');
      return say(p.name, what, { label: p.daily ? 'Prendre le paquet' : 'Prendre le carton', cmd: { k: 'take', box: b.id } });
    }
    case 'slot': {
      const f = s.furniture[t.f];
      const slot = f?.s[t.i];
      if (!slot) return null;
      const p = slot.p ? product(slot.p) : null;
      const title = p?.name ?? 'Emplacement libre';
      const detail = p ? `${slot.n} sur ${capacity(p.id, f.t, t.i)} · ${euros(priceOf(s, p.id))}` : `Pour ${furnitureDef(f.t).accepts.map((x) => STORE_NAMES[x]).join(' ou ')}`;
      if (box) {
        const back: Action | null = slot.n && (!box.n || box.p === slot.p) ? { label: 'Reprendre', cmd: { k: 'get', f: f.id, i: t.i }, hold: true } : null;
        if (!box.n) return say(title, detail, null, 'Carton vide : direction la bulle à papier.', back);
        const why = slotRefusal(f, t.i, box.p);
        return say(title, detail, why ? null : { label: `Poser : ${product(box.p).name}`, cmd: { k: 'put', f: f.id, i: t.i }, hold: true }, why, back);
      }
      if (!p) return say(title, detail, null, parcel ? null : 'Prends un carton pour le remplir.');
      const empty: Action | null = slot.n ? null : { label: 'Enlever l’étiquette', cmd: { k: 'unlabel', f: f.id, i: t.i } };
      return p.fixed ? say(title, `${detail}, prix imposé`, null, null, empty) : say(title, detail, { label: 'Changer le prix', open: 'prix' }, null, empty);
    }
    case 'rack': return box ? say('Rayonnage', 'Une place libre', { label: 'Ranger le carton', cmd: { k: 'rack', f: t.f, i: t.i } }) : null;
    case 'parcel': {
      const p = s.parcels[t.id];
      return p ? say(`Colis n° ${p.n}`, 'Attend son propriétaire', { label: 'Prendre le colis', cmd: { k: 'parcel', id: p.id } }) : null;
    }
    case 'colis': return say('Étagère à colis', '', { label: 'Reposer le colis', cmd: { k: 'parcelBack' } });
    case 'till': {
      const till = s.tills[t.f];
      if (!till) return null;
      const waiting = till.queue.length + (till.c ? 1 : 0);
      const detail = waiting ? `${plural(waiting, 'client')} à servir` : 'Personne dans la file';
      if (parcel) return say('Comptoir', detail, { label: `Remettre le colis n° ${parcel.n}`, cmd: { k: 'giveParcel', f: till.id } });
      if (box) return say('Comptoir', detail, null, 'Pose d’abord ton carton.');
      const other = till.by && till.by !== pid ? s.players[till.by]?.name : null;
      return say('Comptoir', detail, other ? null : { label: 'Tenir la caisse', cmd: { k: 'till', f: till.id } }, other ? `${other} tient la caisse.` : null);
    }
    case 'client': {
      const c = s.customers[t.id];
      if (!c) return null;
      const name = c.name.split(' ')[0];
      if (c.step === 'fuit') return say(name, 'File avec des articles impayés !', { label: 'Attraper !', cmd: { k: 'catch', c: c.id } });
      return say(name, 'Lit sans payer', { label: 'Rappeler qu’ici, on achète', cmd: { k: 'shoo', c: c.id } });
    }
    case 'cat': return say('Chat de la librairie', 'Responsable du rayon sieste', { label: 'Caresser', open: 'chat' });
    case 'bin':
      if (box && !box.n) return say('Bulle à papier', 'Papier et carton', { label: product(box.p).daily ? 'Jeter l’emballage' : 'Jeter le carton', cmd: { k: 'trash' } });
      return say('Bulle à papier', 'Papier et carton', null, box ? `Il reste ${plural(box.n, 'article')} dans ton carton.` : 'Reviens avec un carton vide.');
    case 'fritkot': {
      const left = Math.ceil(me.fries - s.env.clock);
      if (left > 0) return say('Fritkot Chez Fernand', `Super-vitesse : encore ${left} s`);
      if (box || parcel) return say('Fritkot Chez Fernand', '', null, 'Il faut les deux mains pour un cornet.');
      return say('Fritkot Chez Fernand', `${FRIES_SECONDS} s de super-vitesse`, { label: `Une grande frite (${shortEuros(FRIES_PRICE)})`, cmd: { k: 'fries' } });
    }
    case 'sign': {
      const { phase } = s.env;
      if (phase === 'matin') return say('Panneau de la porte', 'Fermé pour l’instant', { label: 'Ouvrir le magasin', cmd: { k: 'open' } });
      if (phase === 'ouvert') return say('Panneau de la porte', 'Fermeture à 19 h', { label: 'Fermer plus tôt', cmd: { k: 'close' }, sure: 'Fermer avant 19 h ? Appuie encore une fois.' });
      const left = Object.values(s.customers).filter((c) => c.step !== 'part' && c.step !== 'fuit').length;
      return say('Panneau de la porte', left ? `Encore ${plural(left, 'client')} à servir` : 'Tout le monde est parti', { label: 'Clôturer la journée', cmd: { k: 'endDay' } });
    }
    case 'floor': return box ? say('', '', { label: product(box.p).daily ? 'Poser le paquet ici' : 'Poser le carton ici', cmd: { k: 'drop', x: t.x, z: t.z, r: Math.round(yaw * 100) / 100 } }) : null;
  }
}
