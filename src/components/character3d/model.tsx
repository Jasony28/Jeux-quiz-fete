import {
  BufferGeometry, CapsuleGeometry, CircleGeometry, Color, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, LatheGeometry, type Material, Matrix4, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, MeshPhongMaterial, PlaneGeometry, RingGeometry, SphereGeometry, type Texture, Vector2, Vector3,
} from 'three';
import { getItem } from '../../config/shop';
import { DEFAULT_LOOK, faceMode } from '../../utils/look';
import { BACKS, BEARDS, BOTTOMS, EYES, FLOAT_SPOTS, GLASSES, MOUTHS, NECKS, TOPS } from '../characterArt';
import type { CharacterPlayer, Pose } from '../characterFrame';
import { avatarEmoji } from '../ui';
import { Kit } from './kit';
import { BACKS3, HAIR3, HATS3, KEEP_HAIR, SHOES3 } from './pieces';
import { artTexture, clothesTexture, emojiTexture, glowTexture, photoTexture } from './textures';

/* Matières communes à tous les personnages. */
const solid = new MeshPhongMaterial({ vertexColors: true, shininess: 40, specular: 0x2a2a2a });
const glow = new MeshBasicMaterial({ vertexColors: true });
const glass = new MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.25, shininess: 120, specular: 0xffffff, depthWrite: false });
const beam = new MeshBasicMaterial({ color: 0xfff3b8, transparent: true, opacity: 0.13, depthWrite: false, side: DoubleSide });
const shadow = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false });
const MATERIALS = { mat: solid, glow, glass };

/** Repère des dessins 2D → repère 3D du corps. */
const wx = (px: number) => (px - 100) / 50;
const wy = (py: number) => (284 - py) / 50;
const HEAD_Y = wy(88);
const HEAD = 0.92;
/** Zone des dessins utilisée pour les habits. */
const CLOTHES = [40, 120, 120, 160] as const;

export interface Model {
  root: Group;
  /** Articulations, pour qui veut animer le personnage autrement (la librairie le fait marcher). */
  bones: Record<'body' | 'head' | 'armR' | 'armL' | 'legR' | 'legL', Group>;
  animate: (t: number, pose: Pose, yaw: number) => void;
  dispose: () => void;
}

type Grid = (x: number, y: number, layer: number) => [number, number, number];
/**
 * Image découpée, posée sur une surface courbe et empilée en couches : ça donne une vraie épaisseur
 * (lunettes, barbe, colliers, ailes, objets) pour le prix d'une seule pièce.
 */
function decal([x0, y0, w, h]: readonly number[], map: Grid, layers: number, cols = 14, rows = 8): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  for (let l = 0; l < layers; l++) {
    const start = pos.length / 3;
    const shade = l === layers - 1 ? 1 : 0.62;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const [u, v] = [i / cols, j / rows];
        pos.push(...map(x0 + u * w, y0 + v * h, l));
        uv.push(u, 1 - v);
        color.push(shade, shade, shade);
        if (i < cols && j < rows) {
          const a = start + j * (cols + 1) + i;
          index.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2);
        }
      }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new Float32BufferAttribute(color, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Image des habits projetée de face sur une forme du corps. `half` : 0 = haut, 1 = bas. */
function projectClothes(g: BufferGeometry, half: 0 | 1, dx = 0, dy = 0) {
  const p = g.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const u = Math.min(0.995, Math.max(0.005, ((p.getX(i) + dx) * 50 + 60) / 120));
    uv[i * 2] = (u + half) / 2;
    uv[i * 2 + 1] = 1 - Math.min(1, Math.max(0, (164 - (p.getY(i) + dy) * 50) / 160));
  }
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return g;
}

