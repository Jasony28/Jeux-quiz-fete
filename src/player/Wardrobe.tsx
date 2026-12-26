import { useState } from 'react';
import { ITEMS, RARITIES, SLOTS, type ShopItem, type SlotId, getItem, rarityOf } from '../config/shop';
import { Character } from '../components/Character';
import type { CharacterPlayer } from '../components/characterFrame';
import { buyItem, saveCharacter, useAccount } from '../lib/account';
import { loadSelfieSource } from '../lib/photoStore';
import { coinsOf, owns } from '../utils/economy';
import { type Character as CharacterData, type FaceMode, HAIR_COLORS, LOOK_OPTIONS, type Look, SKINS, detectLook, faceMode } from '../utils/look';
import { SelfieCropper } from './SelfieCropper';

export const Coins = ({ n, className = '' }: { n: number; className?: string }) => (
  <span className={`whitespace-nowrap font-black tabular-nums ${className}`}>{n.toLocaleString('fr-FR')} 🪙</span>
);

/** Devine l'apparence sur un selfie (data URL). Tout se passe sur le téléphone. */
async function lookFromPhoto(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 200;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, 200, 200);
  return detectLook(g.getImageData(0, 0, 200, 200));
}

const FACES: { id: FaceMode; label: string }[] = [
  { id: 'dessin', label: '✏️ Dessinée' }, { id: 'photo', label: '🤳 Ma vraie tête' }, { id: 'avatar', label: '🎅 Avatar' },
];
const LOOK_TITLES: Record<keyof typeof LOOK_OPTIONS, string> = {
  hair: 'Coiffure', beard: 'Barbe', vue: 'Lunettes de vue', eyes: 'Yeux', mouth: 'Bouche', shape: 'Visage',
};

