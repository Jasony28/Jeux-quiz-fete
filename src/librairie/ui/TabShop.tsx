/** Onglets du magasin : meubles, nouveaux rayons, équipe et agrandissement. */
import { useState } from 'react';
import { FURNITURE, type FurnitureDef } from '../data/furniture';
import { DECORS, type DecorPart, decorKey } from '../data/decor';
import { EXTENSIONS, STAFF_ROLES, type StaffRole } from '../data/progression';
import { LICENCES, productsOf } from '../data/products';
import { STORE_NAMES } from '../sim/actions';
import { powerOf, rentOf } from '../sim/day';
import { crowdMax } from '../sim/demand';
import { euros, shortEuros } from '../sim/money';
import { hireCost, speedOf, staffMax, wageOf, wagesOf } from '../sim/staff';
import { charm, charmMax, hasLicence, level } from '../sim/state';
import { Btn, MeublePhoto, Photo, Saisie, Touche, Visage } from './bits';
import { pluriel } from './hooks';
import type { Play } from './play';
import { SOLO_ONLY } from './prefs';

const KINDS: [FurnitureDef['kind'][], string][] = [[['rayon'], 'Rayons'], [['caisse', 'rack', 'colis'], 'Caisse et réserve'], [['deco'], 'Décoration']];

