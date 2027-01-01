import { Link } from 'react-router-dom';
import { themeById } from '../config/themes';
import { currentTheme, useTheme } from '../lib/theme';
import { Garland, Scene } from '../components/Decor';
import { Snow } from '../components/ui';

const DOORS = [
  { to: '/host', emoji: '📺', title: 'Écran TV (Hôte)', desc: 'Sur le PC branché à la télé', papier: '#b8283a' },
  { to: '/play', emoji: '📱', title: 'Je suis joueur', desc: 'Sur ton smartphone', papier: '#1b7a56' },
];

export default function Home() {
  useTheme();
  const theme = themeById(currentTheme());
  return (
    <div className="relative flex min-h-full flex-col items-center overflow-hidden">
      <Scene />
      <Snow enabled />
      <Garland className="w-full" />
      <div className="relative z-10 flex flex-col items-center gap-7 px-6 pt-10 pb-56 text-center md:pt-[9vh] short:gap-3 short:pt-2! short:pb-4">
        <h1 className="font-display text-6xl leading-none text-or drop-shadow-lg md:text-8xl short:text-4xl!">
          {theme.title}<br />{theme.titleEnd}
        </h1>
        <p className="max-w-xl text-lg text-balance md:text-xl short:hidden">Le party game familial : un écran TV, vos smartphones comme manettes.</p>
        <div className="mt-3 grid w-full max-w-2xl gap-6 md:grid-cols-2 short:mt-0 short:grid-cols-2! short:gap-3">
          {DOORS.map((d) => (
            <Link
              key={d.to}
              to={d.to}
              className="cadeau snowcap flex items-center gap-4 p-5 text-left hover:-translate-y-1 md:flex-col md:gap-2 md:p-8 md:text-center short:p-4!"
              style={{ ['--papier' as string]: d.papier }}
            >
              <span className="text-5xl md:text-6xl">{d.emoji}</span>
              <span>
                <span className="block text-2xl">{d.title}</span>
                <span className="block text-sm font-semibold">{d.desc}</span>
              </span>
            </Link>
          ))}
          {/* Un jeu à part, au clavier et à la souris : inutile de l'afficher sur un téléphone couché, où la place manque. */}
          <Link to="/librairie" className="cadeau snowcap flex items-center gap-4 p-5 text-left hover:-translate-y-1 md:col-span-2 md:justify-center md:gap-5 md:px-8 md:py-4 short:hidden" style={{ ['--papier' as string]: '#1746a2' }}>
            <span className="text-5xl">📰</span>
            <span>
              <span className="block text-2xl">Ma Librairie belge</span>
              <span className="block text-sm font-semibold">Tiens ton magasin en 3D, seul ou à 4, sur ordinateur</span>
            </span>
          </Link>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <Link to="/compte" className="btn-ghost inline-flex min-h-[44px] items-center px-5">👤 Mon compte</Link>
          <Link to="/boutique" className="btn-ghost inline-flex min-h-[44px] items-center px-5">🛍️ Mon perso</Link>
        </div>
      </div>
    </div>
  );
}
