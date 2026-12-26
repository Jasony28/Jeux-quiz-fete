import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { MAX_PLAYERS } from '../config/gameConfig';
import { useRoom, useWakeLock } from '../lib/hooks';
import { clearPlayerSession, isRoomFull, loadPlayerSession, normalizeRoomCode } from '../lib/room';
import { Garland, Scene } from '../components/Decor';
import { Snow } from '../components/ui';
import type { ThemeId } from '../config/themes';
import { useTheme } from '../lib/theme';
import type { RoomState } from '../types';
import { useAccount } from '../lib/account';
import { AccountChoice, AccountLink } from '../player/AccountPanel';
import { JoinForm } from '../player/JoinForm';
import { PlayerGame } from '../player/PlayerGame';

function CodeEntry() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  return (
    <>
    <Garland className="absolute inset-x-0 top-0" />
    <form
      className="relative z-10 mx-auto flex min-h-full max-w-sm flex-col items-center justify-center gap-5 p-6 pb-40"
      onSubmit={(e) => { e.preventDefault(); if (code.length === 4) navigate(`/play?room=${code}`); }}
    >
      <h1 className="text-center font-display text-5xl text-or">Code de la salle</h1>
      <input
        autoFocus
        className="w-full rounded-2xl bg-creme px-4 py-4 text-center font-mono text-5xl font-black tracking-[0.3em] text-sapin uppercase"
        value={code}
        onChange={(e) => setCode(normalizeRoomCode(e.target.value))}
        placeholder="ABCD"
        autoCapitalize="characters"
        autoComplete="off"
      />
      <button className="btn-or min-h-[56px] w-full text-xl" disabled={code.length !== 4}>Entrer</button>
      <AccountLink />
    </form>
    </>
  );
}

/** Décor de la page, au thème de la salle (ou de la date tant qu'on n'y est pas). */
function Themed({ theme, calm = false, children }: { theme?: ThemeId; calm?: boolean; children: React.ReactNode }) {
  useTheme(theme);
  return (
    <>
      <Scene calm={calm} />
      <Snow enabled count={14} />
      {children}
    </>
  );
}

export default function Play() {
  const [params] = useSearchParams();
  const code = normalizeRoomCode(params.get('room') ?? '');
  useWakeLock();
  if (code.length === 4) return <PlayRoom key={code} code={code} />;
  return <Themed><CodeEntry /></Themed>;
}

function PlayRoom({ code }: { code: string }) {
  const room = useRoom(code);
  // La salle existait il y a un instant : l'hôte vient de terminer la soirée.
  const [theme, setTheme] = useState<ThemeId>();
  if (room && room.settings.theme !== theme) setTheme(room.settings.theme);
  return <Themed theme={theme} calm><PlayRoomContent code={code} room={room} ended={room === null && !!theme} /></Themed>;
}

function PlayRoomContent({ code, room, ended }: { code: string; room: RoomState | null | undefined; ended: boolean }) {
  const account = useAccount();
  const [guest, setGuest] = useState(false);
  // Reconnexion automatique : { roomCode, playerId } dans localStorage.
  const [playerId, setPlayerId] = useState<string | null>(() => {
    const s = loadPlayerSession();
    return s?.roomCode === code ? s.playerId : null;
  });
  const [editing, setEditing] = useState(false);
  const [removed, setRemoved] = useState(false);

  const me = playerId ? room?.players?.[playerId] : undefined;

  // Retiré par l'hôte (ou salle réinitialisée) : on repasse par l'inscription.
  useEffect(() => {
    if (room && playerId && !room.players?.[playerId]) {
      clearPlayerSession();
      setPlayerId(null);
      setRemoved(true);
    }
  }, [room, playerId]);

  if (room === undefined) return <div className="grid h-full place-items-center text-2xl">Connexion…</div>;
  if (ended)
    return (
      <div className="grid h-full place-items-center p-6 text-center">
        <div>
          <div className="text-6xl">👋</div>
          <div className="mt-3 font-display text-4xl text-or">La soirée est terminée</div>
          <div className="mt-2 opacity-80">Merci d’avoir joué ! La salle et les photos ont été effacées du serveur.</div>
          <Link className="btn-or mt-6 inline-block px-6 py-3" to="/play">Rejoindre une autre salle</Link>
        </div>
      </div>
    );
  if (room === null)
    return (
      <div className="grid h-full place-items-center p-6 text-center">
        <div>
          <div className="text-6xl">🤷</div>
          <div className="mt-3 text-2xl font-bold">Salle « {code} » introuvable</div>
          <Link className="btn-or mt-6 inline-block px-6 py-3" to="/play">Changer de code</Link>
        </div>
      </div>
    );

  if (playerId && me && !editing) {
    return <PlayerGame code={code} room={room} playerId={playerId} me={me} onEdit={() => setEditing(true)} />;
  }
  if (playerId && me && editing) {
    return <JoinForm code={code} room={room} existingId={playerId} onDone={() => setEditing(false)} />;
  }
  if (isRoomFull(room)) {
    return (
      <div className="grid h-full place-items-center p-6 text-center">
        <div>
          <div className="text-7xl">🚫</div>
          <div className="mt-4 font-display text-4xl text-canneberge">Salle complète ({MAX_PLAYERS}/{MAX_PLAYERS})</div>
          <div className="mt-2 opacity-80">Demande à l’hôte de libérer une place.</div>
        </div>
      </div>
    );
  }
  if (account.status === 'loading') return <div className="grid h-full place-items-center text-2xl">Connexion…</div>;
  // Nouveau joueur sur cet appareil : Google ou invité. Ensuite, le profil enregistré suffit.
  if (account.status === 'guest' && !guest && !account.profile.name) return <AccountChoice onGuest={() => setGuest(true)} />;
  return (
    <>
      {removed && <div className="bg-canneberge/40 p-3 text-center text-sm">Tu as été retiré de la partie. Tu peux te réinscrire.</div>}
      <JoinForm code={code} room={room} onDone={(id) => { setRemoved(false); setPlayerId(id); }} />
    </>
  );
}
