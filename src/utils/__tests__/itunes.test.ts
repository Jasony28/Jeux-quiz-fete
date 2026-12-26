import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPreviewUrl, prefetchPreviews } from '../../lib/itunes';

describe('extraits iTunes', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('plus de 200 morceaux : requêtes découpées, aucun extrait perdu', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const ids = new URL(url).searchParams.get('id')!.split(',').map(Number);
      return { json: async () => ({ results: ids.slice(0, 200).map((trackId) => ({ trackId, previewUrl: `u${trackId}` })) }) };
    });
    vi.stubGlobal('fetch', fetchMock);
    const ids = Array.from({ length: 420 }, (_, i) => i + 1);
    await prefetchPreviews(ids);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    for (const id of ids) expect(getPreviewUrl(id)).toBe(`u${id}`);
  });
});