/** Atelier du personnage : apparence (gratuite) et boutique d'accessoires. */
export function Wardrobe({ player, onClose, backLabel = 'Terminé' }: { player: Omit<CharacterPlayer, 'character'>; onClose: () => void; backLabel?: string }) {
  const { wallet, status } = useAccount();
  const [tab, setTab] = useState<'look' | 'shop'>(wallet.at ? 'shop' : 'look');
  const [slot, setSlot] = useState<SlotId>('tete');
  /** Article essayé, pas encore acheté. */
  const [trying, setTrying] = useState<string | null>(null);
  const coins = coinsOf(wallet);
  const { character } = wallet;
  const tried = getItem(trying);
  const shown: CharacterData = tried ? { ...character, gear: { ...character.gear, [tried.slot]: tried.id } } : character;
  const dancing = tab === 'shop' && slot === 'danse';

  const setLook = (patch: Partial<Look>) => saveCharacter({ ...character, look: { ...character.look, ...patch } });
  const choose = (item: ShopItem) => {
    if (!owns(wallet, item.id)) return setTrying(trying === item.id ? null : item.id);
    setTrying(null);
    const gear = { ...character.gear };
    if (gear[item.slot] === item.id) delete gear[item.slot];
    else gear[item.slot] = item.id;
    saveCharacter({ ...character, gear });
  };
  const purchase = () => {
    if (!tried || coins < tried.price) return;
    buyItem(tried.id);
    setTrying(null);
    navigator.vibrate?.([30, 40, 60]);
  };

  return (
    <div className="mx-auto flex h-full max-w-md flex-col">
      <header className="flex items-center gap-3 px-4 pt-3 pb-1">
        <button className="btn-ghost min-h-[44px] px-4" onClick={onClose}>← {backLabel}</button>
        <div className="flex-1" />
        <div className="rounded-full bg-black/35 px-4 py-1.5 text-xl text-or ring-1 ring-or/40" aria-label={`${coins} pièces`}><Coins n={coins} /></div>
      </header>

      <div className="relative grid shrink-0 place-items-center py-1">
        <Character player={{ ...player, character: shown }} height="min(34vh, 16rem)" pose={dancing ? 'danse' : 'repos'} live turnable label="Ton personnage" />
      </div>

      <div className="grid grid-cols-2 gap-2 px-4 pb-2" role="tablist">
        {([['look', '🧑‍🎨 Mon look'], ['shop', '🛍️ Boutique']] as const).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={`min-h-[48px] rounded-2xl text-lg font-extrabold ${tab === id ? 'bg-or text-sapin' : 'bg-white/10'}`} onClick={() => { setTab(id); setTrying(null); }}>{label}</button>
        ))}
      </div>

      {tab === 'look' ? (
        <LookEditor player={player} look={character.look} onChange={setLook} />
      ) : (
        <>
          <div className="flex shrink-0 gap-2 overflow-x-auto px-4 pb-2">
            {SLOTS.map((s) => (
              <button key={s.id} aria-pressed={slot === s.id} className={`min-h-[44px] shrink-0 rounded-full px-3.5 font-bold ${slot === s.id ? 'bg-creme text-sapin' : 'bg-white/10'}`} onClick={() => { setSlot(s.id); setTrying(null); }}>
                {s.emoji} {s.label}
              </button>
            ))}
          </div>
          <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-3 gap-2 overflow-y-auto px-4 pt-1 pb-6">
            {ITEMS.filter((i) => i.slot === slot).map((item) => (
              <ItemCard key={item.id} item={item} player={{ ...player, character: { look: character.look, gear: { [slot]: item.id } } }} owned={owns(wallet, item.id)} worn={character.gear[slot] === item.id} trying={trying === item.id} affordable={coins >= item.price} onClick={() => choose(item)} />
            ))}
          </div>
        </>
      )}

      {tried && (
        <div className="shrink-0 bg-sapin/95 p-4 backdrop-blur">
          {coins >= tried.price ? (
            <button className="btn-or min-h-[56px] w-full text-xl" onClick={purchase}>Acheter « {tried.name} » · <Coins n={tried.price} /></button>
          ) : (
            <div className="grid min-h-[56px] place-items-center rounded-2xl bg-white/10 px-3 text-center font-bold">
              <span>{tried.name} : il te manque encore <Coins n={tried.price - coins} className="text-or" /></span>
            </div>
          )}
        </div>
      )}
      {status === 'guest' && tab === 'shop' && !tried && (
        <p className="shrink-0 bg-sapin/80 px-4 py-2 text-center text-xs">En invité, tes pièces restent sur cet appareil. Connecte-toi avec Google dans « Mon compte » pour les garder partout.</p>
      )}
    </div>
  );
}

function ItemCard({ item, player, owned, worn, trying, affordable, onClick }: {
  item: ShopItem; player: CharacterPlayer; owned: boolean; worn: boolean; trying: boolean; affordable: boolean; onClick: () => void;
}) {
  const rarity = RARITIES[rarityOf(item.price)];
  return (
    <button
      onClick={onClick} aria-pressed={worn || trying}
      className={`flex flex-col items-center gap-1 overflow-hidden rounded-2xl p-2 text-center ${worn ? 'bg-houx/30' : 'bg-white/10'}`}
      style={{ boxShadow: `inset 0 0 0 ${worn || trying ? 3 : 1.5}px ${trying ? '#fff8e8' : worn ? '#45c98a' : `${rarity.color}88`}` }}
    >
      <span className="grid h-[5.25rem] w-full place-items-center overflow-hidden">
        {item.slot === 'main' || item.slot === 'animal' ? <span className="text-5xl">{item.emoji}</span>
          : <Character player={player} height={84} zoom={item.slot} pose={item.slot === 'danse' ? 'danse' : 'repos'} />}
      </span>
      <span className="text-[11px] font-bold tracking-wide" style={{ color: rarity.color }}>{rarity.label}</span>
      <span className="flex min-h-[2.4em] items-center text-sm font-bold leading-tight">{item.name}</span>
      <span className={`text-sm ${owned ? '' : affordable ? 'text-or' : 'opacity-60'}`}>
        {worn ? <b className="text-houx">✓ Porté</b> : owned ? <b>À toi</b> : <Coins n={item.price} />}
      </span>
    </button>
  );
}

