import { describe, expect, it } from 'vitest';
import { hostTabId, isHostLeader } from '../../host/useHostEngine';
import { OFFLINE_GRACE_MS, isGone, isOffline } from '../../lib/room';
import type { RoomState } from '../../types';

const room = (patch: Partial<RoomState>) => ({ meta: {}, settings: {}, ...patch }) as RoomState;

describe('présence des téléphones', () => {
  it("n'attend plus un téléphone déconnecté depuis plus de 10 s", () => {
    const r = room({ presence: { a: { online: false, at: 1000 }, b: { online: true } } });
    expect(isOffline(r, 'a')).toBe(true);
    expect(isGone(r, 'a', 1000 + OFFLINE_GRACE_MS - 1)).toBe(false);
    expect(isGone(r, 'a', 1000 + OFFLINE_GRACE_MS + 1)).toBe(true);
    expect(isGone(r, 'b', 99999)).toBe(false);
    expect(isGone(r, 'bot', 99999)).toBe(false);
  });
});

describe('un seul écran Hôte pilote', () => {
  it('cède la main à un autre écran actif, la reprend s’il disparaît', () => {
    expect(isHostLeader(room({}), 0)).toBe(true);
    expect(isHostLeader(room({ hostLease: { id: hostTabId, at: 0 } }), 50000)).toBe(true);
    expect(isHostLeader(room({ hostLease: { id: 'autre', at: 1000 } }), 3000)).toBe(false);
    expect(isHostLeader(room({ hostLease: { id: 'autre', at: 1000 } }), 8000)).toBe(true);
  });
});
