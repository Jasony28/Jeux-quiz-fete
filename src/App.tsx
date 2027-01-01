import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Home from './pages/Home';

// Chargement séparé : l'écran TV (moteur, sons, narrateur) n'est jamais téléchargé par les téléphones.
const Host = lazy(() => import('./pages/Host'));
const Account = lazy(() => import('./pages/Account'));
const Shop = lazy(() => import('./pages/Shop'));
const Play = lazy(() => import('./pages/Play'));
// « Ma Librairie belge » : un autre jeu, en 3D, avec son propre habillage.
const Librairie = lazy(() => import('./pages/Librairie'));

const Loading = () => <div className="grid h-full place-items-center font-display text-3xl text-or">Chargement…</div>;

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/host" element={<Host />} />
          <Route path="/play" element={<Play />} />
          <Route path="/compte" element={<Account />} />
          <Route path="/boutique" element={<Shop />} />
          <Route path="/librairie" element={<Librairie />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
