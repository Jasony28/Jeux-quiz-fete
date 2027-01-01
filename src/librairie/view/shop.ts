/** Le magasin : salle, réserve et façade. Reconstruit quand il s'agrandit ou change de nom. */
import { BoxGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, SphereGeometry, type BufferGeometry, type Material, type Texture } from 'three';
import { Kit } from '../../components/character3d/kit';
import type { City } from '../data/cities';
import { BACK, BACK_DOOR, DEPTH, DOOR, HEIGHT, WALL, shopWidth } from '../sim/space';
import { type HouseSpec, Quads, brick, house } from './masonry';
import { C, dots, emoji, fit, glass, glow, mix, outdoor, outdoorMap, paint, rounded, solid, street } from './tools';

/* ---- Images du décor ---------------------------------------------------- */

/** Carreaux de ciment à l'ancienne : octogones crème et cabochons bleus. Discrets, pour laisser la vedette aux produits. */
const tiles = () => paint(512, 512, (g, w) => {
  const s = w / 2;
  g.fillStyle = '#c4b597';
  g.fillRect(0, 0, w, w);
  for (let i = 0; i < 4; i++) {
    const [x, y] = [(i % 2) * s, Math.floor(i / 2) * s];
    const k = s * 0.24;
    g.beginPath();
    for (const [px, py] of [[k, 0], [s - k, 0], [s, k], [s, s - k], [s - k, s], [k, s], [0, s - k], [0, k]]) g.lineTo(x + Math.min(s - 2, Math.max(2, px)), y + Math.min(s - 2, Math.max(2, py)));
    g.closePath();
    g.fillStyle = i % 3 ? '#efe5d0' : '#e9dec6';
    g.fill();
  }
  for (const [x, y] of [[0, 0], [s, 0], [w, 0], [0, s], [s, s], [w, s], [0, w], [s, w], [w, w]]) {
    const r = s * 0.2;
    g.beginPath();
    g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y);
    g.closePath();
    g.fillStyle = (x + y) % w ? '#7f97c4' : '#c98a72';
    g.fill();
  }
}, [1, 1]);

/** Mur : soubassement peint, cimaise et papier rayé. Un mètre de large, toute la hauteur. */
const wallMap = () => paint(256, 794, (g, w, h) => {
  const y = (m: number) => h * (1 - m / HEIGHT);
  g.fillStyle = '#f7edd6';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#efe0c0';
  for (let i = 0; i < 4; i++) g.fillRect((i * w) / 4 + 8, 0, w / 8, y(1.06));
  g.fillStyle = '#2f5fb8';
  g.fillRect(0, y(1.05), w, h);
  for (let i = 0; i < 2; i++) {
    const x = (i * w) / 2;
    g.fillStyle = '#3d6fc9';
    g.fillRect(x + 14, y(0.93), w / 2 - 28, y(0.24) - y(0.93));
    g.strokeStyle = '#1f478f';
    g.lineWidth = 4;
    g.strokeRect(x + 14, y(0.93), w / 2 - 28, y(0.24) - y(0.93));
  }
  g.fillStyle = C.papier;
  g.fillRect(0, y(1.1), w, y(1.03) - y(1.1));
  g.fillStyle = '#1a1d33';
  g.fillRect(0, y(1.1), w, 2);
  g.fillRect(0, y(1.03), w, 3);
  g.fillStyle = C.nuit;
  g.fillRect(0, y(0.12), w, h);
}, [1, 1]);

const concrete = () => paint(256, 256, (g, w, h) => {
  g.fillStyle = '#c6c2b8';
  g.fillRect(0, 0, w, h);
  dots(g, 0, 0, w, h, 23, '#bab6ab', 0.5);
}, [1, 1]);

