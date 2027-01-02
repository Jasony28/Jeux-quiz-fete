/** Petits écrans : prix d'un article, discussion, invitation, pause et réglages. */
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { MAX_PLAYERS } from '../data/progression';
import { product } from '../data/products';
import { priceOpinion } from '../sim/advice';
import { euros } from '../sim/money';
import { priceOf, stockOf } from '../sim/state';
import { backend } from '../../lib/backend';
import { Btn, Photo, Saisie, Touche } from './bits';
import { pluriel, useTick, useUi } from './hooks';
import type { Play } from './play';
import { SOLO_ONLY, setPrefs, usePrefs } from './prefs';

const step5 = (v: number) => Math.max(5, Math.round(v / 5) * 5);

export function Prix({ play }: { play: Play }) {
  const ui = useUi(play);
  const s = play.session.state;
  const p = product(ui.price!);
  const [v, setV] = useState(() => priceOf(s, p.id));
  const avis = priceOpinion(v, p.price);
  const stock = stockOf(s)[p.id];
  const ok = () => { if (play.send({ k: 'price', p: p.id, v }).ok) { play.sounds.play('valide'); play.close(); } };
  return (
    <div className="lib-voile" onMouseDown={(e) => { if (e.target === e.currentTarget) play.close(); }}>
      <Saisie className="lib-fenetre prix" onOk={ok} onWheel={(e) => setV((x) => step5(x + (e.deltaY < 0 ? 5 : -5)))}>
        <Photo p={p.id} size={7} />
        <div>
          <h2>{p.name}</h2>
          <p className="muet">{stock ? `${stock.shelf} en rayon, ${stock.boxes} en carton` : 'Plus rien en stock'}</p>
          <p className="montant">{euros(v)}</p>
          <input type="range" aria-label="Prix de vente" min={step5(p.cost * 0.8)} max={step5(p.price * 1.8)} step={5} value={v} onChange={(e) => setV(Number(e.target.value))} autoFocus />
          <p className={`lib-avis-prix ${avis.tone}`}>{avis.text}</p>
          <dl className="lib-lignes">
            <div><dt>Prix d’achat</dt><dd>{euros(p.cost)}</dd></div>
            <div><dt>Prix conseillé</dt><dd>{euros(p.price)}</dd></div>
            <div><dt>Tu gagnes par article</dt><dd className={v < p.cost ? 'rouge' : 'vert'}>{euros(v - p.cost, true)}</dd></div>
          </dl>
          <div className="lib-choix">
            <Btn onClick={() => setV(step5(p.price * 0.9))}>Promo −10 %</Btn>
            <Btn onClick={() => setV(p.price)}>Conseillé</Btn>
            <Btn onClick={() => setV(step5(p.price * 1.08))}>+8 %</Btn>
          </div>
          <div className="lib-choix fin">
            <Btn onClick={() => play.close()}>Annuler</Btn>
            <Btn tone="cobalt" onClick={ok}>Afficher ce prix <Touche code="Enter" /></Btn>
          </div>
        </div>
      </Saisie>
    </div>
  );
}

export function Discussion({ play }: { play: Play }) {
  const [t, setT] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  return (
    <Saisie className="lib-chat" onOk={() => { if (t.trim()) play.send({ k: 'say', t }); play.close(); }}>
      <input ref={input} value={t} maxLength={90} placeholder="Dis quelque chose à l’équipe…" aria-label="Message" onChange={(e) => setT(e.target.value)} onBlur={() => play.ui.panel === 'chat' && play.close()} />
    </Saisie>
  );
}

/* ---- Jouer à plusieurs --------------------------------------------------- */

const inviteLink = (code: string) => {
  const url = new URL(`${import.meta.env.BASE_URL}librairie`, location.href);
  url.searchParams.set('code', code);
  if (backend.kind === 'local') url.searchParams.set('backend', 'local');
  return url.toString();
};

export function Inviter({ play }: { play: Play }) {
  const { session } = play;
  useTick(session, 400);
  const [wait, setWait] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  if (SOLO_ONLY) return <p className="muet">Cette version se joue seul. La coop à {MAX_PLAYERS} est sur le site du jeu.</p>;
  if (!session.code) return (
    <div className="lib-inviter">
      <p>Ouvre ta librairie à tes amis : jusqu’à {MAX_PLAYERS} personnes dans le même magasin, chacun sur son ordinateur.</p>
      <Btn tone="cobalt" disabled={wait} onClick={() => {
        setWait(true);
        setError('');
        session.invite().catch(() => setError('Impossible de joindre le serveur. Vérifie ta connexion, puis réessaie.')).finally(() => setWait(false));
      }}>{wait ? 'Un instant…' : 'Créer un code d’invitation'}</Btn>
      {error && <p className="rouge">{error}</p>}
    </div>
  );
  const code = session.code;
  return (
    <div className="lib-inviter">
      <p>Tes amis ouvrent le jeu, choisissent « Rejoindre un ami » et tapent ce code :</p>
      <p className="lib-code">{code}</p>
      <Btn onClick={() => { void navigator.clipboard?.writeText(inviteLink(code)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); }).catch(() => setError(inviteLink(code))); }}>{copied ? 'Lien copié !' : 'Copier le lien d’invitation'}</Btn>
      {error && <p className="muet lien">{error}</p>}
      {backend.kind === 'local' && <p className="muet">Mode local : ça ne marche qu’entre onglets de ce navigateur.</p>}
      <ul className="lib-presents">
        {Object.values(session.state.players).map((p) => <li key={p.id} style={{ '--c': p.color } as CSSProperties}>{p.name}{p.id === session.me ? ' (toi)' : ''}{session.isHostPlayer(p.id) && <small>hôte</small>}</li>)}
      </ul>
      <p className="muet">{pluriel(Object.keys(session.state.players).length, 'joueur')} sur {MAX_PLAYERS}. Si l’hôte s’en va, un autre reprend la partie tout seul.</p>
    </div>
  );
}

