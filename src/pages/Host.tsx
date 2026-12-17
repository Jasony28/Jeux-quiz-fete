import { useEffect, useMemo, useState } from 'react';
import {
  Eye, Maximize, Menu, Music4, Pause, Play, Plus, Snowflake, SkipForward, TreePine, Volume2, VolumeX, WifiOff,
} from 'lucide-react';
import { backend } from '../lib/backend';
import { serverNow, useConnected, useRoom, useServerNow, useWakeLock } from '../lib/hooks';
import { createRoom, loadHostRoom, roomPath, saveHostRoom } from '../lib/room';
import { MODES } from '../config/gameConfig';
import { PauseOverlay, Snow, TimerBar } from '../components/ui';
import { MODE_ICON } from '../components/icons';
import { useHostEngine, type HostActions } from '../host/useHostEngine';
import { HostLobby, HostMenu } from '../host/HostLobbyMenu';
import {
  HostFinal, HostIntro, HostLeaderboard, HostQuestion, HostReveal, HostSuspense, PlayerStrip, stripStatus,
} from '../host/HostGameScreens';
import { ReactionsOverlay } from '../host/Reactions';
import { useHostSfx, useSfxUnlocked } from '../host/useHostSfx';
import { sfx } from '../lib/sfx';
import { HOST_VIEWS, buildHostStressRoom, isStressTest, type HostView } from '../dev/stressTest';
import type { RoomState } from '../types';

let pendingRoom: Promise<string> | null = null;
/** Une seule résolution même si l'effet est rejoué (React StrictMode). */
function resolveHostRoom(): Promise<string> {
  pendingRoom ??= (async () => {
    const previous = loadHostRoom();
    if (previous && (await backend.get(`${roomPath(previous)}/meta`))) return previous;
    const c = await createRoom(serverNow());
    saveHostRoom(c);
    return c;
  })();
  return pendingRoom;
}

function FullMessage({ children }: { children: React.ReactNode }) {
  return <div className="grid h-screen w-screen place-items-center font-display text-tv-2xl font-bold opacity-80">{children}</div>;
}

export default function Host() {
  const params = new URLSearchParams(location.search);
  if (isStressTest() && params.get('view')) return <HostPreview />;
  return <HostLive />;
}

function HostLive() {
  const [code, setCode] = useState<string | null>(null);
  useWakeLock();

  // Reprend la salle précédente (rafraîchissement du PC) ou en crée une nouvelle.
  useEffect(() => {
    resolveHostRoom().then(setCode);
  }, []);

  if (!code) return <FullMessage>Création de la salle…</FullMessage>;
  return <HostRoom code={code} onNewRoom={async () => {
    const c = await createRoom(serverNow());
    saveHostRoom(c);
    setCode(c);
  }} />;
}

const toggleFullscreen = () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen().catch(() => {});
};

function HostRoom({ code, onNewRoom }: { code: string; onNewRoom: () => void }) {
  const room = useRoom(code);
  const actions = useHostEngine(code, room);
  const now = useServerNow(200);
  const [muted, setMuted] = useState(false);

  // Raccourcis clavier : Espace, P, R, M, F, N (neige).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const k = e.key.toLowerCase();
      if (e.code === 'Space') {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
        actions.next();
      } else if (k === 'p') actions.togglePause();
      else if (k === 'r') actions.revealNow();
      else if (k === 'm') setMuted((m) => !m);
      else if (k === 'f') toggleFullscreen();
      else if (k === 'n' && room) actions.updateSettings({ snow: !room.settings.snow });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actions, room]);

  if (room === undefined) return <FullMessage>Connexion…</FullMessage>;
  if (room === null)
    return (
      <FullMessage>
        <button className="btn-or px-8 py-4 text-tv-xl" onClick={onNewRoom}>Créer une nouvelle salle</button>
      </FullMessage>
    );

  return <HostStage code={code} room={room} actions={actions} now={now} muted={muted} setMuted={setMuted} onNewRoom={onNewRoom} />;
}

/* ------------------------------------------------------------------ */
/* Scène TV : 3 zones rigides, zéro scroll                             */
/* ------------------------------------------------------------------ */

