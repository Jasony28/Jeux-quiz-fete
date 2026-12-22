import { useState } from 'react';
import {
  AVATARS, DUO_PRESETS, GENERATIONS, MAX_PLAYERS, NAME_MAX_LENGTH, PLAYER_COLORS,
} from '../config/gameConfig';
import { backend } from '../lib/backend';
import {
  averageScore, firstFreeAvatar, firstFreeColor, newPlayerId, roomPath, savePlayerSession, takenAvatars,
} from '../lib/room';
import { Garland } from '../components/Decor';
import { Avatar } from '../components/ui';
import { selfieDataUrl } from '../lib/photoStore';
import type { AvatarId, GenerationId, Player, RoomState } from '../types';

/** Bouton photo : `capture` ouvre directement l'appareil photo avant du téléphone. */
function PhotoButton({ label, capture = false, onFile }: { label: string; capture?: boolean; onFile: (file?: File) => void }) {
  return (
    <label className={`${capture ? 'btn-or' : 'btn-ghost'} flex min-h-[52px] cursor-pointer items-center justify-center px-2 text-lg focus-within:outline-3 focus-within:outline-or`}>
      {label}
      <input
        type="file"
        accept="image/*"
        capture={capture ? 'user' : undefined}
        className="sr-only"
        onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }}
      />
    </label>
  );
}

