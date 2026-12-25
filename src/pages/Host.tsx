import { useEffect, useRef, useState } from 'react';
import type { RoomState } from '../types';
import { backend } from '../lib/backend';
import { useFinalStep, serverNow, useRoom, useServerNow, useWakeLock } from '../lib/hooks';
import { createRoom, loadHostRoom, roomPath, saveHostRoom } from '../lib/room';
import { MODES } from '../config/gameConfig';
import { Garland, Scene } from '../components/Decor';
import { PauseOverlay, Snow } from '../components/ui';
import { photosPerPlayer, useHostEngine, wheelTarget } from '../host/useHostEngine';
import { HostBet, HostWheel } from '../host/HostV2Screens';
import {
  BACKUP_EVERY_MS, clearBackup, loadBackup, restoredState, saveBackup, shouldOfferRestore, type HostBackup,
} from '../lib/hostBackup';
import { HostLobby, HostMenu } from '../host/HostLobbyMenu';
import {
  HostFinal, HostIntro, HostLeaderboard, HostPhotoDrop, HostQuestion, HostReveal, HostSuspense,
} from '../host/HostGameScreens';
import { HostAudio } from '../host/HostAudio';
import { ReactionsOverlay } from '../host/Reactions';
import { useFitScreen, useTvRoot } from '../host/useTvScale';
import { useHostSounds } from '../host/useHostSounds';
import { soundManager, useSound } from '../utils/soundManager';
import { narrator, useNarratorState } from '../host/narrator/narrator';
import { useNarrator } from '../host/narrator/useNarrator';
import { marathonStep } from '../utils/marathon';
import { CheaterPanel } from '../host/CheaterPanel';
import { NarratorPanel } from '../host/narrator/NarratorPanel';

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
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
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
  useTvRoot();

  // Reprend la salle précédente (rafraîchissement du PC) ou en crée une nouvelle.
  useEffect(() => {
    withTimeout(resolveHostRoom(), 10000).then(setCode).catch((e) => {
      pendingRoom = null;
      setError(e);
    });
  }, []);

  if (error) {
    const { title, hint } = explainBackendError(error);
    return (
      <div className="grid h-full place-items-center p-8">
        <div className="card snowcap max-w-2xl p-8 text-center">
          <div className="text-6xl">⚠️</div>
          <h1 className="mt-3 font-display text-3xl font-bold text-canneberge">{title}</h1>
          <p className="mt-4 text-lg opacity-90">{hint}</p>
          <button className="btn-or mt-6 px-6 py-3" onClick={() => location.reload()}>Réessayer</button>
        </div>
      </div>
    );
  }
  if (!code) return <div className="grid h-full place-items-center font-display text-4xl text-or"><Scene />Création de la salle…</div>;
  return <HostRoom
    code={code}
    onNewRoom={async () => {
      const c = await createRoom(serverNow());
      saveHostRoom(c);
      setCode(c);
    }}
    onSwitchRoom={(c) => {
      saveHostRoom(c);
      setCode(c);
    }}
  />;
}

/** Sauvegarde toutes les 5 s + bannière « Reprendre la partie en cours ». */
function useHostBackup(code: string, room: RoomState | null | undefined) {
  const [backup, setBackup] = useState<HostBackup | null>(() => loadBackup());
  const roomRef = useLatestRoom(room);
  const offer = shouldOfferRestore(backup, code, room);

  const inGame = !!room && !['LOBBY', 'MODE_MENU'].includes(room.meta.phase);
  // Une partie tourne dans cette salle : l'ancienne sauvegarde n'est plus proposée.
  if (inGame && backup && offer) setBackup(null);

  useEffect(() => {
    // Tant que la bannière est proposée, on n'écrase pas la sauvegarde.
    if (offer) return;
    const id = setInterval(() => {
      const r = roomRef.current;
      if (!r) return;
      // Retour au menu ou partie terminée : plus rien à reprendre.
      if (['LOBBY', 'MODE_MENU', 'FINAL_AWARDS'].includes(r.meta.phase)) clearBackup();
      else saveBackup(code, r, serverNow());
    }, BACKUP_EVERY_MS);
    return () => clearInterval(id);
  }, [code, offer, roomRef]);

  return {
    offer: offer ? backup : null,
    dismiss() {
      clearBackup();
      setBackup(null);
    },
    async restore(onSwitchRoom: (code: string) => void) {
      if (!backup) return;
      await backend.set(roomPath(backup.code), JSON.parse(JSON.stringify(restoredState(backup))));
      setBackup(null);
      if (backup.code !== code) onSwitchRoom(backup.code);
    },
  };
}

