import { useNavigate } from 'react-router-dom';
import { Scene } from '../components/Decor';
import { AVATARS, PLAYER_COLORS } from '../config/gameConfig';
import { useAccount } from '../lib/account';
import { Wardrobe } from '../player/Wardrobe';

/** Boutique hors partie (depuis l'accueil ou « Mon compte »). */
export default function Shop() {
  const { status, uid, profile } = useAccount();
  const navigate = useNavigate();
  if (status === 'loading') return <div className="grid h-full place-items-center text-2xl">Connexion…</div>;
  return (
    <>
      <Scene calm />
      <div className="relative z-10 h-dvh">
        <Wardrobe key={uid ?? 'guest'} backLabel="Mon compte" onClose={() => navigate('/compte')}
          player={{ avatar: profile.avatar ?? AVATARS[0].id, color: profile.color ?? PLAYER_COLORS[0], photo: profile.photo ?? null }} />
      </div>
    </>
  );
}
