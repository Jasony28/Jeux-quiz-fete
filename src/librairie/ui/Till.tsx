/** Derrière la caisse : ticket, demandes au comptoir, carte d'identité, terminal et tiroir. */
import { type CSSProperties, useEffect, useEffectEvent, useState } from 'react';
import { dateLabel } from '../data/calendar';
import { product } from '../data/products';
import { scannedTotal } from '../sim/checkout';
import { COUNTER_REACH, behindCounter, lostCabinets } from '../sim/reach';
import { BILLS, COINS, euros, shortEuros, spokenPrice } from '../sim/money';
import { skill } from '../sim/skills';
import { priceOf, today } from '../sim/state';
import type { Cents, Customer, GameState, Till } from '../sim/types';
import { Btn, Photo, Touche, Visage } from './bits';
import { pluriel, useTick, useUi } from './hooks';
import type { Play } from './play';

const humeur = (mood: number) => (mood >= 80 ? '😄' : mood >= 60 ? '🙂' : mood >= 42 ? '😐' : '😠');

function Ticket({ s, till }: { s: GameState; till: Till }) {
  const total = till.step === 'paiement' ? till.due : scannedTotal(s, till);
  const rounded = till.step === 'paiement' && till.pay === 'liquide' && till.due !== scannedTotal(s, till);
  const left = till.items.filter((i) => !i.s).length;
  // Comme sur un vrai ticket : « 3 × Chiques à la menthe ».
  const lines = new Map<string, number>();
  for (const i of till.items) if (i.s) lines.set(i.p, (lines.get(i.p) ?? 0) + 1);
  return (
    <div className="lib-ticket">
      <h2>{s.shop.name}</h2>
      <small>{dateLabel(today(s))}</small>
      <ul>
        {[...lines].map(([p, n]) => <li key={p}><span>{n > 1 && `${n} × `}{product(p).name}</span><b>{euros(priceOf(s, p) * n)}</b></li>)}
        {left > 0 && <li className="reste"><span>Encore {left} à scanner</span></li>}
        {rounded && <li className="reste"><span>Arrondi aux 5 cents</span><b>{euros(till.due - scannedTotal(s, till), true)}</b></li>}
      </ul>
      <p className="total"><span>Total</span><b>{euros(total)}</b></p>
      {total > 0 && <small>{spokenPrice(total)}</small>}
    </div>
  );
}

/** Écoute les touches pendant une étape de la caisse. */
function useKeys(fn: (code: string) => boolean) {
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement && ['INPUT', 'TEXTAREA'].includes(e.target.tagName))) return;
    if (fn(e.code)) e.preventDefault();
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => onKey(e);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
}
const digitOf = (code: string) => /^(?:Digit|Numpad)(\d)$/.exec(code)?.[1] ?? null;

function Terminal({ play, due }: { play: Play; due: Cents }) {
  // Terminal sans fil : le montant s'écrit tout seul.
  const auto = skill(play.session.state, 'sansfil') > 0;
  const [typed, setTyped] = useState(auto ? String(due) : '');
  const [wrong, setWrong] = useState(0);
  const press = (k: string) => {
    play.sounds.play('touche');
    setTyped((t) => (k === 'C' ? '' : k === '←' ? t.slice(0, -1) : (t + k).replace(/^0+/, '').slice(0, 6)));
  };
  const ok = () => { if (!play.send({ k: 'card', v: Number(typed) }).ok) { setWrong((n) => n + 1); setTyped(''); } };
  useKeys((code) => {
    const d = digitOf(code);
    if (d) press(d);
    else if (code === 'Backspace') press('←');
    else if (code === 'Delete') press('C');
    else if (code === 'Enter' || code === 'NumpadEnter') ok();
    else return false;
    return true;
  });
  return (
    <div className="lib-etape">
      <div className="lib-consigne"><b>Paiement par carte</b><p>{auto ? 'Le montant est déjà affiché : appuie sur OK.' : 'Tape le montant exact sur le terminal, puis OK.'}</p><p className="montant">{euros(due)}</p></div>
      <div className="lib-terminal">
        <output key={wrong} className={wrong && !typed ? 'faux' : ''}>{euros(Number(typed))}</output>
        <div className="touches">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0'].map((k) => <button type="button" key={k} className={k === 'C' ? 'c' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => press(k)}>{k}</button>)}
          <button type="button" className="ok" onMouseDown={(e) => e.preventDefault()} onClick={ok}>OK</button>
        </div>
      </div>
    </div>
  );
}

