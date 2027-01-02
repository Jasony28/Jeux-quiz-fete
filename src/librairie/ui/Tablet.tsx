/** La tablette de gestion : un onglet par tâche. */
import type { FC } from 'react';
import { LICENCES } from '../data/products';
import { PROJECTS } from '../data/square';
import { adviceFor } from '../sim/advice';
import { euros } from '../sim/money';
import { pointsLeft } from '../sim/skills';
import { paidFor, projectLock } from '../sim/square';
import { hasLicence, level } from '../sim/state';
import type { GameState } from '../sim/types';
import { Btn, Touche } from './bits';
import { useTick, useUi } from './hooks';
import { SOLO_ONLY } from './prefs';
import type { Play, Tab } from './play';
import { Accueil, Avis, Comptes, Coop } from './TabOffice';
import { Equipe, Licences, Magasin, Meubles } from './TabShop';
import { Competences, Trophees } from './TabSkills';
import { Quartier } from './TabNeighbours';
import { Place } from './TabSquare';
import { Commander, Matin, PrixTous } from './TabStock';

const TABS: { id: Tab; icon: string; name: string; view: FC<{ play: Play }>; badge?: (s: GameState) => number }[] = [
  { id: 'accueil', icon: '🏠', name: 'Aujourd’hui', view: Accueil, badge: (s) => adviceFor(s).filter((a) => a.icon === '🛒' || a.icon === '🪑').length },
  { id: 'competences', icon: '🎓', name: 'Compétences', view: Competences, badge: (s) => Math.max(0, pointsLeft(s)) },
  { id: 'quartier', icon: '🚲', name: 'Quartier', view: Quartier, badge: (s) => s.requests.length },
  { id: 'place', icon: '⛲', name: 'La place', view: Place, badge: (s) => PROJECTS.filter((x) => paidFor(s, x.id) < x.cost && !projectLock(s, x, level(s)) && s.eco.money >= x.cost - paidFor(s, x.id)).length },
  { id: 'commander', icon: '🛒', name: 'Commander', view: Commander },
  { id: 'matin', icon: '📰', name: 'Chaque matin', view: Matin },
  { id: 'prix', icon: '🏷️', name: 'Prix', view: PrixTous },
  { id: 'meubles', icon: '🪑', name: 'Meubles', view: Meubles },
  { id: 'licences', icon: '🔓', name: 'Nouveaux rayons', view: Licences, badge: (s) => LICENCES.filter((l) => !hasLicence(s, l.id) && level(s) >= l.level && s.eco.money >= l.price).length },
  { id: 'equipe', icon: '🧑‍🤝‍🧑', name: 'Équipe', view: Equipe },
  { id: 'magasin', icon: '🏗️', name: 'Magasin', view: Magasin },
  { id: 'comptes', icon: '📒', name: 'Comptes', view: Comptes },
  { id: 'trophees', icon: '🏆', name: 'Trophées', view: Trophees },
  { id: 'avis', icon: '💬', name: 'Avis des clients', view: Avis },
  ...(SOLO_ONLY ? [] : [{ id: 'coop' as const, icon: '🎮', name: 'Jouer à plusieurs', view: Coop }]),
];

export function Tablette({ play }: { play: Play }) {
  const { session } = play;
  useTick(session, 200);
  const ui = useUi(play);
  const s = session.state;
  const current = TABS.find((t) => t.id === ui.tab) ?? TABS[0];
  const go = (tab: Tab) => { play.sounds.play('choix'); play.open('tablette', { tab }); };
  const View = current.view;
  return (
    <div className="lib-voile" onMouseDown={(e) => { if (e.target === e.currentTarget) play.close(); }}>
      <div className="lib-tablette" role="dialog" aria-label="Tablette de gestion">
        <nav>
          {TABS.map((t) => {
            const n = t.badge?.(s) ?? 0;
            return <button type="button" key={t.id} className={t.id === current.id ? 'ici' : ''} aria-current={t.id === current.id ? 'page' : undefined} onMouseDown={(e) => e.preventDefault()} onClick={() => go(t.id)}><i aria-hidden="true">{t.icon}</i>{t.name}{n > 0 && <em>{n}</em>}</button>;
          })}
        </nav>
        <section>
          <header><h2>{current.name}</h2><span className={`lib-argent petit ${s.eco.money < 0 ? 'rouge' : ''}`}><span>{euros(s.eco.money)}</span></span><Btn onClick={() => play.close()}>Fermer <Touche>Tab</Touche></Btn></header>
          <div className={`contenu ${current.id}`} key={current.id}><View play={play} /></div>
        </section>
      </div>
    </div>
  );
}
