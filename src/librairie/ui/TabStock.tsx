/** Onglets du stock : commandes, journaux du matin et prix. */
import { useMemo, useState } from 'react';
import { UNSOLD_REFUND } from '../data/progression';
import { LICENCES, type LicenceId, type Product, isPaper, product } from '../data/products';
import { findNeighbour } from '../data/neighbours';
import { demandOf, homesOf, priceOpinion, restockPlan, shelfRoom } from '../sim/advice';
import { boostFor, boosts } from '../sim/demand';
import { deliverySeconds, freeFrom, orderCost } from '../sim/commands';
import { orderRate, papersCost } from '../sim/day';
import { euros, shortEuros } from '../sim/money';
import { stillWanted } from '../sim/requests';
import { skill } from '../sim/skills';
import { priceOf, sellable, stockOf } from '../sim/state';
import { Btn, Pas, Photo } from './bits';
import { pluriel } from './hooks';
import type { Play } from './play';

type Filter = 'tout' | 'manque' | LicenceId;

export function Commander({ play }: { play: Play }) {
  const { session } = play;
  const s = session.state;
  const [filter, setFilter] = useState<Filter>('tout');
  // Le panier reste sur la tablette, même refermée.
  const [cart, setCartState] = useState<Record<string, number>>(play.cart);
  const setCart = (next: Record<string, number>) => { play.keepCart(next); setCartState(next); };
  const all = sellable(s).filter((p) => !p.daily);
  const stock = stockOf(s);
  const room = shelfRoom(s);
  const demand = boosts(s);
  const low = (p: Product) => { const e = stock[p.id]; return !!e?.displayed && e.shelf + e.boxes + e.ordered < (e.shelf + (room[p.id] ?? 0)) * 0.5; };
  const list = all.filter((p) => filter === 'tout' || (filter === 'manque' ? low(p) : p.licence === filter));
  const lines = Object.entries(cart).filter(([id, n]) => n > 0 && all.some((p) => p.id === id)) as [string, number][];
  const { full, goods, fee, total } = orderCost(s, lines);
  // Ce que les voisins attendent encore : à ne pas oublier dans la commande.
  const wanted = new Map(s.requests.flatMap((r) => stillWanted(r).map(({ p, n }) => [p.id, { n, who: findNeighbour(r.who) }] as const)));
  const plan = () => { const extra = restockPlan(s, (s.eco.money - total - 500) / orderRate(s), demandOf(s.stats)); setCart({ ...cart, ...Object.fromEntries(extra.map(([p, n]) => [p, (cart[p] ?? 0) + n])) }); play.sounds.play(extra.length ? 'valide' : 'erreur'); };
  const order = () => { if (play.send({ k: 'order', lines }).ok) setCart({}); };
  const orders = Object.values(s.orders);
  return (
    <div className="lib-deux">
      <div>
        <div className="lib-filtres">
          {([['tout', 'Tout'], ['manque', 'À réassortir'], ...LICENCES.filter((l) => all.some((p) => p.licence === l.id)).map((l) => [l.id, l.name])] as [Filter, string][]).map(([id, name]) => <Btn key={id} tone={filter === id ? 'cobalt' : 'papier'} onClick={() => setFilter(id)}>{name}</Btn>)}
        </div>
        {!list.length && <p className="lib-vide">{filter === 'manque' ? 'Rien à réassortir : les rayons sont bien garnis.' : 'Rien à commander ici.'}</p>}
        <ul className="lib-produits">
          {list.map((p) => {
            const e = stock[p.id];
            const hot = boostFor(p, demand) >= 1.6;
            return (
              <li key={p.id} className={cart[p.id] ? 'choisi' : ''}>
                <Photo p={p.id} size={4} />
                <div>
                  <b>{p.name}</b>
                  <small>{euros(p.cost * p.box)} les {p.box}, revendu {euros(priceOf(s, p.id))} pièce</small>
                  <p className="etat">
                    {!e ? <span className="neuf" title={`Se range dans : ${homesOf(p).join(', ')}`}>Jamais vendu</span> : <><span className={e.shelf ? '' : 'rouge'}>{e.shelf} en rayon</span><span>{e.boxes} en carton</span>{e.ordered > 0 && <span className="vert">{e.ordered} en route</span>}</>}
                    {hot && <span className="chaud">Très demandé</span>}
                    {wanted.has(p.id) && <span className="voisin" title={wanted.get(p.id)!.who.name}>{wanted.get(p.id)!.who.icon} {wanted.get(p.id)!.n} pour le quartier</span>}
                  </p>
                </div>
                <Pas label={p.name} value={cart[p.id] ?? 0} max={20} onChange={(n) => setCart({ ...cart, [p.id]: n })} />
              </li>
            );
          })}
        </ul>
      </div>
      <aside className="lib-ticket commande">
        <h3>Bon de commande</h3>
        {lines.length ? <ul>{lines.map(([p, n]) => <li key={p}><span>{n} × {product(p).name}</span><b>{euros(product(p).cost * product(p).box * n)}</b></li>)}</ul> : <p className="vide">Choisis des cartons avec + et −, ou laisse-moi proposer.</p>}
        {full > goods && <p className="port remise"><span>Remise</span><b>− {euros(full - goods)}</b></p>}
        {lines.length > 0 && <p className="port"><span>Livraison</span><b>{fee ? euros(fee) : 'offerte'}</b></p>}
        {fee > 0 && <small>Offerte dès {shortEuros(freeFrom(s))} : encore {euros(freeFrom(s) - full)}.</small>}
        <p className="total"><span>Total</span><b className={total > s.eco.money ? 'rouge' : ''}>{euros(total)}</b></p>
        <Btn tone="tomate" className="grand" disabled={!lines.length || total > s.eco.money} onClick={order}>{total > s.eco.money ? 'Pas assez en caisse' : 'Commander'}</Btn>
        <div className="lib-choix"><Btn onClick={plan}>Proposer un réassort</Btn>{lines.length > 0 && <Btn tone="nu" onClick={() => setCart({})}>Vider</Btn>}</div>
        {orders.length > 0 ? orders.map((o) => <p key={o.id} className="route">🚚 {pluriel(o.lines.reduce((n, [, k]) => n + k, 0), 'carton')} dans {Math.max(0, Math.ceil(o.at - session.clock()))} s</p>) : <small>Livré devant la vitrine en {deliverySeconds(s)} secondes.</small>}
      </aside>
    </div>
  );
}