/** Dans l'ordre du tiroir : les touches 1 à 9 puis 0. */
const MONEY: Cents[] = [...BILLS].reverse().concat([...COINS].reverse());
function Tiroir({ play, due, given }: { play: Play; due: Cents; given: Cents }) {
  const [out, setOut] = useState<Cents[]>([]);
  const sum = out.reduce((a, b) => a + b, 0);
  const change = given - due;
  const add = (v: Cents) => { play.sounds.play(v >= 500 ? 'touche' : 'piece'); setOut((l) => (l.length < 30 ? [...l, v] : l)); };
  const back = () => { play.sounds.play('choix'); setOut((l) => l.slice(0, -1)); };
  const ok = () => play.send({ k: 'change', v: sum });
  // Calcul mental : la monnaie exacte, avec le moins de pièces possible.
  const exact = skill(play.session.state, 'monnaie') > 0 && change > 0;
  const prepare = () => {
    const list: Cents[] = [];
    let rest = change;
    for (const v of [...BILLS, ...COINS].sort((a, b) => b - a)) while (rest >= v) { list.push(v); rest -= v; }
    play.sounds.play('piece');
    setOut(list);
  };
  useKeys((code) => {
    const d = digitOf(code);
    if (code === 'Space' && exact) { prepare(); return true; }
    if (d) add(MONEY[d === '0' ? 9 : Number(d) - 1]);
    else if (code === 'Backspace') back();
    else if (code === 'Delete') setOut([]);
    else if (code === 'Enter' || code === 'NumpadEnter') ok();
    else return false;
    return true;
  });
  return (
    <div className="lib-etape">
      <div className="lib-consigne">
        <b>{change ? 'Rends la monnaie' : 'Le compte est bon'}</b>
        <dl><div><dt>Reçu</dt><dd>{euros(given)}</dd></div><div><dt>À payer</dt><dd>{euros(due)}</dd></div><div className="fort"><dt>À rendre</dt><dd>{euros(change)}</dd></div></dl>
      </div>
      <div className="lib-tiroir">
        <div className={`rendu ${sum === change ? 'juste' : sum > change ? 'trop' : ''}`}>
          <span>{change ? 'Dans ma main' : 'Rien à rendre'}</span><b>{euros(sum)}</b>
          {exact && <Btn tone="jaune" disabled={sum === change} onClick={prepare}>Compte juste <Touche code="Space" /></Btn>}
          <Btn tone="nu" disabled={!out.length} onClick={back}>Retirer</Btn>
          <Btn tone="vert" onClick={ok}>Donner <Touche code="Enter" /></Btn>
        </div>
        <div className="argent">
          {MONEY.map((v, i) => (
            <button type="button" key={v} className={`${v >= 500 ? 'billet' : 'piece'} v${v}`} onMouseDown={(e) => e.preventDefault()} onClick={() => add(v)} aria-label={`Donner ${shortEuros(v)}`}>
              <span>{v >= 100 ? v / 100 : v}{v >= 100 && v < 500 ? ' €' : v < 100 ? ' c' : ''}</span><kbd>{(i + 1) % 10}</kbd>
              {out.filter((x) => x === v).length > 0 && <em>×{out.filter((x) => x === v).length}</em>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function CarteIdentite({ s, c }: { s: GameState; c: Customer }) {
  const [first, ...last] = c.name.split(' ');
  const [y, m, d] = c.birth.split('-');
  const now = today(s);
  return (
    <div className="lib-eid">
      <p className="haut"><i aria-hidden="true" /> Carte d’identité · Identiteitskaart · Personalausweis</p>
      <Visage look={c.look} size={6.2} />
      <dl>
        <div><dt>Nom</dt><dd>{last.join(' ')}</dd></div>
        <div><dt>Prénom</dt><dd>{first}</dd></div>
        <div className="naissance"><dt>Date de naissance</dt><dd>{d}.{m}.{y}</dd></div>
      </dl>
      <p className="bas">Aujourd’hui : <b>{String(now.d).padStart(2, '0')}.{String(now.m).padStart(2, '0')}.{now.y}</b></p>
    </div>
  );
}

function Demande({ play, s, till, c }: { play: Play; s: GameState; till: Till; c: Customer }) {
  const first = c.name.split(' ')[0];
  const refuse = () => play.send({ k: 'refuse' });
  if (till.ask?.k === 'colis') {
    const { n } = till.ask;
    const here = Object.values(s.parcels).some((p) => p.n === n);
    return (
      <div className="lib-etape">
        <div className="lib-consigne"><b>{first} vient chercher un colis</b><p className="montant">n° {n}</p>
          <p>{here ? 'Va le prendre sur l’étagère à colis, puis vise le comptoir et appuie sur E.' : 'Ce numéro n’est nulle part sur l’étagère.'}</p></div>
        <div className="lib-choix">
          {here && <Btn tone="cobalt" onClick={() => play.leaveTill()}>J’y vais <Touche code="KeyE" /></Btn>}
          <Btn tone={here ? 'papier' : 'tomate'} onClick={refuse}>Colis introuvable</Btn>
        </div>
      </div>
    );
  }
  const asked = till.ask?.k === 'produit' ? product(till.ask.p) : null;
  if (!asked) return null;
  const stock = behindCounter(s, till.id);
  const list = Object.entries(stock);
  return (
    <div className="lib-etape">
      <div className="lib-consigne">
        <b>{first} demande : {asked.name}</b>
        {asked.adult && <p className="attention">Interdit aux moins de 18 ans. Un doute ? Demande la carte d’identité.</p>}
        <div className="lib-choix">
          {asked.adult && !till.card && <Btn tone="jaune" onClick={() => play.send({ k: 'askId' })}>Carte d’identité, s’il vous plaît</Btn>}
          <Btn tone="tomate" onClick={refuse}>{stock[asked.id] ? 'Refuser la vente' : 'Désolé, plus en stock'}</Btn>
        </div>
      </div>
      <div className="lib-armoire">
        {list.length ? list.map(([p, n]) => (
          <button type="button" key={p} disabled={!n} onMouseDown={(e) => e.preventDefault()} onClick={() => play.send({ k: 'give', p })}>
            <Photo p={p} size={3.6} /><span>{product(p).name}</span><small>{n ? `${n} en stock` : 'Épuisé'}</small>
          </button>
        )) : <p>{lostCabinets(s).length ? `L’armoire de comptoir est à plus de ${COUNTER_REACH} m de la caisse : rapproche-la.` : 'Aucune armoire de comptoir à portée de main.'}</p>}
      </div>
      {till.card && <CarteIdentite s={s} c={c} />}
    </div>
  );
}

export function Caisse({ play }: { play: Play }) {
  const { session } = play;
  useTick(session, 90);
  const ui = useUi(play);
  const s = session.state;
  const till = ui.till ? s.tills[ui.till] : null;
  if (!till || s.env.phase === 'bilan') return null;
  const c = till.c ? s.customers[till.c] : null;
  const left = till.items.filter((i) => !i.s).length;
  return (
    <div className="lib-caisse">
      {c && (
        <div className="lib-client" style={{ '--p': Math.max(0, Math.min(1, c.mood / 100)) } as CSSProperties}>
          <i aria-hidden="true">{humeur(c.mood)}</i><b>{c.name}</b>{till.queue.length > 0 && <small>{pluriel(till.queue.length, 'personne')} derrière</small>}
        </div>
      )}
      {till.items.length > 0 && <Ticket s={s} till={till} />}
      <div className="lib-guichet" key={`${till.c}${till.step}`}>
        {!c && <div className="lib-etape"><div className="lib-consigne"><b>{s.env.phase === 'matin' ? 'Le magasin n’est pas encore ouvert' : till.queue.length ? 'Au suivant !' : 'Personne à servir'}</b>
          <p>{s.env.phase === 'matin' ? 'Retourne d’abord le panneau, à droite de la porte.' : 'Reste ici, ou profites-en pour remplir les rayons.'}</p></div></div>}
        {c && till.step === 'scan' && <div className="lib-etape"><div className="lib-consigne"><b>Scanne {left > 1 ? `les ${left} articles` : 'l’article'}</b><p>Clique dessus, ou appuie sur <Touche code="Space" />{skill(s, 'scan') > 1 && `. ${skill(s, 'scan')} articles à la fois !`}</p></div></div>}
        {c && till.step === 'demande' && <Demande play={play} s={s} till={till} c={c} />}
        {c && till.step === 'paiement' && (till.pay === 'carte' ? <Terminal play={play} due={till.due} /> : <Tiroir play={play} due={till.due} given={till.given} />)}
      </div>
      <Btn className="quitter" onClick={() => play.leaveTill()}><Touche code="KeyE" /> Quitter la caisse</Btn>
    </div>
  );
}
