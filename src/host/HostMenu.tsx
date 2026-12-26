import { useReducer, useState } from 'react';
import {
  BLUFF_FOOLED_POINTS, BLUFF_TRUTH_POINTS, ESTIMATE_EXACT_BONUS, ESTIMATE_POINTS, INTENSITIES, MODES, SPEED_BONUS_MODES, TIMER_OPTIONS, WHEEL_EVERY,
} from '../config/gameConfig';
import { DATA, isPartyMode, isQuizMode } from '../data';
import { MAX_PHOTOS, addPhotos, clearPhotos, removePhoto, useImageUrl, usePhotoIds } from '../lib/photoStore';
import { sortedPlayers } from '../lib/room';
import { tx } from '../lib/theme';
import type { GameMode, RoomState, Settings, SpeedBonusMode, WheelMode } from '../types';
import { Avatar } from '../components/ui';
import { MIN_SELFIES, canHide, hideableIds } from '../utils/selfies';
import { SHOW_MINUTES, SHOW_ORDER, type ShowContext, buildShow, defaultGames, showBlocker } from '../utils/show';
import { countUsed, resetHistory } from '../utils/questionHistory';
import { ThemePicker } from './ThemePicker';
import { photosPerPlayer, type HostActions } from './useHostEngine';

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
  famille: '#1b7a56', generations: '#74479f', culture_g: '#23698f', musique: '#a8386e', rap: '#8a6414', dessins: '#1f6f78', estimation: '#3f7a2c', betisier: '#a8551c', photos: '#b8283a', selfies: '#4a55a8', bluff: '#8a3b2a',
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

const gameOf = (id: GameMode) => MODES.find((m) => m.id === id)!;

/** « 250 questions, 180 jamais jouées ». */
function stockLabel(mode: GameMode, room: RoomState): string {
  if (mode === 'photos') return 'Vos propres photos';
  if (mode === 'selfies') {
    const n = hideableIds(room).length;
    return `${n} tête${n > 1 ? 's' : ''} à deviner`;
  }
  return `${poolSize(mode)} ${mode === 'betisier' ? 'manches' : 'questions'}, ${poolSize(mode) - playedCount(mode)} jamais jouées`;
}

type SetSettings = (patch: Partial<Settings>) => void;

