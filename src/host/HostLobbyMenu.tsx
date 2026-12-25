import { useReducer, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  GENERATIONS, INTENSITIES, MAX_PLAYERS, MODES, SPEED_BONUS_MODES, TIMER_OPTIONS, WHEEL_EVERY,
} from '../config/gameConfig';
import { DATA, isQuizMode } from '../data';
import { MAX_PHOTOS, addPhotos, clearPhotos, removePhoto, useImageUrl, usePhotoIds } from '../lib/photoStore';
import { sortedPlayers } from '../lib/room';
import type { GameMode, Player, RoomState, Settings, SpeedBonusMode, WheelMode } from '../types';
import { Bow } from '../components/Decor';
import { Avatar, nameColor } from '../components/ui';
import { teamOf, teamsOf } from '../utils/teams';
import { MIN_SELFIES, canHide, hideableIds } from '../utils/selfies';
import { countUsed, resetHistory } from '../utils/questionHistory';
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
      <Avatar player={p} size={52} />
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
        <h1 className="mini:hidden font-display text-5xl leading-none text-balance text-or">La Grande Soirée de Noël</h1>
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
          <div className="flex gap-2">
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
            <div key={`libre-${i}`} className="hidden h-[4.75rem] items-center gap-3 rounded-3xl border-2 border-dashed border-white/25 bg-sapin/40 p-3 text-white/60 xl:flex [@media(max-height:720px)]:hidden">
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
      🎄 Démarrer la soirée
      <span className="text-sm font-normal mini:hidden">(active le son et le narrateur sur la TV)</span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* MODE_MENU                                                           */
/* ------------------------------------------------------------------ */

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-white/5 px-3 py-2">
      <span>{label}</span>
      <input type="checkbox" className="h-5 w-5 accent-[#e6b85c]" checked={value} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="rounded-xl bg-white/5 px-3 py-2">
      <div className="mb-1.5 text-sm opacity-80 mini:text-lg">{label}</div>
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

/** Papier cadeau de chaque jeu (assez foncé pour un titre clair). */
const MODE_PAPER: Record<GameMode, string> = {
  famille: '#1b7a56', generations: '#74479f', culture_g: '#23698f', musique: '#a8386e', dessins: '#1f6f78', betisier: '#a8551c', photos: '#b8283a', selfies: '#4a55a8',
};

const poolSize = (mode: GameMode) => (mode === 'photos' || mode === 'selfies' ? 0 : DATA[mode].length);

const playedCount = (mode: GameMode) => (mode === 'photos' || mode === 'selfies' ? 0 : countUsed(mode, DATA[mode]));

function PhotoThumb({ id }: { id: string }) {
  const url = useImageUrl(id);
  return (
    <div className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-white/10">
      {url && <img src={url} alt="" className="h-full w-full object-cover" />}
      <button
        className="absolute right-0 top-0 hidden h-6 w-6 rounded-bl-lg bg-canneberge text-xs font-bold group-hover:block"
        title="Retirer cette photo"
        onClick={() => void removePhoto(id)}
      >
        ✕
      </button>
    </div>
  );
}

/** Bêtisier : photos de l'hôte, gardées sur cet appareil. */
function PhotoManager({ enabled, onToggle }: { enabled: boolean; onToggle: (v: boolean) => void }) {
  const ids = usePhotoIds();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const { added, failed } = await addPhotos([...files]);
    setBusy(false);
    setMsg(`${added} photo${added > 1 ? 's' : ''} ajoutée${added > 1 ? 's' : ''}${failed ? ` · ${failed} refusée${failed > 1 ? 's' : ''} (format illisible ou limite de ${MAX_PHOTOS})` : ''}`);
  };
  return (
    <div className="col-span-full flex flex-col gap-2 rounded-xl bg-white/5 px-3 py-2">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex cursor-pointer items-center gap-2 font-semibold">
          <input type="checkbox" className="h-5 w-5 accent-[#e6b85c]" checked={enabled} onChange={(e) => onToggle(e.target.checked)} />
          📸 Vos photos à légender ({ids.length})
        </label>
        <label className={`btn-or cursor-pointer px-3 py-1.5 text-sm ${busy ? 'opacity-60' : ''}`}>
          {busy ? 'Ajout…' : '➕ Ajouter des photos'}
          <input type="file" accept="image/*" multiple className="hidden" disabled={busy} onChange={(e) => { void onFiles(e.target.files); e.target.value = ''; }} />
        </label>
        {ids.length > 0 && (
          <button className="btn-ghost px-3 py-1.5 text-sm" onClick={() => confirm('Retirer toutes les photos ?') && void clearPhotos()}>Tout retirer</button>
        )}
        <span className="text-xs opacity-60">Elles restent sur cet appareil (rien n'est mis en ligne) · environ 1 manche sur 3</span>
      </div>
      {msg && <div className="text-sm text-or">{msg}</div>}
      {ids.length > 0 && <div className="flex gap-2 overflow-x-auto pb-1">{ids.map((id) => <PhotoThumb key={id} id={id} />)}</div>}
    </div>
  );
}

