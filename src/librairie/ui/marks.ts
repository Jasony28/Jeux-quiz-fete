/** Repères plantés par l'équipe : au-dessus de l'endroit montré, ou au bord de l'écran s'il est ailleurs. */
import type { World } from '../view/world';

export interface Mark { id: string; x: number; y: number; z: number; icon: string; name: string; color: string; /** Temps restant, en secondes : il s'efface à la fin. */ left: number; /** Simple éclat, sans nom ni distance. */ pop?: boolean }
interface Item { el: HTMLDivElement; icon: HTMLElement; text: HTMLElement; key: string; seen: number }

/** Marge au bord de l'écran, en pixels. */
const EDGE = 64;

export class Marks {
  private readonly layer: HTMLElement;
  private readonly items = new Map<string, Item>();
  private frame = 0;

  constructor(layer: HTMLElement) { this.layer = layer; }

  private item(id: string): Item {
    let it = this.items.get(id);
    if (!it) {
      it = { el: document.createElement('div'), icon: document.createElement('i'), text: document.createElement('b'), key: '', seen: 0 };
      it.el.className = 'lib-repere';
      it.el.append(it.icon, it.text);
      this.layer.append(it.el);
      this.items.set(id, it);
    }
    return it;
  }

  sync(world: World, marks: Mark[], eye: { x: number; z: number; yaw: number }, w: number, h: number) {
    this.frame++;
    const sides = { gauche: 0, droite: 0 };
    for (const m of marks) {
      const it = this.item(m.id);
      it.seen = this.frame;
      const far = Math.round(Math.hypot(m.x - eye.x, m.z - eye.z));
      const key = `${m.icon}|${m.name}|${far}|${m.color}|${m.pop ?? ''}`;
      if (key !== it.key) {
        it.key = key;
        it.icon.textContent = m.icon;
        it.text.textContent = m.pop ? '' : far > 2 ? `${m.name} · ${far} m` : m.name;
        it.text.hidden = !!m.pop;
        it.el.classList.toggle('eclat', !!m.pop);
        it.el.style.setProperty('--c', m.color);
      }
      const p = world.project(m.x, m.y, m.z, 4);
      let [x, y, way] = [0, 0, 'bas'];
      if (p && p.x > EDGE && p.x < w - EDGE) [x, y] = [p.x, Math.max(96, Math.min(h - 80, p.y))];
      else if (m.pop) { it.el.style.opacity = '0'; continue; }
      else {
        // Hors du champ : au bord, du côté où il faut tourner la tête. Plusieurs repères s'empilent.
        way = Math.sin(Math.atan2(m.x - eye.x, m.z - eye.z) - eye.yaw) < 0 ? 'droite' : 'gauche';
        [x, y] = [way === 'droite' ? w - EDGE : EDGE, h * 0.53 + sides[way as 'droite' | 'gauche']++ * 70];
      }
      it.el.dataset.sens = way;
      it.el.style.opacity = String(Math.max(0, Math.min(1, m.left * 2)));
      it.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
    for (const [id, it] of this.items) if (it.seen !== this.frame) { it.el.remove(); this.items.delete(id); }
  }

  dispose() {
    for (const it of this.items.values()) it.el.remove();
    this.items.clear();
  }
}
