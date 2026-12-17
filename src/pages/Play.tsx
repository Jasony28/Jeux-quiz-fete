import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Ban, SearchX, TreePine, UserX, WifiOff } from 'lucide-react';
import { MAX_PLAYERS } from '../config/gameConfig';
import { roomPath } from '../lib/room';
import { usePresence, useRoom, useWakeLock } from '../lib/hooks';
import { clearPlayerSession, isRoomFull, loadPlayerSession, normalizeRoomCode } from '../lib/room';
import { JoinForm } from '../player/JoinForm';
import { PlayerGame } from '../player/PlayerGame';
import { PLAY_VIEWS, buildPlayStressRoom, isStressTest, stressPlayerId, type PlayView } from '../dev/stressTest';

/** Écran mobile plein (dvh + zones de sécurité) pour les états simples. */
function MobileState({ icon, title, text, action, tone = 'or' }: { icon: ReactNode; title: string; text?: ReactNode; action?: ReactNode; tone?: 'or' | 'canneberge' }) {
  return (
    <div className="mx-auto flex h-[100dvh] w-full max-w-md flex-col overflow-hidden px-4 pt-[max(12px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))]">
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-center">
        <div className={`animate-pop grid size-20 place-items-center rounded-full ring-2 ${tone === 'or' ? 'bg-or/15 text-or ring-or/40' : 'bg-canneberge/15 text-canneberge ring-canneberge/40'}`}>{icon}</div>
        <div className={`font-display text-3xl font-extrabold text-balance ${tone === 'canneberge' ? 'text-[#ff9a9a]' : ''}`}>{title}</div>
        {text && <div className="text-creme/70">{text}</div>}
      </div>
      {action && <div className="shrink-0 pt-3">{action}</div>}
    </div>
  );
}

function CodeEntry() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  return (
    <form
      className="mx-auto flex h-[100dvh] w-full max-w-md flex-col overflow-hidden px-4 pt-[max(12px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))]"
      onSubmit={(e) => { e.preventDefault(); if (code.length === 4) navigate(`/play?room=${code}`); }}
    >
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5">
        <div className="grid size-20 place-items-center rounded-full bg-or/15 text-or ring-2 ring-or/40"><TreePine className="size-10" /></div>
        <h1 className="text-center font-display text-3xl font-extrabold">Code de la salle</h1>
        <input
          autoFocus
          className="w-full rounded-2xl bg-creme px-4 py-4 pl-[calc(1rem+0.25em)] text-center font-display text-5xl font-extrabold tracking-[0.25em] text-encre uppercase outline-none ring-or placeholder:text-encre/25 focus:ring-4"
          value={code}
          onChange={(e) => setCode(normalizeRoomCode(e.target.value))}
          placeholder="ABCD"
          autoCapitalize="characters"
          autoComplete="off"
          enterKeyHint="go"
          aria-label="Code de la salle (4 lettres)"
        />
        <div className="text-sm text-creme/60">Le code à 4 lettres est affiché sur la TV.</div>
      </div>
      <div className="shrink-0 pt-3">
        <button className="btn-or min-h-[56px] w-full text-xl" disabled={code.length !== 4}>Entrer <ArrowRight className="size-5" /></button>
      </div>
    </form>
  );
}

export default function Play() {
  const [params] = useSearchParams();
  const code = normalizeRoomCode(params.get('room') ?? '');
  useWakeLock();
  if (isStressTest() && params.get('view')) return <PlayPreview />;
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
  // Présence : la TV voit si ce téléphone a perdu le réseau.
  usePresence(roomPath(code), me ? playerId : null);

  // Retiré par l'hôte (ou salle réinitialisée) : on repasse par l'inscription.
  useEffect(() => {
    if (room && playerId && !room.players?.[playerId]) {
      clearPlayerSession();
      setPlayerId(null);
      setRemoved(true);
    }
  }, [room, playerId]);

  if (room === undefined)
    return <MobileState icon={<WifiOff className="size-9 animate-pulse" />} title={playerId ? 'Reconnexion…' : 'Connexion…'} text={`Salle ${code}`} />;
  if (room === null)
    return (
      <MobileState
        tone="canneberge"
        icon={<SearchX className="size-9" />}
        title={`Salle « ${code} » introuvable`}
        text="Vérifie le code affiché sur la TV."
        action={<a className="btn-or min-h-[56px] w-full text-xl" href="/play">Changer de code</a>}
      />
    );

  if (playerId && me && !editing) {
    return <PlayerGame code={code} room={room} playerId={playerId} me={me} onEdit={() => setEditing(true)} />;
  }
  if (playerId && me && editing) {
    return <JoinForm code={code} room={room} existingId={playerId} onDone={() => setEditing(false)} />;
  }
  if (isRoomFull(room)) return <RoomFull />;
  return (
    <JoinForm
      code={code}
      room={room}
      notice={removed && <RemovedNotice />}
      onDone={(id) => { setRemoved(false); setPlayerId(id); }}
    />
  );
}

