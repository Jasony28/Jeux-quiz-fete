/** Affichage en jeu : argent, heure, objectifs, aide contextuelle et messages. */
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { WEATHER, dateLabel } from '../data/calendar';
import { furnitureDef } from '../data/furniture';
import { isPaper, product } from '../data/products';
import { xpForLevel } from '../data/progression';
import { findNeighbour } from '../data/neighbours';
import { resale } from '../sim/commands';
import { TUTORIAL, goalText, goalValue } from '../sim/goals';
import { euros, shortEuros } from '../sim/money';
import { happening } from '../sim/demand';
import { pointsLeft } from '../sim/skills';
import { heldBox, level, today } from '../sim/state';
import type { EventKind, GameEvent } from '../sim/types';
import { fr } from '../view/tools';
import { Etoiles, Jauge, Photo, Touche } from './bits';
import { heure, pluriel, useNews, useTick, useUi } from './hooks';
import type { Play } from './play';
import { usePrefs } from './prefs';

const ICONS: Partial<Record<EventKind, string>> = { camion: '🚚', info: 'ℹ️', bravo: '🎉', alerte: '⚠️', ouvre: '🔔', ferme: '🌙', achat: '🧾', vol: '🚨', attrape: '🦸', frites: '🍟', objectif: '🏅', niveau: '⭐', trophee: '🏆', apprend: '🎓', coursier: '🚲', evenement: '📣', visite: '✨', fanfare: '🎺' };

/** Sommes qui s'envolent à côté de la caisse. */
function Gains({ money }: { money: number }) {
  const last = useRef(money);
  const key = useRef(0);
  const [list, setList] = useState<{ key: number; v: number }[]>([]);
  useEffect(() => {
    const v = money - last.current;
    last.current = money;
    if (!v) return;
    const item = { key: key.current++, v };
    setList((l) => [...l, item].slice(-4));
    setTimeout(() => setList((l) => l.filter((x) => x !== item)), 1500);
  }, [money]);
  return <span className="lib-gains" aria-hidden="true">{list.map(({ key: k, v }) => <b key={k} className={v > 0 ? 'plus' : 'moins'}>{euros(v, true)}</b>)}</span>;
}

function Argent({ play }: { play: Play }) {
  const s = play.session.state;
  const lvl = level(s);
  const [from, to] = [xpForLevel(lvl), xpForLevel(lvl + 1)];
  const points = pointsLeft(s);
  const { mute } = usePrefs();
  return (
    <div className="lib-coin hg">
      <div className={`lib-argent ${s.eco.money < 0 ? 'rouge' : ''}`}><span>{euros(s.eco.money)}</span><Gains money={s.eco.money} /></div>
      <div className="lib-niveau">
        <b title={`Niveau ${lvl}`}>{lvl}</b>
        <span><Jauge value={(s.eco.xp - from) / (to - from)} tone="jaune" label="Expérience" /><Etoiles value={s.eco.rep / 20} label={`Réputation : ${Math.round(s.eco.rep)} sur 100`} /></span>
      </div>
      {points > 0 && <p className="lib-points" key={points}><b>{points}</b> {points > 1 ? 'points de compétence' : 'point de compétence'} <Touche code="KeyC" /></p>}
      {mute && <p className="lib-points muet">Son coupé <Touche>M</Touche></p>}
    </div>
  );
}

function Horloge({ play }: { play: Play }) {
  const s = play.session.state;
  const { phase, minute, weather } = s.env;
  const left = Object.values(s.customers).filter((c) => c.step !== 'part' && c.step !== 'fuit').length;
  const news = happening(s);
  return (
    <div className="lib-temps">
    <div className="lib-horloge">
      <span className={`lib-etat ${phase}`}>{phase === 'matin' ? 'Pas encore ouvert' : phase === 'ouvert' ? 'Ouvert' : left ? `Fermé · encore ${pluriel(left, 'client')}` : 'Fermé'}</span>
      <b>{heure(minute)}</b>
      <span className="jour"><i aria-hidden="true">{WEATHER[weather].icon}</i> {dateLabel(today(s))} · jour {s.env.day}</span>
    </div>
    {news && <p className="lib-evenement" title={`${news.text} ${news.tip}`}><i aria-hidden="true">{news.icon}</i> {news.name}</p>}
    </div>
  );
}

