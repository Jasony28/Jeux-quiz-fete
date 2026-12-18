import { useEffect, useState } from 'react';
import { backend } from '../lib/backend';
import { serverNow, useRoom, useServerNow, useWakeLock } from '../lib/hooks';
import { createRoom, loadHostRoom, roomPath, saveHostRoom } from '../lib/room';
import { MODES } from '../config/gameConfig';
import { PauseOverlay, Snow } from '../components/ui';
import { isHostLeader, useHostEngine } from '../host/useHostEngine';
import { HostLobby, HostMenu } from '../host/HostLobbyMenu';
import {
  HostFinal, HostIntro, HostLeaderboard, HostQuestion, HostReveal, HostSuspense,
} from '../host/HostGameScreens';
import { HostAudio } from '../host/HostAudio';
import { ReactionsOverlay } from '../host/Reactions';
import { useHostSounds, useSoundState } from '../host/useHostSounds';
import { soundManager } from '../utils/soundManager';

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

/** Échoue au bout de `ms` (une base Firebase introuvable ne répond jamais). */
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

export function explainBackendError(e: unknown): { title: string; hint: string } {
  const msg = String((e as Error)?.message ?? e);
  if (/permission/i.test(msg))
    return {
      title: 'Firebase refuse l’accès (permission denied)',
      hint: 'Les règles de la Realtime Database ne sont pas publiées. Collez le contenu de database.rules.json dans Realtime Database > Règles, puis « Publier ».',
    };
  if (msg === 'timeout')
    return {
      title: 'Firebase ne répond pas',
      hint: 'Vérifiez VITE_FIREBASE_DATABASE_URL dans .env (URL affichée en haut de Realtime Database > Données) et que la Realtime Database est bien créée. Relancez ensuite « npm run dev » ou redéployez.',
    };
  return { title: 'Erreur de connexion', hint: msg };
}

