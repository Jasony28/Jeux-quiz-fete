import { useState, type ReactNode } from 'react';
import { ArrowRight, Check, TreePine } from 'lucide-react';
import {
  AVATARS, DUO_PRESETS, GENERATIONS, MAX_PLAYERS, NAME_MAX_LENGTH, PLAYER_COLORS,
} from '../config/gameConfig';
import { backend } from '../lib/backend';
import {
  averageScore, firstFreeAvatar, firstFreeColor, newPlayerId, roomPath, savePlayerSession, takenAvatars,
} from '../lib/room';
import type { AvatarId, GenerationId, Player, RoomState } from '../types';

/** Inscription (ou modification du profil dans le Lobby). */
export function JoinForm({ code, room, existingId, onDone, notice, readOnly = false, initialName = '' }: {
  code: string;
  room: RoomState;
  existingId?: string;
  onDone: (playerId: string) => void;
  /** Bandeau affiché sous le titre (ex. « Tu as été retiré de la partie »). */
  notice?: ReactNode;
  /** Aperçu stress-test : aucune écriture en base. */
  readOnly?: boolean;
  initialName?: string;
}) {
  const existing = existingId ? room.players?.[existingId] : undefined;
  const [name, setName] = useState(existing?.name ?? initialName);
  const [avatar, setAvatar] = useState<AvatarId>(existing?.avatar ?? firstFreeAvatar(room));
  const [color, setColor] = useState(existing?.color ?? firstFreeColor(room));
  const [generation, setGeneration] = useState<GenerationId | null>(existing?.generation ?? null);
  const [duoId, setDuoId] = useState(existing?.duoId ?? 'Solo');
  const [customDuo, setCustomDuo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const taken = takenAvatars(room, existingId);
  const takenColors = new Set(
    Object.entries(room.players ?? {}).filter(([id]) => id !== existingId).map(([, p]) => p.color),
  );
  const valid = name.trim().length > 0 && generation && !taken.has(avatar);

  const submit = async () => {
    if (!valid || sending || readOnly) return;
    setSending(true);
    setError(null);
    try {
      const players = ((await backend.get(`${roomPath(code)}/players`)) ?? {}) as Record<string, Player>;
      const others = Object.entries(players).filter(([id]) => id !== existingId);
      if (!existingId && others.length >= MAX_PLAYERS) throw new Error(`Salle complète (${MAX_PLAYERS}/${MAX_PLAYERS})`);
      if (others.some(([, p]) => p.avatar === avatar)) throw new Error('Cet avatar vient d’être pris, choisis-en un autre !');
      const profile = {
        name: name.trim().slice(0, NAME_MAX_LENGTH),
        avatar,
        color,
        generation: generation!,
        duoId: (duoId === '__custom' ? customDuo.trim() : duoId) || 'Solo',
      };
      if (existingId) {
        await backend.update(`${roomPath(code)}/players/${existingId}`, profile);
        onDone(existingId);
        return;
      }
      const inGame = !['LOBBY', 'MODE_MENU'].includes(room.meta.phase);
      const player: Player = {
        ...profile,
        score: inGame && room.settings.lateJoinScoreMode === 'average' ? averageScore(room) : 0,
        active: true,
        isBot: false,
        joinedAtQuestion: room.meta.questionIndex,
        joinedAt: Date.now(),
        jokers: { double: true, shield: true, poker: true },
      };
      const id = newPlayerId();
      await backend.set(`${roomPath(code)}/players/${id}`, player);
      savePlayerSession(code, id);
      navigator.vibrate?.(30);
      onDone(id);
    } catch (e) {
      setError((e as Error).message);
      setSending(false);
    }
  };

  return (
    <div className="mx-auto flex h-[100dvh] w-full max-w-md flex-col overflow-hidden px-4 pt-[max(12px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))]">
      <header className="flex shrink-0 items-center justify-center gap-2 py-2">
        <TreePine className="size-6 text-or" />
        <h1 className="font-display text-2xl font-extrabold">{existingId ? 'Modifier mon profil' : 'Rejoindre la partie'}</h1>
      </header>
      {notice}
      <div className="scroll-fade -mx-4 min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4">
        <div className="flex flex-col gap-5 py-3">
          <section>
            <label htmlFor="name" className="mb-1.5 block text-sm font-bold tracking-wide text-or uppercase">1 · Prénom / pseudo</label>
            <input
              id="name"
              className="w-full rounded-2xl bg-creme px-4 py-3.5 text-[20px] font-bold text-encre outline-none ring-or placeholder:text-encre/40 focus:ring-4"
              maxLength={NAME_MAX_LENGTH}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex. Mamie Jo"
              autoComplete="off"
              enterKeyHint="done"
            />
            <div className="mt-1 text-right text-xs text-creme/50 tabular">{name.length}/{NAME_MAX_LENGTH}</div>
          </section>

          <section>
            <div className="mb-2 text-sm font-bold tracking-wide text-or uppercase">2 · Avatar de Noël</div>
            <div className="grid grid-cols-4 gap-2">
              {AVATARS.map((a) => {
                const isTaken = taken.has(a.id);
                const on = avatar === a.id;
                return (
                  <button
                    key={a.id}
                    disabled={isTaken}
                    onClick={() => setAvatar(a.id)}
                    aria-pressed={on}
                    className={`relative flex min-h-[64px] flex-col items-center justify-center rounded-2xl text-[34px] transition duration-200 active:scale-[0.97] ${on ? 'bg-or/20 ring-2 ring-or' : 'bg-surface ring-1 ring-surface-line'} disabled:opacity-30`}
                    aria-label={a.label}
                  >
                    {a.emoji}
                    {isTaken && <span className="absolute bottom-0.5 text-[10px] font-bold text-creme/80">déjà pris</span>}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 grid grid-cols-6 gap-2">
              {PLAYER_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  disabled={takenColors.has(c)}
                  aria-pressed={color === c}
                  className={`grid h-11 place-items-center rounded-full transition active:scale-[0.95] disabled:opacity-20 ${color === c ? 'ring-[3px] ring-creme ring-offset-2 ring-offset-sapin' : ''}`}
                  style={{ background: c }}
                  aria-label={`Couleur ${c}`}
                >
                  {color === c && <Check className="size-5 text-encre" strokeWidth={3} />}
                </button>
              ))}
            </div>
          </section>

          <section>
            <div className="mb-2 text-sm font-bold tracking-wide text-or uppercase">3 · Ta génération</div>
            <div className="grid grid-cols-2 gap-2">
              {GENERATIONS.map((g) => (
                <button
                  key={g.id}
                  onClick={() => setGeneration(g.id)}
                  aria-pressed={generation === g.id}
                  className={`min-h-[56px] rounded-2xl px-3 py-2 text-left transition active:scale-[0.97] ${generation === g.id ? 'bg-or text-encre' : 'bg-surface ring-1 ring-surface-line'}`}
                >
                  <div className="font-bold">{g.label}</div>
                  <div className="text-xs opacity-70">{g.hint}</div>
                </button>
              ))}
            </div>
          </section>

          <section>
            <div className="mb-2 text-sm font-bold tracking-wide text-or uppercase">4 · Duo / Couple <span className="font-normal normal-case text-creme/50">(optionnel)</span></div>
            <div className="flex flex-wrap gap-2">
              {[...DUO_PRESETS, '__custom'].map((d) => (
                <button
                  key={d}
                  onClick={() => setDuoId(d)}
                  aria-pressed={duoId === d}
                  className={`min-h-[44px] rounded-xl px-3.5 font-semibold transition active:scale-[0.97] ${duoId === d ? 'bg-or text-encre' : 'bg-surface ring-1 ring-surface-line'}`}
                >
                  {d === '__custom' ? 'Autre…' : d}
                </button>
              ))}
            </div>
            {duoId === '__custom' && (
              <input
                className="mt-2 w-full rounded-xl bg-creme px-3 py-2.5 text-[16px] text-encre outline-none ring-or focus:ring-4"
                maxLength={20}
                value={customDuo}
                onChange={(e) => setCustomDuo(e.target.value)}
                placeholder="Nom du duo"
              />
            )}
          </section>

          {error && <div className="rounded-xl bg-canneberge/25 p-3 text-center font-bold ring-1 ring-canneberge/50">{error}</div>}
        </div>
      </div>

      <div className="shrink-0 pt-3">
        <button className="btn-or min-h-[56px] w-full text-xl" disabled={!valid || sending} onClick={submit}>
          {existingId ? 'Enregistrer' : <>C’est parti ! <ArrowRight className="size-5" /></>}
        </button>
      </div>
    </div>
  );
}
