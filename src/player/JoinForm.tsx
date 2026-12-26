import { useState } from 'react';
import {
  AVATARS, MAX_PLAYERS, NAME_MAX_LENGTH,
} from '../config/gameConfig';
import { backend } from '../lib/backend';
import {
  averageScore, firstFreeAvatar, firstFreeColor, newPlayerId, roomPath, savePlayerSession, takenAvatars,
} from '../lib/room';
import { Garland } from '../components/Decor';
import { saveProfile, useAccount } from '../lib/account';
import type { Profile } from '../utils/profile';
import type { Player, RoomState } from '../types';
import { AccountStrip } from './AccountPanel';
import { type ProfileDraft, ProfileFields } from './ProfileFields';

/** Profil enregistré, adapté à la salle : avatar ou couleur déjà pris → le premier libre. */
function draftFrom(p: Partial<Profile>, room: RoomState): ProfileDraft {
  const colors = new Set(Object.values(room.players ?? {}).map((x) => x.color));
  return {
    name: p.name ?? '',
    avatar: p.avatar && !takenAvatars(room).has(p.avatar) ? p.avatar : firstFreeAvatar(room),
    photo: p.photo ?? null,
    color: p.color && !colors.has(p.color) ? p.color : firstFreeColor(room),
    generation: p.generation ?? null,
  };
}

/** Inscription (ou modification du profil dans le Lobby). */
export function JoinForm({ code, room, existingId, onDone }: {
  code: string;
  room: RoomState;
  existingId?: string;
  onDone: (playerId: string) => void;
}) {
  const existing = existingId ? room.players?.[existingId] : undefined;
  const account = useAccount();
  const [draft, setDraft] = useState<ProfileDraft>(() => (existing ? { ...existing, photo: existing.photo ?? null } : draftFrom(account.profile, room)));
  // Connexion ou déconnexion pendant l'inscription : on reprend le profil correspondant.
  const [uid, setUid] = useState(account.uid);
  if (uid !== account.uid) {
    setUid(account.uid);
    if (!existing) setDraft(draftFrom(account.profile, room));
  }
  const { name, avatar, photo, color, generation } = draft;
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const taken = takenAvatars(room, existingId);
  const takenColors = new Set(
    Object.entries(room.players ?? {}).filter(([id]) => id !== existingId).map(([, p]) => p.color),
  );
  const valid = name.trim().length > 0 && generation && (!!photo || !taken.has(avatar));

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
      };
      if (existingId) {
        await backend.update(`${roomPath(code)}/players/${existingId}`, profile);
        void saveProfile({ ...profile, avatar, color });
        onDone(existingId);
        return;
      }
      const inGame = !['LOBBY', 'MODE_MENU'].includes(room.meta.phase);
      const player: Player = {
        ...profile,
        duoId: 'Solo',
        score: inGame && room.settings.lateJoinScoreMode === 'average' ? averageScore(room) : 0,
        active: true,
        isBot: false,
        joinedAtQuestion: room.meta.questionIndex,
        joinedAt: Date.now(),
        character: account.wallet.character,
        jokers: { double: true, shield: true, poker: true },
      };
      const id = newPlayerId();
      await backend.set(`${roomPath(code)}/players/${id}`, player);
      savePlayerSession(code, id);
      void saveProfile({ ...profile, avatar, color });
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

      {!existingId && <AccountStrip />}
      <ProfileFields value={draft} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} taken={taken} takenColors={takenColors} />

      {error && <div className="rounded-xl bg-canneberge/30 p-3 text-center font-bold">{error}</div>}

      <div className="fixed inset-x-0 bottom-0 z-20 bg-sapin/95 p-4 backdrop-blur">
        <button className="btn-or mx-auto block min-h-[56px] w-full max-w-md text-xl" disabled={!valid || sending} onClick={submit}>
          {existingId ? 'Enregistrer' : 'C’est parti ! 🎉'}
        </button>
      </div>
    </div>
    </>
  );
}
