/** Onglet de la place : dix projets à financer, et la collection de la boîte à livres. */
import { BOOKS, PROJECTS, type Project } from '../data/square';
import { cashToKeep } from '../sim/advice';
import { shortEuros } from '../sim/money';
import { built, builtProjects, paidFor, projectLock, underway, visited } from '../sim/square';
import { level } from '../sim/state';
import type { GameState } from '../sim/types';
import { Btn, Jauge } from './bits';
import { pluriel } from './hooks';
import type { Play } from './play';

/** Versements proposés, en centimes ; le dernier bouton solde toujours le projet. */
const PARTS = [50000, 200000];

function Projet({ play, s, x }: { play: Play; s: GameState; x: Project }) {
  const paid = paidFor(s, x.id);
  const left = x.cost - paid;
  const lock = projectLock(s, x, level(s));
  const [done, soon] = [built(s, x.id), underway(s, x.id)];
  const pay = (v: number) => play.send({ k: 'fund', id: x.id, v });
  const keep = cashToKeep(s);
  const first = Math.min(left, PARTS[0]);
  return (
    <li className={done ? 'fini' : soon ? 'chantier' : lock ? 'ferme' : ''}>
      <p className="tete"><i aria-hidden="true">{x.icon}</i><b>{x.name}</b><small>{done ? 'Inauguré' : soon ? 'En travaux' : shortEuros(x.cost)}</small></p>
      <p>{x.text}</p>
      <p className="effet">{x.effect} <span>+{pluriel(x.points, 'point de compétence', 'points de compétence')}</span></p>
      {done ? x.visit && <p className="pied">{visited(s, x.id, play.session.me) ? 'Ta visite du jour est faite.' : `À faire aujourd’hui : ${x.visit.label.toLowerCase()}.`}</p>
        : soon ? <p className="pied">Les ouvriers sont là. Inauguration demain matin !</p>
          : lock ? <p className="pied">🔒 {lock}</p>
            : (
              <div className="pied">
                <Jauge value={paid / x.cost} tone="jaune" label={`Versé pour ${x.the}`} />
                <small>{paid ? `${shortEuros(paid)} versés, reste ${shortEuros(left)}` : 'Rien de versé pour l’instant'}</small>
                {s.eco.money >= first && s.eco.money - first < keep && <small className="serre">Garde environ {shortEuros(keep)} en caisse pour remplir les rayons demain.</small>}
                <span>
                  {PARTS.filter((v) => v < left).map((v) => <Btn key={v} disabled={s.eco.money < v} onClick={() => pay(v)}>Verser {shortEuros(v)}</Btn>)}
                  <Btn tone="jaune" disabled={s.eco.money < left} onClick={() => pay(left)}>{paid ? `Payer le reste (${shortEuros(left)})` : `Tout payer (${shortEuros(left)})`}</Btn>
                </span>
              </div>
            )}
    </li>
  );
}

const SPINES = ['#d8392b', '#1746a2', '#ffcf33', '#2f7d5b', '#8d5fb8', '#e07a5f', '#3d9bb3'];
export function Place({ play }: { play: Play }) {
  const s = play.session.state;
  const done = builtProjects(s).length;
  const spent = PROJECTS.reduce((n, x) => n + paidFor(s, x.id), 0);
  return (
    <>
      <p className="lib-intro">En face du magasin, il y a un terrain vague. Finance des projets pour en faire la plus belle place du pays : l’argent vient de la caisse, en une ou plusieurs fois, et chaque projet reste pour toujours.</p>
      <p className="lib-avancee"><Jauge value={done / PROJECTS.length} tone="vert" label="Projets terminés" /><b>{done} sur {PROJECTS.length}</b>{spent > 0 && <span>{shortEuros(spent)} investis</span>}</p>
      <ul className="lib-projets">{PROJECTS.map((x) => <Projet key={x.id} play={play} s={s} x={x} />)}</ul>
      {built(s, 'boite') && (
        <section className="lib-trouvailles">
          <h3>Trouvailles de la boîte à livres <small>{s.books.length} sur {BOOKS.length}</small></h3>
          <ul>{BOOKS.map((b, i) => (s.books.includes(b) ? <li key={b} style={{ background: SPINES[i % SPINES.length], color: i % SPINES.length === 2 ? undefined : '#fff' }}>{b}</li> : <li key={b} className="absent" aria-label="Titre pas encore trouvé">?</li>))}</ul>
        </section>
      )}
    </>
  );
}