/** Inscription (ou modification du profil dans le Lobby). */
export function JoinForm({ code, room, existingId, onDone }: {
  code: string;
  room: RoomState;
  existingId?: string;
  onDone: (playerId: string) => void;
}) {
  const existing = existingId ? room.players?.[existingId] : undefined;
  const [name, setName] = useState(existing?.name ?? '');
  const [avatar, setAvatar] = useState<AvatarId>(existing?.avatar ?? firstFreeAvatar(room));
  const [photo, setPhoto] = useState<string | null>(existing?.photo ?? null);
  const [photoError, setPhotoError] = useState(false);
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
  const valid = name.trim().length > 0 && generation && (!!photo || !taken.has(avatar));

  const pickPhoto = async (file?: File) => {
    if (!file) return;
    try {
      setPhoto(await selfieDataUrl(file));
      setPhotoError(false);
    } catch {
      setPhotoError(true);
    }
  };

  const submit = async () => {
    if (!valid || sending) return;
    setSending(true);
    setError(null);
    try {
      const players = ((await backend.get(`${roomPath(code)}/players`)) ?? {}) as Record<string, Player>;
      const others = Object.entries(players).filter(([id]) => id !== existingId);
      if (!existingId && others.length >= MAX_PLAYERS) throw new Error(`Salle complète (${MAX_PLAYERS}/${MAX_PLAYERS})`);
      // Avec un selfie, l'avatar n'est qu'une réserve : s'il est pris, on en attribue un autre.
      const used = new Set(others.map(([, p]) => p.avatar));
      const finalAvatar = photo && used.has(avatar) ? AVATARS.find((a) => !used.has(a.id))?.id ?? avatar : avatar;
      if (used.has(finalAvatar)) throw new Error('Cet avatar vient d’être pris, choisis-en un autre !');
      const profile = {
        name: name.trim().slice(0, NAME_MAX_LENGTH),
        avatar: finalAvatar,
        photo,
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
    <>
    <Garland />
    <div className="mx-auto flex max-w-md flex-col gap-4 p-4 pb-32">
      <h1 className="text-center font-display text-4xl text-or">
        {existingId ? 'Modifier mon profil' : 'Rejoindre la partie'}
      </h1>

      <section className="card p-4">
        <label className="mb-1 block font-semibold">1. Prénom / pseudo</label>
        <input
          className="w-full rounded-2xl bg-creme px-4 py-3.5 text-xl font-bold text-sapin outline-none ring-or focus:ring-4"
          maxLength={NAME_MAX_LENGTH}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex. Mamie Jo"
          autoComplete="off"
        />
        <div className="mt-1 text-right text-xs opacity-60">{name.length}/{NAME_MAX_LENGTH}</div>
      </section>

      <section className="card p-4">
        <div className="mb-2 font-semibold">2. Ta tête ou un avatar de Noël</div>
        {photo && (
          <div className="flex flex-col items-center gap-2 pt-4 pb-3">
            <Avatar player={{ avatar, color, photo }} size={128} />
            <button className="btn-ghost min-h-[44px] px-4" onClick={() => setPhoto(null)}>Retirer la photo</button>
          </div>
        )}
        <div className="mb-3 grid grid-cols-2 gap-2">
          <PhotoButton label={photo ? '🤳 Reprendre' : '🤳 Selfie'} capture onFile={pickPhoto} />
          <PhotoButton label="🖼️ Ma galerie" onFile={pickPhoto} />
        </div>
        {photoError && <div className="mb-3 text-center text-sm font-bold text-canneberge">Cette photo n’a pas pu être lue. Essaie avec une autre.</div>}
        <div className={`grid grid-cols-4 gap-2 ${photo ? 'hidden' : ''}`}>
          {AVATARS.map((a) => {
            const isTaken = taken.has(a.id);
            return (
              <button
                key={a.id}
                disabled={isTaken}
                onClick={() => setAvatar(a.id)}
                className={`relative flex min-h-[64px] flex-col items-center justify-center rounded-2xl text-4xl transition ${avatar === a.id ? 'bg-or/30 ring-4 ring-or' : 'bg-white/10'} disabled:opacity-30`}
                aria-label={a.label}
              >
                {a.emoji}
                {isTaken && <span className="absolute bottom-0.5 text-[10px] font-bold">déjà pris</span>}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {PLAYER_COLORS.map((c) => (
            <button
              key={c}
              onClick={() => setColor(c)}
              disabled={takenColors.has(c)}
              className={`boule h-10 w-10 rounded-full disabled:opacity-20 ${color === c ? 'outline-4 outline-offset-2 outline-creme' : ''}`}
              style={{ ['--c' as string]: c }}
              aria-label={`Couleur ${c}`}
            />
          ))}
        </div>
      </section>

      <section className="card p-4">
        <div className="mb-2 font-semibold">3. Ta génération</div>
        <div className="grid grid-cols-2 gap-2">
          {GENERATIONS.map((g) => (
            <button
              key={g.id}
              onClick={() => setGeneration(g.id)}
              className={`min-h-[52px] rounded-2xl px-3 py-2 text-left ${generation === g.id ? 'bg-or text-sapin' : 'bg-white/10'}`}
            >
              <div className="font-bold">{g.label}</div>
              <div className="text-xs opacity-70">{g.hint}</div>
            </button>
          ))}
        </div>
      </section>

      <section className="card p-4">
        <div className="mb-2 font-semibold">4. Duo / Couple <span className="opacity-60">(optionnel)</span></div>
        <div className="flex flex-wrap gap-2">
          {[...DUO_PRESETS, '__custom'].map((d) => (
            <button
              key={d}
              onClick={() => setDuoId(d)}
              className={`min-h-[44px] rounded-xl px-3 ${duoId === d ? 'bg-or text-sapin' : 'bg-white/10'}`}
            >
              {d === '__custom' ? 'Autre…' : d}
            </button>
          ))}
        </div>
        {duoId === '__custom' && (
          <input
            className="mt-2 w-full rounded-xl bg-creme px-3 py-2 text-sapin"
            maxLength={20}
            value={customDuo}
            onChange={(e) => setCustomDuo(e.target.value)}
            placeholder="Nom du duo"
          />
        )}
      </section>

      {error && <div className="rounded-xl bg-canneberge/30 p-3 text-center font-bold">{error}</div>}

      <div className="fixed inset-x-0 bottom-0 z-20 bg-sapin/95 p-4 backdrop-blur">
        <button className="btn-or mx-auto block min-h-[56px] w-full max-w-md text-xl" disabled={!valid || sending} onClick={submit}>
          {existingId ? 'Enregistrer' : 'C’est parti ! 🎄'}
        </button>
      </div>
    </div>
    </>
  );
}