function Intensities({ s, set }: { s: Settings; set: SetSettings }) {
  return (
    <div className="rounded-xl bg-white/5 px-3 py-2">
      <div className="mb-1.5 text-sm opacity-80">{tx('Noël en famille')} : intensités (cumulables)</div>
      <div className="flex flex-wrap gap-1.5">
        {INTENSITIES.map((i) => {
          const on = s.intensities.includes(i.id);
          return (
            <button
              key={i.id}
              aria-pressed={on}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${on ? 'bg-or text-sapin' : 'bg-white/10'}`}
              onClick={() => set({ intensities: on ? s.intensities.filter((x) => x !== i.id) : [...s.intensities, i.id] })}
            >
              {i.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Réglages rarement touchés, repliés par défaut. */
function Advanced({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <button className="btn-ghost self-start px-4 py-2 text-base" aria-expanded={open} onClick={() => setOpen(!open)}>⚙️ {open ? 'Moins de réglages' : 'Plus de réglages'}</button>
      {open && <div className="grid grid-cols-2 gap-2 portrait:grid-cols-1!">{children}</div>}
    </div>
  );
}

/** Réglages communs à un jeu seul et à la « Grande Soirée ». */
function CommonSettings({ s, set }: { s: Settings; set: SetSettings }) {
  return (
    <>
      <Choice
        label="Après la réponse"
        value={s.autoAdvanceSeconds ?? 0}
        options={[10, 15, 20].map((n) => ({ value: n, label: `Auto ${n}s` })).concat({ value: 0, label: 'Manuel (Espace)' })}
        onChange={(v) => set({ autoAdvanceSeconds: v })}
      />
      <Choice
        label={`🎡 ${tx('Roue du Père Noël')}`}
        value={s.wheelMode ?? 'manual'}
        options={[
          { value: 'off' as WheelMode, label: 'Off' },
          { value: 'manual' as WheelMode, label: 'Manuelle (W)' },
          { value: 'auto' as WheelMode, label: `Auto / ${WHEEL_EVERY} Q` },
        ]}
        onChange={(v) => set({ wheelMode: v })}
      />
      <Choice
        label="Arrivée tardive"
        value={s.lateJoinScoreMode}
        options={[{ value: 'zero', label: 'Démarre à 0 pt' }, { value: 'average', label: 'Moyenne actuelle' }]}
        onChange={(v) => set({ lateJoinScoreMode: v })}
      />
      <Toggle label="Suspense total (classement caché)" value={s.hideLeaderboardBeforeFinal} onChange={(v) => set({ hideLeaderboardBeforeFinal: v })} />
      <Toggle label="Neige ou paillettes" value={s.snow} onChange={(v) => set({ snow: v })} />
    </>
  );
}

function SpeedBonus({ s, set }: { s: Settings; set: SetSettings }) {
  return (
    <Choice
      label="Bonus rapidité"
      value={s.speedBonusMode ?? 'doux'}
      options={SPEED_BONUS_MODES.map((o) => ({ value: o.value as SpeedBonusMode, label: o.label }))}
      onChange={(v) => set({ speedBonusMode: v })}
    />
  );
}

const Timer = ({ s, set }: { s: Settings; set: SetSettings }) => (
  <Choice label="Chrono par question" value={s.timerSeconds} options={TIMER_OPTIONS.map((t) => ({ value: t, label: `${t}s` }))} onChange={(v) => set({ timerSeconds: v })} />
);

/** Panneau d'un jeu seul : l'essentiel, puis le reste replié. */
function GameSettings({ mode, room, set }: { mode: GameMode; room: RoomState; set: SetSettings }) {
  const s = room.settings;
  const counts = [5, 10, 12, 16, 20].filter((n) => n < poolSize(mode)).map((n) => ({ value: n, label: String(n) }));
  return (
    <>
      {mode === 'selfies' ? <SelfieCheck room={room} /> : (
        <div className="grid grid-cols-2 gap-2 portrait:grid-cols-1!">
          {mode === 'photos' ? (
            <Choice label="Photos par joueur" value={s.photoGuessCount ?? 3} options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))} onChange={(v) => set({ photoGuessCount: v })} />
          ) : mode === 'bluff' ? (
            <Choice label="Questions par joueur" value={s.bluffPerPlayer ?? 1} options={[1, 2, 3].map((n) => ({ value: n, label: String(n) }))} onChange={(v) => set({ bluffPerPlayer: v })} />
          ) : mode === 'generations' ? (
            <Choice label="Questions par génération" value={s.perGenerationCount} options={[3, 4, 5].map((n) => ({ value: n, label: String(n) })).concat({ value: 0, label: 'Toutes' })} onChange={(v) => set({ perGenerationCount: v })} />
          ) : (
            <Choice label="Nombre de questions" value={s.questionCount} options={[...counts, { value: 0, label: 'Toutes' }]} onChange={(v) => set({ questionCount: v })} />
          )}
          <Timer s={s} set={set} />
        </div>
      )}
      {mode === 'famille' && <Intensities s={s} set={set} />}
      {mode === 'betisier' && (
        <>
          <Toggle label="🌶️ Questions piquantes (adultes)" value={!!s.betisierSpicy} onChange={(v) => set({ betisierSpicy: v })} />
          <PhotoManager enabled={s.betisierPhotos !== false} onToggle={(v) => set({ betisierPhotos: v })} />
        </>
      )}
      {mode === 'photos' && (
        <Hint>Au lancement, chacun envoie ses photos depuis son téléphone. +100 si tu trouves le bon propriétaire, qui gagne +50 par joueur piégé. Les photos de la partie précédente sont effacées de ce PC.</Hint>
      )}
      {mode === 'bluff' && (
        <Hint>Chacun reçoit une question avec sa vraie réponse et invente 2 mensonges. +{BLUFF_TRUTH_POINTS} si tu trouves la vérité, +{BLUFF_FOOLED_POINTS} pour l’auteur par joueur piégé.</Hint>
      )}
      {mode === 'estimation' && (
        <Hint>Les plus proches marquent {ESTIMATE_POINTS.join(', ')} points (une place payée pour 2 joueurs). Réponse exacte : +{ESTIMATE_EXACT_BONUS}.</Hint>
      )}
      <Advanced>
        {(isQuizMode(mode) || mode === 'selfies') && <SpeedBonus s={s} set={set} />}
        <CommonSettings s={s} set={set} />
        {isQuizMode(mode) && <Toggle label="💣 Finale Tout ou Rien (mises)" value={s.allOrNothingFinale ?? true} onChange={(v) => set({ allOrNothingFinale: v })} />}
        {isPartyMode(mode) && mode !== 'bluff' && <Toggle label="Finale ×2" value={s.finaleDoublePoints} onChange={(v) => set({ finaleDoublePoints: v })} />}
        {(mode === 'famille' || mode === 'photos' || mode === 'betisier') && (
          <Toggle label="Mode anonyme (qui a voté quoi reste secret)" value={s.anonymousMode} onChange={(v) => set({ anonymousMode: v })} />
        )}
        {mode === 'famille' && (
          <>
            <Toggle label="Auto-vote autorisé" value={s.allowSelfVote} onChange={(v) => set({ allowSelfVote: v })} />
            <Toggle label="Jokers actifs (3 par joueur)" value={s.jokersEnabled} onChange={(v) => set({ jokersEnabled: v })} />
            <Toggle label="Bonus rapidité (majorité)" value={s.voteSpeedBonus} onChange={(v) => set({ voteSpeedBonus: v })} />
          </>
        )}
      </Advanced>
    </>
  );
}

const Hint = ({ children }: { children: React.ReactNode }) => <div className="rounded-xl bg-white/5 px-3 py-2 text-sm opacity-85">{children}</div>;

export function HostMenu({ room, actions }: { room: RoomState; actions: HostActions }) {
  const [picked, setPicked] = useState<GameMode | 'show'>(room.meta.activeMode ?? 'show');
  const [keepScores, setKeepScores] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [minutes, setMinutes] = useState<number>(60);
  // null = jeux conseillés pour la durée ; sinon, le choix de l'hôte.
  const [custom, setCustom] = useState<GameMode[] | null>(null);
  const [, refresh] = useReducer((x: number) => x + 1, 0);
  const s = room.settings;
  const set: SetSettings = (patch) => void actions.updateSettings(patch);

  const ctx: ShowContext = {
    players: sortedPlayers(room).filter(([, p]) => p.active).length,
    selfies: hideableIds(room).length,
    photosPerPlayer: photosPerPlayer(room),
    autoAdvanceSeconds: s.autoAdvanceSeconds,
  };
  const games = custom ?? defaultGames(minutes, ctx);
  const show = buildShow(minutes, games, ctx);
  const isShow = picked === 'show';
  const game = isShow ? null : gameOf(picked);

  const launch = () => setError(isShow ? actions.startShow(show.steps, true) : actions.startMode(picked, !keepScores));
  const choose = (m: GameMode | 'show') => {
    setPicked(m);
    setError(null);
  };
  const launchLabel = isShow ? 'Lancer la Grande Soirée' : 'Lancer ce jeu';

  return (
    <div data-scroll="mini" className="flex h-full flex-col gap-5 px-8 pt-8 pb-5 mini:h-auto! mini:min-h-full mini:gap-2 mini:p-2 mini:pt-0">
      <div className="flex items-center gap-3 mini:sticky mini:top-0 mini:z-20 mini:-mx-2 mini:flex-wrap mini:gap-1.5 mini:bg-sapin mini:p-2">
        <h1 className="mr-auto font-display text-5xl leading-none text-or mini:hidden">À quoi on joue ?</h1>
        <ThemePicker room={room} actions={actions} />
        <button className="btn-ghost px-4 py-2 mini:px-2" onClick={actions.backToLobby}>← Lobby<span className="mini:hidden"> / QR code</span></button>
        {/* Petit écran : le lancement reste toujours visible en haut, le reste défile. */}
        <button className="btn-or hidden min-w-0 flex-1 truncate px-4 py-2 text-xl mini:block" onClick={launch}>Lancer →</button>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[1.05fr_1fr] gap-6 mini:gap-2 portrait:grid-cols-1!">
        <div className="flex min-w-0 flex-col gap-4 mini:gap-2">
          <button
            aria-pressed={isShow}
            onClick={() => choose('show')}
            className={`cadeau flex items-center gap-5 px-6 py-6 text-left mini:gap-3 mini:px-3 mini:py-2 ${isShow ? 'ring-4 ring-or' : ''}`}
            style={{ ['--papier' as string]: 'var(--ruban-2)' }}
          >
            <span className="text-6xl mini:text-4xl">🎪</span>
            <span className="min-w-0">
              <span className="block font-display text-4xl leading-tight font-normal mini:text-2xl">Grande Soirée</span>
              <span className="block text-lg font-semibold mini:text-base">Les jeux s’enchaînent tout seuls, jusqu’à la finale et au champion.</span>
            </span>
          </button>
          <div className="text-lg font-bold opacity-85 mini:hidden">…ou un seul jeu</div>
          <div className="grid flex-1 grid-cols-4 grid-rows-3 gap-3 mini:flex-none mini:grid-rows-none mini:gap-2 portrait:grid-cols-2!">
            {MODES.map((m) => (
              <button
                key={m.id}
                aria-pressed={picked === m.id}
                onClick={() => choose(m.id)}
                className={`cadeau flex min-w-0 flex-col items-center justify-center gap-2 px-2 py-3 text-center mini:gap-0.5 mini:py-1.5 ${picked === m.id ? 'ring-4 ring-or' : ''}`}
                style={{ ['--papier' as string]: MODE_PAPER[m.id] }}
              >
                <span className="text-5xl leading-none mini:text-3xl">{tx(m.emoji)}</span>
                <span className="text-lg leading-tight text-balance mini:text-base">{tx(m.label)}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="card flex min-h-0 min-w-0 flex-col gap-4 p-6 mini:gap-2 mini:p-3">
          <div>
            <h2 className="font-display text-4xl leading-tight text-or mini:text-2xl">{game ? `${tx(game.emoji)} ${tx(game.label)}` : '🎪 Grande Soirée'}</h2>
            <div className="text-lg">{game ? game.desc : 'Les scores partent de zéro et s’additionnent d’un jeu à l’autre.'}</div>
            {game && <div className="mt-1 text-sm opacity-75">{stockLabel(game.id, room)}</div>}
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto pr-1 mini:overflow-visible">
            {isShow ? (
              <>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-white/5 px-3 py-2">
                  <div className="flex gap-1.5" role="group" aria-label="Durée">
                    {SHOW_MINUTES.map((n) => (
                      <button
                        key={n}
                        aria-pressed={n === minutes}
                        className={`rounded-lg px-4 py-1.5 text-lg font-bold ${n === minutes ? 'bg-or text-sapin' : 'bg-white/10 hover:bg-white/20'}`}
                        onClick={() => { setMinutes(n); setCustom(null); }}
                      >
                        {n < 60 ? `${n} min` : `${n / 60} h`}
                      </button>
                    ))}
                  </div>
                  <div className="ml-auto text-base">
                    ⏱ environ <b className="text-or">{show.minutes} min</b>, {show.steps.length} jeu{show.steps.length > 1 ? 'x' : ''}
                    {show.minutes > minutes * 1.2 && <b> · trop long, retirez un jeu</b>}
                  </div>
                </div>
                <div className="rounded-xl bg-white/5 px-3 py-2">
                  <div className="mb-2 text-sm opacity-80 mini:text-lg">Programme (touchez un jeu pour l’ajouter ou le retirer)</div>
                  <div className="grid grid-cols-2 gap-1.5 portrait:grid-cols-1!">
                    {SHOW_ORDER.map((id) => {
                      const why = showBlocker(id, ctx);
                      const step = show.steps.find((x) => x.mode === id && !x.finale);
                      return (
                        <button
                          key={id}
                          aria-pressed={!!step}
                          disabled={!!why}
                          onClick={() => setCustom(step ? games.filter((g) => g !== id) : [...games, id])}
                          className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-left text-base font-semibold disabled:opacity-45 ${step ? 'bg-or text-sapin' : 'bg-white/10'}`}
                        >
                          <span>{tx(gameOf(id).emoji)}</span>
                          <span className="min-w-0 flex-1 truncate">{tx(gameOf(id).label)}</span>
                          <span className="shrink-0 text-sm tabular-nums">{why ?? (step ? `${step.count} Q` : '+')}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2 rounded-lg bg-white/10 px-3 py-1.5 font-semibold">🏆 Grande finale : 3 questions, puis les mises « Tout ou Rien »</div>
                </div>
                <Advanced>
                  <Timer s={s} set={set} />
                  <SpeedBonus s={s} set={set} />
                  <CommonSettings s={s} set={set} />
                  <Toggle label="🌶️ Bêtisier : questions piquantes (adultes)" value={!!s.betisierSpicy} onChange={(v) => set({ betisierSpicy: v })} />
                  <Toggle label="Mode anonyme (qui a voté quoi reste secret)" value={s.anonymousMode} onChange={(v) => set({ anonymousMode: v })} />
                  <Toggle label="Jokers actifs (3 par joueur)" value={s.jokersEnabled} onChange={(v) => set({ jokersEnabled: v })} />
                  <Intensities s={s} set={set} />
                </Advanced>
              </>
            ) : <GameSettings key={picked} mode={picked} room={room} set={set} />}
          </div>
          {!isShow && <Toggle label="Garder les scores cumulés" value={keepScores} onChange={setKeepScores} />}
          {error && <div className="text-center font-bold text-canneberge">{error}</div>}
          <button className="btn-or px-8 py-4 text-3xl mini:hidden" onClick={launch}>{launchLabel} →</button>
        </div>
      </div>

      <button
        className="self-start text-sm underline opacity-70 hover:opacity-100"
        title="À faire si des parties de test ont été lancées"
        onClick={() => {
          if (!confirm('Réinitialiser l’historique des questions ? Toutes les questions redeviendront « jamais jouées ».')) return;
          resetHistory(MODES.map((m) => m.id));
          refresh();
        }}
      >
        ↺ Réinitialiser l’historique des questions
      </button>
    </div>
  );
}
