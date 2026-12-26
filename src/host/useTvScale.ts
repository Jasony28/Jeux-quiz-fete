import { useEffect, useLayoutEffect, type RefObject } from 'react';

/** Petit écran (voiture, tablette, téléphone) : mise en page resserrée, gros boutons. */
export const isMini = (w: number, h: number) => h <= 520 || w <= 800;

/**
 * Taille de base (1rem, en px). TV : 1600×900 = 16 px, 1920×1080 → ×1,2.
 * Petit écran : on part plus grand (les marges sont réduites), puis `fit` rétrécit si ça déborde.
 */
export function baseRem(w: number, h: number): number {
  const rem = !isMini(w, h) ? Math.min(w / 100, h / 56.25) : w < h ? Math.min(w / 40, h / 50) : Math.min(w / 64, h / 32);
  return Math.min(28, Math.max(7, rem));
}

const MIN_REM = 5;
const TOLERANCE = 6;

/** Un texte, une image ou un bouton sort-il de sa zone (hors zones défilantes) ? */
function overflows(main: HTMLElement): boolean {
  const { classList } = document.documentElement;
  const scroll = main.querySelector<HTMLElement>('[data-scroll]')?.dataset.scroll;
  if (scroll && classList.contains(scroll)) return false; // écran prévu pour défiler
  // Listes à montrer en entier (classement) : pas de défilement tant qu'on peut rétrécir.
  for (const el of main.querySelectorAll('[data-fit]')) if (el.scrollHeight > el.clientHeight + 1) return true;
  const zones = new Map<Element, DOMRect>();
  for (const el of [main, ...main.querySelectorAll('.min-h-0')]) zones.set(el, el.getBoundingClientRect());

  const walker = document.createTreeWalker(main, NodeFilter.SHOW_ELEMENT);
  while (walker.nextNode()) {
    const el = walker.currentNode as HTMLElement;
    // Personnages : leurs emojis flottants et danses peuvent dépasser sans gêner.
    if (el.namespaceURI === 'http://www.w3.org/2000/svg') continue;
    const leaf = el.tagName === 'IMG' || el.tagName === 'BUTTON'
      || [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.nodeValue!.trim());
    if (!leaf) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    for (let zone = el.parentElement; zone; zone = zone.parentElement) {
      if (zone !== main && getComputedStyle(zone).overflowY !== 'visible') break;
      const z = zones.get(zone);
      if (z && (r.top < z.top - TOLERANCE || r.bottom > z.bottom + TOLERANCE || r.left < z.left - TOLERANCE || r.right > z.right + TOLERANCE)) return true;
      if (zone === main) break;
    }
  }
  return false;
}

function apply(main: HTMLElement | null, factor: number) {
  const root = document.documentElement;
  const [w, h] = [window.innerWidth, window.innerHeight];
  const rem = Math.max(MIN_REM, baseRem(w, h) * factor);
  root.style.fontSize = `${rem}px`;
  // --vh : 1 % de la hauteur vraiment disponible, barres déduites. Suit aussi le rétrécissement.
  const usable = main ? Math.min(h, main.clientHeight / 0.9) : h;
  root.style.setProperty('--vh', `${(usable / 100) * factor}px`);
  return rem;
}

/** Rétrécit toute l'interface, par petits pas, jusqu'à ce que l'écran affiché tienne en entier. */
function fit(main: HTMLElement | null, from = 1): number {
  let factor = from;
  let rem = apply(main, factor);
  while (main && rem > MIN_REM && factor > 0.4 && overflows(main)) {
    factor *= 0.95;
    rem = apply(main, factor);
  }
  return factor;
}

/** Classes et taille de l'écran TV, avant même que la salle soit chargée. */
export function useTvRoot() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const update = () => {
      root.classList.toggle('mini', isMini(window.innerWidth, window.innerHeight));
      root.classList.toggle('portrait', window.innerWidth < window.innerHeight);
      apply(null, 1);
    };
    root.classList.add('tv');
    update();
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('resize', update);
      root.classList.remove('tv', 'mini', 'portrait');
      root.style.fontSize = '';
      root.style.removeProperty('--vh');
    };
  }, []);
}

/** Réajuste à chaque changement d'écran de jeu (`key`) et de taille de fenêtre. */
export function useFitScreen(ref: RefObject<HTMLElement | null>, key: string) {
  useLayoutEffect(() => {
    let factor = fit(ref.current);
    // Après les animations d'entrée et le chargement des images : on ne fait que rétrécir.
    const timers = [800, 2500].map((ms) => setTimeout(() => { factor = fit(ref.current, factor); }, ms));
    return () => timers.forEach(clearTimeout);
  }, [ref, key]);

  useEffect(() => {
    let raf = 0;
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => fit(ref.current));
    };
    window.addEventListener('resize', onResize);
    void document.fonts?.ready.then(onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, [ref]);
}
