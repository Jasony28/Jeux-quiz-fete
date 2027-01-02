/** Bulles et noms au-dessus des têtes : de vrais éléments HTML, replacés à chaque image. */
import { DEPTH } from '../sim/space';
import { fr } from '../view/tools';
import type { World } from '../view/world';
import type { Tag } from '../view/people';

interface Item { el: HTMLDivElement; say: HTMLDivElement; name: HTMLDivElement; mark: HTMLDivElement; key: string; seen: number; /** Hauteur de la bulle, en pixels. */ h: number }

/** Couleur claire : le nom s'écrit en foncé par-dessus. */
const light = (hex: string) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) > 150; };

export class Bubbles {
  private readonly layer: HTMLElement;
  private readonly items = new Map<string, Item>();
  private readonly pointer: HTMLDivElement;
  private frame = 0;
  private em = 15;

  constructor(layer: HTMLElement) {
    this.layer = layer;
    this.pointer = document.createElement('div');
    this.pointer.className = 'lib-guide';
    this.pointer.hidden = true;
    layer.append(this.pointer);
  }

  private item(id: string): Item {
    let it = this.items.get(id);
    if (!it) {
      const make = (cls: string) => { const d = document.createElement('div'); d.className = cls; return d; };
      it = { el: make('lib-tag'), say: make('lib-bulle'), name: make('lib-nom'), mark: make('lib-signal'), key: '', seen: 0, h: 0 };
      it.el.append(it.mark, it.say, it.name);
      this.layer.append(it.el);
      this.items.set(id, it);
    }
    return it;
  }

  sync(world: World, tags: Tag[], eye: { x: number; z: number }, friends: ReadonlySet<string>) {
    this.frame++;
    const zone = (z: number) => (z < 0 ? 0 : z < DEPTH ? 1 : 2);
    const mine = zone(eye.z);
    for (const t of tags) {
      const friend = friends.has(t.id);
      // À travers un mur, on ne voit que ses amis et les voleurs.
      if (!friend && t.mark !== '❗' && zone(t.z) !== mine) continue;
      const p = world.project(t.x, t.y, t.z);
      if (!p || (!friend && p.d > 9 && t.mark !== '❗')) continue;
      const it = this.item(t.id);
      it.seen = this.frame;
      const key = `${t.say?.t ?? ''}|${t.say?.k ?? ''}|${t.name ?? ''}|${t.mark ?? ''}|${t.color ?? ''}`;
      if (key !== it.key) {
        it.key = key;
        it.say.textContent = fr(t.say?.t ?? '');
        it.say.hidden = !t.say;
        it.say.dataset.ton = t.say?.k ?? '';
        it.name.textContent = t.name ?? '';
        it.name.hidden = !t.name;
        it.name.style.setProperty('--c', t.color ?? '#1746a2');
        it.name.classList.toggle('clair', light(t.color ?? '#1746a2'));
        it.mark.textContent = t.mark ?? '';
        it.mark.hidden = !t.mark;
        it.h = t.say ? it.say.offsetHeight + 12 : 0;
        this.em = parseFloat(getComputedStyle(this.layer).fontSize) || 15;
      }
      const scale = Math.max(0.55, Math.min(1, 3.4 / (p.d + 0.6)));
      // Une bulle reste toujours lisible, sous l'horloge, même si la tête sort de l'écran par le haut.
      const y = Math.max(t.say ? this.em * 3.7 + it.h * scale : 30, p.y);
      it.el.style.transform = `translate(${p.x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale.toFixed(3)})`;
      it.el.style.zIndex = String(1000 - Math.round(p.d * 40));
    }
    for (const [id, it] of this.items) if (it.seen !== this.frame) { it.el.remove(); this.items.delete(id); }
  }

  /** Flèche du tutoriel : au-dessus de l'objet, ou au bord de l'écran s'il est ailleurs. */
  guide(world: World, at: { x: number; y: number; z: number } | null, eye: { x: number; z: number; yaw: number }, w: number, h: number) {
    this.pointer.hidden = !at;
    if (!at) return;
    const p = world.project(at.x, at.y, at.z, 4);
    // Devant soi mais hors du cadre, en haut ou en bas : la flèche reste au bord.
    if (p && p.x > 40 && p.x < w - 40) {
      this.pointer.dataset.sens = 'bas';
      this.pointer.style.transform = `translate(${p.x.toFixed(1)}px, ${Math.max(70, Math.min(h - 50, p.y)).toFixed(1)}px)`;
      return;
    }
    // Angle entre le regard et la cible : à gauche ou à droite ?
    const turn = Math.atan2(at.x - eye.x, at.z - eye.z) - eye.yaw;
    const right = Math.sin(turn) < 0;
    this.pointer.dataset.sens = right ? 'droite' : 'gauche';
    this.pointer.style.transform = `translate(${right ? w - 56 : 56}px, ${(h * 0.5).toFixed(0)}px)`;
  }

  dispose() {
    for (const it of this.items.values()) it.el.remove();
    this.items.clear();
    this.pointer.remove();
  }
}
