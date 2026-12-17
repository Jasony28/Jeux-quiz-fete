import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, ArrowRight, Bot, FlaskConical, Pause, Play, Smartphone, Trash2, Users, WifiOff } from 'lucide-react';
import {
  GENERATIONS, INTENSITIES, MAX_PLAYERS, MODES, TIMER_OPTIONS,
} from '../config/gameConfig';
import { DATA } from '../data';
import { sortedPlayers } from '../lib/room';
import type { GameMode, Player, RoomState, Settings } from '../types';
import { Avatar } from '../components/ui';
import { MODE_ICON } from '../components/icons';
import { isStressTest } from '../dev/stressTest';
import type { HostActions } from './useHostEngine';

export const joinUrl = (code: string) => `${location.origin}/play?room=${code}`;
const genLabel = (id: string) => GENERATIONS.find((g) => g.id === id)?.label ?? '';

/* ------------------------------------------------------------------ */
/* Cartes joueurs (avec gestion individuelle)                          */
/* ------------------------------------------------------------------ */

export function PlayerCard({ id, p, actions, index }: { id: string; p: Player; actions: HostActions; index: number }) {
  return (
    <div className={`surface group animate-enter relative flex min-h-0 min-w-0 items-center gap-[0.7vw] px-[0.8vw] py-[0.8vh] ${p.active ? '' : 'opacity-45'}`} style={{ animationDelay: `${index * 40}ms` }}>
      <Avatar player={p} size="clamp(34px, 6vh, 60px)" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-tv-base font-bold" style={{ color: p.color }}>{p.name}</div>
        <div className="flex min-w-0 items-center gap-1.5 text-tv-xs text-creme/60">
          {p.online === false && <span className="flex shrink-0 items-center gap-0.5 rounded bg-canneberge/25 px-1 font-bold text-[#ffb3b3]" title="Téléphone déconnecté"><WifiOff className="size-[1em]" />Hors ligne</span>}
          {p.isBot && <span className="flex shrink-0 items-center gap-0.5 rounded bg-white/10 px-1 font-bold text-creme/80"><Bot className="size-[1em]" />BOT</span>}
          <span className="truncate">{genLabel(p.generation)}{p.duoId && p.duoId !== 'Solo' ? ` · ${p.duoId}` : ''}</span>
        </div>
      </div>
      {/* Actions hôte : visibles au survol / focus pour laisser toute la place au prénom */}
      <div className="absolute inset-y-0 right-0 flex items-center gap-1 rounded-r-2xl bg-gradient-to-l from-surface from-60% to-transparent pr-[0.6vw] pl-8 opacity-0 transition duration-200 group-focus-within:opacity-100 group-hover:opacity-100">
        <button className="icon-btn size-8" onClick={() => actions.togglePlayerActive(id)} title={p.active ? 'Mettre en pause' : 'Réactiver'} aria-label={p.active ? 'Mettre en pause' : 'Réactiver'}>
          {p.active ? <Pause className="size-4" /> : <Play className="size-4" />}
        </button>
        <button className="icon-btn size-8 text-canneberge hover:bg-canneberge/20" onClick={() => actions.removePlayer(id)} title="Retirer" aria-label="Retirer">
          <Trash2 className="size-4" />
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* LOBBY                                                               */
/* ------------------------------------------------------------------ */

export function HostLobby({ code, room, actions }: { code: string; room: RoomState; actions: HostActions }) {
  const players = sortedPlayers(room);
  const full = players.length >= MAX_PLAYERS;
  const stress = isStressTest();
  const rows = players.length > 9 ? 4 : players.length > 6 ? 3 : Math.max(2, Math.ceil(players.length / 3));
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,clamp(20rem,30vw,34rem))_minmax(0,1fr)] gap-[2.5vw]">
      {/* QR code */}
      <div className="card flex min-h-0 flex-col items-center justify-center gap-[2vh] px-[2vw] py-[3vh] text-center">
        <div className="text-tv-sm font-bold tracking-[0.18em] text-or uppercase">Rejoignez la partie</div>
        <div className="rounded-2xl bg-white p-[1.6vh] shadow-[0_20px_50px_-20px_rgba(0,0,0,.8)]">
          <QRCodeSVG value={joinUrl(code)} marginSize={2} bgColor="#ffffff" fgColor="#0b1d17" level="M" style={{ width: 'min(36vh, 22vw)', height: 'min(36vh, 22vw)', display: 'block' }} />
        </div>
        <div className="flex items-center gap-2 text-tv-sm text-creme/70">
          <Smartphone className="size-[1.2em]" />
          <span>Scannez ou allez sur <b className="text-creme">{location.host}/play</b></span>
        </div>
        <div className="w-full border-t border-surface-line pt-[2vh]">
          <div className="text-tv-sm text-creme/70">Code de la salle</div>
          <div className="pl-[0.25em] font-display text-tv-hero leading-none font-extrabold tracking-[0.25em] text-or">{code}</div>
        </div>
      </div>

      {/* Joueurs */}
      <div className="flex min-h-0 flex-col gap-[1.8vh]">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-3 font-display text-tv-2xl font-extrabold">
            Joueurs <span className="text-or tabular">{players.length}/{MAX_PLAYERS}</span>
            {full && <span className="chip bg-canneberge/20 text-tv-sm text-[#ff9a9a] ring-1 ring-canneberge/50">Salle complète</span>}
          </h2>
          <div className="flex gap-2 text-tv-xs">
            <button className="btn-ghost h-10 px-3" disabled={full} onClick={() => actions.addBots(1)}><Bot className="size-4" />+1 bot</button>
            <button className="btn-ghost h-10 px-3" disabled={full} onClick={() => actions.addBots(4)}><Bot className="size-4" />+4 bots</button>
            {stress && (
              <button className="btn-ghost h-10 px-3 text-or ring-or/40" disabled={full} onClick={() => actions.addBots(12, true)}>
                <FlaskConical className="size-4" />Stress-test 12 bots
              </button>
            )}
          </div>
        </div>
        {players.length ? (
          <div className="grid min-h-0 flex-1 grid-cols-3 gap-[1.2vh_0.9vw]" style={{ gridTemplateRows: `repeat(${rows}, minmax(0, clamp(56px, 11vh, 110px)))` }}>
            {players.map(([id, p], i) => <PlayerCard key={id} id={id} p={p} actions={actions} index={i} />)}
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 place-items-center rounded-3xl border-2 border-dashed border-surface-line">
            <div className="flex flex-col items-center gap-[1.5vh] text-center text-creme/70">
              <Users className="size-[8vh] text-or/70" strokeWidth={1.5} />
              <div className="font-display text-tv-xl font-bold text-creme">En attente des joueurs…</div>
              <div className="text-tv-base">Scannez le QR code avec votre téléphone pour rejoindre (2 à 12 joueurs).</div>
            </div>
          </div>
        )}
        <div className="flex shrink-0 items-center justify-between gap-4">
          <div className="text-tv-sm text-creme/65">
            {players.length < 2 ? 'Il faut au moins 2 joueurs (les bots comptent).' : full ? 'Tout le monde est là !' : 'Tout le monde est là ?'}
          </div>
          <button className="btn-or px-[2vw] py-[1.4vh] text-tv-lg" disabled={players.length < 1} onClick={actions.openMenu}>
            Choisir un jeu <ArrowRight className="size-[1.1em]" /> <span className="kbd bg-encre/15">Espace</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* MODE_MENU                                                           */
/* ------------------------------------------------------------------ */

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-[2.6rem] cursor-pointer items-center justify-between gap-3 rounded-xl bg-white/5 px-3 py-1.5">
      <span className="min-w-0 truncate">{label}</span>
      <input type="checkbox" className="peer sr-only" checked={value} onChange={(e) => onChange(e.target.checked)} />
      <span className="relative h-6 w-11 shrink-0 rounded-full bg-white/15 transition peer-checked:bg-or after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-creme after:transition peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-or" />
    </label>
  );
}

