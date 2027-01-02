/** Onglets du bureau : la journée, les comptes, les avis et la coop. */
import { useState } from 'react';
import { WEATHER, dateLabel, forecastOf, headlineOf, nextFeasts } from '../data/calendar';
import { city } from '../data/cities';
import { LOAN } from '../data/progression';
import { adviceFor } from '../sim/advice';
import { loanOf, papersCost, powerOf, rentOf } from '../sim/day';
import { goalText, goalValue } from '../sim/goals';
import { euros, shortEuros } from '../sim/money';
import { wagesOf } from '../sim/staff';
import { level, today } from '../sim/state';
import type { Cents, DayPoint } from '../sim/types';
import { fr } from '../view/tools';
import { Btn, Etoiles, Jauge } from './bits';
import { pluriel, virgule } from './hooks';
import { Inviter } from './Panels';
import { Equipage } from './Team';
import { Rue } from './TabNeighbours';
import type { Play } from './play';

export function Accueil({ play }: { play: Play }) {
  const s = play.session.state;
  const d = today(s);
  const news = headlineOf(s.shop.seed, s.shop.start, s.env.day, s.shop.city, 'soiree');
  const weather = WEATHER[s.env.weather];
  const tomorrow = WEATHER[forecastOf(s.shop.seed, s.shop.start, s.env.day + 1)];
  const advice = adviceFor(s);
  const feasts = nextFeasts(d.iso, s.shop.city, 45).slice(0, 4);
  return (
    <div className="lib-deux egal">
      <div>
        <article className="lib-une">
          <p className="manchette"><span>La Soirée</span><small>{dateLabel(d)} {d.y} · {city(s.shop.city).name}</small></p>
          <h3>{fr(news.title)}</h3><p>{fr(news.lead)}</p>
          <p className="meteo"><span><i aria-hidden="true">{weather.icon}</i> Aujourd’hui : {weather.name.toLowerCase()}</span><span><i aria-hidden="true">{tomorrow.icon}</i> Demain : {tomorrow.name.toLowerCase()}</span></p>
        </article>
        <Rue s={s} />
        <h3>À faire</h3>
        {advice.length ? (
          <ul className="lib-conseils">
            {advice.map((a) => <li key={a.text}><i aria-hidden="true">{a.icon}</i><span>{fr(a.text)}</span>{a.tab && <Btn onClick={() => play.open('tablette', { tab: a.tab! })}>Voir</Btn>}</li>)}
          </ul>
        ) : <p className="lib-vide">Tout roule. Va donc saluer les clients.</p>}
      </div>
      <div>
        <h3>Objectifs du jour</h3>
        <ul className="lib-objectifs">
          {s.goals.map((g, i) => {
            const v = goalValue(s.stats, g);
            return <li key={i} className={g.done ? 'fait' : ''}><span>{goalText(g)}</span><em>{g.done ? 'Réussi' : `+${shortEuros(g.cash)}`}</em><Jauge value={v / g.n} tone={g.done ? 'vert' : 'cobalt'} label={goalText(g)} /></li>;
          })}
        </ul>
        <h3>Bientôt dans le calendrier</h3>
        {feasts.length ? <ul className="lib-fetes">{feasts.map((f) => <li key={f.feast.id}><i aria-hidden="true">{f.feast.icon}</i><span><b>{f.feast.name}</b><small>{fr(f.feast.tip)}</small></span><em>{f.inDays === 0 ? 'aujourd’hui' : f.inDays === 1 ? 'demain' : `${f.inDays} jours`}</em></li>)}</ul> : <p className="lib-vide">Rien de spécial avant un bon mois.</p>}
      </div>
    </div>
  );
}