function useLatestRoom<T>(value: T) {
  const [ref] = useState(() => ({ current: value }));
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

function HostRoom({ code, onNewRoom, onSwitchRoom }: { code: string; onNewRoom: () => void; onSwitchRoom: (code: string) => void }) {
  const room = useRoom(code);
  const actions = useHostEngine(code, room);
  const now = useServerNow(200);
  const sound = useSound();
  const backup = useHostBackup(code, room);
  const finalStep = useFinalStep(room);
  useHostSounds(room, now, finalStep);
  useNarrator(room, code, finalStep);
  const voice = useNarratorState();
  const [narratorPanel, setNarratorPanel] = useState(false);
  const [cheaterPanel, setCheaterPanel] = useState(false);
  // Petit écran : les réglages (son, narrateur, menu…) se rangent derrière un bouton ⚙️.
  const [tools, setTools] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const q = room?.currentQuestion;
  useFitScreen(mainRef, [
    room?.meta.phase, room?.meta.step, q?.id, finalStep, room?.meta.questionStartedAt, !!room?.reveal,
    Object.keys(room?.players ?? {}).length, !!backup.offer,
  ].join('|'));

  // Déblocage automatique du son au premier clic / à la première touche.
  useEffect(() => soundManager.installAutoUnlock(), []);

  // Raccourcis clavier : Espace, P, R, M, N, W, F. Le narrateur se tait sur Espace, R, P, M et N.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const k = e.key.toLowerCase();
      if (e.code === 'Space' || ['p', 'r', 'm', 'n'].includes(k)) narrator.stop();
      if (e.code === 'Space') {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
        actions.next();
      } else if (k === 'p') actions.togglePause();
      else if (k === 'r') actions.revealNow();
      else if (k === 'm') soundManager.toggleMute();
      else if (k === 'n') narrator.toggle();
      else if (k === 'w') actions.spinWheel();
      else if (k === 'f') toggleFullscreen();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actions]);

  const restoreBanner = backup.offer && (
    <RestoreBanner backup={backup.offer} now={now} onRestore={() => backup.restore(onSwitchRoom)} onDismiss={backup.dismiss} />
  );
  if (room === undefined) return <div className="grid h-full place-items-center font-display text-4xl text-or"><Scene />Connexion…</div>;
  if (room === null)
    return (
      <div className="flex h-full flex-col">
        {restoreBanner}
        <div className="grid flex-1 place-items-center">
          <button className="btn-or px-8 py-4 text-2xl" onClick={onNewRoom}>Créer une nouvelle salle</button>
        </div>
      </div>
    );

  const { phase } = room.meta;
  const inGame = !['LOBBY', 'MODE_MENU'].includes(phase);
  const mode = MODES.find((m) => m.id === room.meta.activeMode);
  const multi = marathonStep(room);

  const localOnline = backend.kind === 'local' && !['localhost', '127.0.0.1'].includes(location.hostname);
  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      {localOnline && (
        <div className="relative z-30 bg-canneberge px-4 py-2 text-center font-bold">
          ⚠️ Firebase n’est pas configuré sur ce site : les téléphones ne pourront pas rejoindre la partie (mode démo, un seul navigateur).
        </div>
      )}
      {restoreBanner}
      {/* Décor complet sur les écrans d'ambiance, en retrait dès qu'il y a beaucoup à lire. */}
      <Scene calm={!['LOBBY', 'INTRO_ROUND', 'LOCKED_SUSPENSE'].includes(phase)} moon={phase !== 'LOBBY'} />
      <Snow enabled={room.settings.snow} />
      <Garland className="relative z-10 -mb-4 shrink-0 mini:hidden" />
      <main ref={mainRef} className="relative z-10 min-h-0 flex-1 mini:overflow-y-auto">
        {phase === 'LOBBY' && <HostLobby code={code} room={room} actions={actions} />}
        {phase === 'MODE_MENU' && <HostMenu room={room} actions={actions} />}
        {phase === 'PHOTO_DROP' && <HostPhotoDrop room={room} per={photosPerPlayer(room)} />}
        {phase === 'INTRO_ROUND' && <HostIntro room={room} />}
        {phase === 'WHEEL' && <HostWheel room={room} />}
        {phase === 'FINALE_BET' && <HostBet room={room} now={now} />}
        {phase === 'QUESTION' && room.currentQuestion && <HostQuestion room={room} now={now} />}
        {phase === 'LOCKED_SUSPENSE' && <HostSuspense />}
        {phase === 'REVEAL' && <HostReveal room={room} actions={actions} />}
        {phase === 'LEADERBOARD' && <HostLeaderboard room={room} />}
        {phase === 'FINAL_AWARDS' && <HostFinal room={room} actions={actions} step={finalStep ?? 'done'} />}
      </main>

      {/* Barre de contrôle Hôte */}
      <footer className="relative z-20 flex items-center gap-2 bg-sapin/90 px-4 py-2 text-sm mini:flex-wrap mini:gap-1 mini:bg-sapin mini:px-2 mini:py-0.5">
        <span className="font-mono text-lg font-bold tracking-widest text-or mini:text-[16px]">{code}</span>
        {mode && inGame && <span className="opacity-70 mini:hidden">· {multi ? `Jeu ${multi.index + 1}/${multi.total} · ` : ''}{mode.emoji} {mode.label}</span>}
        <span className="opacity-50 mini:hidden">· {backendLabel()}</span>
        <div className="ml-auto flex items-center gap-2 mini:flex-wrap mini:justify-end mini:gap-1">
          {(phase === 'QUESTION' || phase === 'LOCKED_SUSPENSE' || phase === 'REVEAL') && room.currentQuestion?.audioUrl && (
            <HostAudio
              key={`${room.currentQuestion.id}-${room.meta.questionStartedAt}`}
              question={room.currentQuestion}
              paused={room.meta.paused}
              ducked={phase === 'LOCKED_SUSPENSE'}
              onPlayingChange={actions.setAudioPlaying}
              onError={actions.audioFailed}
            />
          )}
          {inGame && (
            <>
              {!(phase === 'FINAL_AWARDS' && finalStep !== 'done') && (
                <button className="btn-ghost px-3 py-1.5" onClick={actions.togglePause}>
                  {room.meta.paused ? '▶ Reprendre' : '⏸ Pause'} <span className="kbd">P</span>
                </button>
              )}
              {(phase === 'QUESTION' || phase === 'LOCKED_SUSPENSE') && (
                <button className="btn-ghost px-3 py-1.5" onClick={actions.revealNow}>Révéler <span className="kbd">R</span></button>
              )}
              {wheelTarget(room) !== null && (
                <button className="btn-ghost px-3 py-1.5" onClick={actions.spinWheel} title={`Tirer un effet pour la question ${wheelTarget(room)! + 1}`}>
                  🎡 Roue <span className="kbd">W</span>
                </button>
              )}
              {(['PHOTO_DROP', 'INTRO_ROUND', 'REVEAL', 'LEADERBOARD', 'LOCKED_SUSPENSE', 'WHEEL', 'FINALE_BET'].includes(phase) || (phase === 'FINAL_AWARDS' && finalStep !== 'done')) && (
                <button className="btn-or px-3 py-1.5" onClick={actions.next}>Suivant <span className="kbd bg-sapin/20">Espace</span></button>
              )}
            </>
          )}
          <button className="btn-ghost hidden px-3 py-1.5 mini:block" aria-label="Réglages" aria-expanded={tools} onClick={() => setTools((v) => !v)}>⚙️</button>
          <div
            className={`flex items-center gap-2 mini:absolute mini:right-2 mini:bottom-full mini:mb-2 mini:max-w-[96vw] mini:flex-wrap mini:justify-end mini:rounded-2xl mini:bg-sapin mini:p-2 mini:ring-2 mini:ring-or ${tools ? '' : 'mini:hidden'}`}
          >
          {multi && inGame && phase !== 'FINAL_AWARDS' && (
            <button
              className="btn-ghost px-3 py-1.5"
              title="Arrêter ce jeu (les points déjà gagnés comptent) et passer à la suite"
              onClick={() => { setTools(false); if (confirm(multi.last ? 'Arrêter ce jeu et afficher le classement total ?' : 'Arrêter ce jeu et passer au suivant ?')) actions.skipGame(); }}
            >
              ⏭️ Passer ce jeu
            </button>
          )}
          {inGame && <button className="btn-ghost px-3 py-1.5" onClick={() => { setTools(false); actions.backToMenu(true); }}>☰ Menu</button>}
          {inGame && (
            <button
              className="btn-ghost px-3 py-1.5"
              title="Retirer un tricheur du classement final"
              onClick={() => { setTools(false); setNarratorPanel(false); setCheaterPanel((v) => !v); }}
            >
              🚨 Tricheur
            </button>
          )}
          <button
            className="btn-ghost px-3 py-1.5"
            title="Réglages du narrateur (voix, vitesse, lecture des questions)"
            onClick={() => { setTools(false); setCheaterPanel(false); setNarratorPanel((v) => !v); }}
          >
            {voice.settings.enabled ? '🎙️' : '🤐'} Narrateur <span className="kbd">N</span>
          </button>
          {sound.state === 'suspended' && (
            <button className="btn-or px-3 py-1.5" onClick={() => soundManager.unlock()}>🔊 Activer le son</button>
          )}
          <button
            className="btn-ghost px-3 py-1.5"
            title={sound.muted ? 'Remettre le son' : 'Couper le son (effets + musique)'}
            onClick={() => { soundManager.unlock(); soundManager.toggleMute(); }}
          >
            {sound.muted ? '🔇' : '🔊'} <span className="kbd">M</span>
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={sound.volume}
            onChange={(e) => soundManager.setVolume(Number(e.target.value))}
            className="w-20 accent-[#e6b85c]"
            aria-label="Volume général"
            title={`Volume ${Math.round(sound.volume * 100)} %`}
          />
          {phase === 'LOBBY' && <button className="btn-ghost px-3 py-1.5" onClick={() => { setTools(false); onNewRoom(); }}>Nouvelle salle</button>}
          </div>
          <button className="btn-ghost px-3 py-1.5" title="Plein écran" onClick={toggleFullscreen}>⛶ <span className="kbd">F</span></button>
        </div>
      </footer>
      {narratorPanel && <NarratorPanel onClose={() => setNarratorPanel(false)} />}
      {inGame && cheaterPanel && <CheaterPanel room={room} actions={actions} onClose={() => setCheaterPanel(false)} />}
      {inGame && <ReactionsOverlay room={room} />}
      {room.meta.paused && <PauseOverlay big onResume={actions.togglePause} />}
    </div>
  );
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen?.().catch(() => {});
}

const backendLabel = () => (backend.kind === 'firebase' ? 'Firebase' : 'Mode local (même navigateur)');

function RestoreBanner({ backup, now, onRestore, onDismiss }: { backup: HostBackup; now: number; onRestore: () => void; onDismiss: () => void }) {
  const m = backup.room.meta;
  const mode = MODES.find((x) => x.id === m.activeMode);
  const players = Object.keys(backup.room.players ?? {}).length;
  const ago = Math.max(1, Math.round((now - backup.savedAt) / 60000));
  return (
    <div className="relative z-40 flex flex-wrap items-center justify-center gap-3 bg-or px-4 py-2 font-bold text-sapin">
      <span>
        💾 Partie interrompue (salle {backup.code}{mode ? ` · ${mode.emoji} ${mode.label}` : ''} · question {m.questionIndex + 1}/{m.totalQuestions} · {players} joueurs · il y a {ago} min)
      </span>
      <button className="rounded-full bg-sapin px-4 py-1 text-or" onClick={onRestore}>▶ Reprendre la partie en cours</button>
      <button className="rounded-full px-3 py-1 underline" onClick={onDismiss}>Ignorer</button>
    </div>
  );
}
