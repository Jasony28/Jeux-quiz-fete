/** Une partie en cours : la scène 3D et tous les écrans par-dessus. */
import { useEffect, useRef, useState } from 'react';
import { dateLabel, feastsOn } from '../data/calendar';
import { city } from '../data/cities';
import type { Session } from '../net/session';
import { today } from '../sim/state';
import { Btn } from './bits';
import { useTick, useUi } from './hooks';
import { Hud } from './Hud';
import { Discussion, Pause, Prix } from './Panels';
import { Play } from './play';
import { Bilan } from './Summary';
import { Tablette } from './Tablet';
import { Caisse } from './Till';

/** Carton de début de journée. */
function Matinee({ play }: { play: Play }) {
  const s = play.session.state;
  useTick(play.session, 500);
  const d = today(s);
  const feast = feastsOn(d.iso, s.shop.city).find((f) => f.inDays === 0);
  if (s.env.phase === 'bilan') return null;
  return <div className="lib-matin" key={s.env.day} aria-hidden="true"><small>Jour {s.env.day}</small><b>{dateLabel(d)} {d.y}</b><span>{feast ? `${feast.feast.icon} ${feast.feast.name}` : `${s.shop.name}, ${city(s.shop.city).name}`}</span></div>;
}

function Ecrans({ play, onQuit }: { play: Play; onQuit: () => void }) {
  const ui = useUi(play);
  useTick(play.session, 250);
  const evening = play.session.state.env.phase === 'bilan';
  return (
    <>
      <Hud play={play} />
      <Matinee play={play} />
      <Caisse play={play} />
      {ui.panel === 'prix' && ui.price && <Prix key={ui.price} play={play} />}
      {ui.panel === 'chat' && <Discussion play={play} />}
      {ui.panel === 'tablette' && !evening && <Tablette play={play} />}
      <Bilan play={play} />
      {ui.panel === 'pause' && <Pause play={play} onQuit={onQuit} />}
    </>
  );
}

export function Partie({ session, guest, onQuit }: { session: Session; guest: boolean; onQuit: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState<Play | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const canvas = document.createElement('canvas');
    stage.current!.prepend(canvas);
    let p: Play | null = null;
    let gone = false;
    const fail = (e: unknown) => { console.warn('[librairie] 3D', e); if (!gone) setFailed(true); };
    try {
      p = new Play(canvas, layer.current!, session, guest);
      const mine = p;
      mine.start().then(() => { if (!gone) setPlay(mine); }).catch(fail);
    } catch (e) { fail(e); }
    if (import.meta.env.DEV) Object.assign(window, { play: p });
    return () => { gone = true; setPlay(null); p?.dispose(); canvas.remove(); };
  }, [session, guest]);

  return (
    <div className="lib-partie" ref={stage}>
      <div className="lib-tags" ref={layer} aria-hidden="true" />
      {play && <Ecrans play={play} onQuit={onQuit} />}
      <div className={`lib-charge ${play ? 'leve' : ''}`}>
        <div>
          {failed ? <><b>La 3D ne démarre pas</b><p>Essaie avec une version récente de Chrome, Edge ou Firefox, et vérifie que l’accélération graphique est activée.</p><Btn onClick={onQuit}>Retour au menu</Btn></>
            : <><b>{session.state.shop.name}</b><p>On lève le volet…</p></>}
        </div>
      </div>
    </div>
  );
}
