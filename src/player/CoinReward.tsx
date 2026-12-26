import { useEffect } from 'react';
import { claimCoins, useAccount } from '../lib/account';
import type { RoomState } from '../types';
import { type Payout, coinsOf, gainsOf } from '../utils/economy';
import { Coins } from './Wardrobe';

/** Verse les pièces de chaque jeu une seule fois. Renvoie le total à fêter quand le podium est connu (`ready`). */
export function useCoinReward(code: string, room: RoomState, playerId: string, ready: boolean): Payout | null {
  const { status } = useAccount();
  const gains = gainsOf(code, room, playerId, ready);
  const due = JSON.stringify(gains.filter((g) => g.pay.total > 0).map((g) => [g.key, g.pay.total]));
  useEffect(() => {
    if (status !== 'loading') for (const [key, total] of JSON.parse(due) as [string, number][]) claimCoins(key, total);
  }, [status, due]);
  if (!ready || !gains.length) return null;
  const sum = (k: keyof Payout) => gains.reduce((s, g) => s + g.pay[k], 0);
  return { play: sum('play'), points: sum('points'), podium: sum('podium'), total: sum('total') };
}

export function CoinReward({ pay, onShop }: { pay: Payout; onShop: () => void }) {
  const { wallet } = useAccount();
  return (
    <section className="card animate-pop flex w-full flex-col items-center gap-2 p-4">
      <Coins n={pay.total} className="text-5xl text-or" />
      <div className="flex flex-wrap justify-center gap-x-4 text-sm font-bold opacity-90">
        <span>Participation {pay.play}</span><span>Points {pay.points}</span>{pay.podium > 0 && <span>Podium {pay.podium}</span>}
      </div>
      <button className="btn-or min-h-[52px] w-full text-lg" onClick={onShop}>🛍️ Boutique · tu as <Coins n={coinsOf(wallet)} /></button>
    </section>
  );
}
