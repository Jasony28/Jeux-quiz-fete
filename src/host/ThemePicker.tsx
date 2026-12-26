import { THEMES, type ThemeId } from '../config/themes';
import type { RoomState } from '../types';
import type { HostActions } from './useHostEngine';

/** Thème de la soirée : décor, couleurs, questions et répliques, sur la TV et tous les téléphones. */
export function ThemePicker({ room, actions }: { room: RoomState; actions: HostActions }) {
  const current: ThemeId = room.settings.theme ?? 'noel';
  return (
    <div role="group" aria-label="Thème de la soirée" className="flex gap-1 rounded-2xl bg-sapin/80 p-1 ring-1 ring-white/10">
      {THEMES.map((t) => (
        <button
          key={t.id}
          aria-pressed={t.id === current}
          aria-label={`Thème ${t.label}`}
          title={`Thème ${t.label}`}
          className={`rounded-xl px-3 py-1.5 text-base font-bold whitespace-nowrap transition mini:px-1.5 mini:py-0.5 ${t.id === current ? 'bg-or text-sapin' : 'hover:bg-white/10'}`}
          onClick={() => actions.updateSettings({ theme: t.id })}
        >
          {t.emoji}<span className="ml-1.5 mini:hidden">{t.label}</span>
        </button>
      ))}
    </div>
  );
}