type Poster = (g: CanvasRenderingContext2D, w: number, h: number) => void;
const POSTERS: Poster[] = [
  (g, w, h) => { g.fillStyle = '#1e6091'; g.fillRect(0, 0, w, h); dots(g, 0, h * 0.5, w, h * 0.5, 20, '#184e77'); g.beginPath(); g.arc(w / 2, h * 0.5, w * 0.34, 0, 7); g.fillStyle = C.jaune; g.fill(); emoji(g, '⛵', w / 2, h * 0.5, w * 0.5); fit(g, 'Capitaine Drache', w * 0.06, h * 0.03, w * 0.88, h * 0.2, { color: '#fff', stroke: C.encre, lines: 2 }); fit(g, 'Le trésor de l’Escaut', w * 0.06, h * 0.83, w * 0.88, h * 0.12, { color: C.jaune, lines: 1 }); },
  (g, w, h) => { g.fillStyle = C.papier; g.fillRect(0, 0, w, h); emoji(g, '🍟', w / 2, h * 0.44, w * 0.66); fit(g, 'Grande fête de la frite', w * 0.07, h * 0.04, w * 0.86, h * 0.17, { color: C.tomate, lines: 2 }); g.fillStyle = C.tomate; g.fillRect(0, h * 0.76, w, h * 0.24); fit(g, 'Samedi, sur la place. Sauce comprise !', w * 0.08, h * 0.79, w * 0.84, h * 0.17, { color: C.papier, lines: 2 }); },
  (g, w, h) => { g.fillStyle = C.jaune; g.fillRect(0, 0, w, h); dots(g, 0, 0, w, h, 22, '#ffe07a'); emoji(g, '📖', w / 2, h * 0.38, w * 0.5); fit(g, 'Ici, on lit… mais on paie d’abord !', w * 0.08, h * 0.62, w * 0.84, h * 0.3, { lines: 3 }); },
  (g, w, h) => { ['#16161a', '#fdda24', '#e4002b'].forEach((c, i) => { g.fillStyle = c; g.fillRect((i * w) / 3, 0, w / 3 + 1, h); }); rounded(g, w * 0.1, h * 0.3, w * 0.8, h * 0.4, 14, C.papier, C.encre, 5); fit(g, 'L’union fait la force. Et la file.', w * 0.14, h * 0.33, w * 0.72, h * 0.34, { lines: 3 }); },
];

/* ---- Construction -------------------------------------------------------- */

export interface ShopView {
  group: Group;
  /** Portes battantes : angle d'ouverture, 0 à 1. */
  swing: (open: number) => void;
  /** Affiche « Ouvert » ou « Fermé ». */
  setOpen: (open: boolean) => void;
  /** Horloge murale, en minutes. */
  setTime: (minute: number) => void;
  dispose: () => void;
}

