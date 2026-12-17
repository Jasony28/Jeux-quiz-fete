import { Link } from 'react-router-dom';
import { Monitor, Smartphone, TreePine } from 'lucide-react';
import { Snow } from '../components/ui';

export default function Home() {
  return (
    <div className="relative grid h-[100dvh] place-items-center overflow-hidden px-4 pt-[max(12px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))]">
      <Snow enabled />
      <div className="animate-enter relative z-10 flex w-full max-w-2xl flex-col items-center gap-8 text-center">
        <div className="grid size-20 place-items-center rounded-full bg-or/15 text-or ring-2 ring-or/40"><TreePine className="size-10" /></div>
        <h1 className="font-display text-5xl leading-none font-extrabold text-balance md:text-7xl">La Grande Soirée <span className="text-or">de Noël</span></h1>
        <p className="max-w-xl text-lg text-creme/75">Le party game familial : un écran TV, vos smartphones comme manettes.</p>
        <div className="grid w-full gap-4 md:grid-cols-2">
          <Link to="/host" className="card flex flex-col items-center gap-2 p-7 transition duration-200 hover:-translate-y-0.5 hover:border-or/60 active:scale-[0.98]">
            <Monitor className="size-12 text-or" />
            <span className="text-2xl font-bold">Écran TV (Hôte)</span>
            <span className="text-sm text-creme/65">Sur le PC branché à la télé</span>
          </Link>
          <Link to="/play" className="card flex flex-col items-center gap-2 p-7 transition duration-200 hover:-translate-y-0.5 hover:border-or/60 active:scale-[0.98]">
            <Smartphone className="size-12 text-or" />
            <span className="text-2xl font-bold">Je suis joueur</span>
            <span className="text-sm text-creme/65">Sur ton smartphone</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