export default function Host() {
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  useWakeLock();

  // Reprend la salle précédente (rafraîchissement du PC) ou en crée une nouvelle.
  useEffect(() => {
    let alive = true;
    withTimeout(resolveHostRoom(), 10000)
      .then((c) => alive && setCode(c))
      .catch((e) => {
        pendingRoom = null;
        if (alive) setError(e);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (error) {
    const { title, hint } = explainBackendError(error);
    return (
      <div className="grid h-full place-items-center p-8">
        <div className="card max-w-2xl p-8 text-center">
          <div className="text-6xl">⚠️</div>
          <h1 className="mt-3 font-display text-3xl font-bold text-canneberge">{title}</h1>
          <p className="mt-4 text-lg opacity-90">{hint}</p>
          <button className="btn-or mt-6 px-6 py-3" onClick={() => location.reload()}>Réessayer</button>
        </div>
      </div>
    );
  }
  if (!code) return <div className="grid h-full place-items-center text-3xl">Création de la salle…</div>;
  return <HostRoom code={code} onNewRoom={async () => {
    const c = await createRoom(serverNow());
    saveHostRoom(c);
    setCode(c);
  }} />;
}

function HostRoom({ code, onNewRoom }: { code: string; onNewRoom: () => void }) {
  const room = useRoom(code);
  const actions = useHostEngine(code, room);
  const now = useServerNow(200);
  const sound = useSoundState();
  useHostSounds(room, now);

  // Raccourcis clavier : Espace, P, R, M, F.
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
      else if (k === 'm') soundManager.toggleMute();
      else if (k === 'f') {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else document.documentElement.requestFullscreen().catch(() => {});
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actions]);

  if (room === undefined) return <div className="grid h-full place-items-center text-3xl">Connexion…</div>;
  if (room === null)
    return (
      <div className="grid h-full place-items-center">
        <button className="btn-or px-8 py-4 text-2xl" onClick={onNewRoom}>Créer une nouvelle salle</button>
      </div>
    );

  const { phase } = room.meta;
  const inGame = !['LOBBY', 'MODE_MENU'].includes(phase);
  const mode = MODES.find((m) => m.id === room.meta.activeMode);

  const localOnline = backend.kind === 'local' && !['localhost', '127.0.0.1'].includes(location.hostname);
  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      {localOnline && (
        <div className="relative z-30 bg-canneberge px-4 py-2 text-center font-bold">
          ⚠️ Firebase n’est pas configuré sur ce site : les téléphones ne pourront pas rejoindre la partie (mode démo, un seul navigateur).
        </div>
      )}
      {!isHostLeader(room, now) && (
        <div className="relative z-30 flex items-center justify-center gap-4 bg-orange-500/90 px-4 py-2 font-bold text-sapin">
          🖥️ Un autre écran Hôte pilote déjà cette partie (2ᵉ onglet ou autre PC). Celui-ci est en lecture seule.
          <button className="btn-ghost bg-sapin/80 px-3 py-1 text-creme" onClick={actions.takeOver}>Prendre la main ici</button>
        </div>
      )}
      <Snow enabled={room.settings.snow} />
      <main className="relative z-10 min-h-0 flex-1">
        {phase === 'LOBBY' && <HostLobby code={code} room={room} actions={actions} />}
        {phase === 'MODE_MENU' && <HostMenu room={room} actions={actions} />}
        {phase === 'INTRO_ROUND' && <HostIntro room={room} />}
        {phase === 'QUESTION' && room.currentQuestion && <HostQuestion room={room} now={now} />}
        {phase === 'LOCKED_SUSPENSE' && <HostSuspense />}
        {phase === 'REVEAL' && <HostReveal room={room} actions={actions} />}
        {phase === 'LEADERBOARD' && <HostLeaderboard room={room} />}
        {phase === 'FINAL_AWARDS' && <HostFinal room={room} actions={actions} />}
      </main>

      {/* Barre de contrôle Hôte */}
      <footer className="relative z-20 flex flex-wrap items-center gap-2 bg-black/30 px-4 py-2 text-sm">
        <span className="font-mono text-lg font-bold tracking-widest text-or">{code}</span>
        {mode && inGame && <span className="opacity-70">· {mode.emoji} {mode.label}</span>}
        <span className="opacity-50">· {backendLabel()}</span>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <HostAudio
            question={phase === 'QUESTION' || phase === 'LOCKED_SUSPENSE' || phase === 'REVEAL' ? room.currentQuestion : null}
            phase={phase}
            paused={room.meta.paused}
            onPlayingChange={actions.setAudioPlaying}
          />
          {inGame && (
            <>
              <button className="btn-ghost px-3 py-1.5" onClick={actions.togglePause}>
                {room.meta.paused ? '▶ Reprendre' : '⏸ Pause'} <span className="kbd">P</span>
              </button>
              {(phase === 'QUESTION' || phase === 'LOCKED_SUSPENSE') && (
                <button className="btn-ghost px-3 py-1.5" onClick={actions.revealNow}>Révéler <span className="kbd">R</span></button>
              )}
              {['INTRO_ROUND', 'REVEAL', 'LEADERBOARD', 'LOCKED_SUSPENSE'].includes(phase) && (
                <button className="btn-or px-3 py-1.5" onClick={actions.next}>Suivant <span className="kbd bg-sapin/20">Espace</span></button>
              )}
              <button className="btn-ghost px-3 py-1.5" onClick={() => actions.backToMenu(true)}>☰ Menu</button>
            </>
          )}
          {!sound.unlocked && (
            <button className="btn-or animate-pulse px-3 py-1.5" onClick={() => void soundManager.unlock()}>🔈 Activer le son</button>
          )}
          <button
            className={`btn-ghost px-3 py-1.5 ${sound.ambient ? '' : 'opacity-50'}`}
            title="Musique d'ambiance (lobby, menu, pause repas)"
            onClick={() => soundManager.setAmbientEnabled(!sound.ambient)}
          >
            🎶 {sound.ambient ? 'On' : 'Off'}
          </button>
          <button
            className="btn-ghost px-3 py-1.5"
            title={sound.muted ? 'Remettre le son (bruitages + extraits)' : 'Couper le son (bruitages + extraits)'}
            onClick={() => soundManager.toggleMute()}
          >
            {sound.muted ? '🔇' : '🔊'} <span className="kbd">M</span>
          </button>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            aria-label="Volume global"
            title={`Volume : ${Math.round(sound.volume * 100)} %`}
            className="w-20 accent-[#e6b85c] xl:w-28"
            value={Math.round(sound.volume * 100)}
            onChange={(e) => {
              soundManager.setVolume(Number(e.target.value) / 100);
              if (sound.muted && Number(e.target.value) > 0) soundManager.setMuted(false);
            }}
          />
          <button className="btn-ghost px-3 py-1.5" onClick={() => document.documentElement.requestFullscreen().catch(() => {})}>⛶ <span className="kbd">F</span></button>
          {phase === 'LOBBY' && <button className="btn-ghost px-3 py-1.5" onClick={onNewRoom}>Nouvelle salle</button>}
        </div>
      </footer>
      {inGame && <ReactionsOverlay room={room} />}
      {room.meta.paused && <PauseOverlay big onResume={actions.togglePause} />}
    </div>
  );
}

const backendLabel = () => (backend.kind === 'firebase' ? 'Firebase' : 'Mode local (même navigateur)');