export function Matin({ play }: { play: Play }) {
  const s = play.session.state;
  const papers = sellable(s).filter((p) => p.daily && isPaper(p));
  const fresh = sellable(s).filter((p) => p.daily && !isPaper(p));
  const stock = stockOf(s);
  const back = Math.round(skill(s, 'invendus', UNSOLD_REFUND) * 100);
  const count = Object.values(s.subs).reduce((a, b) => a + b, 0);
  const row = (p: Product, step: number) => {
    const left = (stock[p.id]?.shelf ?? 0) + (stock[p.id]?.boxes ?? 0);
    const sold = s.stats.sold[p.id] ?? 0;
    return (
      <li key={p.id}>
        <Photo p={p.id} day={s.env.day} size={4.4} />
        <div>
          <b>{p.name}</b><small>Acheté {euros(p.cost)}, vendu {euros(priceOf(s, p.id))}</small>
          <p className="etat"><span className={sold ? 'vert' : ''}>{pluriel(sold, 'vendu')} aujourd’hui</span><span>{left ? `il en reste ${left}` : sold ? 'tout est parti' : 'pas en stock'}</span></p>
        </div>
        <Pas label={p.name} value={s.subs[p.id] ?? 0} max={60} step={step} unit="ex." onChange={(n) => play.send({ k: 'sub', p: p.id, n })} />
      </li>
    );
  };
  return (
    <>
      <p className="lib-intro">Ces journaux arrivent chaque matin avant l’ouverture. Le soir, l’éditeur reprend les invendus à {back} % de leur prix.</p>
      <ul className="lib-produits large">{papers.map((p) => row(p, p.id === 'grenzblatt' ? 1 : 2))}</ul>
      {fresh.length > 0 && (
        <>
          <h3>Le boulanger</h3>
          <p className="lib-intro">Livré tout chaud avec les journaux. Le soir, ce qui reste est perdu : vise juste, et remplis la vitrine à pains avant 7 h.</p>
          <ul className="lib-produits large">{fresh.map((p) => row(p, p.box / 2))}</ul>
        </>
      )}
      <p className="lib-somme">Demain matin : <b>{pluriel(count, 'article')}</b> pour <b>{euros(papersCost(s))}</b></p>
    </>
  );
}

export function PrixTous({ play }: { play: Play }) {
  const s = play.session.state;
  const stock = stockOf(s);
  const all = sellable(s);
  const mine = all.filter((p) => !p.fixed);
  const fixed = all.filter((p) => p.fixed);
  const groups = useMemo(() => LICENCES.map((l) => l.id), []);
  const setAll = (k: number) => { for (const p of mine) play.send({ k: 'price', p: p.id, v: Math.round((p.price * k) / 5) * 5 }); play.sounds.play('valide'); };
  return (
    <>
      <div className="lib-filtres"><span>Tout mettre à :</span><Btn onClick={() => setAll(0.95)}>−5 %</Btn><Btn onClick={() => setAll(1)}>Prix conseillé</Btn><Btn onClick={() => setAll(1.08)}>+8 %</Btn><Btn onClick={() => setAll(1.15)}>+15 %</Btn></div>
      <table className="lib-table">
        <thead><tr><th>Article</th><th>Achat</th><th>Conseillé</th><th>Ton prix</th><th>Gain</th><th>Les clients</th></tr></thead>
        <tbody>
          {groups.flatMap((g) => mine.filter((p) => p.licence === g)).map((p) => {
            const v = priceOf(s, p.id);
            const avis = priceOpinion(v, p.price);
            const set = (n: number) => play.send({ k: 'price', p: p.id, v: n });
            return (
              <tr key={p.id} className={stock[p.id] ? '' : 'absent'}>
                <td><Photo p={p.id} size={2.2} />{p.name}</td><td>{euros(p.cost)}</td><td>{euros(p.price)}</td>
                <td><span className="lib-pas"><Btn aria-label={`Baisser : ${p.name}`} onClick={() => set(v - 5)}>−</Btn><output className="plein">{euros(v)}</output><Btn aria-label={`Augmenter : ${p.name}`} onClick={() => set(v + 5)}>+</Btn></span></td>
                <td className={v < p.cost ? 'rouge' : 'vert'}>{euros(v - p.cost, true)}</td><td><span className={`lib-avis-prix ${avis.tone}`}>{avis.text.split(' : ')[0].replace(/[.,].*/, '')}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {fixed.length > 0 && <p className="lib-intro">Prix imposés par l’éditeur, la loterie ou l’État : {fixed.map((p) => `${p.name} (${euros(p.price)})`).join(', ')}.</p>}
    </>
  );
}