/** Bénéfice de chaque jour, au-dessus ou en dessous de zéro. */
function Graphique({ days }: { days: DayPoint[] }) {
  const [on, setOn] = useState<number | null>(null);
  const [W, H, left, bottom] = [640, 210, 62, 24];
  const max = Math.max(10000, ...days.map((d) => d.net));
  const min = Math.min(0, ...days.map((d) => d.net));
  const nice = (v: number) => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= v)!; };
  const step = nice((max - min) / 3);
  const [lo, hi] = [Math.floor(min / step) * step, Math.ceil(max / step) * step];
  const y = (v: number) => 8 + (1 - (v - lo) / (hi - lo)) * (H - bottom - 16);
  const slot = (W - left - 8) / Math.max(7, days.length);
  const w = Math.min(24, slot - 4);
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
  const tip = on === null ? null : days[on];
  return (
    <figure className="lib-graphe">
      <figcaption>Bénéfice ou perte de chaque journée</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Résultat des ${days.length} derniers jours`}>
        {ticks.map((t) => <g key={t}><line x1={left} x2={W - 8} y1={y(t)} y2={y(t)} className={t ? 'grille' : 'zero'} /><text x={left - 8} y={y(t) + 4} textAnchor="end">{shortEuros(t)}</text></g>)}
        {days.map((d, i) => {
          const [x, top, h] = [left + i * slot + (slot - w) / 2, Math.min(y(0), y(d.net)), Math.max(1, Math.abs(y(d.net) - y(0)))];
          const r = Math.min(4, h);
          const shape = d.net >= 0
            ? `M${x} ${top + h}V${top + r}Q${x} ${top} ${x + r} ${top}H${x + w - r}Q${x + w} ${top} ${x + w} ${top + r}V${top + h}Z`
            : `M${x} ${top}V${top + h - r}Q${x} ${top + h} ${x + r} ${top + h}H${x + w - r}Q${x + w} ${top + h} ${x + w} ${top + h - r}V${top}Z`;
          return (
            <g key={d.day} tabIndex={0} aria-label={`Jour ${d.day} : ${euros(d.net, true)}`} onPointerEnter={() => setOn(i)} onPointerLeave={() => setOn(null)} onFocus={() => setOn(i)} onBlur={() => setOn(null)}>
              <rect x={left + i * slot} y={0} width={slot} height={H} fill="transparent" />
              <path d={shape} className={`${d.net >= 0 ? 'gain' : 'perte'} ${on === i ? 'vise' : ''}`} />
              {(days.length <= 12 || i % Math.ceil(days.length / 10) === 0 || i === days.length - 1) && <text x={x + w / 2} y={H - 6} textAnchor="middle">{d.day}</text>}
            </g>
          );
        })}
      </svg>
      {tip && <p className="bulle" style={{ left: `${((left + on! * slot + slot / 2) / W) * 100}%` }}><b>{euros(tip.net, true)}</b><small>Jour {tip.day}</small><small>{euros(tip.sales)} de ventes, {pluriel(tip.served, 'client')}</small></p>}
    </figure>
  );
}

export function Comptes({ play }: { play: Play }) {
  const s = play.session.state;
  const days = s.history.slice(-20);
  const st = s.stats;
  const tile = (label: string, value: string, note?: string) => <div className="lib-tuile"><span>{label}</span><b>{value}</b>{note && <small>{note}</small>}</div>;
  const costs: [string, Cents][] = [['Loyer', rentOf(s)], ['Électricité', powerOf(s)], ['Salaires', wagesOf(s)], ['Crédit', loanOf(s)]];
  const tonight = costs.reduce((n, [, v]) => n + v, 0);
  const canLoan = level(s) >= LOAN.level && !s.eco.loan;
  return (
    <>
      <div className="lib-tuiles">
        {tile('Ventes du jour', euros(st.sales), st.served ? `${euros(st.sales / st.served)} par client` : undefined)}
        {tile('Clients servis', String(st.served), st.lost ? `${st.lost} ${st.lost > 1 ? 'repartis' : 'reparti'} sans rien` : 'Personne de déçu')}
        {tile('Marge sur les ventes', euros(st.sales - st.goods))}
        {tile('À payer ce soir', euros(tonight), 'loyer et frais')}
      </div>
      {days.length ? <Graphique days={days} /> : <p className="lib-vide">Le graphique arrive après ta première journée.</p>}
      <div className="lib-deux egal">
        <div>
          <h3>Frais de chaque jour</h3>
          <dl className="lib-lignes">{costs.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{euros(v)}</dd></div>)}<div><dt>Journaux de demain matin</dt><dd>{euros(papersCost(s))}</dd></div></dl>
          <div className="lib-banque">
            <h3>La banque</h3>
            {s.eco.loan > 0 ? <p>Crédit en cours : encore {pluriel(s.eco.loan, 'jour')} à {shortEuros(LOAN.daily)}.</p> : <p>Elle te prête {shortEuros(LOAN.amount)}, à rembourser {shortEuros(LOAN.daily)} par jour pendant {LOAN.days} jours ({shortEuros(LOAN.daily * LOAN.days)} en tout).</p>}
            {!s.eco.loan && <Btn tone="jaune" disabled={!canLoan} onClick={() => play.send({ k: 'loan' })}>{canLoan ? `Emprunter ${shortEuros(LOAN.amount)}` : `Dès le niveau ${LOAN.level}`}</Btn>}
          </div>
        </div>
        {days.length > 0 && (
          <table className="lib-table">
            <thead><tr><th>Jour</th><th>Ventes</th><th>Clients</th><th>Résultat</th><th>En caisse</th></tr></thead>
            <tbody>{[...days].reverse().slice(0, 8).map((d) => <tr key={d.day}><td>{d.day}</td><td>{euros(d.sales)}</td><td>{d.served}</td><td className={d.net < 0 ? 'rouge' : ''}>{euros(d.net, true)}</td><td>{euros(d.money)}</td></tr>)}</tbody>
          </table>
        )}
      </div>
    </>
  );
}

export function Avis({ play }: { play: Play }) {
  const s = play.session.state;
  const list = [...s.reviews].reverse();
  const mean = list.length ? list.reduce((n, r) => n + r.stars, 0) / list.length : 0;
  return (
    <>
      <div className="lib-note-moyenne">
        {list.length > 0 && <><b>{virgule(mean)}</b><Etoiles value={mean} /><span>{pluriel(list.length, 'avis récent', 'avis récents')}</span></>}
        <p>Ta réputation est de {Math.round(s.eco.rep)} sur 100. Plus elle est haute, plus il passe du monde.</p>
      </div>
      {list.length ? <ul className="lib-avis">{list.map((r) => <li key={r.id}><p><b>{r.name}</b><Etoiles value={r.stars} /><small>jour {r.day}</small></p><p>{fr(`« ${r.text} »`)}</p></li>)}</ul> : <p className="lib-vide">Pas encore d’avis. Ouvre le magasin, ils vont arriver.</p>}
    </>
  );
}

/** Seul, on commence par inviter ; à plusieurs, l'équipe passe devant. */
export const Coop = ({ play }: { play: Play }) => (play.session.others.length ? <><Equipage play={play} /><h3 className="lib-suite">Inviter quelqu’un d’autre</h3><Inviter play={play} /></> : <><Inviter play={play} /><Equipage play={play} /></>);