export function HostStage({ code, room, actions, now, muted, setMuted, onNewRoom }: {
  code: string; room: RoomState; actions: HostActions; now: number; muted: boolean; setMuted: (fn: (m: boolean) => boolean) => void;
  onNewRoom?: () => void;
}) {
  const { phase } = room.meta;
  const inGame = !['LOBBY', 'MODE_MENU'].includes(phase);
  const status = stripStatus(room);
  useHostSfx(room, now, room.settings.sfx && !muted);
  const showStrip = (phase === 'QUESTION' || phase === 'LOCKED_SUSPENSE' || phase === 'INTRO_ROUND') && Object.keys(room.players ?? {}).length > 0;

  return (
    <div className="relative flex h-screen w-screen flex-col gap-[1.8vh] overflow-hidden px-[4vw] py-[3vh]">
      <Snow enabled={room.settings.snow} />
      <HostConnectionChip />
      <TopBar code={code} room={room} actions={actions} now={now} muted={muted} setMuted={setMuted} onNewRoom={onNewRoom} />

      <main className="relative z-10 flex min-h-0 flex-1 flex-col">
        {phase === 'LOBBY' && <HostLobby code={code} room={room} actions={actions} />}
        {phase === 'MODE_MENU' && <HostMenu room={room} actions={actions} />}
        {phase === 'INTRO_ROUND' && <HostIntro room={room} />}
        {phase === 'QUESTION' && room.currentQuestion && (
          <HostQuestion room={room} muted={muted} onPlayingChange={actions.setAudioPlaying} />
        )}
        {phase === 'LOCKED_SUSPENSE' && <HostSuspense />}
        {phase === 'REVEAL' && <HostReveal room={room} actions={actions} />}
        {phase === 'LEADERBOARD' && <HostLeaderboard room={room} />}
        {phase === 'FINAL_AWARDS' && <HostFinal room={room} actions={actions} />}
      </main>

      {showStrip && (
        <footer className="relative z-10 shrink-0">
          <PlayerStrip room={room} status={status} />
        </footer>
      )}
      {inGame && <ReactionsOverlay room={room} />}
      {room.meta.paused && <PauseOverlay big onResume={actions.togglePause} />}
    </div>
  );
}

