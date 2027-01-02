/** Onglet du quartier : les commandes des voisins et ce qui se passe dans la rue. */
import { happeningOf } from '../data/happenings';
import { findNeighbour } from '../data/neighbours';
import { product } from '../data/products';
import { shortEuros } from '../sim/money';
import { REQUESTS_FROM, requestCash, stillWanted } from '../sim/requests';
import { level, stockOf } from '../sim/state';
import type { GameState, Request } from '../sim/types';
import { Btn, Jauge, Photo } from './bits';
import { pluriel } from './hooks';
import type { Play } from './play';

const deadline = (s: GameState, r: Request) => (r.due <= s.env.day ? 'Ce soir, dernier délai' : r.due === s.env.day + 1 ? 'Jusqu’à demain soir' : `Encore ${r.due - s.env.day} jours`);

/** Ce qui se passe aujourd'hui et demain dans la rue. */
export function Rue({ s }: { s: GameState }) {
  const days = [0, 1].flatMap((k) => { const h = happeningOf(s.shop.seed, s.shop.start, s.env.day + k); return h ? [{ h, k }] : []; });
  if (!days.length) return null;
  return (
    <ul className="lib-rue">
      {days.map(({ h, k }) => <li key={h.id} className={k ? 'demain' : ''}><i aria-hidden="true">{h.icon}</i><div><small>{k ? 'Demain' : 'Aujourd’hui'}</small><b>{h.name}</b><p>{h.text} {h.tip}</p></div></li>)}
    </ul>
  );
}

export function Quartier({ play }: { play: Play }) {
  const s = play.session.state;
  const stock = stockOf(s);
  const done = (s.totals.requests ?? 0) + (s.env.phase === 'bilan' ? 0 : s.stats.requests);
  /** Met dans le panier les cartons qu'il manque pour cette commande. */
  const toCart = (r: Request) => {
    const cart = { ...play.cart };
    for (const { p, n } of stillWanted(r)) { const e = stock[p.id]; const missing = n - (e?.boxes ?? 0) - (e?.ordered ?? 0); if (missing > 0) cart[p.id] = Math.max(cart[p.id] ?? 0, Math.ceil(missing / p.box)); }
    play.keepCart(cart);
    play.open('tablette', { tab: 'commander' });
  };
  const ready = (r: Request) => stillWanted(r).every(({ p, n }) => (stock[p.id]?.boxes ?? 0) + (stock[p.id]?.ordered ?? 0) >= n);
  return (
    <>
      <Rue s={s} />
      <p className="lib-intro">Les voisins te commandent des lots. Apporte les cartons au <b>vélo du coursier</b>, sur le trottoir à gauche de la porte, et garde E enfoncé pour déposer les articles. Il paie plus que le prix du magasin.</p>
      {s.requests.length ? (
        <ul className="lib-voisins">
          {s.requests.map((r) => {
            const who = findNeighbour(r.who);
            return (
              <li key={r.id}>
                <p className="tete"><i aria-hidden="true">{who.icon}</i><b>{who.name}</b><small className={r.due <= s.env.day ? 'rouge' : ''}>{deadline(s, r)}</small></p>
                <p>{who.text}</p>
                <ul>
                  {r.lines.map((l) => {
                    const e = stock[l.p];
                    return (
                      <li key={l.p}>
                        <Photo p={l.p} size={2.9} />
                        <div><b>{product(l.p).name}</b><Jauge value={l.got / l.n} tone={l.got >= l.n ? 'vert' : 'jaune'} label={product(l.p).name} /></div>
                        <span>{l.got} / {l.n}<small>{l.got >= l.n ? 'complet' : `${e?.boxes ?? 0} en carton`}</small></span>
                      </li>
                    );
                  })}
                </ul>
                <p className="gain"><b>{shortEuros(requestCash(s, r))}</b> et {r.xp} XP{ready(r) ? <span>Tout est là : au vélo !</span> : <Btn tone="jaune" onClick={() => toCart(r)}>Mettre ce qui manque au panier</Btn>}</p>
              </li>
            );
          })}
        </ul>
      ) : <p className="lib-vide">{level(s) < REQUESTS_FROM ? `Personne ne te connaît encore : les voisins commandent dès le niveau ${REQUESTS_FROM}.` : 'Rien à livrer pour l’instant. Repasse demain matin.'}</p>}
      {done > 0 && <p className="lib-somme">{pluriel(done, 'commande livrée', 'commandes livrées')} depuis l’ouverture.</p>}
    </>
  );
}
