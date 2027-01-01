/** Décor vivant du menu : la librairie vue de la rue, avec le nom et la ville qu'on est en train de choisir. */
import { useEffect, useRef } from 'react';
import { backend } from '../../lib/backend';
import { nextMonday } from '../data/calendar';
import type { CityId } from '../data/cities';
import { Session } from '../net/session';
import { World } from '../view/world';
import { demoShop } from './demo';
import { getPrefs } from './prefs';

export function Vitrine({ name, city, onFail }: { name: string; city: CityId; onFail: () => void }) {
  const holder = useRef<HTMLDivElement>(null);
  const live = useRef<Session | null>(null);
  const wanted = useRef({ name, city });
  const fail = useRef(onFail);

  useEffect(() => {
    const box = holder.current!;
    const canvas = document.createElement('canvas');
    box.append(canvas);
    let world: World;
    const session = new Session(demoShop(wanted.current.name, wanted.current.city, nextMonday(new Date().toISOString().slice(0, 10))), { backend, profile: { name: '', color: '#1746a2', character: null }, me: 'vitrine' });
    const q = getPrefs().quality;
    try { world = new World(canvas, session, q === 'auto' ? 'haute' : q); } catch (e) {
      console.warn('[librairie] 3D', e);
      canvas.remove();
      fail.current();
      return;
    }
    live.current = session;
    const size = () => world.resize(box.clientWidth, box.clientHeight, window.devicePixelRatio || 1);
    size();
    window.addEventListener('resize', size);
    let raf = 0;
    let stopped = false;
    let last = 0;
    let time = 0;
    let slow = 0;
    const loop = (ms: number) => {
      if (stopped) return;
      raf = requestAnimationFrame(loop);
      const raw = (ms - last) / 1000;
      last = ms;
      const dt = Math.min(0.1, raw);
      time += dt;
      // Ordinateur modeste : décor plus léger.
      if (raw < 0.5 && time > 1.5 && q === 'auto') { slow = slow * 0.96 + raw * 0.04; if (slow > 0.03 && world.quality !== 'basse') { world.setQuality(world.quality === 'haute' ? 'moyenne' : 'basse'); slow = 0; } }
      const s = session.state;
      if (s.env.minute > 17 * 60) s.env.minute = 9 * 60;
      session.step();
      world.frame({ eye: { x: 1.5 + Math.sin(time * 0.11) * 0.5, y: 1.95 + Math.sin(time * 0.07) * 0.12, z: 15.2, yaw: Math.PI + 0.13 + Math.sin(time * 0.09) * 0.03, pitch: 0.06 }, target: null, targetOk: true, ghost: null, till: null, bob: 0, dt, time });
    };
    void world.load().then(() => {
      if (stopped) return;
      // Quelques clients d'avance, pour ne pas ouvrir sur un magasin vide.
      for (let i = 0; i < 26; i++) { session.state.env.nextCustomer = Math.min(session.state.env.nextCustomer, session.state.env.clock + 4); session.step(); }
      last = performance.now();
      raf = requestAnimationFrame(loop);
      box.classList.add('pret');
    });
    return () => {
      stopped = true;
      live.current = null;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', size);
      world.dispose();
      canvas.remove();
    };
  }, []);

  useEffect(() => {
    wanted.current = { name, city };
    const timer = setTimeout(() => {
      const s = live.current;
      if (!s) return;
      s.state.shop.name = name;
      s.state.shop.city = city;
      s.version++;
    }, 350);
    return () => clearTimeout(timer);
  }, [name, city]);

  return <div className="lib-vitrine" ref={holder} aria-hidden="true" />;
}
