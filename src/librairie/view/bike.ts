/** Le vélo cargo du coursier, garé devant la façade. Ses cartons montrent ce qui est déjà déposé. */
import { BoxGeometry, type BufferGeometry, CylinderGeometry, Group, Mesh, PlaneGeometry, TorusGeometry } from 'three';
import { Kit } from '../../components/character3d/kit';
import { BIKE } from '../sim/space';
import { C, fit, emoji, mix, outdoor, outdoorMap, paint, rounded, street } from './tools';

const WHEEL = 0.3;
/** Un tube entre deux points du plan du vélo. */
const bar = (k: Kit, color: string, [x0, y0]: [number, number], [x1, y1]: [number, number], r = 0.022, z = 0) => {
  const len = Math.hypot(x1 - x0, y1 - y0);
  k.add(new CylinderGeometry(r, r, len, 8), color, { p: [(x0 + x1) / 2, (y0 + y1) / 2, z], r: [0, 0, Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2] });
};

export interface BikeView { group: Group; /** Cartons dans le bac, de 0 à 3. */ load: (n: number) => void; dispose: () => void }

export function buildBike(): BikeView {
  const group = new Group();
  group.position.set(BIKE.x, 0, BIKE.z);
  const k = new Kit();
  const frame = '#d8392b';
  // Roues : l'arrière à droite (+x), deux petites de chaque côté du bac.
  const wheel = (x: number, z: number, r: number) => {
    k.add(new TorusGeometry(r, 0.026, 7, 26), C.encre, { p: [x, r + 0.02, z] }).add(new CylinderGeometry(0.035, 0.035, 0.07, 10).rotateX(Math.PI / 2), C.metal, { p: [x, r + 0.02, z] });
    for (let i = 0; i < 6; i++) k.add(new BoxGeometry(0.009, r * 2, 0.009), '#b9c0cb', { p: [x, r + 0.02, z], r: [0, 0, (i * Math.PI) / 6] });
  };
  wheel(0.86, 0, WHEEL);
  wheel(-0.62, 0.37, 0.24);
  wheel(-0.62, -0.37, 0.24);
  // Cadre, selle et guidon.
  bar(k, frame, [0.86, WHEEL], [0.56, 0.3], 0.02); bar(k, frame, [0.56, 0.3], [0.64, 0.84], 0.026); bar(k, frame, [0.86, WHEEL], [0.62, 0.72], 0.016);
  bar(k, frame, [0.56, 0.3], [0.02, 0.42], 0.03); bar(k, frame, [0.02, 0.42], [0.1, 1], 0.024); bar(k, frame, [0.08, 0.78], [0.6, 0.62], 0.024);
  k.add(new BoxGeometry(0.26, 0.05, 0.15), C.encre, { p: [0.66, 0.88, 0] }).add(new CylinderGeometry(0.014, 0.014, 0.56, 8).rotateX(Math.PI / 2), C.metal, { p: [0.11, 1.02, 0] });
  for (const s of [-1, 1]) k.add(new CylinderGeometry(0.02, 0.02, 0.12, 8).rotateX(Math.PI / 2), C.boisFonce, { p: [0.11, 1.02, s * 0.25] });
  k.add(new CylinderGeometry(0.075, 0.075, 0.02, 16).rotateX(Math.PI / 2), C.metal, { p: [0.56, 0.3, 0.04] }).add(new BoxGeometry(0.02, 0.26, 0.02), C.metal, { p: [0.56, 0.3, 0.07], r: [0, 0, 0.5] });
  k.add(new BoxGeometry(0.1, 0.02, 0.07), C.encre, { p: [0.5, 0.19, 0.12] }).add(new BoxGeometry(0.1, 0.02, 0.07), C.encre, { p: [0.62, 0.41, -0.06] });
  // Porte-bagages et sonnette.
  k.add(new BoxGeometry(0.34, 0.02, 0.18), C.metal, { p: [0.95, 0.68, 0] }).add(new CylinderGeometry(0.03, 0.03, 0.03, 10), C.jaune, { p: [0.11, 1.05, 0.14] });
  // Bac en bois, ouvert sur le dessus.
  const [bx, by, bw, bh, bd] = [-0.56, 0.36, 0.98, 0.42, 0.66];
  const wood = '#c68b4e';
  k.add(new BoxGeometry(bw, 0.03, bd), mix(wood, '#000000', 0.25), { p: [bx, by, 0] });
  for (const s of [-1, 1]) {
    k.add(new BoxGeometry(bw, bh, 0.025), wood, { p: [bx, by + bh / 2, (s * bd) / 2] }).add(new BoxGeometry(0.025, bh, bd), wood, { p: [bx + (s * bw) / 2, by + bh / 2, 0] });
    k.add(new BoxGeometry(bw + 0.05, 0.03, 0.05), C.boisFonce, { p: [bx, by + bh, (s * bd) / 2] }).add(new BoxGeometry(0.05, 0.03, bd + 0.05), C.boisFonce, { p: [bx + (s * bw) / 2, by + bh, 0] });
  }
  // Béquille.
  for (const s of [-1, 1]) k.add(new CylinderGeometry(0.012, 0.012, 0.3, 6), C.metal, { p: [0.3, 0.15, s * 0.1], r: [s * 0.3, 0, 0] });
  const trash: { dispose: () => void }[] = [];
  const own = <T extends { dispose: () => void }>(x: T): T => { trash.push(x); return x; };
  const body = own(k.build().mat!) as BufferGeometry;
  group.add(new Mesh(body, outdoor));

  const sign = own(outdoorMap(own(paint(512, 190, (g, w, h) => { rounded(g, 5, 5, w - 10, h - 10, 22, C.papier, C.encre, 8); emoji(g, '🚲', h * 0.55, h * 0.53, h * 0.62); fit(g, 'Le coursier du quartier', h * 1.05, h * 0.14, w - h * 1.25, h * 0.72, { color: C.tomate, lines: 2 }); })), { transparent: true }));
  const plate = own(new PlaneGeometry(0.82, 0.304));
  for (const s of [-1, 1]) { const m = new Mesh(plate, sign); m.position.set(bx, by + bh / 2, s * (bd / 2 + 0.016)); m.rotation.y = s > 0 ? 0 : Math.PI; group.add(m); }

  const carton = own(new Kit().add(new BoxGeometry(0.4, 0.3, 0.3), C.carton, { p: [0, 0.15, 0] }).add(new BoxGeometry(0.06, 0.302, 0.302), '#e6cf9f', { p: [0, 0.151, 0] }).build().mat!) as BufferGeometry;
  const loads = [[bx - 0.24, 0.39, -0.12], [bx + 0.22, 0.39, 0.1], [bx, 0.69, 0]].map(([x, y, z], i) => { const m = new Mesh(carton, outdoor); m.position.set(x, y, z); m.rotation.y = i * 0.12 - 0.1; m.visible = false; group.add(m); return m; });
  return {
    group,
    load: (n) => loads.forEach((m, i) => { m.visible = i < n; }),
    dispose: () => { street.delete(sign); trash.forEach((x) => x.dispose()); },
  };
}
