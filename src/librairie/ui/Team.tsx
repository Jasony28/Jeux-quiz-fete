/** À plusieurs : qui fait quoi, la roue des signes, les postes et le défi du jour. */
import type { CSSProperties } from 'react';
import { JOBS, SIGNS, findJob } from '../data/team';
import type { Session } from '../net/session';
import { DEPTH } from '../sim/space';
import { shortEuros } from '../sim/money';
import { challengeText, challengeValue, doing } from '../sim/team';
import { fr } from '../view/tools';
import { Btn, Jauge, Touche } from './bits';
import { useUi } from './hooks';
import type { Play } from './play';

const tint = (color: string) => ({ '--c': color }) as CSSProperties;

/** Où se trouve un joueur qui n'a rien dans les mains. */
function where(session: Session, pid: string): string {
  const at = session.poseOf(pid);
  return !at ? 'arrive' : at.z < 0 ? 'dans la réserve' : at.z < DEPTH ? 'dans le magasin' : at.z < 20 ? 'dans la rue' : 'sur la place';
}

function Defi({ play }: { play: Play }) {
  const s = play.session.state;
  const g = s.defi;
  if (!g) return null;
  const v = challengeValue(s, g);
  return (
    <div className={`lib-defi ${g.done ? 'fait' : ''}`}>
      <small>Défi d’équipe</small>
      <span>{challengeText(g)}</span>
      {g.done ? <em>Réussi</em> : <em>{v} / {g.n}</em>}
      <Jauge value={v / g.n} tone={g.done ? 'vert' : 'cobalt'} label={challengeText(g)} />
    </div>
  );
}

/** Coin de l'écran : toute l'équipe d'un coup d'œil. */
export function Equipiers({ play }: { play: Play }) {
  const { session } = play;
  const s = session.state;
  if (!session.online) return null;
  const players = Object.values(s.players).sort((a, b) => Number(a.id === session.me) - Number(b.id === session.me));
  const mine = session.player;
  return (
    <div className="lib-equipiers">
      <ul>
        {players.map((p) => {
          const job = findJob(p.job);
          const act = doing(s, p.id);
          const me = p.id === session.me;
          return (
            <li key={p.id} style={tint(p.color)}>
              <b>{p.name}</b>
              {job && <i title={job.name} aria-label={`Poste : ${job.name}`}>{job.icon}</i>}
              {me ? <small>toi</small> : <small>{act ? act.text : where(session, p.id)}</small>}
            </li>
          );
        })}
      </ul>
      {players.length < 2 ? <p className="code">Code à donner : <b>{session.code}</b></p>
        : <p className="touches"><span><Touche code="KeyV" /> Faire signe</span>{!mine?.job && <span><Touche code="KeyK" /> Choisir un poste</span>}</p>}
      <Defi play={play} />
      {session.waiting && <p className="souci">L’hôte est parti, on reprend la partie…</p>}
      {!session.waiting && session.stalled && <p className="souci">Connexion lente…</p>}
    </div>
  );
}

/** Place d'un signe autour du centre, en em : plus large que haut, comme les étiquettes. */
const seat = (i: number) => { const a = (i * Math.PI * 2) / SIGNS.length; return { '--x': `${(Math.sin(a) * 13.5).toFixed(2)}em`, '--y': `${(-Math.cos(a) * 9.6).toFixed(2)}em` } as CSSProperties; };
/** Roue des signes : V enfoncé, on pousse la souris vers un signe, on relâche. */
export function Roue({ play }: { play: Play }) {
  const ui = useUi(play);
  if (ui.wheel === null) return null;
  const sign = SIGNS[ui.wheel];
  return (
    <div className="lib-roue" role="menu" aria-label="Faire signe à l’équipe">
      {SIGNS.map((x, i) => (
        <span key={x.id} role="menuitem" className={i === ui.wheel ? 'vise' : ''} style={seat(i)}><i aria-hidden="true">{x.icon}</i><b>{x.label}</b><kbd>{i + 1}</kbd></span>
      ))}
      <p>{fr(sign ? sign.text : 'Pousse la souris vers un signe')}</p>
    </div>
  );
}

/** Tablette, « Jouer à plusieurs » : le poste de chacun, le défi et la journée de l'équipe. */
export function Equipage({ play }: { play: Play }) {
  const { session } = play;
  const s = session.state;
  if (!session.online) return null;
  const players = Object.values(s.players);
  const mine = session.player?.job ?? null;
  const alone = players.length < 2;
  return (
    <>
      <h3>Ton poste</h3>
      <p className="muet">{alone ? 'Choisis déjà : ton avantage commence dès qu’un ami arrive.' : 'Chacun le sien, et on en change quand on veut.'}</p>
      <ul className="lib-jobs">
        {JOBS.map((j) => {
          const on = mine === j.id;
          const who = players.filter((p) => p.job === j.id);
          return (
            <li key={j.id} className={on ? 'pris' : ''}>
              <p className="tete"><i aria-hidden="true">{j.icon}</i><b>{j.name}</b></p>
              <p>{j.text}</p>
              <p className="qui">{who.map((p) => <span key={p.id} style={tint(p.color)}>{p.name}</span>)}</p>
              <Btn tone={on ? 'vert' : 'jaune'} onClick={() => play.send({ k: 'job', id: on ? null : j.id })}>{on ? 'C’est ton poste' : 'Prendre ce poste'}</Btn>
            </li>
          );
        })}
      </ul>
      {!alone && (
        <>
          <h3>La journée de l’équipe</h3>
          {s.defi && <p className="lib-defi-texte">{s.defi.done ? 'Défi réussi' : 'Défi du jour'} : <b>{challengeText(s.defi)}</b> ({s.defi.done ? 'bravo à tous' : `${challengeValue(s, s.defi)} sur ${s.defi.n}`}). Récompense : {shortEuros(s.defi.cash)} et {s.defi.xp} XP.</p>}
          <table className="lib-table">
            <thead><tr><th>Joueur</th><th>Clients encaissés</th><th>Articles rangés</th><th>Cartons recyclés</th><th>Cartons passés</th><th>Voleurs</th></tr></thead>
            <tbody>
              {players.map((p) => {
                const d = s.stats.players[p.id];
                return <tr key={p.id}><td><b className="lib-pastille" style={tint(p.color)}>{p.name}</b></td><td>{d?.served ?? 0}</td><td>{d?.put ?? 0}</td><td>{d?.recycled ?? 0}</td><td>{d?.passed ?? 0}</td><td>{d?.caught ?? 0}</td></tr>;
              })}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}
