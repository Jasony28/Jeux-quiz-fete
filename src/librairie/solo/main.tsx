/** Le jeu seul, sur une page à part : pas de site autour et aucune connexion. */
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import '../../index.css';
import Librairie from '../../pages/Librairie';

createRoot(document.getElementById('root')!).render(<MemoryRouter><Librairie /></MemoryRouter>);