function Objectifs({ play }: { play: Play }) {
  const s = play.session.state;
  const step = s.tuto >= 0 ? TUTORIAL[s.tuto] : null;
  if (step) return (
    <div className="lib-coin hd">
      <div className="lib-recitatif tuto" key={s.tuto}>
        <small>Premiers pas, {s.tuto + 1} sur {TUTORIAL.length}</small>
        <b>{fr(step.text)}</b>
        <p>{fr(step.hint)}</p>
      </div>
    </div>
  );
  return (
    <div className="lib-coin hd">
      <div className="lib-recitatif">
        <small>Objectifs du jour</small>
        <ul className="lib-objectifs">
          {s.goals.map((g, i) => {
            const v = goalValue(s.stats, g);
            return (
              <li key={i} className={g.done ? 'fait' : ''}>
                <span>{goalText(g)}</span>
                {g.done ? <em>Réussi</em> : <em>{g.k === 'sales' ? shortEuros(Math.floor(v / 100) * 100) : v} / {g.k === 'sales' ? shortEuros(g.n) : g.n}</em>}
                <Jauge value={v / g.n} tone={g.done ? 'vert' : 'cobalt'} label={goalText(g)} />
              </li>
            );
          })}
        </ul>
        {s.requests.length > 0 && <p className="voisins"><i aria-hidden="true">🚲</i> {s.requests.map((r) => findNeighbour(r.who).name).join(', ')}</p>}
      </div>
    </div>
  );
}

const keepNews = (e: GameEvent) => (e.k === 'chat' ? 12000 : e.t && e.k !== 'niveau' && e.k !== 'trophee' && ICONS[e.k] ? (e.k === 'evenement' ? 10000 : 6000) : null);
function Messages({ play }: { play: Play }) {
  const list = useNews(play.session, keepNews, 5);
  return (
    <div className="lib-coin bg" aria-live="polite">
      {list.map((e) => e.k === 'chat'
        ? <p key={e.key} className="lib-note chat"><b style={{ color: e.who?.color }}>{e.who?.name ?? 'Quelqu’un'}</b> {fr(e.t!)}</p>
        : <p key={e.key} className={`lib-note ${e.k}`}><i aria-hidden="true">{ICONS[e.k]}</i>{fr(e.t!)}</p>)}
    </div>
  );
}
const keepLevel = (e: GameEvent) => (e.k === 'niveau' || e.k === 'trophee' ? 5200 : null);
function Niveau({ play }: { play: Play }) {
  const list = useNews(play.session, keepLevel, 2);
  return <div className="lib-bandeaux">{list.map((e) => <div key={e.key} className={`lib-bandeau ${e.k}`} role="status"><b>{e.k === 'trophee' ? '🏆' : e.v}</b><span>{fr(e.t ?? '')}</span></div>)}</div>;
}

/** Ce que je porte, et les touches utiles du moment. */
function Mains({ play }: { play: Play }) {
  const { session } = play;
  const s = session.state;
  const box = heldBox(s, session.me);
  const hold = session.player?.hold;
  const parcel = hold?.k === 'parcel' ? s.parcels[hold.id] : null;
  const fries = Math.ceil((session.player?.fries ?? -1) - session.clock());
  return (
    <div className="lib-coin bd">
      {fries > 0 && <div className="lib-recitatif frites"><b>🍟 {fries} s</b> de super-vitesse</div>}
      {box && (
        <div className="lib-recitatif porte">
          <Photo p={box.p} day={s.env.day} size={3.6} />
          <span><b>{product(box.p).name}</b><small>{!box.n ? 'Carton vide : bulle à papier !' : (box.c ?? 1) > 1 ? `${box.c} cartons, ${box.n} articles` : `${box.n} sur ${isPaper(product(box.p)) ? 20 : product(box.p).box} dans le ${isPaper(product(box.p)) ? 'paquet' : 'carton'}`}</small></span>
        </div>
      )}
      {parcel && <div className="lib-recitatif porte"><span><b>Colis n° {parcel.n}</b><small>À remettre au comptoir</small></span></div>}
      <p className="lib-touches">
        {(box || parcel) && <span><Touche code="KeyG" /> Poser</span>}
        <span><Touche>Tab</Touche> Tablette</span>
        {session.online && <span><Touche code="KeyT" /> Parler</span>}
        <span><Touche code="Escape" /> Pause</span>
      </p>
    </div>
  );
}

