import '@fontsource-variable/grandstander/index.css';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { normalizeRoomCode } from '../lib/room';
import { Menu, type Start } from '../librairie/ui/Menu';
import { Partie } from '../librairie/ui/Partie';
import '../librairie/ui/librairie.css';
import '../librairie/ui/progression.css';
import '../librairie/ui/team.css';

const ICON = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>📰</text></svg>";

/** « Ma Librairie belge » : le jeu de gestion en 3D, seul ou à plusieurs. */
export default function Librairie() {
  const [params] = useSearchParams();
  const [game, setGame] = useState<Start | null>(null);
  useEffect(() => {
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    const before = { title: document.title, icon: icon?.href };
    document.title = 'Ma Librairie belge';
    if (icon) icon.href = ICON;
    return () => { document.title = before.title; if (icon && before.icon) icon.href = before.icon; };
  }, []);
  return (
    <div className="lib">
      {game
        ? <Partie session={game.session} guest={game.guest} onQuit={() => { game.session.leave(); setGame(null); }} />
        : <Menu onPlay={setGame} code={normalizeRoomCode(params.get('code') ?? '')} notice="" />}
    </div>
  );
}