function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="rounded-xl bg-white/5 px-3 py-1.5">
      <div className="mb-1 text-[0.85em] text-creme/65">{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={String(o.value)}
            className={`rounded-lg px-2.5 py-1 font-semibold transition ${o.value === value ? 'bg-or text-encre' : 'bg-white/10 hover:bg-white/15'}`}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const poolSize = (mode: GameMode) =>
  mode === 'famille' ? DATA.famille.length : DATA[mode].length;

export function HostMenu({ room, actions }: { room: RoomState; actions: HostActions }) {
  const [mode, setMode] = useState<GameMode>(room.meta.activeMode ?? 'culture_g');
  const [keepScores, setKeepScores] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const s = room.settings;
  const set = (patch: Partial<Settings>) => actions.updateSettings(patch);
  const countOptions = [5, 10, 15, 20].filter((n) => n < poolSize(mode)).map((n) => ({ value: n, label: String(n) }));

  const launch = () => setError(actions.startMode(mode, !keepScores));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[2vh]">
      <div className="flex shrink-0 items-center justify-between">
        <h1 className="font-display text-tv-2xl font-extrabold">Choisissez un jeu</h1>
        <button className="btn-ghost h-10 px-4 text-tv-xs" onClick={actions.backToLobby}><ArrowLeft className="size-4" />Lobby · QR code</button>
      </div>
      <div className="grid shrink-0 grid-cols-4 gap-[1.2vw]">
        {MODES.map((m) => {
          const Icon = MODE_ICON[m.id];
          const on = mode === m.id;
          return (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              className={`flex min-w-0 flex-col items-start gap-[0.8vh] rounded-3xl px-[1.3vw] py-[2vh] text-left transition duration-200 ${on ? 'card-creme ring-4 ring-or' : 'card opacity-80 hover:opacity-100'}`}
            >
              <div className={`grid place-items-center rounded-2xl p-2.5 ${on ? 'bg-encre text-or' : 'bg-or/15 text-or'}`}><Icon className="size-[4.4vh]" /></div>
              <div className="font-display text-tv-lg leading-tight font-bold">{m.label}</div>
              <div className={`text-tv-xs leading-snug ${on ? 'text-encre/75' : 'text-creme/70'}`}>{m.desc}</div>
              <div className={`text-tv-xs font-semibold ${on ? 'text-encre/55' : 'text-creme/45'}`}>{poolSize(m.id)} questions disponibles</div>
            </button>
          );
        })}
      </div>

      <div className="card grid min-h-0 flex-1 auto-rows-min grid-cols-3 content-start gap-[1vh_0.8vw] overflow-y-auto p-[1.4vw] text-tv-xs">
        <Choice
          label="Chrono par question"
          value={s.timerSeconds}
          options={TIMER_OPTIONS.map((t) => ({ value: t, label: `${t} s` }))}
          onChange={(v) => set({ timerSeconds: v })}
        />
        {mode === 'generations' ? (
          <Choice
            label="Questions par génération"
            value={s.perGenerationCount}
            options={[3, 4, 5].map((n) => ({ value: n, label: String(n) })).concat({ value: 0, label: 'Partie complète' })}
            onChange={(v) => set({ perGenerationCount: v })}
          />
        ) : (
          <Choice
            label="Nombre de questions"
            value={s.questionCount}
            options={[...countOptions, { value: 0, label: `Toutes (${poolSize(mode)})` }]}
            onChange={(v) => set({ questionCount: v })}
          />
        )}
        <Choice
          label="Arrivée tardive"
          value={s.lateJoinScoreMode}
          options={[{ value: 'zero', label: 'Démarre à 0 pt' }, { value: 'average', label: 'Moyenne actuelle' }]}
          onChange={(v) => set({ lateJoinScoreMode: v })}
        />
        {mode === 'famille' && (
          <>
            <div className="rounded-xl bg-white/5 px-3 py-1.5">
              <div className="mb-1 text-[0.85em] text-creme/65">Intensités (cumulables)</div>
              <div className="flex gap-1.5">
                {INTENSITIES.map((i) => {
                  const on = s.intensities.includes(i.id);
                  return (
                    <button
                      key={i.id}
                      className={`rounded-lg px-2.5 py-1 font-semibold ${on ? 'bg-or text-encre' : 'bg-white/10'}`}
                      onClick={() => set({ intensities: on ? s.intensities.filter((x) => x !== i.id) : [...s.intensities, i.id] })}
                    >
                      {i.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <Toggle label="Auto-vote autorisé" value={s.allowSelfVote} onChange={(v) => set({ allowSelfVote: v })} />
            <Toggle label="Mode anonyme" value={s.anonymousMode} onChange={(v) => set({ anonymousMode: v })} />
            <Toggle label="Jokers actifs (3 par joueur)" value={s.jokersEnabled} onChange={(v) => set({ jokersEnabled: v })} />
            <Toggle label="Finale ×2" value={s.finaleDoublePoints} onChange={(v) => set({ finaleDoublePoints: v })} />
            <Toggle label="Bonus rapidité (majorité)" value={s.voteSpeedBonus} onChange={(v) => set({ voteSpeedBonus: v })} />
          </>
        )}
        {mode === 'musique' && (
          <Toggle label="Tolérance sur l'année (Cash)" value={s.allowYearTolerance} onChange={(v) => set({ allowYearTolerance: v })} />
        )}
        <Toggle label="Suspense total (classement caché)" value={s.hideLeaderboardBeforeFinal} onChange={(v) => set({ hideLeaderboardBeforeFinal: v })} />
        <Toggle label="Neige" value={s.snow} onChange={(v) => set({ snow: v })} />
        <Toggle label="Bruitages (TV)" value={s.sfx} onChange={(v) => set({ sfx: v })} />
        <Toggle label="Garder les scores cumulés" value={keepScores} onChange={setKeepScores} />
      </div>

      <div className="flex shrink-0 items-center justify-end gap-4">
        {error && <div className="text-tv-sm font-semibold text-canneberge">{error}</div>}
        <button className="btn-or px-[2.4vw] py-[1.6vh] text-tv-xl" onClick={launch}>
          Lancer {MODES.find((m) => m.id === mode)?.label} <ArrowRight className="size-[1em]" />
        </button>
      </div>
    </div>
  );
}
