import { useEffect } from 'react';
import { claimCoins, useAccount } from '../lib/account';
import type { RoomState } from '../types';
import { type Payout, coinsOf, gameKey, payout } from '../utils/economy';
import { Coins } from './Wardrobe';

/** Verse les pièces du jeu une seule fois, quand le podium est connu (`ready`). */
export function useCoinReward(code: string, room: RoomState, playerId: string, ready: boolean): Payout | null {
  const { status } = useAccount();
  const pay = ready ? payout(room, playerId) : null;
  const total = pay?.total ?? 0;
  const key = gameKey(code, room);
  useEffect(() => {
    if (status !== 'loading' && total > 0) claimCoins(key, total);
  }, [status, key, total]);
  return pay;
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
