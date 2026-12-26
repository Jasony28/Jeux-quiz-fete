import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { GENERATIONS, MAX_PLAYERS } from '../config/gameConfig';
import { sortedPlayers } from '../lib/room';
import { fullTitle, themeById } from '../config/themes';
import { currentTheme } from '../lib/theme';
import type { Player, RoomState } from '../types';
import { ThemePicker } from './ThemePicker';
import { Character } from '../components/Character';
import { Avatar, nameColor } from '../components/ui';
import { teamOf, teamsOf } from '../utils/teams';
import { soundManager, useSound } from '../utils/soundManager';
import { narrateWelcome } from './narrator/useNarrator';
import type { HostActions } from './useHostEngine';

export const playUrl = () => `${location.host}${import.meta.env.BASE_URL}play`;
export const joinUrl = (code: string) => `${location.protocol}//${playUrl()}?room=${code}`;
const genLabel = (id: string) => GENERATIONS.find((g) => g.id === id)?.label ?? '';

/* ------------------------------------------------------------------ */
/* Cartes joueurs (avec gestion individuelle)                          */
/* ------------------------------------------------------------------ */

export function PlayerCard({ id, p, actions, teamColor }: { id: string; p: Player; actions: HostActions; teamColor?: string }) {
  const team = teamOf(p);
  // Petit écran : « ⋯ » remplace le nom par les deux boutons, assez grands pour le doigt.
  const [open, setOpen] = useState(false);
  return (
    <div className={`card flex items-center gap-3 p-3 animate-pop mini:gap-1.5 mini:p-1.5 ${p.active ? '' : 'opacity-50'}`} style={team && teamColor ? { boxShadow: `inset 0 0 0 4px ${teamColor}` } : undefined}>
      <span className="-my-1.5 mini:hidden"><Character player={p} height={92} /></span>
      <span className="hidden mini:block"><Avatar player={p} size={52} /></span>
      <div className={`min-w-0 flex-1 ${open ? 'mini:hidden' : ''}`}>
        <div className="truncate text-lg font-bold" style={{ color: nameColor(p.color) }}>
          {p.name}
        </div>
        <div className="truncate text-xs opacity-70">
          {p.isBot && <span className="mr-1 rounded bg-white/15 px-1 font-bold">BOT</span>}
          {genLabel(p.generation)}
        </div>
        {team && <div className="truncate text-sm font-extrabold" style={{ color: nameColor(teamColor) }}>👥 {team}</div>}
      </div>
      <div className={`flex flex-col gap-1 mini:flex-1 mini:flex-row ${open ? '' : 'mini:hidden'}`}>
        <button className="btn-ghost min-h-0! px-2 py-1 text-xs mini:min-h-[44px]! mini:flex-1" onClick={() => actions.togglePlayerActive(id)}>
          {p.active ? <><span className="mini:hidden">Mettre en pause</span><span className="hidden mini:inline">Pause</span></> : 'Activer'}
        </button>
        <button className="btn-ghost min-h-0! px-2 py-1 text-xs mini:min-h-[44px]! mini:flex-1 text-canneberge" onClick={() => actions.removePlayer(id)}>
          Retirer
        </button>
      </div>
      <button className="btn-ghost hidden shrink-0 mini:block" aria-label={`Gérer ${p.name}`} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '✕' : '⋯'}</button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* LOBBY                                                               */
/* ------------------------------------------------------------------ */

export function HostLobby({ code, room, actions }: { code: string; room: RoomState; actions: HostActions }) {
  // Les équipes d'abord, membres côte à côte et cadre de la même couleur ; puis les joueurs seuls.
  const teams = teamsOf(room.players ?? {});
  const grouped = teams.flatMap((t) => t.members.map((id) => ({ id, color: room.players![t.members[0]].color })));
  const players = sortedPlayers(room);
  const cards = [...grouped, ...players.filter(([, p]) => !teamOf(p)).map(([id]) => ({ id, color: undefined }))];
  const full = players.length >= MAX_PLAYERS;
  return (
    <div data-scroll="portrait" className="grid h-full grid-cols-[minmax(21rem,28rem)_1fr] gap-8 p-8 mini:grid-cols-[auto_1fr] mini:gap-3 mini:p-2 portrait:h-auto! portrait:grid-cols-1!">
      <div className="card snowcap flex flex-col items-center justify-center gap-6 p-8 text-center mini:gap-2 mini:p-3">
        <h1 className="mini:hidden font-display text-5xl leading-none text-balance text-or">{fullTitle(currentTheme())}</h1>
        <div className="rounded-3xl bg-creme p-4 ring-8 ring-[#b8283a] mini:rounded-xl mini:p-2 mini:ring-4">
          <QRCodeSVG value={joinUrl(code)} size={260} bgColor="#fdf7ea" fgColor="#0e241d" className="size-[16.25rem] mini:size-[min(calc(58*var(--vh)),40vw)]" />
        </div>
        <div>
          <div className="text-lg opacity-80 mini:hidden">Scannez ou allez sur</div>
          <div className="font-mono text-lg text-or mini:hidden">{playUrl()}</div>
          <div className="mt-2 text-lg opacity-80 mini:hidden">Code de la salle</div>
          <div className="mt-2 flex justify-center gap-2.5 mini:mt-0" aria-label={code}>
            {[...code].map((c, i) => (
              <span key={i} className="grid h-20 w-16 place-items-center rounded-2xl bg-creme text-6xl mini:h-9 mini:w-9 mini:rounded-lg mini:text-3xl font-black text-sapin shadow-lg">{c}</span>
            ))}
          </div>
        </div>
      </div>

      <div className="flex min-h-0 min-w-0 flex-col gap-5 mini:gap-2">
        <div className="flex items-end justify-between">
          <h2 className="font-display text-5xl mini:text-3xl">
            Joueurs <span className="text-or">{players.length}/{MAX_PLAYERS}</span>
          </h2>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <ThemePicker room={room} actions={actions} />
            <button className="btn-ghost px-4 py-2" disabled={full} onClick={() => actions.addBots(1)}>+1 bot</button>
            <button className="btn-ghost px-4 py-2" disabled={full} onClick={() => actions.addBots(4)}>+4 bots</button>
          </div>
        </div>
        <div className="grid flex-1 auto-rows-min grid-cols-2 gap-3 overflow-auto p-1 xl:grid-cols-3">
          {cards.map(({ id, color }) => <PlayerCard key={id} id={id} p={room.players![id]} actions={actions} teamColor={color} />)}
          {!players.length && (
            <div className="col-span-full py-6 text-center text-3xl font-bold">
              En attente des joueurs… 📱 Scannez le QR code !
            </div>
          )}
          {Array.from({ length: MAX_PLAYERS - players.length }, (_, i) => (
            <div key={`libre-${i}`} className="hidden h-[6.5rem] items-center gap-3 rounded-3xl border-2 border-dashed border-white/25 bg-sapin/40 p-3 text-white/60 xl:flex [@media(max-height:720px)]:hidden">
              <span className="h-10 w-10 shrink-0 rounded-full border-2 border-dashed border-white/30" />
              Place libre
            </div>
          ))}
        </div>
        <SoundCheck />
        <div className="flex items-center justify-between gap-4">
          <div className="rounded-xl bg-sapin/80 px-3 py-1.5 text-sm mini:hidden">
            {players.length < 2 ? 'Il faut au moins 2 joueurs (les bots comptent).' : '👥 Formez vos équipes sur vos téléphones (2 à 5 joueurs, facultatif)'}
          </div>
          <button className="btn-or px-10 py-4 text-2xl mini:w-full mini:py-2" disabled={players.length < 1} onClick={actions.openMenu}>
            Choisir un jeu → <span className="kbd ml-2 bg-sapin/20">Espace</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/** Premier clic de la soirée : débloque le son et lance l'accueil du narrateur. */
function startEvening() {
  narrateWelcome();
  soundManager.unlock().then((state) => {
    if (state === 'running') soundManager.play('intro');
  });
}

/** Bandeau « Activer le son » (les navigateurs bloquent l'audio avant un premier clic). */
function SoundCheck() {
  const sound = useSound();
  if (sound.state === 'unavailable') {
    return <div className="rounded-2xl bg-white/5 px-4 py-2 text-sm opacity-80">🔇 Ce navigateur ne permet pas les effets sonores (le jeu reste jouable).</div>;
  }
  if (sound.state === 'running') {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-sapin/80 px-4 py-2 text-sm mini:hidden">
        <span>{sound.muted ? '🔇 Son coupé' : '🔊 Son activé'}</span>
        <button className="btn-ghost px-3 py-1" onClick={() => soundManager.play('correct')} disabled={sound.muted}>Tester</button>
        <button className="btn-ghost px-3 py-1" onClick={narrateWelcome} disabled={sound.muted}>🎙️ Accueil</button>
        <span className="opacity-60">Touche <span className="kbd">M</span> pour couper / remettre</span>
      </div>
    );
  }
  return (
    <button
      className="btn-or flex items-center justify-center gap-3 px-6 py-3 text-xl mini:py-1"
      // pointerdown : le déblocage automatique du son (premier clic) retire ce bouton
      // avant l'événement click ; on agit donc dès l'appui (clic clavier : click).
      onPointerDown={startEvening}
      onClick={(e) => {
        if (e.detail === 0) startEvening();
      }}
    >
      {themeById(currentTheme()).emoji} Démarrer la soirée
      <span className="text-sm font-normal mini:hidden">(active le son et le narrateur sur la TV)</span>
    </button>
  );
}
