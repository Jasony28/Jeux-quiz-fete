import { useTheme } from '../lib/theme';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AVATARS, PLAYER_COLORS } from '../config/gameConfig';
import { Garland, Scene } from '../components/Decor';
import { type AccountState, deleteProfile, saveProfile, useAccount } from '../lib/account';
import { Character } from '../components/Character';
import { coinsOf } from '../utils/economy';
import { Coins } from '../player/Wardrobe';
import { AccountStrip } from '../player/AccountPanel';
import { type ProfileDraft, ProfileFields } from '../player/ProfileFields';

export default function Account() {
  useTheme();
  const account = useAccount();
  return (
    <>
      <Scene calm />
      <div className="relative z-10">
        <Garland />
        {account.status === 'loading' ? (
          <div className="p-10 text-center text-2xl">Connexion…</div>
        ) : (
          // La clé recharge le formulaire à la connexion / déconnexion.
          <AccountForm key={account.uid ?? 'guest'} account={account} />
        )}
      </div>
    </>
  );
}

const draftOf = (p: AccountState['profile']): ProfileDraft => ({
  name: p.name ?? '', avatar: p.avatar ?? AVATARS[0].id, photo: p.photo ?? null, color: p.color ?? PLAYER_COLORS[0], generation: p.generation ?? null,
});

function AccountForm({ account }: { account: AccountState }) {
  const [draft, setDraft] = useState<ProfileDraft>(() => draftOf(account.profile));
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const google = account.status === 'google';

  const save = async () => {
    if (!draft.generation) return;
    setBusy(true);
    const ok = await saveProfile({ ...draft, generation: draft.generation });
    setBusy(false);
    setMessage(ok ? '✅ Profil enregistré' : 'Profil enregistré sur cet appareil seulement : le compte en ligne est injoignable.');
  };
  const erase = async () => {
    if (!confirm('Effacer ton profil du jeu (prénom, photo, couleur), ton perso, tes pièces et tous tes achats ? C’est définitif.')) return;
    setBusy(true);
    const ok = await deleteProfile();
    setBusy(false);
    if (ok) setDraft(draftOf({}));
    setMessage(ok ? 'Profil effacé.' : 'Impossible d’effacer le profil en ligne pour le moment. Réessaie plus tard.');
  };

  return (
    <div className="mx-auto flex max-w-md flex-col gap-4 p-4 pb-36">
      <h1 className="text-center font-display text-4xl text-or">Mon compte</h1>
      <AccountStrip />
      <Link to="/boutique" className="card flex items-center gap-4 p-4">
        <Character player={{ ...draft, character: account.wallet.character }} height={110} />
        <span className="flex-1">
          <span className="block font-display text-2xl text-or">Mon perso</span>
          <span className="block text-lg">Look et boutique</span>
          <Coins n={coinsOf(account.wallet)} className="text-xl" />
        </span>
        <span className="text-3xl text-or" aria-hidden="true">→</span>
      </Link>
      <ProfileFields value={draft} onChange={(p) => { setDraft((d) => ({ ...d, ...p })); setMessage(null); }} />
      <p className="text-center text-sm opacity-75">
        {google ? 'Ton profil te suit sur tous les appareils où tu te connectes.' : 'En invité, ton profil reste sur cet appareil.'} Il sera proposé à ta prochaine partie.
      </p>
      {account.profile.name && (
        <button className="btn-ghost min-h-[44px]" disabled={busy} onClick={erase}>Effacer mon profil</button>
      )}
      <Link className="text-center underline opacity-80" to="/play">Rejoindre une partie</Link>
      <div className="fixed inset-x-0 bottom-0 z-20 bg-sapin/95 p-4 backdrop-blur">
        {message && <div role="status" className="mx-auto mb-2 max-w-md text-center font-bold">{message}</div>}
        <button className="btn-or mx-auto block min-h-[56px] w-full max-w-md text-xl" disabled={busy || !draft.name.trim() || !draft.generation} onClick={save}>
          Enregistrer
        </button>
      </div>
    </div>
  );
}
