/** Menu : nouvelle librairie, reprise d'une partie ou visite chez un ami. */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { NAME_MAX_LENGTH, PLAYER_COLORS } from '../../config/gameConfig';
import { useAccount } from '../../lib/account';
import { backend } from '../../lib/backend';
import { defaultCharacter } from '../../utils/look';
import { nextMonday } from '../data/calendar';
import { CITIES, type CityId, city as cityOf } from '../data/cities';
import { MAX_PLAYERS } from '../data/progression';
import { type LastRoom, type SaveInfo, deleteSave, lastRoom, listSaves, loadGame } from '../net/saves';
import { JoinError, type Profile, Session, whoIsIn } from '../net/session';
import { euros, shortEuros } from '../sim/money';
import { newGame } from '../sim/state';
import { Btn, Saisie } from './bits';
import { Commandes, Reglages } from './Panels';
import { SOLO_ONLY, setPrefs, usePrefs } from './prefs';
import { Vitrine } from './Vitrine';

export interface Start { session: Session; /** Partie jouée chez quelqu'un d'autre. */ guest: boolean }
type View = 'accueil' | 'nouvelle' | 'parties' | 'rejoindre' | 'reglages' | 'commandes';

const NAMES = ['Librairie du Beffroi', 'Au Bon Journal', 'Chez Bobonne', 'La Petite Gazette', 'Librairie Septante', 'Le Coin Lecture', 'Presse de la Gare', 'La Manchette', 'Au Cuberdon Masqué', 'Le Kiosque d’Or'];
const randomName = (except = '') => { const list = NAMES.filter((n) => n !== except); return list[Math.floor(Math.random() * list.length)]; };

/** Personnage jamais modifié : on laisse tomber le bonnet de Noël du quiz. */
const UNTOUCHED = JSON.stringify(defaultCharacter());
/** Nom, couleur et personnage : ceux du compte, sinon ceux tapés ici. */
function usePlayer(): { profile: Profile; known: boolean } {
  const { profile, wallet } = useAccount();
  const prefs = usePrefs();
  return {
    profile: { name: (profile.name || prefs.name || 'Libraire').slice(0, NAME_MAX_LENGTH), color: profile.color ?? prefs.color, character: JSON.stringify(wallet.character ?? null) === UNTOUCHED ? null : wallet.character ?? null },
    known: !!profile.name,
  };
}
function Qui() {
  const prefs = usePrefs();
  return (
    <div className="lib-champ qui">
      <label>Ton prénom<input value={prefs.name} maxLength={NAME_MAX_LENGTH} placeholder="Libraire" autoComplete="given-name" onChange={(e) => setPrefs({ name: e.target.value })} /></label>
      <div role="radiogroup" aria-label="Ta couleur">{PLAYER_COLORS.slice(0, 8).map((c) => <button type="button" key={c} role="radio" aria-checked={prefs.color === c} aria-label={`Couleur ${c}`} style={{ background: c }} onClick={() => setPrefs({ color: c })} />)}</div>
    </div>
  );
}

/** La partie à plusieurs qu'on vient de quitter, s'il y reste du monde et une place. */
function useLastRoom() {
  const [room, setRoom] = useState<(LastRoom & { names: string[] }) | null>(null);
  useEffect(() => {
    const last = SOLO_ONLY ? null : lastRoom();
    let gone = !last;
    if (last) void whoIsIn(backend, last.code).then((names) => { if (!gone && names.length && names.length < MAX_PLAYERS) setRoom({ ...last, names }); });
    return () => { gone = true; };
  }, []);
  return room;
}

const traffic = (t: number) => (t >= 1.15 ? 'beaucoup de monde' : t >= 1 ? 'du passage' : 'plutôt calme');