/** Aide au centre de l'écran : ce qu'on vise et ce qu'on peut en faire. */
function Aide({ play }: { play: Play }) {
  const ui = useUi(play);
  const s = play.session.state;
  const { choice, build, refusal } = ui;
  const aimed = ui.aim ? s.furniture[ui.aim] : null;
  const def = build && build !== 'choisir' ? furnitureDef(build.t) : null;
  return (
    <>
      {!ui.till && !ui.free && <i className={`lib-viseur ${choice?.main || build ? 'actif' : ''}`} aria-hidden="true" />}
      <div className="lib-aide">
        {build === 'choisir' ? (
          <div className="lib-recitatif">
            <b>{aimed ? furnitureDef(aimed.t).name : 'Aménagement : vise un meuble'}</b>
            <p className="actions">{aimed && <><span><Touche>Clic</Touche> Déplacer</span><span><Touche code="KeyX" /> Revendre ({shortEuros(resale(furnitureDef(aimed.t)))})</span></>}<span><Touche code="KeyB" /> Terminer</span></p>
          </div>
        ) : build && def ? (
          <div className="lib-recitatif">
            <b>{def.name}{!build.from && ` · ${shortEuros(def.price)}`}</b>
            {ui.buildWhy ? <p className="non">{fr(ui.buildWhy)}</p> : ui.buildNote && <p className={ui.buildNote.ok ? 'oui' : 'moyen'}>{fr(ui.buildNote.text)}</p>}
            <p className="actions"><span className={ui.buildWhy ? 'eteint' : ''}><Touche>Clic</Touche> Poser ici</span><span><Touche code="KeyR" /> Tourner</span><span><Touche>Clic droit</Touche> Annuler</span></p>
          </div>
        ) : choice && (choice.title || choice.main) && !ui.panel && !ui.till ? (
          <div className="lib-recitatif">
            {choice.title && <b>{choice.title}</b>}
            {choice.detail && <small>{choice.detail}</small>}
            {(choice.main || choice.alt) && <p className="actions">{choice.main && <span><Touche code="KeyE" /> {choice.main.label}</span>}{choice.alt && <span><Touche code="KeyF" /> {choice.alt.label}</span>}</p>}
            {choice.why && !choice.main && <p className="non">{fr(choice.why)}</p>}
          </div>
        ) : null}
        {refusal && <p key={refusal.n} className={`lib-refus ${refusal.n < 0 ? 'doux' : ''}`} role="status">{fr(refusal.t)}</p>}
      </div>
    </>
  );
}

/** Joueurs présents, quand on est plusieurs. */
function Equipe({ play }: { play: Play }) {
  const { session } = play;
  if (!session.online) return null;
  return (
    <div className="lib-joueurs">
      <span className="code">Code <b>{session.code}</b></span>
      {Object.values(session.state.players).map((p) => <span key={p.id} style={{ '--c': p.color } as CSSProperties}>{p.name}{p.id === session.me && ' (toi)'}</span>)}
      {session.waiting && <em>L’hôte est parti, on reprend la partie…</em>}
      {!session.waiting && session.stalled && <em>Connexion lente…</em>}
    </div>
  );
}

export function Hud({ play }: { play: Play }) {
  useTick(play.session);
  const ui = useUi(play);
  const quiet = ui.panel === 'tablette' || ui.panel === 'pause' || play.session.state.env.phase === 'bilan';
  return (
    <div className={`lib-hud ${quiet ? 'efface' : ''} ${ui.till ? 'comptoir' : ''}`}>
      <Argent play={play} />
      <Horloge play={play} />
      <Equipe play={play} />
      <Niveau play={play} />
      {!ui.till && <Objectifs play={play} />}
      <Messages play={play} />
      {!ui.till && <Mains play={play} />}
      <Aide play={play} />
      {ui.needClick && !ui.panel && <p className="lib-clic">Clique pour jouer</p>}
      {ui.free && !ui.panel && !ui.till && <p className="lib-clic bas">Glisse la souris pour tourner la tête, clique sur un objet pour agir</p>}
    </div>
  );
}
