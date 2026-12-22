import { useEffect, useState } from 'react';
import type { RoomState } from '../types';
import { downloadBlob, souvenirName, souvenirPhoto } from '../utils/souvenirPhoto';

/** Photo souvenir sur le téléphone. Préparée d'avance : iOS exige que le partage suive aussitôt l'appui. */
export function SouvenirCard({ room }: { room: RoomState }) {
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  useEffect(() => {
    let alive = true;
    let url = '';
    souvenirPhoto(room).then((blob) => {
      if (!alive) return;
      url = URL.createObjectURL(blob);
      setPhoto({ blob, url });
    }).catch(() => {});
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
    // Le classement final ne bouge plus : une seule image suffit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!photo) return null;

  const share = async () => {
    const file = new File([photo.blob], souvenirName(), { type: 'image/jpeg' });
    if (!navigator.canShare?.({ files: [file] })) return downloadBlob(photo.blob, file.name);
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') downloadBlob(photo.blob, file.name);
    }
  };
  return (
    <div className="flex w-full flex-col items-center gap-3 pt-4">
      <h2 className="font-display text-3xl text-or">La photo souvenir</h2>
      <img src={photo.url} alt="Podium et têtes de tous les joueurs" className="w-full max-w-xs rounded-2xl shadow-2xl" />
      <button className="btn-or min-h-[56px] w-full text-xl" onClick={share}>📲 Envoyer à la famille</button>
    </div>
  );
}
