import { Link } from 'react-router-dom';
import { Snow } from '../components/ui';

export default function Home() {
  return (
    <div className="relative grid min-h-full place-items-center overflow-hidden p-6">
      <Snow enabled />
      <div className="relative z-10 flex flex-col items-center gap-8 text-center">
        <div className="text-7xl">🎄🎁🎅</div>
        <h1 className="font-display text-5xl font-bold text-or md:text-7xl">La Grande Soirée de Noël</h1>
        <p className="max-w-xl text-lg opacity-80">Le party game familial : un écran TV, vos smartphones comme manettes.</p>
        <div className="grid w-full max-w-2xl gap-4 md:grid-cols-2">
          <Link to="/host" className="card flex flex-col items-center gap-2 p-8 transition hover:scale-105 hover:ring-4 hover:ring-or">
            <span className="text-6xl">📺</span>
            <span className="text-2xl font-bold">Écran TV (Hôte)</span>
            <span className="text-sm opacity-70">Sur le PC branché à la télé</span>
          </Link>
          <Link to="/play" className="card flex flex-col items-center gap-2 p-8 transition hover:scale-105 hover:ring-4 hover:ring-or">
            <span className="text-6xl">📱</span>
            <span className="text-2xl font-bold">Je suis joueur</span>
            <span className="text-sm opacity-70">Sur ton smartphone</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