export async function buildModel(player: CharacterPlayer): Promise<Model> {
  const look = { ...DEFAULT_LOOK, ...player.character?.look };
  const gear = player.character?.gear ?? {};
  const face = faceMode(player.character?.look, !!player.photo);
  const { skin, hairColor } = look;
  const topId = gear.haut ?? 'haut-uni';
  const bottomId = gear.bas ?? 'bas-jean';
  const top = TOPS[topId] ?? {};
  const bottom = BOTTOMS[bottomId] ?? BOTTOMS['bas-jean'];
  const base = top.base ?? player.color;
  const topEmoji = getItem(topId)?.emoji;
  const heldEmoji = getItem(gear.main)?.emoji;
  const petEmoji = getItem(gear.animal)?.emoji;
  const fxEmoji = getItem(gear.effet)?.emoji;
  const drawn = face === 'dessin';
  const beard = drawn ? BEARDS[look.beard] : null;
  const redNose = gear.lunettes === 'lunettes-clown' || gear.lunettes === 'lunettes-renne';
  const glassesId = gear.lunettes && !redNose ? gear.lunettes : drawn && look.vue !== 'aucune' && !redNose ? look.vue : null;
  const wings = gear.dos && !BACKS3[gear.dos] ? gear.dos : null;

  const FACE = [58, 64, 84, 72] as const;
  const GLASSES_BOX = [46, 66, 108, 80] as const;
  const BEARD_BOX = [46, 86, 108, 94] as const;
  const NECK_BOX = [58, 126, 84, 82] as const;
  const WING_BOX = [-2, 76, 104, 156] as const;
  const optional = <T,>(on: unknown, make: () => Promise<T>) => (on ? make() : Promise.resolve(null));
  const [clothes, faceTex, photoTex, avatarTex, beardTex, glassesTex, neckTex, wingTex, heldTex, petTex, fxTex, auraTex] = await Promise.all([
    clothesTexture(`clothes:${topId}:${base}:${bottomId}:${bottom.shape ? skin : ''}`,
      <><rect x="0" y="0" width="200" height="300" fill={base} />{top.deco}{topEmoji && <text x="100" y="188" textAnchor="middle" fontSize="33">{topEmoji}</text>}{top.front}</>,
      <><rect x="0" y="0" width="200" height="300" fill={bottom.fill} />{bottom.deco}{bottom.shape === 'short' && <rect x="0" y="236" width="200" height="60" fill={skin} />}</>, CLOTHES),
    optional(drawn, () => artTexture(`face:${look.eyes}:${look.mouth}`, <><circle cx="69" cy="106" r="7" fill="#ff5d5d" opacity=".25" /><circle cx="131" cy="106" r="7" fill="#ff5d5d" opacity=".25" />{EYES[look.eyes]}{MOUTHS[look.mouth]}</>, FACE, 384)),
    optional(face === 'photo', () => photoTexture(player.photo!)),
    optional(face === 'avatar', () => emojiTexture(avatarEmoji(player.avatar))),
    optional(beard, () => artTexture(`beard:${look.beard}:${hairColor}`, beard!(hairColor), BEARD_BOX, 256)),
    optional(glassesId, () => artTexture(`glasses:${glassesId}`, GLASSES[glassesId!], GLASSES_BOX, 384)),
    optional(gear.cou, () => artTexture(`neck:${gear.cou}`, NECKS[gear.cou!], NECK_BOX, 256)),
    // Une seule moitié : l'autre aile est son miroir.
    optional(wings, () => artTexture(`wings:${wings}`, BACKS[wings!], WING_BOX, 256)),
    optional(heldEmoji, () => emojiTexture(heldEmoji!)),
    optional(petEmoji, () => emojiTexture(petEmoji!)),
    optional(fxEmoji, () => emojiTexture(fxEmoji!)),
    optional(gear.effet === 'effet-dore', glowTexture),
  ]);

  const root = new Group();
  const body = new Group();
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const instanced: InstancedMesh[] = [];
  const mesh = (parent: Group, g: BufferGeometry, m: Material) => {
    geometries.push(g);
    const out = new Mesh(g, m);
    parent.add(out);
    return out;
  };
  const own = <M extends Material>(m: M) => { materials.push(m); return m; };
  const kit = (parent: Group, fill: (k: Kit) => unknown) => {
    const k = new Kit();
    fill(k);
    for (const [name, g] of Object.entries(k.build())) mesh(parent, g, MATERIALS[name as keyof typeof MATERIALS]);
  };
  const cut = (map: Texture) => own(new MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.35, alphaToCoverage: true, side: DoubleSide }));
  const group = (parent: Group, x = 0, y = 0, z = 0) => { const g = new Group(); g.position.set(x, y, z); parent.add(g); return g; };
  root.add(body);
  mesh(root, new CircleGeometry(1.1, 28).rotateX(-Math.PI / 2).translate(0, 0.01, 0), shadow);

  /* Corps */
  const cloth = own(new MeshLambertMaterial({ map: clothes }));
  const torso = new LatheGeometry([[0, 1.48], [0.6, 1.5], [0.7, 1.6], [0.66, 2.1], [0.6, 2.6], [0.45, 2.88], [0.2, 3]].map(([x, y]) => new Vector2(x, y)), 30);
  torso.scale(1, 1, 0.78);
  torso.computeVertexNormals();
  mesh(body, projectClothes(torso, 0), cloth);
  kit(body, (k) => k.cyl(skin, 0.24, 0.26, 0.4, { p: [0, 3.02, 0] }));
  const legs = [1, -1].map((side) => {
    const leg = group(body, side * 0.29, 1.55, 0);
    if (bottom.shape === 'skirt') kit(leg, (k) => k.pill(skin, 0.19, 1, { p: [0, -0.68, 0] }));
    else mesh(leg, projectClothes(new CapsuleGeometry(0.255, 0.95, 5, 18).translate(0, -0.68, 0), 1, side * 0.29, 1.55), cloth);
    const foot = group(leg, side * 0.03, -1.55, 0);
    foot.rotation.y = side * 0.2;
    foot.scale.x = side;
    kit(foot, SHOES3[gear.pieds ?? ''] ?? SHOES3.base);
    return leg;
  });
  if (bottom.shape === 'skirt') {
    const skirt = new LatheGeometry([[0.55, 1.66], [0.7, 1.5], [1.02, 0.88], [0.96, 0.88], [0.62, 1.5]].map(([x, y]) => new Vector2(x, y)), 30);
    skirt.scale(1, 1, 0.85);
    skirt.computeVertexNormals();
    const m = own(new MeshLambertMaterial({ map: clothes, side: DoubleSide }));
    mesh(body, projectClothes(skirt, 1), m);
  }
  const sleeve = top.sleeve ?? base;
  const arms = [1, -1].map((side) => {
    const arm = group(body, side * 0.56, 2.68, 0);
    kit(arm, (k) => {
      k.pill(sleeve, 0.175, 0.62, { p: [0, -0.4, 0] }).ball(skin, 0.2, { p: [0, -0.98, 0] });
      if (topId === 'haut-armure') k.ball('#ffe08a', 0.32, { p: [0, 0, 0], s: [1, 0.8, 1] });
    });
    return arm;
  });
  if (heldTex) {
    const held = group(arms[0], 0.12, -1.02, 0.28);
    held.rotation.z = -0.5;
    mesh(held, decal([-0.55, -0.55, 1.1, 1.1], (x, y, l) => [x + 0.2, 0.2 - y, l * 0.025], 6, 1, 1), cut(heldTex));
  }
  if (neckTex) {
    mesh(body, decal(NECK_BOX, (x, y, l) => {
      const a = wx(x) / 0.72;
      const out = 1 + l * 0.022;
      const slim = 0.7 - 0.25 * Math.max(0, wy(y) - 2.6);
      return [Math.sin(a) * slim * out, wy(y), Math.cos(a) * slim * 0.82 * out + 0.02];
    }, 5), cut(neckTex));
    if (gear.cou === 'cou-echarpe' || gear.cou === 'cou-rayee') kit(body, (k) => k.ring(gear.cou === 'cou-rayee' ? '#1f8a62' : '#d23c48', 0.42, 0.17, { p: [0, 2.94, 0] }));
  }
  const wingPair: Group[] = [];
  if (wingTex) {
    const m = cut(wingTex);
    for (const side of [1, -1]) {
      const w = group(body, 0, 0, -0.55);
      w.scale.x = side;
      mesh(w, decal(WING_BOX, (x, y, l) => [wx(x) * 1.15, wy(y), (l - 3) * 0.025], 4, 4, 4), m);
      wingPair.push(w);
    }
  } else if (gear.dos) kit(body, BACKS3[gear.dos]);

  /* Tête */
  const head = group(body, 0, HEAD_Y, 0);
  head.scale.setScalar(HEAD);
  const hat = HATS3[gear.tete ?? ''];
  if (drawn) {
    const power = look.shape === 'carre' ? 2.3 : 2;
    const skull = group(head);
    if (look.shape === 'ovale') skull.scale.set(0.93, 1.06, 0.97);
    const surface = (x: number, y: number, r: number) => Math.max(0.05, r ** power - Math.abs(x) ** power - Math.abs(y) ** power) ** (1 / power);
    const ball = new SphereGeometry(1, 36, 28);
    if (power !== 2) {
      const p = ball.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
        const n = (Math.abs(x) ** power + Math.abs(y) ** power + Math.abs(z) ** power) ** (1 / power);
        p.setXYZ(i, x / n, y / n, z / n);
      }
      ball.computeVertexNormals();
    }
    const noseColor = `#${new Color(skin).lerp(new Color('#c0402a'), 0.18).getHexString()}`;
    kit(skull, (k) => k.add(ball, skin).ball(skin, 0.2, { p: [1, -0.08, 0], s: [0.7, 1, 0.8] }).ball(skin, 0.2, { p: [-1, -0.08, 0], s: [0.7, 1, 0.8] })
      .ball(redNose ? '#f0302c' : noseColor, redNose ? 0.26 : 0.12, { p: [0, -0.24, redNose ? 1.08 : 1] }));
    mesh(skull, decal(FACE, (x, y) => { const [X, Y] = [(x - 100) / 46, (88 - y) / 46]; return [X, Y, surface(X, Y, 1.015)]; }, 1, 22, 20),
      own(new MeshLambertMaterial({ map: faceTex!, transparent: true, depthWrite: false })));
    if (beardTex) {
      const long = look.beard === 'moustache' ? 0.012 : 0.03;
      mesh(skull, decal(BEARD_BOX, (x, y, l) => {
        const [X, Y] = [(x - 100) / 46, (88 - y) / 46];
        return [X * (1 + l * 0.012), Y - l * 0.01, surface(Math.min(0.98, Math.max(-0.98, X)), Math.max(-0.72, Y), 1.03) + l * long];
      }, 7, 20, 18), cut(beardTex));
    }
    const hair = HAIR3[look.hair];
    const mane = group(head);
    if (power !== 2) mane.scale.setScalar(1.05);
    kit(mane, (k) => { hair.base?.(k, hairColor); if (!hat || KEEP_HAIR.has(gear.tete!)) hair.top?.(k, hairColor); });
  } else if (photoTex) {
    kit(head, (k) => k.ball(hairColor, 1.01).hoop(player.color, 1.0, 0.07, { p: [0, 0, 0.22] }, Math.PI * 2));
    const disc = new RingGeometry(0.001, 0.97, 44, 10);
    const p = disc.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sqrt(1.07 ** 2 - p.getX(i) ** 2 - p.getY(i) ** 2));
    mesh(head, disc, own(new MeshBasicMaterial({ map: photoTex })));
    if (redNose) kit(head, (k) => k.ball('#f0302c', 0.24, { p: [0, -0.2, 1.12] }));
  } else if (avatarTex) {
    mesh(head, decal([-1.2, -1.2, 2.4, 2.4], (x, y, l) => [x, -y, (l - 6) * 0.05], 12, 1, 1), cut(avatarTex));
    if (redNose) kit(head, (k) => k.ball('#f0302c', 0.22, { p: [0, -0.2, 0.45] }));
  }
  if (glassesTex) {
    const flat = face === 'avatar';
    mesh(head, decal(GLASSES_BOX, (x, y, l) => {
      const a = (x - 100) / 46 / 1.14;
      return flat ? [(x - 100) / 46, (88 - y) / 46, 0.4 + l * 0.02] : [Math.sin(a) * (1.13 + l * 0.018), (88 - y) / 46, Math.cos(a) * (1.13 + l * 0.018)];
    }, 5, 20, 2), cut(glassesTex));
  }
  if (hat) kit(head, hat);

  /* Animal et effets : ils ne suivent pas la danse. */
  const pet = petTex ? group(root, -1.62, 0.55, 0.5) : null;
  if (pet) mesh(pet, decal([-0.65, -0.65, 1.3, 1.3], (x, y, l) => [x, -y, l * 0.035], 7, 1, 1), cut(petTex!));
  let floats: InstancedMesh | null = null;
  if (fxTex) {
    floats = new InstancedMesh(new PlaneGeometry(0.55, 0.55), own(new MeshBasicMaterial({ map: fxTex, alphaTest: 0.35, alphaToCoverage: true, side: DoubleSide })), FLOAT_SPOTS.length);
    floats.frustumCulled = false;
    geometries.push(floats.geometry);
    instanced.push(floats);
    root.add(floats);
  }
  let aura: Group | null = null;
  if (gear.effet === 'effet-projecteur') mesh(root, new LatheGeometry([new Vector2(0.4, 6.4), new Vector2(1.9, 0.03)], 32), beam);
  if (gear.effet === 'effet-arcenciel') kit(root, (k) => ['#ff6b62', '#ffb14a', '#ffe36e', '#6fd39a', '#6cb8e6', '#a98be0'].forEach((c, i) => {
    const r = 1.98 - i * 0.14;
    k.hoop(c, r, 0.075, { p: [0, 3, -0.9] });
    for (const s of [1, -1]) k.cyl(c, 0.075, 0.075, 3, { p: [s * r, 1.5, -0.9] });
  }));
  if (auraTex) {
    mesh(root, new PlaneGeometry(4.6, 7).translate(0, 2.9, -1.2), own(new MeshBasicMaterial({ map: auraTex, transparent: true, depthWrite: false })));
    aura = group(root);
    kit(aura, (k) => { for (let i = 0; i < 9; i++) k.star('#ffcf5c', 0.16, { p: [Math.sin(i * 0.7) * 1.75, 0.6 + i * 0.6, Math.cos(i * 0.7) * 1.4] }, 'glow'); });
  }

  const [armR, armL] = arms;
  const [legR, legL] = legs;
  const matrix = new Matrix4();
  const size = new Vector3();
  const dance = gear.danse ?? 'danse-saut';
  const animate: Model['animate'] = (t, pose, yaw) => {
    const w = (hz: number, phase = 0) => Math.sin(t * hz * Math.PI * 2 + phase);
    body.position.set(0, 0, 0);
    body.rotation.set(0, 0, 0);
    body.scale.set(1, 1, 1);
    head.rotation.set(0, 0, w(0.2) * 0.05);
    armR.rotation.set(-0.25, 0, 0.5);
    armL.rotation.set(0, 0, -0.32 - w(0.3) * 0.05);
    legR.rotation.set(0, 0, 0);
    legL.rotation.set(0, 0, 0);
    root.rotation.y = yaw;
    if (pose === 'repos') body.scale.y = 1 + w(0.32) * 0.008;
    else if (pose === 'bravo') {
      const jump = Math.abs(w(0.75));
      body.position.y = jump * 0.22;
      armR.rotation.z = 2.5 + w(3) * 0.25;
      armL.rotation.z = -2.5 + w(3) * 0.25;
    } else DANCES[dance]?.({ t, w, body, head, armR, armL, legR, legL });
    wingPair.forEach((g, i) => { g.rotation.y = (i ? -1 : 1) * (0.25 + w(0.8) * 0.28); });
    if (pet) { pet.position.y = 0.55 + Math.max(0, w(0.7)) * 0.2; pet.rotation.y = -yaw; }
    if (aura) aura.rotation.y = t * 0.8 - yaw;
    if (floats) {
      FLOAT_SPOTS.forEach((_, i) => {
        // Ronde autour du personnage, face à nous.
        const a = t * 0.5 + i * 2.4;
        const s = 1 + 0.25 * Math.sin(i * 3);
        matrix.makeRotationY(-yaw).scale(size.setScalar(s));
        // Toujours derrière, pour ne jamais cacher la tête.
        const [x, z] = [Math.sin(a) * 1.95, -0.9 - Math.abs(Math.cos(a)) * 0.6];
        matrix.setPosition(x * Math.cos(yaw) - z * Math.sin(yaw), 0.5 + i * 0.68 + Math.sin(t * 1.6 + i) * 0.15, x * Math.sin(yaw) + z * Math.cos(yaw));
        floats!.setMatrixAt(i, matrix);
      });
      floats.instanceMatrix.needsUpdate = true;
    }
  };

  return {
    root, animate, bones: { body, head, armR, armL, legR, legL },
    dispose: () => { geometries.forEach((g) => g.dispose()); materials.forEach((m) => m.dispose()); instanced.forEach((m) => m.dispose()); },
  };
}

