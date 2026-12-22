/** Cadrage du selfie : zoom (1 = plus grand carré possible) et centre, en pixels de l'image. */
export interface CropView {
  zoom: number;
  x: number;
  y: number;
}
export const MAX_ZOOM = 4;

export const cropSide = (w: number, h: number, zoom: number) => Math.min(w, h) / zoom;

/** Garde le carré dans l'image, quel que soit le geste. */
export function clampView(view: CropView, w: number, h: number): CropView {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, view.zoom));
  const half = cropSide(w, h, zoom) / 2;
  const clamp = (v: number, max: number) => Math.min(max - half, Math.max(half, v));
  return { zoom, x: clamp(view.x, w), y: clamp(view.y, h) };
}
