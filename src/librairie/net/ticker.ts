/** Métronome : un onglet en arrière-plan ralentit ses minuteries, mais pas celles d'un worker. */
export function startTicker(everyMs: number, cb: () => void): () => void {
  try {
    const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${everyMs})`], { type: 'text/javascript' }));
    const worker = new Worker(url);
    let fallback: ReturnType<typeof setInterval> | null = null;
    worker.onmessage = cb;
    worker.onerror = () => { fallback ??= setInterval(cb, everyMs); };
    return () => {
      worker.terminate();
      if (fallback) clearInterval(fallback);
      URL.revokeObjectURL(url);
    };
  } catch {
    const id = setInterval(cb, everyMs);
    return () => clearInterval(id);
  }
}