/* ---- Réglages et pause ---------------------------------------------------- */

export function Reglages() {
  const prefs = usePrefs();
  const slider = (label: string, key: 'volume' | 'fx' | 'voice' | 'music' | 'air' | 'sens', max: number) => (
    <label className="lib-reglage"><span>{label}</span><input type="range" min={key === 'sens' ? 0.2 : 0} max={max} step={0.05} value={prefs[key]} onChange={(e) => setPrefs({ [key]: Number(e.target.value) })} /><output>{Math.round(prefs[key] * 100)} %</output></label>
  );
  return (
    <div className="lib-reglages">
      {slider('Volume général', 'volume', 1)}
      {slider('Bruitages', 'fx', 1)}
      {slider('Voix des clients', 'voice', 1)}
      {slider('Radio du magasin', 'music', 1)}
      {slider('Rue et météo', 'air', 1)}
      <label className="lib-reglage case"><span>Couper tous les sons <Touche>M</Touche></span><input type="checkbox" checked={prefs.mute} onChange={(e) => setPrefs({ mute: e.target.checked })} /></label>
      {slider('Vitesse de la souris', 'sens', 3)}
      <label className="lib-reglage"><span>Qualité de l’image</span>
        <select value={prefs.quality} onChange={(e) => setPrefs({ quality: e.target.value as typeof prefs.quality })}>
          <option value="auto">Automatique</option><option value="haute">Haute</option><option value="moyenne">Moyenne</option><option value="basse">Basse</option>
        </select>
      </label>
      <label className="lib-reglage case"><span>Balancement de la tête en marchant</span><input type="checkbox" checked={prefs.bob} onChange={(e) => setPrefs({ bob: e.target.checked })} /></label>
    </div>
  );
}

export function Commandes() {
  return (
    <dl className="lib-commandes">
      <div><dt><Touche code="KeyW" /><Touche code="KeyA" /><Touche code="KeyS" /><Touche code="KeyD" /></dt><dd>Marcher</dd></div>
      <div><dt><Touche code="ShiftLeft" /></dt><dd>Courir</dd></div>
      <div><dt><Touche code="KeyE" /> ou <Touche>Clic</Touche></dt><dd>Agir : prendre, poser, ouvrir, encaisser. Garde appuyé pour remplir vite.</dd></div>
      <div><dt><Touche code="KeyF" /> ou <Touche>Clic droit</Touche></dt><dd>Reprendre un article du rayon</dd></div>
      <div><dt><Touche code="KeyG" /></dt><dd>Poser ce que tu portes</dd></div>
      <div><dt><Touche>Tab</Touche></dt><dd>Tablette : commandes, prix, meubles, équipe</dd></div>
      <div><dt><Touche code="KeyC" /></dt><dd>Arbre de compétences</dd></div>
      <div><dt><Touche code="KeyB" /></dt><dd>Aménager le magasin</dd></div>
      <div><dt><Touche code="KeyN" /></dt><dd>Morceau suivant à la radio</dd></div>
      <div><dt><Touche>M</Touche></dt><dd>Couper ou remettre le son</dd></div>
      {!SOLO_ONLY && <><div><dt><Touche code="KeyT" /></dt><dd>Écrire aux autres joueurs</dd></div>
      <div><dt><Touche code="KeyV" /></dt><dd>Montrer ce que tu vises à l’équipe. Garde appuyé pour choisir un signe.</dd></div>
      <div><dt><Touche code="KeyK" /></dt><dd>Postes et défi, à plusieurs</dd></div></>}
    </dl>
  );
}

export function Pause({ play, onQuit }: { play: Play; onQuit: () => void }) {
  const [view, setView] = useState<'menu' | 'reglages' | 'commandes' | 'amis'>('menu');
  const { session } = play;
  const s = session.state;
  const back = <Btn onClick={() => setView('menu')}>Retour</Btn>;
  return (
    <div className="lib-voile">
      <div className="lib-fenetre pause">
        <h2>{view === 'menu' ? (session.role === 'solo' ? 'Pause' : 'Menu') : view === 'reglages' ? 'Réglages' : view === 'commandes' ? 'Commandes' : 'Jouer à plusieurs'}</h2>
        {view === 'menu' && (
          <>
            {session.role !== 'solo' && <p className="muet">La partie continue pour les autres pendant ce temps.</p>}
            <div className="lib-liste">
              <Btn tone="cobalt" onClick={() => play.close()}>Reprendre</Btn>
              {!SOLO_ONLY && <Btn onClick={() => setView('amis')}>Jouer à plusieurs</Btn>}
              <Btn onClick={() => setView('reglages')}>Réglages</Btn>
              <Btn onClick={() => setView('commandes')}>Commandes</Btn>
              <Btn onClick={() => { const on = !!document.fullscreenElement; void (on ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); }}>Plein écran</Btn>
              {s.tuto >= 0 && <Btn onClick={() => { play.send({ k: 'skipTuto' }); play.close(); }}>Passer les premiers pas</Btn>}
              <Btn tone="tomate" onClick={onQuit}>{session.role === 'invite' ? 'Quitter la librairie' : 'Enregistrer et quitter'}</Btn>
            </div>
          </>
        )}
        {view === 'reglages' && <><Reglages />{back}</>}
        {view === 'commandes' && <><Commandes />{back}</>}
        {view === 'amis' && <><Inviter play={play} />{back}</>}
      </div>
    </div>
  );
}
