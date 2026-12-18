import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { MAX_PLAYERS } from '../config/gameConfig';
import { backend } from '../lib/backend';
import { useConnected, useRoom, useWakeLock } from '../lib/hooks';
import { clearPlayerSession, isRoomFull, loadPlayerSession, normalizeRoomCode, roomPath } from '../lib/room';
import { JoinForm } from '../player/JoinForm';
import { PlayerGame } from '../player/PlayerGame';

function CodeEntry() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  return (
    <form
      className="mx-auto flex min-h-full max-w-sm flex-col items-center justify-center gap-5 p-6"
      onSubmit={(e) => { e.preventDefault(); if (code.length === 4) navigate(`/play?room=${code}`); }}
    >
      <div className="text-6xl">🎄</div>
      <h1 className="text-center font-display text-3xl font-bold text-or">Code de la salle</h1>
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
    </form>
  );
}

export default function Play() {
  const [params] = useSearchParams();
  const code = normalizeRoomCode(params.get('room') ?? '');
  useWakeLock();
  if (code.length !== 4) return <CodeEntry />;
  return <PlayRoom code={code} />;
}

function PlayRoom({ code }: { code: string }) {
  const room = useRoom(code);
  // Reconnexion automatique : { roomCode, playerId } dans localStorage.
  const [playerId, setPlayerId] = useState<string | null>(() => {
    const s = loadPlayerSession();
    return s?.roomCode === code ? s.playerId : null;
  });
  const [editing, setEditing] = useState(false);
  const [removed, setRemoved] = useState(false);

  const me = playerId ? room?.players?.[playerId] : undefined;
  const registered = !!me;
  const connected = useConnected();

  // Présence : la TV sait si ce téléphone est connecté (et n'attend pas indéfiniment un joueur parti).
  useEffect(() => {
    if (!playerId || !registered) return;
    return backend.trackPresence(`${roomPath(code)}/presence/${playerId}`);
  }, [code, playerId, registered]);

  // Retiré par l'hôte (ou salle réinitialisée) : on repasse par l'inscription.
  useEffect(() => {
    if (room && playerId && !room.players?.[playerId]) {
      clearPlayerSession();
      setPlayerId(null);
      setRemoved(true);
    }
  }, [room, playerId]);

  if (room === undefined) return <div className="grid h-full place-items-center text-2xl">Connexion…</div>;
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
    return (
      <>
        {!connected && (
          <div className="sticky top-0 z-50 bg-canneberge px-3 py-2 text-center text-sm font-bold">
            📶 Connexion perdue… reconnexion automatique en cours (garde la page ouverte)
          </div>
        )}
        <PlayerGame code={code} room={room} playerId={playerId} me={me} onEdit={() => setEditing(true)} />
      </>
    );
  }
  if (playerId && me && editing) {
    return <JoinForm code={code} room={room} existingId={playerId} onDone={() => setEditing(false)} />;
  }
  if (isRoomFull(room)) {
    return (
      <div className="grid h-full place-items-center p-6 text-center">
        <div>
          <div className="text-7xl">🚫</div>
          <div className="mt-4 font-display text-4xl font-bold text-canneberge">Salle complète ({MAX_PLAYERS}/{MAX_PLAYERS})</div>
          <div className="mt-2 opacity-80">Demande à l’hôte de libérer une place.</div>
        </div>
      </div>
    );
  }
  return (
    <>
      {removed && <div className="bg-canneberge/40 p-3 text-center text-sm">Tu as été retiré de la partie. Tu peux te réinscrire.</div>}
      <JoinForm code={code} room={room} onDone={(id) => { setRemoved(false); setPlayerId(id); }} />
    </>
  );
}
