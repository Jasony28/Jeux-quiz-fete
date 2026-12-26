import { fullTitle, themeById, themedAvatar } from '../config/themes';
import { currentTheme, tx } from '../lib/theme';
import { AVATARS, MODES } from '../config/gameConfig';
import { cheatersOf, rankedRoom } from '../lib/room';
import { getBetisierQuestion, getFamilleQuestion } from '../data';
import type { HistoryEntry, Player, RoomState } from '../types';
import { computeTrophies, type Trophy } from './trophies';

/** Galerie Souvenirs : résumé imprimable (HTML autonome) de la soirée. */

export const escapeHtml = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export interface Justification {
  author: string;
  target: string;
  text: string;
  prompt: string;
  votes: number;
}

/**
 * Les meilleures justifications : celles qui visaient le joueur le plus désigné
 * (la majorité), puis par nombre de votes reçus par la cible.
 */
export function bestJustifications(history: HistoryEntry[], limit = 3): Justification[] {
  const all: (Justification & { majority: boolean })[] = [];
  for (const h of history) {
    for (const [author, text] of Object.entries(h.commentTexts ?? {})) {
      const target = h.targets?.[author];
      if (!text?.trim() || !target) continue;
      all.push({
        author, target, text: text.trim(),
        prompt: getFamilleQuestion(h.questionId)?.prompt ?? getBetisierQuestion(h.questionId)?.prompt ?? '',
        votes: h.votesReceived?.[target] ?? 0,
        majority: (h.majorityIds ?? []).includes(target),
      });
    }
  }
  return all
    .sort((a, b) => Number(b.majority) - Number(a.majority) || b.votes - a.votes || b.text.length - a.text.length)
    .slice(0, limit)
    .map(({ majority: _m, ...j }) => j);
}

export interface DuoStat {
  duo: string;
  members: string[];
  total: number;
  /** Questions de vote où les deux ont désigné la même personne. */
  agreements: number;
  /** Questions de vote où les deux ont voté. */
  together: number;
}

export function duoStats(players: Record<string, Player>, history: HistoryEntry[]): DuoStat[] {
  const groups = new Map<string, string[]>();
  for (const [id, p] of Object.entries(players)) {
    const duo = p.duoId?.trim();
    if (!duo || duo === 'Solo' || !p.active) continue;
    groups.set(duo, [...(groups.get(duo) ?? []), id]);
  }
  const stats: DuoStat[] = [];
  for (const [duo, members] of groups) {
    if (members.length < 2) continue;
    let agreements = 0;
    let together = 0;
    for (const h of history) {
      const t = members.map((m) => h.targets?.[m]).filter(Boolean);
      if (t.length !== members.length) continue;
      together++;
      if (t.every((x) => x === t[0])) agreements++;
    }
    stats.push({ duo, members, total: members.reduce((s, m) => s + (players[m]?.score ?? 0), 0), agreements, together });
  }
  return stats.sort((a, b) => b.total / b.members.length - a.total / a.members.length);
}

const avatarHtml = (p?: Player) =>
  p?.photo?.startsWith('data:image/') ? `<img class="selfie" src="${escapeHtml(p.photo)}" alt="">` : avatarEmoji(p);
const avatarEmoji = (p?: Player) => themedAvatar(AVATARS.find((a) => a.id === p?.avatar) ?? AVATARS[0], currentTheme()).emoji;

