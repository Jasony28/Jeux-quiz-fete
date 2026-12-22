import { useEffect, useRef, useState } from 'react';
import { selfieDataUrl } from '../lib/photoStore';
import { type CropView, MAX_ZOOM, clampView, cropSide } from '../utils/crop';

/** Recadrage plein écran : on glisse la photo au doigt, on zoome au curseur ou en pinçant. */
export function SelfieCropper({ source, onDone, onCancel }: { source: HTMLCanvasElement; onDone: (photo: string) => void; onCancel: () => void }) {
  const { width: w, height: h } = source;
  const [view, setView] = useState<CropView>({ zoom: 1, x: w / 2, y: h / 2 });
  const canvas = useRef<HTMLCanvasElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());

  useEffect(() => {
    const g = canvas.current!.getContext('2d')!;
    const side = cropSide(w, h, view.zoom);
    g.imageSmoothingQuality = 'high';
    g.drawImage(source, view.x - side / 2, view.y - side / 2, side, side, 0, 0, 600, 600);
  }, [source, view, w, h]);

  const spread = () => {
    const [a, b] = [...fingers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const move = (e: React.PointerEvent) => {
    const old = fingers.current.get(e.pointerId);
    if (!old) return;
    const before = spread();
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pinch = before ? spread() / before : 1;
    const count = fingers.current.size;
    const shown = e.currentTarget.getBoundingClientRect().width;
    setView((v) => {
      const k = cropSide(w, h, v.zoom) / shown / count;
      return clampView({ zoom: v.zoom * pinch, x: v.x - (e.clientX - old.x) * k, y: v.y - (e.clientY - old.y) * k }, w, h);
    });
  };
  const release = (e: React.PointerEvent) => fingers.current.delete(e.pointerId);

  return (
    <div role="dialog" aria-label="Recadrer la photo" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-sapin p-6 text-center">
      <div>
        <h2 className="font-display text-4xl text-or">Cadre ta tête</h2>
        <p className="mt-1 opacity-85">Glisse la photo avec le doigt, zoome avec le curseur.</p>
      </div>
      <canvas
        ref={canvas}
        width={600}
        height={600}
        className="aspect-square w-[min(78vw,46vh,22rem)] cursor-grab touch-none rounded-full shadow-2xl ring-8 ring-or"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
      />
      <label className="flex w-full max-w-sm items-center gap-3 text-2xl">
        ➖
        <input
          type="range" min={1} max={MAX_ZOOM} step={0.01} value={view.zoom} aria-label="Zoom"
          className="h-11 min-w-0 flex-1 accent-[#ffcf5c]"
          onChange={(e) => { const zoom = Number(e.target.value); setView((v) => clampView({ ...v, zoom }, w, h)); }}
        />
        ➕
      </label>
      <div className="grid w-full max-w-sm grid-cols-2 gap-3">
        <button type="button" className="btn-ghost min-h-[56px] text-lg" onClick={onCancel}>Annuler</button>
        <button type="button" className="btn-or min-h-[56px] text-xl" onClick={() => onDone(selfieDataUrl(source, view))}>Valider</button>
      </div>
    </div>
  );
}
