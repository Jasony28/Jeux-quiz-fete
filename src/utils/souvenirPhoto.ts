import { fullTitle, themeById } from '../config/themes';
import { currentTheme } from '../lib/theme';
import type { Player, RoomState } from '../types';
import { rankedRoom, sortedPlayers } from '../lib/room';
import { avatarEmoji } from '../components/ui';
import { teamRanking } from './teams';

const W = 1080;
const H = 1350;
const OR = '#ffcf5c';
const CREME = '#fff8e8';
const TITLE = '"Berkshire Swash", Georgia, serif';
const TEXT = '"Nunito Variable", Nunito, system-ui, sans-serif';

const loadPhoto = (src?: string | null) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

/** Image de fin de soirée (podium, toutes les têtes, date), au format portrait des messageries. */
export async function souvenirPhoto(full: RoomState, date = new Date()): Promise<Blob> {
  const room = rankedRoom(full);
  const players = room.players ?? {};
  const ranking = sortedPlayers(room).sort((a, b) => b[1].score - a[1].score);
  const photos = new Map(await Promise.all(ranking.map(async ([id, p]) => [id, await loadPhoto(p.photo)] as const)));
  await Promise.all([document.fonts.load(`80px ${TITLE}`), document.fonts.load(`800 40px ${TEXT}`)]).catch(() => {});

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  const text = (s: string, x: number, y: number, size: number, { font = TEXT, color = CREME, weight = 800, max = W - 80, align = 'center' as CanvasTextAlign } = {}) => {
    g.font = `${font === TITLE ? '' : `${weight} `}${size}px ${font}`;
    g.fillStyle = color;
    g.textAlign = align;
    g.textBaseline = 'alphabetic';
    let t = s;
    while (t.length > 1 && g.measureText(t).width > max) t = `${t.replace(/…$/, '').slice(0, -1)}…`;
    g.fillText(t, x, y);
  };
  const face = (id: string, p: Player, x: number, y: number, r: number) => {
    g.save();
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = p.color;
    g.fill();
    const img = photos.get(id);
    if (img) {
      g.beginPath();
      g.arc(x, y, r * 0.9, 0, Math.PI * 2);
      g.clip();
      g.drawImage(img, x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
    } else {
      g.font = `${r * 1.15}px sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(avatarEmoji(p.avatar), x, y + r * 0.08);
    }
    g.restore();
  };

  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#071a2b');
  sky.addColorStop(1, '#17504f');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffffff66';
  for (let i = 0; i < 90; i++) {
    g.beginPath();
    g.arc((i * 397) % W, (i * 271) % H, 1.5 + (i % 4), 0, Math.PI * 2);
    g.fill();
  }
  ['#ff6b62', OR, '#45c98a', '#6cb8e6'].forEach((c, k) => {
    g.fillStyle = c;
    for (let x = 30 + k * 60; x < W; x += 240) {
      g.beginPath();
      g.ellipse(x, 26 + Math.sin(x / 90) * 10, 9, 15, 0, 0, Math.PI * 2);
      g.fill();
    }
  });

  text(fullTitle(currentTheme()), W / 2, 135, 80, { font: TITLE, color: OR });
  text(date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), W / 2, 192, 36, { weight: 700 });

  // Podium : 2e, 1er, 3e.
  const base = 800;
  ([[1, 210, 100, 110, '#1b7a56'], [0, 540, 128, 150, '#b8283a'], [2, 870, 92, 80, '#23698f']] as const).forEach(([i, x, r, h, paper]) => {
    const entry = ranking[i];
    if (!entry) return;
    const [id, p] = entry;
    g.fillStyle = paper;
    g.fillRect(x - 145, base - h, 290, h);
    g.fillStyle = OR;
    g.fillRect(x - 20, base - h, 40, h);
    g.fillRect(x - 155, base - h, 310, 16);
    const place = ranking.filter(([, o]) => o.score > p.score).length;
    text(['🥇', '🥈', '🥉'][place], x, base - h / 2 + 34, 64);
    const top = base - h - 105 - r;
    face(id, p, x, top, r);
    if (i === 0) text('👑', x, top - r + 12, 80);
    text(p.name, x, base - h - 52, 42, { max: 310 });
    text(`${p.score} pts`, x, base - h - 14, 32, { color: OR });
  });

  // Tous les autres, sur 3 colonnes.
  const rest = ranking.slice(3);
  const colW = (W - 80) / 3;
  rest.forEach(([id, p], i) => {
    const inRow = Math.min(3, rest.length - Math.floor(i / 3) * 3);
    const x = (W - inRow * colW) / 2 + (i % 3) * colW;
    const y = 880 + Math.floor(i / 3) * 104;
    face(id, p, x + 62, y, 42);
    text(`${i + 4}. ${p.name}`, x + 116, y - 2, 30, { max: colW - 124, align: 'left' });
    text(`${p.score} pts`, x + 116, y + 34, 26, { color: OR, align: 'left' });
  });

  const team = teamRanking(players)[0];
  if (team) {
    text(`Meilleure équipe : ${team.name}`, W / 2, 1218, 44, { color: OR });
    text(team.members.map((id) => players[id].name).join(', '), W / 2, 1264, 32, { weight: 700 });
  }
  text(themeById(currentTheme()).greeting, W / 2, 1325, 46, { font: TITLE });

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image impossible'))), 'image/jpeg', 0.9));
}

export const souvenirName = () => `grande-soiree-${new Date().toISOString().slice(0, 10)}.jpg`;

export function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