export function summaryHtml(room: RoomState, date = new Date()): string {
  const players = room.players ?? {};
  const history = Object.values(room.history ?? {});
  const ranked = rankedRoom(room).players ?? {};
  const cheaters = cheatersOf(room);
  const ranking = Object.entries(ranked).sort((a, b) => b[1].score - a[1].score);
  const trophies = computeTrophies(history, ranked);
  const duos = duoStats(ranked, history);
  const best = bestJustifications(history);
  const title = escapeHtml(fullTitle(currentTheme()));
  const mode = MODES.find((m) => m.id === room.meta.activeMode);
  const name = (id: string) => escapeHtml(players[id]?.name ?? '?');
  const colored = (id: string) => `<b style="color:${escapeHtml(players[id]?.color ?? '#000')}">${name(id)}</b>`;
  const trophiesOf = (id: string) => trophies.filter((t: Trophy) => t.winners.includes(id));
  const medals = ['🥇', '🥈', '🥉'];

  const podium = ranking.slice(0, 3).map(([id, p], i) => `
    <div class="step step${i + 1}">
      <div class="av">${avatarHtml(p)}</div>
      <div class="nm">${colored(id)}</div>
      <div class="pts">${p.score} pts</div>
      <div class="block">${medals[i]}</div>
    </div>`);
  // Ordre visuel 2 · 1 · 3
  const podiumHtml = [podium[1], podium[0], podium[2]].filter(Boolean).join('');

  const rows = ranking.map(([id, p], i) => `
    <tr>
      <td class="rk">${i + 1}</td>
      <td>${avatarHtml(p)} ${colored(id)}</td>
      <td class="num">${p.score}</td>
      <td>${trophiesOf(id).map((t) => `<span class="tr" title="${escapeHtml(t.desc)}">${t.emoji} ${escapeHtml(t.title)}</span>`).join(' ') || '<span class="muted">—</span>'}</td>
    </tr>`).join('');

  const trophyCards = trophies.map((t) => `
    <div class="card"><div class="big">${t.emoji}</div><div><div class="ttl">${escapeHtml(t.title)}</div>
    <div>${t.winners.map(colored).join(' &amp; ')}</div><div class="muted">${escapeHtml(t.detail)}</div></div></div>`).join('');

  const duoRows = duos.map((d) => `
    <tr><td><b>${escapeHtml(d.duo)}</b></td><td>${d.members.map(colored).join(' + ')}</td><td class="num">${Math.round(d.total / d.members.length)}</td>
    <td>${d.together ? `${d.agreements} / ${d.together} votes identiques` : '<span class="muted">—</span>'}</td></tr>`).join('');

  const quotes = best.map((j) => `
    <blockquote>
      ${j.prompt ? `<div class="muted">${escapeHtml(j.prompt)}</div>` : ''}
      <p>« ${escapeHtml(j.text)} »</p>
      <footer>— ${colored(j.author)}, à propos de ${colored(j.target)}${j.votes ? ` (${j.votes} vote${j.votes > 1 ? 's' : ''})` : ''}</footer>
    </blockquote>`).join('');

  const dateStr = date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><title>${title} — souvenirs</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;margin:0;background:#f7f1e3;color:#123524}
  main{max-width:900px;margin:0 auto;padding:32px}
  h1{font-family:Georgia,serif;color:#b3263b;text-align:center;font-size:40px;margin:0}
  h2{font-family:Georgia,serif;color:#123524;border-bottom:3px solid #e6b85c;padding-bottom:4px;margin-top:36px}
  .sub{text-align:center;opacity:.75;margin-top:6px}
  .podium{display:flex;justify-content:center;align-items:flex-end;gap:16px;margin-top:24px}
  .step{width:180px;text-align:center}.av{font-size:48px}.nm{font-size:20px}.pts{opacity:.8}
  .selfie{width:1.5em;height:1.5em;border-radius:50%;object-fit:cover;vertical-align:middle}.av .selfie{width:80px;height:80px}
  .block{background:#e6b85c;border-radius:16px 16px 0 0;font-size:44px;display:grid;place-items:center;margin-top:6px}
  .step1 .block{height:140px}.step2 .block{height:100px}.step3 .block{height:70px}
  table{width:100%;border-collapse:collapse}td,th{padding:8px;border-bottom:1px solid #0002;text-align:left;vertical-align:top}
  .num,.rk{text-align:right;font-variant-numeric:tabular-nums;font-weight:bold}.rk{width:2em}
  .tr{display:inline-block;background:#e6b85c55;border-radius:999px;padding:1px 8px;margin:2px 0;font-size:13px}
  .grid{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}
  .card{display:flex;gap:12px;align-items:center;background:#fff;border-radius:12px;padding:10px;break-inside:avoid}
  .big{font-size:36px}.ttl{font-weight:bold;color:#b3263b}.muted{opacity:.6;font-size:13px}
  blockquote{background:#fff;border-left:6px solid #b3263b;border-radius:8px;margin:12px 0;padding:12px 16px;break-inside:avoid}
  blockquote p{font-size:20px;font-style:italic;margin:6px 0}
  .print{display:block;margin:24px auto 0;padding:10px 20px;border-radius:999px;border:0;background:#b3263b;color:#fff;font-size:16px;cursor:pointer}
  @media print{.print{display:none}body{background:#fff}main{padding:0}}
</style></head>
<body><main>
  <h1>${themeById(currentTheme()).emoji} ${title}</h1>
  <div class="sub">${escapeHtml(dateStr)}${room.meta.show ? ` · 🎪 ${room.meta.show.steps.length} jeux` : mode ? ` · ${tx(mode.emoji)} ${escapeHtml(tx(mode.label))}` : ''} · ${room.meta.show ? history.length : room.meta.totalQuestions} questions · ${Object.keys(players).length} joueurs</div>
  <div class="podium">${podiumHtml}</div>
  <h2>🏆 Classement final</h2>
  <table><thead><tr><th></th><th>Joueur</th><th class="num">Points</th><th>Trophées</th></tr></thead><tbody>${rows}</tbody></table>
  ${cheaters.length ? `<p>🚨 Hors classement pour triche : ${cheaters.map(([id]) => colored(id)).join(', ')}</p>` : ''}
  ${trophies.length ? `<h2>🎖️ Trophées</h2><div class="grid">${trophyCards}</div>` : ''}
  ${duos.length ? `<h2>👥 Équipes</h2><table><thead><tr><th>Équipe</th><th>Membres</th><th class="num">Moyenne</th><th>Complicité</th></tr></thead><tbody>${duoRows}</tbody></table>` : ''}
  ${best.length ? `<h2>💬 Meilleures justifications</h2>${quotes}` : ''}
  <button class="print" onclick="window.print()">🖨️ Imprimer / PDF</button>
</main></body></html>`;
}
