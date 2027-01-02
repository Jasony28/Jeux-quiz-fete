/** Le bilan du soir, imprimé comme la une d'un journal. */
import type { CSSProperties } from 'react';
import { dateLabel } from '../data/calendar';
import { product } from '../data/products';
import { euros } from '../sim/money';
import { onlinePlayers, today } from '../sim/state';
import { notReady } from '../sim/team';
import type { DayReport } from '../sim/types';
import { fr } from '../view/tools';
import { Btn, Etoiles, Photo } from './bits';
import { pluriel, useTick } from './hooks';
import type { Play } from './play';

/** En dessous, ça ne vaut pas la peine d'en parler. */
const FULL_NOTE = 5;
function headline(r: DayReport): [title: string, lead: string] {
  const served = `${pluriel(r.served, 'client servi', 'clients servis')}${r.lost ? `, ${r.lost} ${r.lost > 1 ? 'repartis' : 'reparti'} sans rien` : ', et personne de déçu'}.`;
  const full = r.full > FULL_NOTE ? ` Et ${r.full} passants n’ont pas pu entrer : le magasin était plein.` : '';
  const people = served + full;
  if (r.fines) return ['L’amende fait mal', `Un mineur servi au comptoir, et la note tombe. ${people}`];
  if (r.net >= 30000) return ['Journée en or à la librairie', `Le quartier entier est passé. ${people}`];
  if (r.net >= 12000) return ['Les affaires tournent', `Le tiroir-caisse a chauffé toute la journée. ${people}`];
  if (r.net >= 0) return ['Une journée honnête', `Petit bénéfice, gros sourire. ${people}`];
  if (r.day <= 2) return ['Des débuts prudents', `Il faut le temps de se faire connaître. ${people}`];
  return ['Le tiroir tire la langue', `Les dépenses ont dépassé les recettes. ${people}`];
}

export function Bilan({ play }: { play: Play }) {
  const { session } = play;
  useTick(session, 300);
  const s = session.state;
  const r = s.report;
  if (s.env.phase !== 'bilan' || !r) return null;
  const [title, lead] = headline(r);
  const line = (label: string, v: number, always = false) => (v || always ? <div key={label}><dt>{label}</dt><dd className={v < 0 ? 'rouge' : ''}>{euros(v, true)}</dd></div> : null);
  // À plusieurs, chacun lit à son rythme : le jour suivant commence quand tout le monde est prêt.
  const several = onlinePlayers(s).length > 1;
  const waiting = several && session.player?.ready === s.env.day;
  const review = s.reviews.filter((x) => x.day === r.day).sort((a, b) => b.stars - a.stars)[0];
  return (
    <div className="lib-voile bilan">
      <article className="lib-gazette">
        <header><span>{s.shop.name}</span><h2>Le Bilan du soir</h2><span>{dateLabel(today(s))} · jour {r.day}</span></header>
        <div className="une">
          <div>
            <h3>{title}</h3>
            <p className="chapo">{fr(lead)}</p>
            <dl className="lib-lignes">
              {line('Ventes', r.sales, true)}{line('Commissions colis', r.commission)}{line('Primes et divers', r.other)}
              {line('Achat des articles vendus', -r.goods)}{line('Invendus du jour', -r.unsold)}{line('Loyer', -r.rent)}{line('Électricité', -r.power)}{line('Salaires', -r.wages)}{line('Crédit', -r.loan)}
              {line('Amendes', -r.fines)}{line('Erreurs de caisse', -r.lossChange)}{line('Vols', -r.stolen)}
              <div className="total"><dt>{r.net < 0 ? 'Perte du jour' : 'Bénéfice du jour'}</dt><dd className={r.net < 0 ? 'rouge' : 'vert'}>{euros(r.net, true)}</dd></div>
            </dl>
            <p className="muet">Il reste {euros(r.money)} en caisse{r.bought || r.invest ? `, après ${[r.bought ? `${euros(r.bought)} de commandes` : '', r.invest > 0 ? `${euros(r.invest)} d’aménagement` : ''].filter(Boolean).join(' et ')}` : ''}.</p>
          </div>
          <aside>
            <section><h4>Réputation</h4><Etoiles value={r.rep / 20} /><p>{r.repChange >= 0.5 ? `En hausse de ${Math.round(r.repChange)} points.` : r.repChange <= -0.5 ? `En baisse de ${Math.round(-r.repChange)} points.` : 'Stable.'}</p></section>
            {r.best && <section className="photo"><Photo p={r.best} day={r.day} size={4.4} /><div><h4>La vedette du jour</h4><p>{product(r.best).name}</p></div></section>}
            {r.missing.length > 0 && <section><h4>On l’a cherché en vain</h4><p>{r.missing.map((p) => product(p).name).join(', ')}.</p></section>}
            <section><h4>Objectifs</h4><p>{r.goalsDone ? `${r.goalsDone} sur ${s.goals.length} réussi${r.goalsDone > 1 ? 's' : ''}.` : 'Aucun réussi cette fois.'}</p></section>
            {r.star && <section><h4>Employé du jour</h4><p>{r.star}, sous les applaudissements.</p></section>}
            {review && <section><h4>Courrier des lecteurs</h4><p>{fr(`« ${review.text} »`)}<br /><small>{review.name}</small></p></section>}
          </aside>
        </div>
        {r.team.length > 0 && (
          <section className="lib-palmares">
            <h4>Le palmarès de l’équipe</h4>
            <ul>{r.team.map((x, i) => <li key={i} style={{ '--c': x.color } as CSSProperties}><i aria-hidden="true">{x.icon}</i><div><b>{x.title}</b><span className="lib-pastille">{x.name}</span><small>{x.text}</small></div></li>)}</ul>
          </section>
        )}
        <footer>
          {waiting && <p className="attente">On attend {notReady(s).map((p) => p.name).join(' et ')}…</p>}
          {waiting ? <Btn onClick={() => play.send({ k: 'nextDay', now: true })}>Continuer sans attendre</Btn>
            : <Btn tone="cobalt" className="grand" autoFocus onClick={() => play.send({ k: 'nextDay' })}>{several ? `Prêt pour le jour ${r.day + 1}` : `Passer au jour ${r.day + 1}`}</Btn>}
        </footer>
      </article>
    </div>
  );
}
