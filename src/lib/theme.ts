import { type ThemeId, defaultTheme, fullTitle, themeById, themedText } from '../config/themes';

/**
 * Thème affiché par cette page. Il vient de la salle (`settings.theme`) ; hors d'une salle, de la date.
 * Fixé pendant le rendu de la page, avant ses enfants : ils lisent donc toujours la bonne valeur.
 */
let current: ThemeId = 'noel';

export const currentTheme = () => current;
/** Texte adapté au thème (« Roue du Père Noël » → « Grande Roue »). */
export const tx = (text: string) => themedText(text, current);

export function useTheme(id: ThemeId = defaultTheme()) {
  current = themeById(id).id;
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (root.dataset.theme === current) return;
  root.dataset.theme = current;
  document.title = fullTitle(current);
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (icon) icon.href = icon.href.replace(/(font-size='90'>|font-size=%2790%27%3E|font-size=%2790%27>).*?(<|%3C)\/text/, `$1${themeById(current).emoji}$2/text`);
}