export function Menu({ onPlay, code: invited, notice }: { onPlay: (s: Start) => void; code: string; notice: string }) {
  const { profile, known } = usePlayer();
  const [view, setView] = useState<View>(invited && !SOLO_ONLY ? 'rejoindre' : 'accueil');
  const [saves, setSaves] = useState(listSaves);
  const [name, setName] = useState(randomName);
  const [city, setCity] = useState<CityId>('namur');
  const [code, setCode] = useState(invited);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(notice);
  const [sure, setSure] = useState<string | null>(null);
  const [no3d, setNo3d] = useState(false);
  const last = saves[0];
  const room = useLastRoom();
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  const go = (v: View) => { setError(''); setView(v); };

  const create = () => {
    const id = `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date();
    const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    onPlay({ session: new Session(newGame({ id, name: name.trim() || randomName(), city, start: nextMonday(iso) }), { backend, profile }), guest: false });
  };
  const resume = (info: SaveInfo) => {
    const s = loadGame(info.id);
    if (!s) { setError('Cette sauvegarde est abîmée, impossible de l’ouvrir.'); return; }
    onPlay({ session: new Session(s, { backend, profile }), guest: !!info.guest });
  };
  const join = (to = code) => {
    if (to.length !== 4 || busy) return;
    setBusy(true);
    setError('');
    Session.join(to, { backend, profile })
      .then((session) => onPlay({ session, guest: !listSaves().some((x) => x.id === session.state.shop.id && !x.guest) }))
      .catch((err) => { setError(err instanceof JoinError ? err.message : 'Impossible de rejoindre cette librairie.'); setBusy(false); });
  };
  const remove = (id: string) => {
    if (sure !== id) { setSure(id); return; }
    deleteSave(id);
    setSure(null);
    setSaves(listSaves());
  };
  const shown = view === 'nouvelle' ? { name, city } : last ? { name: last.name, city: last.city } : { name, city };
  const back = <Btn tone="nu" onClick={() => go('accueil')}>Retour</Btn>;

  return (
    <div className="lib-menu">
      <Vitrine name={shown.name || 'Librairie'} city={shown.city} onFail={() => setNo3d(true)} />
      <main className={view}>
        <h1><small>Journaux · Bonbons · Colis</small>Ma Librairie <span>belge</span></h1>
        {no3d && <p className="lib-alerte">Ton navigateur n’arrive pas à afficher la 3D. Essaie avec une version récente de Chrome, Edge ou Firefox, et vérifie que l’accélération graphique est activée.</p>}
        {touch && <p className="lib-alerte">Ce jeu se joue au clavier et à la souris : ouvre-le sur un ordinateur.</p>}
        {error && <p className="lib-alerte" role="alert">{error}</p>}

        {view === 'accueil' && (
          <div className="lib-liste">
            {room && <Btn tone="cobalt" className="grand deux-lignes" disabled={busy} onClick={() => join(room.code)}>{busy ? 'On pousse la porte…' : 'Retrouver les autres'}<small>{room.shop}, avec {new Intl.ListFormat('fr').format(room.names)}</small></Btn>}
            {last && <Btn tone="tomate" className="grand deux-lignes" onClick={() => resume(last)}>Continuer<small>{last.name}, {cityOf(last.city).name} · jour {last.day}</small></Btn>}
            <Btn tone={last ? 'papier' : 'tomate'} className="grand" onClick={() => go('nouvelle')}>Ouvrir une nouvelle librairie</Btn>
            {saves.length > 1 && <Btn onClick={() => go('parties')}>Mes librairies ({saves.length})</Btn>}
            {!SOLO_ONLY && <Btn onClick={() => go('rejoindre')}>Rejoindre un ami</Btn>}
            <div className="lib-choix"><Btn onClick={() => go('commandes')}>Commandes</Btn><Btn onClick={() => go('reglages')}>Réglages</Btn></div>
            {!SOLO_ONLY && <Link to="/" className="lib-retour">Retour aux jeux de soirée</Link>}
          </div>
        )}

        {view === 'nouvelle' && (
          <Saisie className="lib-carton" onOk={create}>
            <label className="lib-champ">Le nom sur l’enseigne<span><input value={name} maxLength={24} autoFocus onChange={(e) => setName(e.target.value)} /><Btn title="Un autre nom" aria-label="Proposer un autre nom" onClick={() => setName(randomName(name))}>🎲</Btn></span></label>
            <fieldset className="lib-villes">
              <legend>Où ça ?</legend>
              {CITIES.map((c) => <button type="button" key={c.id} className={c.id === city ? 'ici' : ''} aria-pressed={c.id === city} onClick={() => setCity(c.id)}>{c.name}</button>)}
              <p>{cityOf(city).desc} <b>Loyer {shortEuros(cityOf(city).rent)} par jour, {traffic(cityOf(city).traffic)}.</b></p>
            </fieldset>
            {!known && <Qui />}
            <div className="lib-choix fin">{back}<Btn tone="tomate" className="grand" onClick={create}>Ouvrir ma librairie</Btn></div>
          </Saisie>
        )}

        {view === 'rejoindre' && (
          <Saisie className="lib-carton" onOk={() => join()}>
            <label className="lib-champ code">Le code de ton ami<input value={code} maxLength={4} autoFocus autoComplete="off" spellCheck={false} placeholder="ABCD" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} /></label>
            <p className="muet">Il le trouve dans le jeu, avec Échap puis « Jouer à plusieurs ». Jusqu’à {MAX_PLAYERS} dans le même magasin.</p>
            {!known && <Qui />}
            <div className="lib-choix fin">{back}<Btn tone="tomate" className="grand" onClick={() => join()} disabled={code.length !== 4 || busy}>{busy ? 'On pousse la porte…' : 'Entrer'}</Btn></div>
          </Saisie>
        )}

        {view === 'parties' && (
          <div className="lib-carton">
            <h2>Mes librairies</h2>
            <ul className="lib-parties">
              {saves.map((x) => (
                <li key={x.id}>
                  <div><b>{x.name}</b><small>{cityOf(x.city).name} · jour {x.day} · niveau {x.level} · {euros(x.money)}{x.guest ? ' · chez un ami' : ''}</small></div>
                  <Btn tone={sure === x.id ? 'tomate' : 'nu'} onClick={() => remove(x.id)}>{sure === x.id ? 'Vraiment effacer ?' : 'Effacer'}</Btn>
                  <Btn tone="cobalt" onClick={() => resume(x)}>Continuer</Btn>
                </li>
              ))}
            </ul>
            {back}
          </div>
        )}
        {view === 'reglages' && <div className="lib-carton"><h2>Réglages</h2><Reglages />{back}</div>}
        {view === 'commandes' && <div className="lib-carton"><h2>Commandes</h2><Commandes />{back}</div>}
      </main>
    </div>
  );
}