function LookEditor({ player, look, onChange }: { player: Omit<CharacterPlayer, 'character'>; look: Look; onChange: (patch: Partial<Look>) => void }) {
  const [source, setSource] = useState<HTMLCanvasElement | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const face = faceMode(look, !!player.photo);

  const create = async (photo: string) => {
    try {
      onChange({ ...(await lookFromPhoto(photo)), face: 'dessin' });
      setMessage('✨ Voilà ton perso ! Corrige ce qui ne te ressemble pas.');
    } catch {
      setMessage('Cette photo n’a pas pu être lue. Essaie avec une autre.');
    }
  };
  const pick = async (file?: File) => {
    if (!file) return;
    try {
      setSource(await loadSelfieSource(file));
    } catch {
      setMessage('Cette photo n’a pas pu être lue. Essaie avec une autre.');
    }
  };
  // Tête dessinée d'office dès qu'on touche à la coiffure, la barbe…
  const edit = (patch: Partial<Look>) => onChange({ ...patch, face: 'dessin' });

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-6">
      {source && <SelfieCropper source={source} onCancel={() => setSource(null)} onDone={(p) => { setSource(null); void create(p); }} />}
      <section className="card flex flex-col gap-2 p-3">
        {player.photo && <button className="btn-or min-h-[52px] text-lg" onClick={() => void create(player.photo!)}>✨ Créer mon perso avec mon selfie</button>}
        <label className={`${player.photo ? 'btn-ghost' : 'btn-or'} flex min-h-[52px] cursor-pointer items-center justify-center px-2 text-lg focus-within:outline-3 focus-within:outline-or`}>
          {player.photo ? '🤳 Avec une autre photo' : '✨ Créer mon perso avec une photo'}
          <input type="file" accept="image/*" capture="user" className="sr-only" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        <p role="status" className="text-center text-sm opacity-85">{message ?? 'De face, bien éclairé, sans chapeau. La photo est analysée sur ton téléphone.'}</p>
      </section>

      <Row title="Ta tête">
        {FACES.map((f) => (
          <Chip key={f.id} on={face === f.id} disabled={f.id === 'photo' && !player.photo} onClick={() => onChange({ face: f.id })}>{f.label}</Chip>
        ))}
        {!player.photo && <p className="w-full text-xs opacity-75">Pour mettre ta vraie tête, ajoute un selfie à ton profil.</p>}
      </Row>
      <Row title="Peau">{SKINS.map((c, i) => <Swatch key={c} color={c} on={look.skin === c} label={`Peau ${i + 1}`} onClick={() => onChange({ skin: c })} />)}</Row>
      <Row title="Couleur des cheveux">{HAIR_COLORS.map((c, i) => <Swatch key={c} color={c} on={look.hairColor === c} label={`Cheveux ${i + 1}`} onClick={() => edit({ hairColor: c })} />)}</Row>
      {(Object.keys(LOOK_OPTIONS) as (keyof typeof LOOK_OPTIONS)[]).map((key) => (
        <Row key={key} title={LOOK_TITLES[key]}>
          {LOOK_OPTIONS[key].map((o) => <Chip key={o.id} on={look[key] === o.id} onClick={() => edit({ [key]: o.id })}>{o.label}</Chip>)}
        </Row>
      ))}
    </div>
  );
}

const Row = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="card p-3"><div className="mb-2 font-semibold">{title}</div><div className="flex flex-wrap gap-2">{children}</div></section>
);
const Chip = ({ on, disabled, onClick, children }: { on: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button aria-pressed={on} disabled={disabled} onClick={onClick} className={`min-h-[44px] rounded-xl px-3.5 font-bold disabled:opacity-35 ${on ? 'bg-or text-sapin' : 'bg-white/10'}`}>{children}</button>
);
const Swatch = ({ color, on, label, onClick }: { color: string; on: boolean; label: string; onClick: () => void }) => (
  <button aria-label={label} aria-pressed={on} onClick={onClick} className={`h-11 w-11 rounded-full ring-1 ring-white/30 ${on ? 'outline-4 outline-offset-2 outline-creme' : ''}`} style={{ background: color }} />
);
