/**
 * Typographie française : dans les textes de la librairie, l'espace devant « ? », « ! », « : », « % »…
 * et entre un nombre et son unité devient insécable, pour que rien ne se retrouve seul en début de ligne.
 * Les sources gardent des espaces ordinaires : tout se fait à la construction, sans décaler une seule lettre.
 */
import { parseAst, type Plugin } from 'vite';

/** Un programme de carte graphique est aussi une chaîne : on n'y touche pas. */
const SHADER = /void main|gl_|vec\d/;
const glue = (text: string) => text
  .replace(/(?<![\n ]) (?=[?!:;»%€])/g, '\u00a0')
  .replace(/« /g, '«\u00a0')
  .replace(/(?<=\d) (?=(?:s|h|m|min|XP)\b(?!['’]))/g, '\u00a0');

interface Node { type: string; start: number; end: number; value?: unknown; [key: string]: unknown }

export function insecables(code: string, lang: 'ts' | 'tsx'): string {
  const spans: [number, number, boolean][] = [];
  const walk = (node: unknown, follows = false) => {
    if (Array.isArray(node)) { for (const child of node) walk(child); return; }
    if (!node || typeof node !== 'object' || typeof (node as Node).type !== 'string') return;
    const n = node as Node;
    if (n.type === 'TemplateLiteral') { (n.quasis as Node[]).forEach((q, i) => walk(q, i > 0)); walk(n.expressions); return; }
    if (n.type === 'JSXText' || n.type === 'TemplateElement' || (n.type === 'Literal' && typeof n.value === 'string')) { spans.push([n.start, n.end, follows || n.type === 'JSXText']); return; }
    for (const key in n) if (key !== 'type') walk(n[key]);
  };
  walk(parseAst(code, { lang }));
  let out = '';
  let at = 0;
  for (const [from, to, follows] of spans.sort((a, b) => a[0] - b[0])) {
    const text = code.slice(from, to);
    // Après une valeur : « {n} s », « {n} XP ».
    const fixed = SHADER.test(text) ? text : glue(text).replace(follows ? /^ (?=(?:s|min|XP)\b(?!['’]))/ : /$^/, '\u00a0');
    out += code.slice(at, from) + fixed;
    at = to;
  }
  return out + code.slice(at);
}

export const espaces = (): Plugin => ({
  name: 'espaces-insecables',
  enforce: 'pre',
  transform(code, id) {
    const file = id.split('?')[0];
    if (!/\/src\/(librairie\/.*|pages\/Librairie)\.tsx?$/.test(file)) return null;
    // Chaque espace en remplace une autre : les positions ne bougent pas.
    return { code: insecables(code, file.endsWith('x') ? 'tsx' : 'ts'), map: null };
  },
});
