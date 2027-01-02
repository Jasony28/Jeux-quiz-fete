/** Onglets de progression : l'arbre de compétences et les trophées. */
import { type CSSProperties, useState } from 'react';
import { xpForLevel } from '../data/progression';
import { LICENCES } from '../data/products';
import { BRANCHES, type BranchId, SKILLS, type Skill, POINT_CASH, UNLEARN_PRICE, findSkill } from '../data/skills';
import { TROPHIES, TROPHY_GROUPS, type Trophy } from '../data/trophies';
import { shortEuros } from '../sim/money';
import { learnError, pointsLeft, pointsSpent, rankOf, treeDone, unlocked } from '../sim/skills';
import { hasLicence, level } from '../sim/state';
import { countOf } from '../sim/trophies';
import type { GameState } from '../sim/types';
import { Btn, Jauge } from './bits';
import { pluriel } from './hooks';
import type { Play } from './play';
import { SOLO_ONLY } from './prefs';

const COLS = 3;
const ROWS = 5;
const place = ([col, row]: [number, number]): CSSProperties => ({ left: `${((col + 0.5) / COLS) * 100}%`, top: `${((row + 0.5) / ROWS) * 100}%` });

/** Une branche : les liens dessinés derrière, les compétences par-dessus. */
function Branche({ s, id, selected, onPick, onLearn }: { s: GameState; id: BranchId; selected: string; onPick: (id: string) => void; onLearn: (id: string) => void }) {
  const branch = BRANCHES.find((b) => b.id === id)!;
  const list = SKILLS.filter((x) => x.branch === id);
  const spent = list.reduce((n, x) => n + rankOf(s, x.id), 0);
  return (
    <section className={`lib-branche ${id}`}>
      <h3 title={branch.desc}><i aria-hidden="true">{branch.icon}</i>{branch.name}<small>{spent} / {list.reduce((n, x) => n + x.steps.length, 0)}</small></h3>
      <div className="arbre">
        <svg viewBox={`0 0 ${COLS * 100} ${ROWS * 100}`} preserveAspectRatio="none" aria-hidden="true">
          {list.flatMap((x) => x.needs.map((need) => {
            const from = findSkill(need)!;
            const on = rankOf(s, need) > 0;
            const [x0, y0, x1, y1] = [from.at[0] * 100 + 50, from.at[1] * 100 + 50, x.at[0] * 100 + 50, x.at[1] * 100 + 50];
            return <path key={`${need}-${x.id}`} className={rankOf(s, x.id) ? 'appris' : on ? 'ouvert' : ''} d={`M${x0} ${y0} C${x0} ${(y0 + y1) / 2} ${x1} ${(y0 + y1) / 2} ${x1} ${y1}`} />;
          }))}
        </svg>
        {list.map((x) => {
          const rank = rankOf(s, x.id);
          const state = rank >= x.steps.length ? 'max' : rank ? 'appris' : unlocked(s, x) ? 'ouvert' : 'ferme';
          const ready = !learnError(s, x.id);
          return (
            <button
              type="button" key={x.id} className={`noeud ${state} ${ready ? 'pret' : ''} ${x.cost > 1 ? 'grand' : ''} ${selected === x.id ? 'choisi' : ''}`} style={place(x.at)} title={x.name}
              aria-label={`${x.name}, rang ${rank} sur ${x.steps.length}`} aria-pressed={selected === x.id} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => onPick(x.id)} onFocus={() => onPick(x.id)}
              onClick={() => onPick(x.id)} onDoubleClick={() => onLearn(x.id)}
            >
              <i aria-hidden="true">{x.icon}</i>
              <span className="rangs" aria-hidden="true">{x.steps.map((v, i) => <b key={v} className={i < rank ? 'plein' : ''} />)}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Réglage propre à certaines compétences apprises. */
function Reglage({ play, x }: { play: Play; x: Skill }) {
  const s = play.session.state;
  if (!rankOf(s, x.id)) return null;
  if (x.id === 'adjoint') return <Btn tone={s.eco.auto ? 'vert' : 'papier'} aria-pressed={s.eco.auto} onClick={() => play.send({ k: 'auto', on: !s.eco.auto })}>{s.eco.auto ? 'Il commande chaque matin' : 'En pause : ne commande rien'}</Btn>;
  if (x.id !== 'vitrine') return null;
  return (
    <label className="vitrine">Rayon en vitrine
      <select value={s.env.promo ?? ''} onChange={(e) => play.send({ k: 'promo', id: (e.target.value || null) as (typeof LICENCES)[number]['id'] | null })}>
        <option value="">Aucun</option>
        {LICENCES.filter((l) => hasLicence(s, l.id) && l.id !== 'colis').map((l) => <option key={l.id} value={l.id}>{l.icon} {l.name}</option>)}
      </select>
    </label>
  );
}

export function Competences({ play }: { play: Play }) {
  const s = play.session.state;
  const [selected, setSelected] = useState(() => SKILLS.find((x) => !learnError(s, x.id))?.id ?? SKILLS[0].id);
  const [sure, setSure] = useState(false);
  const x = findSkill(selected)!;
  const rank = rankOf(s, x.id);
  const left = pointsLeft(s);
  const why = learnError(s, x.id);
  const lvl = level(s);
  const [from, to] = [xpForLevel(lvl), xpForLevel(lvl + 1)];
  const learn = (id: string) => { play.send({ k: 'learn', id }); };
  const branch = BRANCHES.find((b) => b.id === x.branch)!;
  const done = treeDone(s);
  return (
    <div className="lib-competences">
      <div className="branches">{BRANCHES.map((b) => <Branche key={b.id} s={s} id={b.id} selected={selected} onPick={setSelected} onLearn={learn} />)}</div>
      <div className="lib-fiche-competence">
        <div className={`medaillon ${x.branch}`}><i aria-hidden="true">{x.icon}</i></div>
        <div className="texte">
          <h3>{x.name}<small>{branch.name}, {x.steps.length > 1 ? `rang ${rank} sur ${x.steps.length}` : rank ? 'apprise' : 'à apprendre'}</small></h3>
          {rank > 0 && <p><b>Maintenant :</b> {x.text(x.steps[rank - 1])}</p>}
          {rank < x.steps.length && <p className={rank ? 'suite' : ''}>{rank > 0 && <b>Ensuite : </b>}{x.text(x.steps[rank])}</p>}
          <div className="actions">
            {rank < x.steps.length && <Btn tone={why ? 'papier' : 'tomate'} disabled={!!why} onClick={() => learn(x.id)}>{why ?? `Apprendre (${pluriel(x.cost, 'point')})`}</Btn>}
            <Reglage play={play} x={x} />
          </div>
        </div>
        <aside>
          <p className="points"><b>{left}</b> {left > 1 ? 'points à dépenser' : 'point à dépenser'}</p>
          <Jauge value={(s.eco.xp - from) / (to - from)} tone="jaune" label={`Vers le niveau ${lvl + 1}`} />
          <small>{done ? <>Arbre complet, bravo ! Chaque point en plus vaut {shortEuros(POINT_CASH)}.</> : 'Un point à chaque niveau, et 1 à 3 par trophée.'} Niveau {lvl + 1} dans {(to - s.eco.xp).toLocaleString('fr-BE')} XP.</small>
          {done && left > 0 && <Btn tone="vert" onClick={() => play.send({ k: 'cashPoints' })}>Échanger contre {shortEuros(left * POINT_CASH)}</Btn>}
          {pointsSpent(s) > 0 && <Btn tone={sure ? 'tomate' : 'nu'} disabled={s.eco.money < UNLEARN_PRICE} onClick={() => { if (sure) play.send({ k: 'unlearn' }); setSure(!sure); }}>{sure ? 'Vraiment tout oublier ?' : `Tout recommencer (${shortEuros(UNLEARN_PRICE)})`}</Btn>}
        </aside>
      </div>
    </div>
  );
}

/* ---- Trophées ----------------------------------------------------------- */

/** Seul, sans coop possible, les trophées d'équipe n'ont pas leur place. */
const TROPHIES_HERE = SOLO_ONLY ? TROPHIES.filter((t) => t.group !== 'equipe') : TROPHIES;
const GROUPS_HERE = TROPHY_GROUPS.filter(([group]) => TROPHIES_HERE.some((t) => t.group === group));

const MONEY = new Set(['sales', 'best', 'tips']);
const amount = (t: Trophy, n: number) => (MONEY.has(t.count) ? shortEuros(Math.floor(n / 100) * 100) : Math.floor(n).toLocaleString('fr-BE'));

export function Trophees({ play }: { play: Play }) {
  const s = play.session.state;
  const won = TROPHIES_HERE.filter((t) => t.id in s.trophies);
  const points = (list: Trophy[]) => list.reduce((n, t) => n + t.points, 0);
  return (
    <>
      <p className="lib-intro rangee"><span><b>{won.length} trophées sur {TROPHIES_HERE.length}</b>, soit {pluriel(points(won), 'point')} de compétence sur {points(TROPHIES_HERE)}.</span><Btn tone="cobalt" onClick={() => play.open('tablette', { tab: 'competences' })}>Dépenser mes points</Btn></p>
      {GROUPS_HERE.map(([group, title]) => (
        <section key={group}>
          <h3>{title}</h3>
          <ul className="lib-trophees">
            {TROPHIES_HERE.filter((t) => t.group === group).map((t) => {
              const day = s.trophies[t.id];
              const n = Math.min(t.goal, countOf(s, t.count));
              return (
                <li key={t.id} className={day ? 'gagne' : ''}>
                  <i aria-hidden="true">{t.icon}</i>
                  <div>
                    <b>{t.name}</b>
                    <p>{t.text}</p>
                    {day ? <small>Gagné le jour {day}</small> : <><Jauge value={n / t.goal} tone="cobalt" label={t.name} /><small>{amount(t, n)} sur {amount(t, t.goal)}</small></>}
                  </div>
                  <span className="prix">+{t.points}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
