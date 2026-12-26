import { useState } from 'react';
import { Faces } from '../components/Teams';
import { Avatar, nameColor } from '../components/ui';
import { createTeam, joinTeam, leaveTeam } from '../lib/teams';
import { sortedPlayers } from '../lib/room';
import type { RoomState } from '../types';
import { THEME_TEAMS } from '../config/themes';
import { currentTheme } from '../lib/theme';
import { TEAM_MAX, TEAM_NAME_MAX, checkTeamName, teamOf, teamsOf } from '../utils/teams';

/** Lobby du téléphone : tous les joueurs connectés, et les équipes à créer ou à rejoindre. */
export function TeamPicker({ code, room, playerId }: { code: string; room: RoomState; playerId: string }) {
  const players = room.players ?? {};
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const teams = teamsOf(players);
  const mine = teamOf(players[playerId]);
  const solo = sortedPlayers(room).filter(([, p]) => !teamOf(p));

  const run = async (action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      navigator.vibrate?.(30);
      setCreating(false);
      setName('');
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  return (
    <section className="flex w-full flex-col gap-3 text-left">
      <div>
        <h2 className="font-display text-3xl text-or">Les équipes</h2>
        <p className="text-sm opacity-80">De 2 à {TEAM_MAX} joueurs, si vous voulez. Le score d’équipe est la moyenne par joueur.</p>
      </div>
      {teams.map((t) => {
        const isMine = t.name === mine;
        return (
          <div key={t.name} className={`rounded-2xl p-3 ${isMine ? 'bg-[#6b5a2c] ring-2 ring-or' : 'bg-sapin/75 ring-1 ring-white/10'}`}>
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="truncate text-lg font-extrabold">{t.name} <span className="font-bold text-or">{t.members.length}/{TEAM_MAX}</span></div>
                <div className="truncate text-sm opacity-85">{t.members.map((id) => players[id].name).join(', ')}</div>
              </div>
              {isMine
                ? <button className="btn-ghost min-h-[44px] px-4" disabled={busy} onClick={() => run(() => leaveTeam(code, playerId))}>Quitter</button>
                : t.members.length < TEAM_MAX
                  ? <button className="btn-or min-h-[44px] px-4" disabled={busy} onClick={() => run(() => joinTeam(code, playerId, t.name))}>Rejoindre</button>
                  : <span className="font-bold opacity-75">Complète</span>}
            </div>
            <div className="mt-2 pt-1"><Faces ids={t.members} players={players} size={38} /></div>
            {isMine && t.members.length < 2 && <div className="mt-2 text-sm text-or">Il manque au moins un coéquipier pour compter au classement.</div>}
          </div>
        );
      })}
      {creating ? (
        <form
          className="flex flex-col gap-2 rounded-2xl bg-white/10 p-3"
          onSubmit={(e) => { e.preventDefault(); void run(() => createTeam(code, playerId, name)); }}
        >
          <input
            autoFocus
            className="w-full rounded-xl bg-creme px-4 py-3 text-lg font-bold text-sapin outline-none ring-or focus:ring-4"
            maxLength={TEAM_NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nom de l’équipe"
            aria-label="Nom de l’équipe"
            autoComplete="off"
          />
          <div className="flex flex-wrap gap-2">
            {THEME_TEAMS[currentTheme()].filter((idea) => 'name' in checkTeamName(idea, players)).slice(0, 4).map((idea) => (
              <button key={idea} type="button" className="min-h-[40px] rounded-xl bg-white/10 px-3 text-sm font-bold" onClick={() => setName(idea)}>{idea}</button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn-ghost min-h-[48px]" onClick={() => { setCreating(false); setError(null); }}>Annuler</button>
            <button className="btn-or min-h-[48px]" disabled={busy || !name.trim()}>Créer</button>
          </div>
        </form>
      ) : (
        <button className={`${teams.length ? 'btn-ghost' : 'btn-or'} min-h-[52px] text-lg`} onClick={() => setCreating(true)}>➕ Créer une équipe</button>
      )}
      {error && <div role="alert" className="rounded-xl bg-canneberge/30 p-3 text-center font-bold">{error}</div>}
      {solo.length > 0 && (
        <div>
          <div className="mb-2 font-bold opacity-85">Sans équipe</div>
          <div className="flex flex-wrap gap-2">
            {solo.map(([id, p]) => (
              <span key={id} className="flex max-w-full items-center gap-2 rounded-full bg-sapin/75 py-1 pr-3 pl-1 ring-1 ring-white/10">
                <Avatar player={p} size={30} />
                <span className="truncate font-bold" style={{ color: nameColor(p.color) }}>{p.name}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
