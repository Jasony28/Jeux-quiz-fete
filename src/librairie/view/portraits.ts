/** Petites photos 3D des produits, des meubles et des visages, pour la tablette et la caisse. */
import { Box3, DirectionalLight, Group, HemisphereLight, type Object3D, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { buildModel } from '../../components/character3d/model';
import type { Character } from '../../utils/look';
import { DEFAULT_LOOK } from '../../utils/look';
import { FURNITURE, type FurnitureId, furnitureDef } from '../data/furniture';
import { outfit } from '../data/people';
import { isPaper, type Shape, product } from '../data/products';
import { boxMesh } from './cartons';
import { furnitureMesh } from './fittings';
import { itemMesh } from './goods';
import { C } from './tools';

const SIZE = 168;
/** Les objets plats se montrent de face, les autres de trois quarts. */
const FLAT: Shape[] = ['journal', 'magazine', 'album', 'carte', 'cahier', 'ticket', 'latte', 'blister', 'drapeau'];

let studio: { renderer: WebGLRenderer; scene: Scene; camera: PerspectiveCamera; stage: Group } | null = null;
function open() {
  if (studio) return studio;
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE, SIZE, false);
  const scene = new Scene();
  const sun = new DirectionalLight('#fff6e6', 1.5);
  sun.position.set(2, 4, 5);
  const stage = new Group();
  scene.add(new HemisphereLight('#ffffff', '#e6dccb', 2.2), sun, stage);
  studio = { renderer, scene, camera: new PerspectiveCamera(22, 1, 0.01, 50), stage };
  return studio;
}

/** Photographie un objet et l'entoure d'un trait d'encre. */
function shoot(o: Object3D, yaw: number, pitch: number, zoom = 1, focus?: Vector3, radius?: number): string {
  const { renderer, scene, camera, stage } = open();
  stage.clear();
  stage.rotation.set(0, yaw, 0);
  stage.add(o);
  stage.updateMatrixWorld(true);
  const box = new Box3().setFromObject(stage);
  const center = focus ?? box.getCenter(new Vector3());
  // Distance telle que la boîte tienne dans l'image, vue d'un peu au-dessus.
  const size = box.getSize(new Vector3());
  const half = radius ?? Math.max(size.x, size.y * Math.cos(pitch) + size.z * Math.sin(pitch)) / 2;
  const d = (half * 1.12) / Math.tan((camera.fov * Math.PI) / 360) / zoom + (radius ? 0 : size.z / 2);
  camera.position.set(center.x, center.y + Math.sin(pitch) * d, center.z + Math.cos(pitch) * d);
  camera.lookAt(center);
  renderer.render(scene, camera);
  stage.clear();

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext('2d')!;
  // Silhouette à l'encre, décalée tout autour, puis l'image par-dessus.
  const ink = document.createElement('canvas');
  ink.width = ink.height = SIZE;
  const k = ink.getContext('2d')!;
  k.drawImage(renderer.domElement, 0, 0);
  k.globalCompositeOperation = 'source-in';
  k.fillStyle = C.encre;
  k.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < 12; i++) g.drawImage(ink, Math.cos((i / 6) * Math.PI) * 2.4, Math.sin((i / 6) * Math.PI) * 2.4);
  g.drawImage(renderer.domElement, 0, 0);
  return canvas.toDataURL('image/png');
}

const cache = new Map<string, string>();
const once = (key: string, make: () => string): string => {
  let url = cache.get(key);
  if (!url) {
    try { url = make(); } catch (e) { console.warn('[librairie] portrait', e); url = ''; }
    cache.set(key, url);
  }
  return url;
};

/** `day` : les journaux changent de une tous les jours. */
export const productPhoto = (id: string, day = 0): string => {
  const p = product(id);
  const flat = FLAT.includes(p.shape);
  return once(`p:${id}:${isPaper(p) ? day : ''}`, () => shoot(itemMesh(id), flat ? -0.16 : 0.5, flat ? 0.05 : 0.3));
};
export const boxPhoto = (id: string): string => once(`c:${id}`, () => shoot(boxMesh(id, product(id).box), Math.PI + 0.55, 0.42));
export const furniturePhoto = (t: FurnitureId): string => once(`m:${t}`, () => shoot(furnitureMesh(t), furnitureDef(t).flat ? 0.3 : 0.55, furnitureDef(t).flat ? 0.7 : 0.26));

/** Photo d'identité d'un client. */
const faces = new Map<number, Promise<string>>();
export function facePhoto(look: number): Promise<string> {
  let wait = faces.get(look);
  if (!wait) {
    const { color, character } = outfit(look);
    wait = buildModel({ avatar: 'star', color, character: { look: { ...DEFAULT_LOOK, ...character.look, face: 'dessin' }, gear: { ...character.gear, tete: undefined, lunettes: undefined, effet: undefined } } as Character })
      .then((m) => {
        // Cadrage sur la tête.
        const head = new Box3().setFromObject(m.bones.head);
        const center = head.getCenter(new Vector3());
        const url = shoot(m.root, 0, 0.02, 1, center, head.getSize(new Vector3()).y * 0.62);
        m.dispose();
        return url;
      })
      .catch(() => '');
    faces.set(look, wait);
  }
  return wait;
}

/** Prépare les photos des meubles par petits bouts, pour ne pas figer l'image. */
export function warmFurniture() {
  const left = FURNITURE.map((f) => f.id);
  const next = () => { const t = left.shift(); if (!t) return; furniturePhoto(t); setTimeout(next, 30); };
  setTimeout(next, 1500);
}
/** Libère la carte graphique en quittant le jeu. */
export function closeStudio() {
  studio?.renderer.dispose();
  studio?.renderer.forceContextLoss();
  studio = null;
}