interface Bones { t: number; w: (hz: number, phase?: number) => number; body: Group; head: Group; armR: Group; armL: Group; legR: Group; legL: Group }
/** Danses du podium. */
const DANCES: Record<string, (b: Bones) => void> = {
  'danse-saut': ({ w, body, armR, armL, legR, legL }) => {
    body.position.y = Math.abs(w(0.85)) * 0.4;
    armR.rotation.z = 2.4 + w(1.7) * 0.3; armL.rotation.z = -2.4 - w(1.7) * 0.3;
    legR.rotation.z = Math.abs(w(0.85)) * 0.3; legL.rotation.z = -Math.abs(w(0.85)) * 0.3;
  },
  'danse-twist': ({ w, body, head, armR, armL, legR, legL }) => {
    body.rotation.y = w(1.1) * 0.6; head.rotation.y = -w(1.1) * 0.5; body.position.y = -0.08 + Math.abs(w(1.1)) * 0.08;
    armR.rotation.set(-1.2, 0, 0.3 + w(1.1) * 0.5); armL.rotation.set(-1.2, 0, -0.3 + w(1.1) * 0.5);
    legR.rotation.x = w(1.1) * 0.2; legL.rotation.x = -w(1.1) * 0.2;
  },
  'danse-vague': ({ w, body, head, armR, armL }) => {
    body.rotation.z = w(0.6) * 0.16; head.rotation.z = -w(0.6, 0.6) * 0.22;
    armR.rotation.z = 1.6 + w(0.6) * 0.8; armL.rotation.z = -1.6 + w(0.6, 1) * 0.8;
  },
  'danse-robot': ({ t, body, head, armR, armL }) => {
    const step = Math.floor(t * 2.2) % 4;
    body.rotation.y = [0.5, 0.5, -0.5, -0.5][step]; body.position.y = step % 2 ? 0.06 : 0; head.rotation.set(0, [-0.6, 0.5, 0.6, -0.5][step], 0);
    armR.rotation.set([-1.57, 0, -1.57, -3][step], 0, 0.15); armL.rotation.set([0, -1.57, -3, -1.57][step], 0, -0.15);
  },
  'danse-lapin': ({ w, body, head, armR, armL, legR, legL }) => {
    const up = Math.abs(w(1));
    body.position.set(w(0.5) * 0.45, up * 0.6, 0); body.scale.y = 0.9 + up * 0.13; body.rotation.z = -w(0.5) * 0.12; head.rotation.x = w(2) * 0.12;
    armR.rotation.set(-2.1, 0, 0.25); armL.rotation.set(-2.1, 0, -0.25); legR.rotation.x = legL.rotation.x = up * 0.7;
  },
  'danse-toupie': ({ t, body, armR, armL, legL }) => {
    body.rotation.y = t * 9; armR.rotation.z = 1.5; armL.rotation.z = -2.9; legL.rotation.x = -0.6;
  },
  'danse-moonwalk': ({ t, w, body, head, armR, armL, legR, legL }) => {
    const back = Math.cos(t * 1.6) > 0 ? 1 : -1;
    body.position.x = Math.sin(t * 1.6) * 0.6; body.rotation.y = back * -1.1; body.rotation.z = back * -0.08; head.rotation.x = 0.2;
    legR.rotation.x = w(1.1) * 0.5; legL.rotation.x = -w(1.1) * 0.5; armR.rotation.x = -w(1.1) * 0.6; armL.rotation.x = w(1.1) * 0.6;
  },
  'danse-salto': ({ t, body, armR, armL, legR, legL }) => {
    const k = (t % 2.2) / 2.2;
    const f = Math.min(1, Math.max(0, (k - 0.3) / 0.45));
    const a = f * f * (3 - 2 * f) * Math.PI * 2;
    // Rotation autour du ventre, pas des pieds.
    body.rotation.x = -a; body.position.set(0, 2.4 - Math.cos(a) * 2.4 + Math.sin(f * Math.PI) * 0.5, Math.sin(a) * 2.4);
    armR.rotation.z = 2.7; armL.rotation.z = -2.7; legR.rotation.x = legL.rotation.x = -Math.sin(f * Math.PI) * 1.4;
    if (f === 0) body.scale.y = 1 - Math.sin((k / 0.3) * Math.PI) * 0.09;
  },
  'danse-levitation': ({ w, body, head, armR, armL, legR, legL }) => {
    body.position.y = 0.3 + w(0.35) * 0.14; body.rotation.y = w(0.12) * 0.6; head.rotation.x = -0.1;
    armR.rotation.z = 1.25 + w(0.35) * 0.15; armL.rotation.z = -1.25 - w(0.35) * 0.15;
    legR.rotation.set(-1.3, 0, 0.5); legL.rotation.set(-1.3, 0, -0.5);
  },
};