/** « Qui se cache là ? » : qui a mis un selfie, et qui doit encore le faire. */
function SelfieCheck({ room }: { room: RoomState }) {
  const players = sortedPlayers(room).filter(([, p]) => p.active);
  const missing = players.filter(([, p]) => !canHide(p));
  const ready = players.length - missing.length;
  return (
    <div className="col-span-2 row-span-2 flex flex-col gap-2 rounded-xl bg-white/5 px-4 py-3">
      <div className="text-lg font-bold">🤳 {ready} tête{ready > 1 ? 's' : ''} prête{ready > 1 ? 's' : ''} <span className="font-normal opacity-75">({MIN_SELFIES} minimum)</span></div>
      <div className="flex flex-wrap gap-3 pt-1">{players.filter(([, p]) => canHide(p)).map(([id, p]) => <Avatar key={id} player={p} size={44} />)}</div>
      {missing.length > 0 && (
        <div className="text-sm text-or">
          Sans selfie : {missing.map(([, p]) => p.name).join(', ')}. Ils peuvent jouer, ou en ajouter un maintenant sur leur téléphone.
        </div>
      )}
    </div>
  );
}

export function HostMenu({ room, actions }: { room: RoomState; actions: HostActions }) {
  const [mode, setMode] = useState<GameMode>(room.meta.activeMode ?? 'culture_g');
  const [keepScores, setKeepScores] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Multi-quiz : jeux choisis, dans l'ordre où ils seront joués.
  const [multi, setMulti] = useState(false);
  const [picked, setPicked] = useState<GameMode[]>([]);
  const [, refresh] = useReducer((x: number) => x + 1, 0);
  const s = room.settings;
  const set = (patch: Partial<Settings>) => actions.updateSettings(patch);
  const active: GameMode[] = multi ? picked : [mode];
  const has = (id: GameMode) => active.includes(id);
  /** Jeux dont on règle le nombre de questions. */
  const counted = active.filter((m) => m !== 'selfies' && m !== 'photos' && m !== 'generations');
  const pool = Math.max(0, ...counted.map(poolSize));
  const countOptions = [5, 10, 12, 16, 20].filter((n) => n < pool).map((n) => ({ value: n, label: String(n) }));

  const choose = (id: GameMode) => {
    setError(null);
    if (!multi) setMode(id);
    else setPicked((list) => (list.includes(id) ? list.filter((m) => m !== id) : [...list, id]));
  };
  const toggleMulti = () => {
    setError(null);
    if (!multi && !picked.length) setPicked([mode]);
    setMulti(!multi);
  };
  const launch = () => setError(multi ? actions.startMarathon(picked) : actions.startMode(mode, !keepScores));
  const launchLabel = multi ? `Lancer ${picked.length} jeu${picked.length > 1 ? 'x' : ''}` : `Lancer ${MODES.find((m) => m.id === mode)?.label}`;

  return (
    <div data-scroll="mini" className="flex h-full flex-col gap-6 p-8 [@media(max-height:820px)]:gap-3 [@media(max-height:820px)]:px-6 [@media(max-height:820px)]:py-4 mini:h-auto! mini:min-h-full mini:px-2! mini:pt-0! mini:pb-2!">
      <div className="flex items-center justify-between gap-2 mini:sticky mini:top-0 mini:z-20 mini:-mx-2 mini:bg-sapin mini:p-2">
        <h1 className="mini:hidden font-display text-6xl leading-none text-or [@media(max-height:820px)]:text-4xl">{multi ? 'Choisissez vos jeux' : 'Choisissez un jeu'}</h1>
        <button className={`${multi ? 'btn-or' : 'btn-ghost'} ml-auto px-4 py-2 mini:ml-0`} aria-pressed={multi} onClick={toggleMulti}>
          {multi ? '✅' : '🎯'} Multi-quiz
        </button>
        <button className="btn-ghost px-4 py-2" onClick={actions.backToLobby}>← Lobby / QR code</button>
        {/* Petit écran : le lancement reste toujours visible en haut, le reste défile. */}
        <button className="btn-or hidden min-w-0 flex-1 truncate px-4 py-2 text-xl mini:block" onClick={launch}>
          {launchLabel} →
        </button>
      </div>
      {error && <div className="hidden text-center font-bold text-canneberge mini:block">{error}</div>}
      {multi && (
        <div className="text-center text-lg">
          Touchez les jeux dans l’ordre où vous voulez y jouer. Chaque jeu a son classement, et le <b className="text-or">classement total</b> arrive à la fin.
        </div>
      )}
      <div className="grid grid-cols-4 gap-3 xl:grid-cols-8 portrait:grid-cols-2! [@media(max-height:820px)]:gap-2">
        {MODES.map((m) => (
          <button
            key={m.id}
            onClick={() => choose(m.id)}
            aria-pressed={has(m.id)}
            className={`card relative flex flex-col text-left transition ${has(m.id) ? 'z-10 scale-[1.04] ring-4 ring-or' : 'opacity-85 hover:opacity-100'}`}
          >
            {!multi && mode === m.id && <Bow className="absolute -top-4 left-1/2 z-10 w-16 -translate-x-1/2" />}
            {multi && has(m.id) && (
              <span className="absolute -top-3 -right-2 z-10 grid h-10 w-10 place-items-center rounded-full bg-or text-xl font-black text-sapin">{picked.indexOf(m.id) + 1}</span>
            )}
            <div className="flex min-h-[6.5rem] items-center gap-2 rounded-t-3xl border-b-4 border-or px-3 py-3 [@media(max-height:820px)]:block [@media(max-height:820px)]:min-h-0 [@media(max-height:820px)]:py-2" style={{ background: MODE_PAPER[m.id] }}>
              <div className="text-4xl [@media(max-height:820px)]:hidden">{m.emoji}</div>
              <div className="font-display text-[1.4rem] leading-tight text-balance [@media(max-height:820px)]:text-lg">
                <span className="hidden [@media(max-height:820px)]:inline">{m.emoji} </span>{m.label}
              </div>
            </div>
            <div className="px-4 pt-3 text-sm mini:px-2 mini:text-base [@media(max-height:820px)]:pt-2">{m.desc}</div>
            <div className="mt-auto px-4 pt-2 pb-3 text-xs opacity-75 mini:px-2 mini:pt-1 mini:pb-1.5">
              {m.id === 'selfies'
                ? `${hideableIds(room).length} tête${hideableIds(room).length > 1 ? 's' : ''} à deviner`
                : m.id === 'photos'
                ? 'Vos propres photos · de 1 à 5 par joueur'
                : `${poolSize(m.id)} ${m.id === 'betisier' ? 'manches' : 'questions'} · ${poolSize(m.id) - playedCount(m.id)} jamais jouées`}
            </div>
          </button>
        ))}
      </div>

      <div className="card grid min-h-0 flex-1 mini:flex-none mini:overflow-visible portrait:grid-cols-1! grid-cols-3 content-start gap-3 overflow-auto p-6 xl:grid-cols-4 [@media(max-height:820px)]:gap-2 [@media(max-height:820px)]:p-4">
        {active.some((m) => m !== 'selfies') && <Choice
          label="Chrono par question"
          value={s.timerSeconds}
          options={TIMER_OPTIONS.map((t) => ({ value: t, label: `${t}s` }))}
          onChange={(v) => set({ timerSeconds: v })}
        />}
        {has('selfies') && <SelfieCheck room={room} />}
        {has('photos') && (
          <Choice
            label="Photos par joueur"
            value={s.photoGuessCount ?? 3}
            options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))}
            onChange={(v) => set({ photoGuessCount: v })}
          />
        )}
        {has('generations') && (
          <Choice
            label="Questions par génération"
            value={s.perGenerationCount}
            options={[3, 4, 5].map((n) => ({ value: n, label: String(n) })).concat({ value: 0, label: 'Partie complète' })}
            onChange={(v) => set({ perGenerationCount: v })}
          />
        )}
        {counted.length > 0 && (
          <Choice
            label={multi ? 'Nombre de questions (par jeu)' : 'Nombre de questions'}
            value={s.questionCount}
            options={[...countOptions, { value: 0, label: multi ? 'Toutes' : `Toutes (${pool})` }]}
            onChange={(v) => set({ questionCount: v })}
          />
        )}
        {(active.some(isQuizMode) || has('selfies')) && (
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
        <Choice
          label="🎡 Roue du Père Noël"
          value={s.wheelMode ?? 'manual'}
          options={[
            { value: 'off' as WheelMode, label: 'Off' },
            { value: 'manual' as WheelMode, label: 'Manuelle (W)' },
            { value: 'auto' as WheelMode, label: `Auto / ${WHEEL_EVERY} Q` },
          ]}
          onChange={(v) => set({ wheelMode: v })}
        />
        {active.some(isQuizMode) && (
          <Toggle label="💣 Finale Tout ou Rien (mises)" value={s.allOrNothingFinale ?? true} onChange={(v) => set({ allOrNothingFinale: v })} />
        )}
        {has('famille') && (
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
            <Toggle label="Jokers actifs (3 par joueur)" value={s.jokersEnabled} onChange={(v) => set({ jokersEnabled: v })} />
            <Toggle label="Bonus rapidité (majorité)" value={s.voteSpeedBonus} onChange={(v) => set({ voteSpeedBonus: v })} />
          </>
        )}
        {(has('famille') || has('photos') || has('betisier')) && (
          <Toggle label="Mode anonyme (on ne voit pas qui a voté qui)" value={s.anonymousMode} onChange={(v) => set({ anonymousMode: v })} />
        )}
        {active.some((m) => !isQuizMode(m)) && <Toggle label="Finale ×2" value={s.finaleDoublePoints} onChange={(v) => set({ finaleDoublePoints: v })} />}
        {has('photos') && (
          <>
            <div className="col-span-full rounded-xl bg-white/5 px-3 py-2 text-sm opacity-80">
              📸 Au lancement, chacun envoie ses photos depuis son téléphone (sans limite de temps, <span className="kbd">Espace</span> pour commencer sans attendre tout le monde).
              Les photos de la partie précédente sont effacées de ce PC. +100 si tu trouves le bon propriétaire ; le propriétaire gagne +50 par joueur piégé.
            </div>
          </>
        )}
        {has('betisier') && (
          <>
            <Toggle label="🌶️ Questions piquantes (adultes)" value={!!s.betisierSpicy} onChange={(v) => set({ betisierSpicy: v })} />
            <PhotoManager enabled={s.betisierPhotos !== false} onToggle={(v) => set({ betisierPhotos: v })} />
          </>
        )}
        <Toggle label="Suspense total (classement caché)" value={s.hideLeaderboardBeforeFinal} onChange={(v) => set({ hideLeaderboardBeforeFinal: v })} />
        <Toggle label="Neige ❄" value={s.snow} onChange={(v) => set({ snow: v })} />
        {!multi && <Toggle label="Garder les scores cumulés" value={keepScores} onChange={setKeepScores} />}
      </div>

      <div className="flex items-center justify-end gap-4">
        <button
          className="btn-ghost mr-auto px-4 py-2 text-sm"
          title="À faire avant le réveillon si des parties de test ont été lancées"
          onClick={() => {
            if (!confirm('Réinitialiser l’historique des questions ? Toutes les questions redeviendront « jamais jouées ».')) return;
            resetHistory(MODES.map((m) => m.id));
            refresh();
          }}
        >
          ↺ Réinitialiser l’historique des questions
        </button>
        {error && <div className="text-canneberge mini:hidden">{error}</div>}
        <button className="mini:hidden btn-or px-12 py-5 text-3xl [@media(max-height:820px)]:py-3 [@media(max-height:820px)]:text-2xl" onClick={launch}>
          {launchLabel} →
        </button>
      </div>
    </div>
  );
}
