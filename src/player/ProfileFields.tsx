import { useState } from 'react';
import { themedAvatar } from '../config/themes';
import { currentTheme } from '../lib/theme';
import { AVATARS, GENERATIONS, NAME_MAX_LENGTH, PLAYER_COLORS } from '../config/gameConfig';
import { Avatar } from '../components/ui';
import { loadSelfieSource } from '../lib/photoStore';
import type { AvatarId, GenerationId } from '../types';
import { SelfieCropper } from './SelfieCropper';

export interface ProfileDraft {
  name: string;
  avatar: AvatarId;
  photo: string | null;
  color: string;
  generation: GenerationId | null;
}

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

const NONE: ReadonlySet<string> = new Set();

/** Prénom, tête, couleur et génération : communs à l'inscription et à « Mon compte ». */
export function ProfileFields({ value, onChange, taken = NONE, takenColors = NONE }: {
  value: ProfileDraft;
  onChange: (patch: Partial<ProfileDraft>) => void;
  taken?: ReadonlySet<string>;
  takenColors?: ReadonlySet<string>;
}) {
  const { name, avatar, photo, color, generation } = value;
  const [photoError, setPhotoError] = useState(false);
  /** Photo d'origine, gardée pour pouvoir la recadrer à nouveau. */
  const [source, setSource] = useState<HTMLCanvasElement | null>(null);
  const [cropping, setCropping] = useState(false);

  const pickPhoto = async (file?: File) => {
    if (!file) return;
    try {
      setSource(await loadSelfieSource(file));
      setCropping(true);
      setPhotoError(false);
    } catch {
      setPhotoError(true);
    }
  };

  return (
    <>
      {cropping && source && (
        <SelfieCropper
          source={source}
          onCancel={() => { setCropping(false); setSource(null); }}
          onDone={(p) => { onChange({ photo: p }); setCropping(false); }}
        />
      )}

      <section className="card p-4">
        <label className="mb-1 block font-semibold">1. Prénom / pseudo</label>
        <input
          className="w-full rounded-2xl bg-creme px-4 py-3.5 text-xl font-bold text-sapin outline-none ring-or focus:ring-4"
          maxLength={NAME_MAX_LENGTH}
          value={name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="Ex. Mamie Jo"
          autoComplete="off"
        />
        <div className="mt-1 text-right text-xs opacity-60">{name.length}/{NAME_MAX_LENGTH}</div>
      </section>

      <section className="card p-4">
        <div className="mb-2 font-semibold">2. Ta tête ou un avatar</div>
        {photo && (
          <div className="flex flex-col items-center gap-2 pt-4 pb-3">
            <Avatar player={{ avatar, color, photo }} size={128} />
            <div className="flex gap-2">
              {source && <button className="btn-ghost min-h-[44px] px-4" onClick={() => setCropping(true)}>Recadrer</button>}
              <button className="btn-ghost min-h-[44px] px-4" onClick={() => { onChange({ photo: null }); setSource(null); }}>Retirer la photo</button>
            </div>
          </div>
        )}
        <div className="mb-3 grid grid-cols-2 gap-2">
          <PhotoButton label={photo ? '🤳 Reprendre' : '🤳 Selfie'} capture onFile={pickPhoto} />
          <PhotoButton label="🖼️ Ma galerie" onFile={pickPhoto} />
        </div>
        {photoError && <div className="mb-3 text-center text-sm font-bold text-canneberge">Cette photo n’a pas pu être lue. Essaie avec une autre.</div>}
        <div className={`grid grid-cols-4 gap-2 ${photo ? 'hidden' : ''}`}>
          {AVATARS.map((x) => themedAvatar(x, currentTheme())).map((a) => {
            const isTaken = taken.has(a.id);
            return (
              <button
                key={a.id}
                disabled={isTaken}
                onClick={() => onChange({ avatar: a.id })}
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
              onClick={() => onChange({ color: c })}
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
              onClick={() => onChange({ generation: g.id })}
              className={`min-h-[52px] rounded-2xl px-3 py-2 text-left ${generation === g.id ? 'bg-or text-sapin' : 'bg-white/10'}`}
            >
              <div className="font-bold">{g.label}</div>
              <div className="text-xs opacity-70">{g.hint}</div>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