export function buildShop(size: number, name: string, place: City): ShopView {
  const group = new Group();
  const W = shopWidth(size);
  const trash: (BufferGeometry | Material | Texture)[] = [];
  const own = <T extends BufferGeometry | Material | Texture>(x: T): T => { trash.push(x); return x; };
  const add = (g: BufferGeometry, m: Material, parent: Group = group) => { const mesh = new Mesh(own(g), m); parent.add(mesh); return mesh; };
  const kitInto = (k: Kit, parent: Group = group, mat: Material = solid) => { for (const [look, g] of Object.entries(k.build())) add(g, look === 'mat' ? mat : look === 'glow' ? glow : glass, parent); };
  const textured = (map: Texture, extra = {}) => { const m = own(new MeshLambertMaterial({ map: own(map), fog: false, ...extra })); return m; };

  /* Sols et plafonds */
  const floor = textured(tiles());
  add(new Quads().quad([0, 0, DEPTH], [W, 0, 0], [0, 0, -DEPTH], '#ffffff', [1.25, 1.25]).build(), floor);
  const grey = textured(concrete());
  add(new Quads().quad([BACK.x0, 0, 0], [BACK.x1 - BACK.x0, 0, 0], [0, 0, BACK.z0], '#ffffff').build(), grey);
  const k = new Kit();
  // Plafonds sans ombrage : la lumière des lampes s'y reflète.
  k.add(new BoxGeometry(W + WALL, 0.1, DEPTH + WALL), '#efe5d0', { p: [W / 2, HEIGHT + 0.05, DEPTH / 2] }, 'glow');
  k.add(new BoxGeometry(BACK.x1, 0.1, 4), '#dcd6c9', { p: [BACK.x1 / 2, HEIGHT + 0.05, -2.1] }, 'glow');
  for (let x = 1.9; x < W - 0.5; x += 2.45) k.add(new BoxGeometry(0.16, 0.18, DEPTH), C.boisClair, { p: [x, HEIGHT - 0.09, DEPTH / 2] });

  /* Murs de la salle, côté intérieur */
  const paper = textured(wallMap());
  const inner = new Quads();
  const wall = (x: number, z: number, dx: number, dz: number, y0 = 0, y1 = HEIGHT) => {
    const len = Math.hypot(dx, dz);
    const q = new PlaneGeometry(len, y1 - y0);
    const uv = q.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(len)), (y0 + uv.getY(i) * (y1 - y0)) / HEIGHT);
    q.rotateY(Math.atan2(-dz, dx)).translate(x + dx / 2, (y0 + y1) / 2, z + dz / 2);
    add(q, paper);
  };
  const [d0, d1] = [DOOR.x - DOOR.w / 2, DOOR.x + DOOR.w / 2];
  const [b0, b1] = [BACK_DOOR.x - BACK_DOOR.w / 2, BACK_DOOR.x + BACK_DOOR.w / 2];
  const DOOR_H = 2.3;
  const [win0, win1, sill, head] = [d1 + 0.5, W - 0.45, 0.62, 2.45];
  wall(0, DEPTH, 0, -DEPTH);
  wall(W, 0, 0, DEPTH);
  wall(0, 0, b0, 0);
  wall(b1, 0, W - b1, 0);
  wall(b0, 0, b1 - b0, 0, DOOR_H);
  wall(d0, DEPTH, -d0, 0);
  wall(win0, DEPTH, -(win0 - d1), 0);
  wall(d1, DEPTH, -(d1 - d0), 0, DOOR_H);
  wall(W, DEPTH, -(W - win1), 0);
  wall(win1, DEPTH, -(win1 - win0), 0, 0, sill);
  wall(win1, DEPTH, -(win1 - win0), 0, head);

  /* Réserve : briques chaulées */
  const white = '#ece8df';
  const [bx1, bz0, bz1] = [BACK.x1, BACK.z0, BACK.z1];
  inner.quad([0, 0, bz0], [bx1, 0, 0], [0, HEIGHT, 0], white).quad([0, 0, bz1], [0, 0, bz0 - bz1], [0, HEIGHT, 0], white).quad([bx1, 0, bz0], [0, 0, bz1 - bz0], [0, HEIGHT, 0], white)
    .quad([b0, 0, bz1], [-b0, 0, 0], [0, HEIGHT, 0], white).quad([bx1, 0, bz1], [-(bx1 - b1), 0, 0], [0, HEIGHT, 0], white).quad([b1, DOOR_H, bz1], [-(b1 - b0), 0, 0], [0, HEIGHT - DOOR_H, 0], white);
  const chalk = own(new MeshLambertMaterial({ map: brick().map, vertexColors: true, fog: false }));
  add(inner.build(), chalk);
  // Encadrement de la porte de la réserve et ampoule
  for (const x of [b0, b1]) k.add(new BoxGeometry(0.09, DOOR_H, WALL + 0.06), C.boisFonce, { p: [x, DOOR_H / 2, -WALL / 2] });
  k.add(new BoxGeometry(b1 - b0 + 0.18, 0.1, WALL + 0.06), C.boisFonce, { p: [BACK_DOOR.x, DOOR_H + 0.03, -WALL / 2] });
  k.add(new CylinderGeometry(0.006, 0.006, 0.5, 5), C.noir, { p: [3, HEIGHT - 0.25, -2.1] }).ball('#fff3c4', 0.07, { p: [3, HEIGHT - 0.53, -2.1] }, 'glow');

  /* Suspensions en verre opalin */
  const lamps: [number, number][] = [];
  for (let x = W / (size + 2) / 2 + 0.35; x < W; x += W / (size + 2)) for (const z of [2.2, 5.9]) lamps.push([x, z]);
  for (const [x, z] of lamps) k.add(new CylinderGeometry(0.008, 0.008, 0.42, 5), C.noir, { p: [x, HEIGHT - 0.21, z] }).add(new SphereGeometry(0.155, 16, 12), '#fff6d8', { p: [x, HEIGHT - 0.55, z] }, 'glow').cyl(C.jaune, 0.05, 0.08, 0.06, { p: [x, HEIGHT - 0.4, z] });

  /* Affiches, horloge et panneaux */
  const poster = (i: number, x: number, y: number, z: number, turn: number, w = 0.62, h = 0.86) => {
    const m = textured(paint(372, 516, POSTERS[i % POSTERS.length]));
    const mesh = add(new PlaneGeometry(w, h), m);
    mesh.position.set(x, y, z);
    mesh.rotation.y = turn;
    k.add(new BoxGeometry(w + 0.05, h + 0.05, 0.02), C.encre, { p: [x - Math.sin(turn) * 0.012, y, z - Math.cos(turn) * 0.012], r: [0, turn, 0] });
  };
  poster(0, 0.02, 1.95, 2.5, Math.PI / 2);
  poster(1, 0.02, 1.95, 7.4, Math.PI / 2, 0.55, 0.76);
  poster(2, W - 0.02, 1.98, 3, -Math.PI / 2);
  poster(3, W - 0.02, 1.98, 5.9, -Math.PI / 2, 0.55, 0.76);
  const reserve = add(new PlaneGeometry(0.8, 0.2), textured(paint(512, 128, (g, w, h) => { rounded(g, 5, 5, w - 10, h - 10, 24, C.papier, C.cobalt, 10); fit(g, 'Réserve', 30, 14, w - 60, h - 28, { color: C.cobalt, lines: 1 }); }), { transparent: true }));
  reserve.position.set(BACK_DOOR.x, DOOR_H + 0.3, 0.02);
  // Horloge : la vraie heure du jeu.
  const clock = new Group();
  clock.position.set(Math.min(W - 1, 2.9), 2.45, 0.03);
  group.add(clock);
  const dial = new Kit().add(new CylinderGeometry(0.25, 0.25, 0.05, 32).rotateX(Math.PI / 2), C.encre).add(new CylinderGeometry(0.22, 0.22, 0.06, 32).rotateX(Math.PI / 2), C.papier);
  for (let i = 0; i < 12; i++) dial.add(new BoxGeometry(i % 3 ? 0.012 : 0.02, i % 3 ? 0.03 : 0.05, 0.005), C.encre, { p: [Math.sin((i * Math.PI) / 6) * 0.185, Math.cos((i * Math.PI) / 6) * 0.185, 0.033], r: [0, 0, (-i * Math.PI) / 6] });
  kitInto(dial, clock);
  const hand = (len: number, w: number, c: string) => { const h = new Group(); h.position.z = 0.04; kitInto(new Kit().add(new BoxGeometry(w, len, 0.008), c, { p: [0, len / 2 - 0.02, 0] }), h); clock.add(h); return h; };
  const [hourHand, minuteHand] = [hand(0.13, 0.022, C.encre), hand(0.19, 0.014, C.tomate)];

  /* Vitrine et porte */
  const f = new Kit();
  const zf = DEPTH + WALL / 2;
  const beam = (w: number, h: number, x: number, y: number, d = WALL + 0.04) => f.add(new BoxGeometry(w, h, d), C.cobalt, { p: [x, y, zf] });
  beam(win1 - win0 + 0.16, 0.1, (win0 + win1) / 2, sill);
  beam(win1 - win0 + 0.16, 0.1, (win0 + win1) / 2, head);
  const panes = Math.max(2, Math.round((win1 - win0) / 1.7));
  for (let i = 0; i <= panes; i++) beam(0.07, head - sill, win0 + ((win1 - win0) * i) / panes, (sill + head) / 2);
  f.add(new BoxGeometry(win1 - win0, 0.05, WALL + 0.3), C.boisClair, { p: [(win0 + win1) / 2, sill + 0.03, DEPTH - 0.06] });
  for (const x of [d0, d1]) beam(0.1, DOOR_H, x, DOOR_H / 2);
  beam(DOOR.w + 0.2, 0.1, DOOR.x, DOOR_H);
  beam(DOOR.w, 0.05, DOOR.x, 0.005, WALL + 0.02);
  kitInto(f, group, outdoor);
  const pane = own(new MeshLambertMaterial({ color: '#cfe8f5', transparent: true, opacity: 0.13, depthWrite: false, side: DoubleSide }));
  const sheet = add(new PlaneGeometry(win1 - win0, head - sill), pane);
  sheet.position.set((win0 + win1) / 2, (sill + head) / 2, zf);
  // Lettres peintes sur la vitre, lisibles des deux côtés.
  const letters = own(new MeshBasicMaterial({ map: own(paint(1024, 160, (g, w, h) => fit(g, 'Journaux · Bonbons · Papeterie', 10, 10, w - 20, h - 20, { color: C.papier, stroke: C.nuit, strokeWidth: 12, lines: 1 }))), transparent: true, depthWrite: false }));
  for (const s of [1, -1]) { const l = add(new PlaneGeometry(2.6, 0.406), letters); l.position.set((win0 + win1) / 2, head - 0.62, zf + s * 0.012); l.rotation.y = s > 0 ? 0 : Math.PI; }

  const leaves = [-1, 1].map((s) => {
    const leaf = new Group();
    leaf.position.set(DOOR.x + s * (DOOR.w / 2 - 0.05), 0, zf);
    group.add(leaf);
    const w = DOOR.w / 2 - 0.06;
    const l = new Kit();
    const bar = (bw: number, bh: number, x: number, y: number) => l.add(new BoxGeometry(bw, bh, 0.05), C.cobalt, { p: [-s * x, y, 0] });
    bar(0.07, DOOR_H - 0.08, 0.035, DOOR_H / 2); bar(0.07, DOOR_H - 0.08, w - 0.035, DOOR_H / 2); bar(w, 0.09, w / 2, DOOR_H - 0.09); bar(w, 0.3, w / 2, 0.19);
    l.add(new CylinderGeometry(0.013, 0.013, 0.42, 8), C.jaune, { p: [-s * (w - 0.04), 1.1, 0.06] }).add(new CylinderGeometry(0.013, 0.013, 0.42, 8), C.jaune, { p: [-s * (w - 0.04), 1.1, -0.06] });
    kitInto(l, leaf, outdoor);
    const g = add(new PlaneGeometry(w - 0.12, DOOR_H - 0.5), pane, leaf);
    g.position.set((-s * w) / 2, DOOR_H / 2 + 0.1, 0);
    return leaf;
  });
  // Petite cloche au-dessus de la porte
  k.cone(C.jaune, 0.06, 0.09, { p: [DOOR.x, DOOR_H - 0.12, DEPTH - 0.06] }).ball(C.boisFonce, 0.018, { p: [DOOR.x, DOOR_H - 0.175, DEPTH - 0.06] });

  /* Panneau Ouvert / Fermé, à côté de la porte, des deux côtés du mur */
  const board = (open: boolean) => own(textured(paint(384, 256, (g, w, h) => {
    rounded(g, 8, 8, w - 16, h - 16, 34, open ? C.vert : C.tomate, C.papier, 12);
    fit(g, open ? 'Ouvert' : 'Fermé', 30, 24, w - 60, h * 0.56, { color: C.papier, lines: 1 });
    fit(g, open ? 'Entrez donc !' : 'On revient à tantôt', 36, h * 0.64, w - 72, h * 0.24, { color: C.papier, lines: 1 });
  }), { transparent: true }));
  const [openMat, closedMat] = [board(true), board(false)];
  const signs = [[DEPTH - 0.02, Math.PI], [DEPTH + WALL + 0.02, 0]].map(([z, r]) => {
    const m = add(new PlaneGeometry(0.42, 0.28), closedMat);
    m.position.set(d1 + 0.27, 1.55, z);
    m.rotation.y = r;
    return m;
  });
  kitInto(k);

  /* Façade */
  const q = new Quads();
  const color = place.facades[0];
  const z1 = DEPTH + WALL;
  const face = (x0: number, x1: number, y0: number, y1: number) => q.quad([x0, y0, z1], [x1 - x0, 0, 0], [0, y1 - y0, 0], color);
  const G = 3.25;
  face(-WALL, d0, 0, G); face(d1, win0, 0, G); face(win1, W + WALL, 0, G); face(win0, win1, 0, sill); face(win0, win1, head, G); face(d0, d1, DOOR_H, G);
  // Tableaux de la porte et de la vitrine
  const jamb = mix(color, '#000000', 0.15);
  q.quad([d0, 0, DEPTH], [0, 0, WALL], [0, DOOR_H, 0], jamb).quad([d1, 0, z1], [0, 0, -WALL], [0, DOOR_H, 0], jamb).quad([win0, sill, DEPTH], [0, 0, WALL], [0, head - sill, 0], jamb).quad([win1, sill, z1], [0, 0, -WALL], [0, head - sill, 0], jamb);
  const out = new Kit();
  const [litGlass, darkGlass] = [new Kit(), new Kit()];
  const parts = Math.max(1, Math.round((W + 2 * WALL) / 7.5));
  const pw = (W + 2 * WALL) / parts;
  const specs: HouseSpec[] = Array.from({ length: parts }, (_, i) => ({ x: -WALL + pw * (i + 0.5), z: z1, w: pw, floors: 2, color: i % 2 ? place.facades[1] : color, face: 1, seed: `chez-nous-${i}`, steps: i % 2 === 0, from: G }));
  for (const s of specs) house(q, out, litGlass, darkGlass, s);
  out.add(new BoxGeometry(W + 2 * WALL + 0.06, 0.16, 0.14), C.papier, { p: [W / 2, G + 0.02, z1 + 0.05] });
  out.add(new BoxGeometry(W + 2 * WALL, 0.45, 0.05), '#6d6a70', { p: [W / 2, 0.02, z1 + 0.01] });
  add(q.build(), brick());
  kitInto(out, group, outdoor);
  add(litGlass.build().mat!, windowLit);
  add(darkGlass.build().mat!, windowDark);

  // Enseigne émaillée
  const signW = Math.min(W - 0.4, 6.4);
  const enamel = outdoorMap(own(paint(1536, Math.round((1536 * 0.62) / signW), (g, w, h) => {
    rounded(g, 6, 6, w - 12, h - 12, h * 0.16, C.cobalt, C.papier, h * 0.05);
    rounded(g, h * 0.14, h * 0.14, w - h * 0.28, h * 0.72, h * 0.1, undefined, C.jaune, h * 0.025);
    fit(g, name, h * 0.4, h * 0.16, w - h * 0.8, h * 0.68, { color: C.papier, stroke: C.nuit, strokeWidth: h * 0.07, lines: 1 });
  })), { transparent: true });
  trash.push(enamel);
  const sign = add(new PlaneGeometry(signW, 0.62), enamel);
  sign.position.set(W / 2, 2.9, z1 + 0.13);
  const back = new Kit().add(new BoxGeometry(signW - 0.02, 0.6, 0.1), C.nuit, { p: [W / 2, 2.9, z1 + 0.07] });
  // Store rayé au-dessus de la vitrine
  const n = Math.round((win1 - win0 + 0.3) / 0.28);
  const sw = (win1 - win0 + 0.3) / n;
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? C.papier : C.cobalt;
    const x = win0 - 0.15 + sw * (i + 0.5);
    back.add(new BoxGeometry(sw, 0.02, 1), c, { p: [x, 2.42, z1 + 0.46], r: [0.34, 0, 0] });
    back.add(new CylinderGeometry(sw / 2, sw / 2, 0.02, 12, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), c, { p: [x, 2.24, z1 + 0.935] });
  }
  kitInto(back, group, outdoor);

  return {
    group,
    swing: (open) => { leaves[0].rotation.y = open * 1.45; leaves[1].rotation.y = -open * 1.45; },
    setOpen: (open) => { for (const s of signs) s.material = open ? openMat : closedMat; },
    setTime: (minute) => { hourHand.rotation.z = (-minute / 720) * Math.PI * 2; minuteHand.rotation.z = (-(minute % 60) / 60) * Math.PI * 2; },
    dispose: () => { street.delete(enamel); trash.forEach((x) => x.dispose()); },
  };
}

/** Vitres des étages : sombres le jour, et pour certaines allumées le soir. */
export const windowLit = new MeshBasicMaterial({ color: '#3c4a6b' });
export const windowDark = new MeshBasicMaterial({ color: '#2f3b58' });