function TopBar({ code, room, actions, now, muted, setMuted, onNewRoom }: {
  code: string; room: RoomState; actions: HostActions; now: number; muted: boolean; setMuted: (fn: (m: boolean) => boolean) => void;
  onNewRoom?: () => void;
}) {
  const { phase } = room.meta;
  const inGame = !['LOBBY', 'MODE_MENU'].includes(phase);
  const mode = MODES.find((m) => m.id === room.meta.activeMode);
  const ModeIcon = mode ? MODE_ICON[mode.id] : TreePine;
  const q = room.currentQuestion;
  const showQ = inGame && ['QUESTION', 'LOCKED_SUSPENSE', 'REVEAL', 'INTRO_ROUND'].includes(phase) && room.meta.totalQuestions > 0;

  return (
    <header className="relative z-20 grid shrink-0 grid-cols-[1fr_minmax(14rem,32vw)_1fr] items-center gap-[2vw] text-tv-sm">
      {/* Gauche : mode / manche / question */}
      <div className="flex min-w-0 items-center gap-2">
        {inGame && mode ? (
          <>
            <span className="chip min-w-0 bg-surface text-creme ring-1 ring-surface-line">
              <ModeIcon className="size-[1.15em] shrink-0 text-or" />
              <span className="truncate">{mode.label}</span>
            </span>
            {showQ && (
              <span className="chip bg-or/15 text-or ring-1 ring-or/30 tabular">
                Q {Math.min(room.meta.questionIndex + 1, room.meta.totalQuestions)}/{room.meta.totalQuestions}
              </span>
            )}
            {q?.isFinale && <span className="chip bg-canneberge text-creme">Finale ×2</span>}
          </>
        ) : (
          <span className="flex min-w-0 items-center gap-2 font-display font-bold">
            <TreePine className="size-[1.3em] shrink-0 text-or" />
            <span className="truncate">La Grande Soirée de Noël</span>
          </span>
        )}
        <span className="chip shrink-0 bg-white/5 font-display tracking-[0.2em] text-creme/70 ring-1 ring-white/10">{code}</span>
      </div>

      {/* Centre : chrono */}
      <div className="text-tv-lg">
        {phase === 'QUESTION' && (
          <TimerBar
            endsAt={room.meta.phaseEndsAt}
            totalMs={room.settings.timerSeconds * 1000}
            now={now}
            paused={room.meta.paused}
            remaining={room.meta.remainingMsOnPause}
          />
        )}
      </div>

      {/* Droite : actions hôte discrètes */}
      <div className="flex items-center justify-end gap-1.5">
        {phase === 'QUESTION' && (
          <button className="btn-ghost h-10 px-3 text-tv-xs" onClick={actions.revealNow} title="Clore et révéler (R)">
            <Eye className="size-4" /> Révéler <span className="kbd">R</span>
          </button>
        )}
        {['INTRO_ROUND', 'REVEAL', 'LEADERBOARD', 'LOCKED_SUSPENSE'].includes(phase) && (
          <button className="btn-or h-10 px-3 text-tv-xs" onClick={actions.next} title="Suivant (Espace)">
            Suivant <SkipForward className="size-4" /> <span className="kbd bg-encre/15">Espace</span>
          </button>
        )}
        {phase === 'LOBBY' && onNewRoom && (
          <button className="icon-btn" onClick={onNewRoom} title="Nouvelle salle" aria-label="Nouvelle salle"><Plus className="size-5" /></button>
        )}
        {inGame && (
          <>
            <button className="icon-btn" onClick={() => actions.backToMenu(true)} title="Menu des jeux" aria-label="Menu"><Menu className="size-5" /></button>
            <button className="icon-btn" onClick={actions.togglePause} aria-pressed={room.meta.paused} title="Pause repas (P)" aria-label="Pause">
              {room.meta.paused ? <Play className="size-5" /> : <Pause className="size-5" />}
            </button>
          </>
        )}
        <SoundUnlockChip enabled={room.settings.sfx && !muted} />
        <button className="icon-btn" onClick={() => setMuted((m) => !m)} aria-pressed={muted} title="Couper le son (M)" aria-label="Son">
          {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
        </button>
        <button
          className="icon-btn" aria-pressed={room.settings.snow} title="Neige (N)" aria-label="Neige"
          onClick={() => actions.updateSettings({ snow: !room.settings.snow })}
        >
          <Snowflake className="size-5" />
        </button>
        <button className="icon-btn" onClick={toggleFullscreen} title="Plein écran (F)" aria-label="Plein écran"><Maximize className="size-5" /></button>
      </div>
    </header>
  );
}

/** Les navigateurs bloquent le son avant le premier clic : on le signale discrètement. */
function SoundUnlockChip({ enabled }: { enabled: boolean }) {
  const unlocked = useSfxUnlocked();
  if (!enabled || unlocked) return null;
  return (
    <button className="btn-ghost h-10 animate-pulse px-3 text-tv-xs text-or ring-or/40" onClick={() => sfx.unlock()} title="Activer les bruitages">
      <Music4 className="size-4" />Activer le son
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Aperçu stress-test : /host?stressTest=1&view=…&players=12           */
/* ------------------------------------------------------------------ */

const noopActions = new Proxy({}, { get: () => () => null }) as HostActions;

function HostPreview() {
  const params = new URLSearchParams(location.search);
  const [view, setView] = useState<HostView>((params.get('view') as HostView) ?? 'lobby');
  const [count, setCount] = useState(Number(params.get('players')) || 12);
  const [snow, setSnow] = useState(params.get('snow') !== '0');
  const [muted, setMuted] = useState(false);
  const showPanel = params.get('panel') !== '0';
  const now = useServerNow(200);
  const base = useMemo(() => buildHostStressRoom(view, count), [view, count]);
  const room = useMemo(() => ({ ...base, settings: { ...base.settings, snow } }), [base, snow]);
  const actions = useMemo(
    () => new Proxy(noopActions, {
      get: (_, k) => (k === 'updateSettings' ? (p: { snow?: boolean }) => p.snow !== undefined && setSnow(p.snow) : () => null),
    }) as HostActions,
   [setSnow],
  );

  useEffect(() => {
    const u = new URL(location.href);
    u.searchParams.set('view', view);
    u.searchParams.set('players', String(count));
    history.replaceState(null, '', u);
  }, [view, count]);

  return (
    <>
      <HostStage code="NOEL" room={room} actions={actions} now={now} muted={muted} setMuted={setMuted} />
      {showPanel && (
        <details className="fixed bottom-2 left-2 z-[60] rounded-xl bg-black/80 p-2 text-xs text-creme shadow-xl backdrop-blur">
          <summary className="cursor-pointer select-none font-bold text-or">Stress-test</summary>
          <div className="mt-2 flex max-w-[60vw] flex-wrap gap-1">
            {HOST_VIEWS.map((v) => (
              <button key={v} onClick={() => setView(v)} className={`rounded px-2 py-1 ${v === view ? 'bg-or text-encre' : 'bg-white/10'}`}>{v}</button>
            ))}
          </div>
          <div className="mt-2 flex gap-1">
            {[2, 5, 6, 7, 12].map((n) => (
              <button key={n} onClick={() => setCount(n)} className={`rounded px-2 py-1 ${n === count ? 'bg-or text-encre' : 'bg-white/10'}`}>{n} joueurs</button>
            ))}
            <a className="rounded bg-white/10 px-2 py-1" href={`/play?stressTest=1&view=vote&players=${count}`} target="_blank" rel="noreferrer">Aperçu mobile ↗</a>
          </div>
        </details>
      )}
    </>
  );
}

/** La TV elle-même a perdu la connexion : les téléphones ne reçoivent plus rien. */
function HostConnectionChip() {
  const connected = useConnected();
  if (connected) return null;
  return (
    <div role="status" className="animate-fade fixed top-[1.2vh] left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-canneberge px-4 py-1.5 text-tv-sm font-bold text-creme shadow-xl">
      <WifiOff className="size-[1.1em]" />Connexion perdue — reconnexion…
    </div>
  );
}