const RoomFull = () => (
  <MobileState tone="canneberge" icon={<Ban className="size-9" />} title={`Salle complète (${MAX_PLAYERS}/${MAX_PLAYERS})`} text="Demande à l’hôte de libérer une place." />
);

const RemovedNotice = () => (
  <div className="flex shrink-0 items-center gap-2 rounded-xl bg-canneberge/20 px-3 py-2 text-sm font-semibold ring-1 ring-canneberge/50">
    <UserX className="size-4 shrink-0" />Tu as été retiré de la partie. Tu peux te réinscrire.
  </div>
);

/* ------------------------------------------------------------------ */
/* Aperçu stress-test : /play?stressTest=1&view=vote&players=12         */
/* ------------------------------------------------------------------ */

function PlayPreview() {
  const [params] = useSearchParams();
  const view = (params.get('view') as PlayView) ?? 'vote';
  const count = Number(params.get('players')) || 12;
  const showPanel = params.get('panel') !== '0';
  const room = useMemo(() => {
    const r = buildPlayStressRoom(view, count);
    // Difficulté pré-choisie pour les vues Cash / Carré / Duo / Musique.
    const diff = view === 'music' ? 'cash' : ['cash', 'carre', 'duo'].includes(view) ? view : null;
    if (diff) sessionStorage.setItem(`gsn_diff_${r.meta.questionStartedAt}`, diff);
    return r;
  }, [view, count]);
  const me0 = stressPlayerId(0);
  const me = room.players![me0];

  let screen: ReactNode;
  if (view === 'code') screen = <CodeEntry />;
  else if (view === 'full') screen = <RoomFull />;
  else if (view === 'join') {
    const others = { ...room, players: Object.fromEntries(Object.entries(room.players!).slice(1)) };
    screen = <JoinForm code="NOEL" room={others} readOnly initialName="Marie-Caroline" notice={<RemovedNotice />} onDone={() => {}} />;
  } else {
    screen = (
      <PlayerGame
        key={view}
        code="NOEL"
        room={room}
        playerId={me0}
        me={me}
        onEdit={() => {}}
        readOnly
        preset={view === 'vote-comment' ? { target: stressPlayerId(Math.min(9, count - 1)), step: 2 } : view === 'reconnect' ? { offline: true } : undefined}
      />
    );
  }

  return (
    <>
      {screen}
      {showPanel && (
        <details className="fixed top-1 right-1 z-[60] max-w-[90vw] rounded-xl bg-black/85 p-2 text-xs text-creme shadow-xl">
          <summary className="cursor-pointer select-none font-bold text-or">Test</summary>
          <div className="mt-2 flex flex-wrap gap-1">
            {PLAY_VIEWS.map((v) => (
              <a key={v} href={`?stressTest=1&view=${v}&players=${count}`} className={`rounded px-2 py-1 ${v === view ? 'bg-or text-encre' : 'bg-white/10'}`}>{v}</a>
            ))}
          </div>
          <div className="mt-2 flex gap-1">
            {[5, 12].map((n) => (
              <a key={n} href={`?stressTest=1&view=${view}&players=${n}`} className={`rounded px-2 py-1 ${n === count ? 'bg-or text-encre' : 'bg-white/10'}`}>{n} joueurs</a>
            ))}
          </div>
        </details>
      )}
    </>
  );
}
