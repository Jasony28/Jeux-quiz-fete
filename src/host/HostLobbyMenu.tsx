import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  GENERATIONS, INTENSITIES, MAX_PLAYERS, MODES, SPEED_BONUS_MODES, TIMER_OPTIONS,
} from '../config/gameConfig';
import { DATA } from '../data';
import { isOffline, sortedPlayers } from '../lib/room';
import type { GameMode, Player, RoomState, Settings, SpeedBonusMode } from '../types';
import { Avatar, useShortScreen } from '../components/ui';
import { playedCount, resetHistory } from '../utils/questionHistory';
import type { HostActions } from './useHostEngine';

export const playUrl = () => `${location.host}${import.meta.env.BASE_URL}play`;
export const joinUrl = (code: string) => `${location.protocol}//${playUrl()}?room=${code}`;
const genLabel = (id: string) => GENERATIONS.find((g) => g.id === id)?.label ?? '';

/* ------------------------------------------------------------------ */
/* Cartes joueurs (avec gestion individuelle)                          */
/* ------------------------------------------------------------------ */

export function PlayerCard({ id, p, actions, offline = false }: { id: string; p: Player; actions: HostActions; offline?: boolean }) {
  return (
    <div className={`card flex items-center gap-3 p-3 animate-pop short:py-2 ${p.active ? '' : 'opacity-50'}`}>
      <Avatar player={p} size={44} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-lg font-bold" style={{ color: p.color }}>
          {p.name}
        </div>
        <div className="truncate text-xs opacity-70">
          {p.isBot && <span className="mr-1 rounded bg-white/15 px-1 font-bold">BOT</span>}
          {offline && <span className="mr-1 rounded bg-canneberge/60 px-1 font-bold" title="Téléphone déconnecté">📵 hors ligne</span>}
          {genLabel(p.generation)}{p.duoId && p.duoId !== 'Solo' ? ` · ${p.duoId}` : ''}
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <button className="btn-ghost px-2 py-1 text-xs" onClick={() => actions.togglePlayerActive(id)}>
          {p.active ? 'Mettre en pause' : 'Activer'}
        </button>
        <button className="btn-ghost px-2 py-1 text-xs text-canneberge" onClick={() => actions.removePlayer(id)}>
          Retirer
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* LOBBY                                                               */
/* ------------------------------------------------------------------ */

export function HostLobby({ code, room, actions }: { code: string; room: RoomState; actions: HostActions }) {
  const short = useShortScreen();
  const players = sortedPlayers(room);
  const full = players.length >= MAX_PLAYERS;
  return (
    <div className="grid h-full grid-cols-[minmax(340px,28rem)_1fr] gap-8 p-8 short:gap-5 short:p-5">
      <div className="card flex flex-col items-center justify-center gap-5 overflow-hidden p-8 text-center short:gap-3 short:p-5">
        <h1 className="font-display text-4xl font-bold text-or short:text-3xl">La Grande Soirée de Noël</h1>
        <div className="rounded-3xl bg-creme p-4 short:p-3">
          <QRCodeSVG value={joinUrl(code)} size={short ? 200 : 260} bgColor="#fdf7ea" fgColor="#0e241d" />
        </div>
        <div>
          <div className="text-lg opacity-80">Scannez ou allez sur</div>
          <div className="font-mono text-lg text-or">{playUrl()}</div>
          <div className="mt-2 text-lg opacity-80">Code de la salle</div>
          <div className="font-mono text-7xl font-black tracking-[0.3em] text-creme short:text-6xl">{code}</div>
        </div>
      </div>

      <div className="flex min-h-0 flex-col gap-5">
        <div className="flex items-end justify-between">
          <h2 className="font-display text-4xl font-bold">
            Joueurs <span className="text-or">{players.length}/{MAX_PLAYERS}</span>
          </h2>
          <div className="flex gap-2">
            <button className="btn-ghost px-4 py-2" disabled={full} onClick={() => actions.addBots(1)}>+1 bot</button>
            <button className="btn-ghost px-4 py-2" disabled={full} onClick={() => actions.addBots(4)}>+4 bots</button>
          </div>
        </div>
        <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-3 overflow-auto 2xl:grid-cols-3">
          {players.map(([id, p]) => <PlayerCard key={id} id={id} p={p} actions={actions} offline={isOffline(room, id)} />)}
          {!players.length && (
            <div className="col-span-full py-16 text-center text-2xl opacity-60">
              En attente des joueurs… 📱 Scannez le QR code !
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="text-sm opacity-70">
            {players.length < 2 ? 'Il faut au moins 2 joueurs (les bots comptent).' : 'Tout le monde est là ?'}
          </div>
          <button className="btn-or px-10 py-4 text-2xl" disabled={players.length < 1} onClick={actions.openMenu}>
            Choisir un jeu → <span className="kbd ml-2 bg-sapin/20">Espace</span>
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
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-white/5 px-3 py-2 short:py-1.5">
      <span>{label}</span>
      <input type="checkbox" className="h-5 w-5 accent-[#e6b85c]" checked={value} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="rounded-xl bg-white/5 px-3 py-2 short:py-1.5">
      <div className="mb-1.5 text-sm opacity-80 short:mb-1">{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={String(o.value)}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${o.value === value ? 'bg-or text-sapin' : 'bg-white/10'}`}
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
const poolIds = (mode: GameMode) => (mode === 'famille' ? DATA.famille : DATA[mode]).map((q) => q.id);

export function HostMenu({ room, actions }: { room: RoomState; actions: HostActions }) {
  const [mode, setMode] = useState<GameMode>(room.meta.activeMode ?? 'culture_g');
  const [keepScores, setKeepScores] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [, setHistoryVersion] = useState(0);
  const s = room.settings;
  const set = (patch: Partial<Settings>) => actions.updateSettings(patch);
  const countOptions = [5, 10, 15, 20, 30].filter((n) => n < poolSize(mode)).map((n) => ({ value: n, label: String(n) }));

  const launch = () => setError(actions.startMode(mode, !keepScores));

  return (
    <div className="flex h-full flex-col gap-6 p-8 short:gap-3 short:p-5">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-5xl font-bold text-or short:text-4xl">Choisissez un jeu</h1>
        <button className="btn-ghost px-4 py-2" onClick={actions.backToLobby}>← Lobby / QR code</button>
      </div>
      <div className="grid grid-cols-4 gap-5 short:gap-3">
        {MODES.map((m) => (
          <button
            key={m.id}
            onClick={() => setMode(m.id)}
            className={`card p-6 text-left transition short:px-4 short:py-3 ${mode === m.id ? 'scale-[1.03] ring-4 ring-or' : 'opacity-75 hover:opacity-100'}`}
          >
            <div className="text-6xl short:text-4xl">{m.emoji}</div>
            <div className="mt-3 font-display text-2xl font-bold short:mt-1 short:text-xl">{m.label}</div>
            <div className="mt-1 text-sm opacity-80 short:line-clamp-1">{m.desc}</div>
            <div className="mt-2 text-xs opacity-60">
              {poolSize(m.id)} questions · {poolSize(m.id) - playedCount(m.id, poolIds(m.id))} jamais jouées
            </div>
          </button>
        ))}
      </div>

      <div className="card grid min-h-0 flex-1 grid-cols-3 content-start gap-3 overflow-auto p-6 short:gap-2 short:p-4">
        <Choice
          label="Chrono par question"
          value={s.timerSeconds}
          options={TIMER_OPTIONS.map((t) => ({ value: t, label: `${t}s` }))}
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
        {mode !== 'famille' && (
          <Choice
            label="Bonus rapidité"
            value={s.speedBonusMode ?? 'doux'}
            options={SPEED_BONUS_MODES.map((o) => ({ value: o.value as SpeedBonusMode, label: o.label }))}
            onChange={(v) => set({ speedBonusMode: v })}
          />
        )}
        <Choice
          label="Après la réponse"
          value={s.autoAdvanceSeconds ?? 0}
          options={[10, 15, 20].map((n) => ({ value: n, label: `Auto ${n}s` })).concat({ value: 0, label: 'Manuel (Espace)' })}
          onChange={(v) => set({ autoAdvanceSeconds: v })}
        />
        <Choice
          label="Arrivée tardive"
          value={s.lateJoinScoreMode}
          options={[{ value: 'zero', label: 'Démarre à 0 pt' }, { value: 'average', label: 'Moyenne actuelle' }]}
          onChange={(v) => set({ lateJoinScoreMode: v })}
        />
        {mode === 'famille' && (
          <>
            <div className="rounded-xl bg-white/5 px-3 py-2">
              <div className="mb-1.5 text-sm opacity-80">Intensités (cumulables)</div>
              <div className="flex gap-1.5">
                {INTENSITIES.map((i) => {
                  const on = s.intensities.includes(i.id);
                  return (
                    <button
                      key={i.id}
                      className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${on ? 'bg-or text-sapin' : 'bg-white/10'}`}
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
        <Toggle label="Neige ❄" value={s.snow} onChange={(v) => set({ snow: v })} />
        <Toggle label="Garder les scores cumulés" value={keepScores} onChange={setKeepScores} />
      </div>

      <div className="flex flex-wrap items-center justify-end gap-4">
        <button
          className="btn-ghost mr-auto px-4 py-2 text-sm"
          title="Les questions déjà jouées ne reviennent qu'une fois toutes les autres posées"
          onClick={() => {
            if (!confirm('Réinitialiser l’historique des questions déjà jouées (tous les jeux) ?')) return;
            resetHistory(MODES.map((m) => m.id));
            setHistoryVersion((v) => v + 1);
          }}
        >
          ↺ Réinitialiser l'historique des questions
        </button>
        {error && <div className="text-canneberge">{error}</div>}
        <button className="btn-or px-12 py-5 text-3xl short:py-3 short:text-2xl" onClick={launch}>
          Lancer {MODES.find((m) => m.id === mode)?.label} →
        </button>
      </div>
    </div>
  );
}