export function Meubles({ play }: { play: Play }) {
  const s = play.session.state;
  const lvl = level(s);
  const owned = (t: string) => Object.values(s.furniture).filter((f) => f.t === t).length;
  return (
    <>
      <p className="lib-intro rangee">Achète un meuble, puis pose-le où tu veux dans le magasin. <Btn tone="cobalt" onClick={() => play.rearrange()}>Déplacer mes meubles <Touche code="KeyB" /></Btn></p>
      {KINDS.map(([kinds, title]) => (
        <section key={title}>
          <h3>{title}</h3>
          <ul className="lib-meubles">
            {FURNITURE.filter((f) => kinds.includes(f.kind)).sort((a, b) => a.level - b.level || a.price - b.price).map((f) => {
              const locked = lvl < f.level;
              const taken = !!f.unique && owned(f.id) > 0;
              return (
                <li key={f.id} className={locked ? 'verrou' : ''}>
                  <MeublePhoto t={f.id} size={6.4} />
                  <div>
                    <b>{f.name}</b>
                    <p>{f.desc}</p>
                    <small>{[...f.accepts.map((a, i) => (i ? STORE_NAMES[a] : `Pour ${STORE_NAMES[a]}`)), f.charm ? `Ambiance +${f.charm}` : '', f.earn ? 'Rapporte des pièces' : '', owned(f.id) ? `Tu en as ${owned(f.id)}` : ''].filter(Boolean).join(' · ')}</small>
                  </div>
                  <Btn tone={locked || taken ? 'papier' : 'jaune'} disabled={locked || taken || s.eco.money < f.price} onClick={() => play.place(f.id)}>{locked ? `Niveau ${f.level}` : taken ? 'Déjà là' : shortEuros(f.price)}</Btn>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}

export function Licences({ play }: { play: Play }) {
  const s = play.session.state;
  const lvl = level(s);
  return (
    <>
      <p className="lib-intro">Chaque licence ouvre un nouveau rayon. Tu gagnes des niveaux en servant les clients et en réussissant les objectifs.</p>
      <ul className="lib-licences">
        {LICENCES.map((l) => {
          const mine = hasLicence(s, l.id);
          const locked = lvl < l.level;
          return (
            <li key={l.id} className={mine ? 'acquis' : locked ? 'verrou' : ''}>
              <p className="tete"><i aria-hidden="true">{l.icon}</i><b>{l.name}</b>{mine && <small>Acquis</small>}</p>
              <p>{l.desc}</p>
              <p className="apercu">{productsOf(l.id).slice(0, 7).map((p) => <Photo key={p.id} p={p.id} size={2.3} />)}</p>
              {l.needs && !mine && <small>Prévois {l.needs}.</small>}
              {!mine && <Btn tone={locked ? 'papier' : 'jaune'} disabled={locked || s.eco.money < l.price} onClick={() => play.send({ k: 'licence', id: l.id })}>{locked ? `Dès le niveau ${l.level}` : s.eco.money < l.price ? `Il manque ${shortEuros(Math.ceil((l.price - s.eco.money) / 100) * 100)}` : `Acheter pour ${shortEuros(l.price)}`}</Btn>}
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function Equipe({ play }: { play: Play }) {
  const s = play.session.state;
  const lvl = level(s);
  const staff = Object.values(s.staff);
  const [sure, setSure] = useState<string | null>(null);
  return (
    <>
      <ul className="lib-postes">
        {(Object.entries(STAFF_ROLES) as [StaffRole, (typeof STAFF_ROLES)[StaffRole]][]).map(([id, r]) => {
          const n = staff.filter((x) => x.role === id).length;
          const locked = lvl < r.level;
          const max = staffMax(s, id);
          const cost = hireCost(s, id);
          return (
            <li key={id} className={locked ? 'verrou' : ''}>
              <p className="tete"><i aria-hidden="true">{r.icon}</i><b>{r.name}</b><small>{n} sur {max}</small></p>
              <p>{r.desc}</p>
              <small>{shortEuros(wageOf(s, id))} par jour, {cost ? `${shortEuros(cost)} de frais d’engagement` : 'sans frais d’engagement'}</small>
              <Btn tone="jaune" disabled={locked || n >= max || s.eco.money < cost} onClick={() => play.send({ k: 'hire', role: id })}>{locked ? `Dès le niveau ${r.level}` : n >= max ? 'Équipe au complet' : 'Engager'}</Btn>
            </li>
          );
        })}
      </ul>
      <h3>Ton équipe</h3>
      {staff.length ? (
        <ul className="lib-badges">
          {staff.map((e) => (
            <li key={e.id}>
              <Visage look={e.look} size={4.4} />
              <div><b>{e.name}</b><small>{STAFF_ROLES[e.role].name}, depuis {pluriel(e.days + 1, 'jour')}</small><small>Vitesse : {Math.round(speedOf(s, e) * 100)} %{e.days < 13 ? ', et ça progresse' : ', avec toute son expérience'}</small></div>
              <Btn tone={sure === e.id ? 'tomate' : 'nu'} onClick={() => { if (sure === e.id) { play.send({ k: 'fire', id: e.id }); setSure(null); } else setSure(e.id); }}>{sure === e.id ? 'Vraiment ?' : 'Se séparer'}</Btn>
            </li>
          ))}
        </ul>
      ) : <p className="lib-vide">Pour l’instant, tu fais tout. À deux, on va plus vite : {SOLO_ONLY ? '' : 'invite un ami ou '}engage quelqu’un.</p>}
      {staff.length > 0 && <p className="lib-somme">Salaires de ce soir : <b>{euros(wagesOf(s))}</b></p>}
    </>
  );
}

/** Papier peint, sol et façade : achetés une fois, changés quand on veut. */
function Decor({ play }: { play: Play }) {
  const s = play.session.state;
  const lvl = level(s);
  return (
    <section className="lib-decors">
      <h3>Décor</h3>
      {(Object.entries(DECORS) as [DecorPart, (typeof DECORS)[DecorPart]][]).map(([part, d]) => (
        <div key={part}>
          <h4><i aria-hidden="true">{d.icon}</i> {d.name}</h4>
          <ul>
            {d.styles.map((x) => {
              const mine = !x.price || s.decor.owned.includes(decorKey(part, x.id));
              const here = s.decor[part] === x.id;
              const locked = !mine && lvl < x.level;
              return (
                <li key={x.id}>
                  <button type="button" className={`${here ? 'choisi' : ''} ${locked ? 'verrou' : ''}`} aria-pressed={here} disabled={here || locked || (!mine && s.eco.money < x.price)} onMouseDown={(e) => e.preventDefault()} onClick={() => play.send({ k: 'decor', part, id: x.id })}>
                    <span className="nuancier" aria-hidden="true">{x.colors.map((c, i) => <i key={`${c}${i}`} style={{ background: c }} />)}</span>
                    <b>{x.name}</b>
                    <small>{[here ? 'En place' : mine ? 'À toi' : locked ? `Niveau ${x.level}` : shortEuros(x.price), x.charm ? `ambiance +${x.charm}` : ''].filter(Boolean).join(', ')}</small>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}

export function Magasin({ play }: { play: Play }) {
  const s = play.session.state;
  const [name, setName] = useState(s.shop.name);
  const now = EXTENSIONS[s.eco.size];
  const next = EXTENSIONS[s.eco.size + 1];
  const locked = !!next && level(s) < next.level;
  const width = (w: number) => `${String(w).replace('.', ',')} m de large`;
  const rename = () => { if (play.send({ k: 'rename', name }).ok) play.sounds.play('valide'); };
  return (
    <>
      <Saisie className="lib-renommer" onOk={rename}>
        <label>Nom sur l’enseigne<input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} /></label>
        <Btn tone="cobalt" onClick={rename} disabled={!name.trim() || name.trim() === s.shop.name}>Changer l’enseigne</Btn>
      </Saisie>
      <div className="lib-plan" role="img" aria-label={`Magasin : ${now.width} mètres sur ${EXTENSIONS[EXTENSIONS.length - 1].width}`}>
        {EXTENSIONS.map((e, i) => <span key={e.width} className={i <= s.eco.size ? 'acquis' : i === s.eco.size + 1 ? 'suivant' : ''} style={{ flexGrow: e.width - (EXTENSIONS[i - 1]?.width ?? 0) }}><b>{i <= s.eco.size ? (i ? 'À toi' : 'Ton magasin') : `Niveau ${e.level}`}</b><small>{e.name}</small></span>)}
      </div>
      {next ? (
        <div className="lib-travaux">
          <div><h3>{next.name}</h3><p>Le magasin passe de {width(now.width)} à {width(next.width)}, et {next.crowd} clients y tiennent à la fois au lieu de {now.crowd}. Le loyer augmente de {shortEuros(next.rent)} par jour.</p></div>
          <Btn tone="jaune" className="grand" disabled={locked || s.eco.money < next.price} onClick={() => play.send({ k: 'extend' })}>{locked ? `Dès le niveau ${next.level}` : `Agrandir pour ${shortEuros(next.price)}`}</Btn>
        </div>
      ) : <p className="lib-vide">Tu occupes tout le pâté de maisons. La rue est à toi.</p>}
      <dl className="lib-lignes etroit">
        <div><dt>Loyer</dt><dd>{euros(rentOf(s))} par jour</dd></div>
        <div><dt>Électricité</dt><dd>{euros(powerOf(s))} par jour</dd></div>
        <div><dt>Clients en même temps</dt><dd>{crowdMax(s)} au plus{s.stats.full > 0 && `, ${pluriel(s.stats.full, 'passant refoulé', 'passants refoulés')} aujourd’hui`}</dd></div>
        <div><dt>Ambiance (décoration)</dt><dd>{Math.round(charm(s))} sur {charmMax(s)}</dd></div>
      </dl>
      <Decor play={play} />
    </>
  );
}
