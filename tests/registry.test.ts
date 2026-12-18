import { describe, expect, it, vi } from 'vitest';
import { ProviderRegistry } from '../src/main/providers/registry';
import type { MusicProvider } from '../src/main/providers/types';
import type { ProviderId, Track } from '../src/shared/types';

function makeTrack(provider: ProviderId, id: string): Track {
  return {
    id: `${provider}:${id}`,
    provider,
    providerTrackId: id,
    title: `Track ${id}`,
    artist: 'Artist',
    duration: 180,
  };
}

function makeProvider(
  id: ProviderId,
  overrides: Partial<MusicProvider> = {},
): MusicProvider {
  return {
    id,
    name: id,
    description: id,
    capabilities: { search: true, trending: true, offlineDownload: true },
    isAvailable: vi.fn(async () => true),
    search: vi.fn(async () => []),
    getStreamUrl: vi.fn(async (trackId: string) => ({
      url: `https://example.com/${id}/${trackId}.mp3`,
      mimeType: 'audio/mpeg',
    })),
    getTrending: vi.fn(async () => []),
    ...overrides,
  };
}

describe('ProviderRegistry', () => {
  it('falls back to the next provider when primary search returns 0 tracks', async () => {
    const registry = new ProviderRegistry();
    const yt = makeProvider('youtube', {
      search: vi.fn(async () => []),
    });
    const sc = makeProvider('soundcloud', {
      search: vi.fn(async () => [makeTrack('soundcloud', 's1')]),
    });
    const ar = makeProvider('archive');

    registry.register(yt);
    registry.register(sc);
    registry.register(ar);

    const res = await registry.search('empty-on-yt', 'youtube', 10);
    expect(res.provider).toBe('soundcloud');
    expect(res.fallbackUsed).toBe(true);
    expect(res.tracks).toHaveLength(1);
    expect(res.tracks[0].id).toBe('soundcloud:s1');

    // Second call should hit cache without calling primary again
    const cached = await registry.search('empty-on-yt', 'youtube', 10);
    expect(cached.provider).toBe('soundcloud');
    expect(cached.tracks).toHaveLength(1);
    expect(yt.search).toHaveBeenCalledTimes(1);
    expect(sc.search).toHaveBeenCalledTimes(1);
  });

  it('evicts oldest entries when searchCache exceeds 100 entries', async () => {
    const registry = new ProviderRegistry();
    const yt = makeProvider('youtube', {
      search: vi.fn(async (q: string) => [makeTrack('youtube', q)]),
    });
    registry.register(yt);
    registry.register(makeProvider('soundcloud'));
    registry.register(makeProvider('archive'));

    for (let i = 0; i < 105; i++) {
      await registry.search(`query-${i}`, 'youtube', 10);
    }
    expect(yt.search).toHaveBeenCalledTimes(105);

    // Most recent entry should still be cached
    await registry.search('query-104', 'youtube', 10);
    expect(yt.search).toHaveBeenCalledTimes(105);

    // Oldest entry (query-0) should have been evicted
    await registry.search('query-0', 'youtube', 10);
    expect(yt.search).toHaveBeenCalledTimes(106);
  });

  it('evicts oldest entries when streamCache exceeds 200 entries and supports invalidateStream', async () => {
    const registry = new ProviderRegistry();
    const sc = makeProvider('soundcloud');
    registry.register(sc);

    for (let i = 0; i < 205; i++) {
      await registry.resolveStream('soundcloud', `t-${i}`);
    }
    expect(sc.getStreamUrl).toHaveBeenCalledTimes(205);

    // Most recent entry should still be cached
    await registry.resolveStream('soundcloud', 't-204');
    expect(sc.getStreamUrl).toHaveBeenCalledTimes(205);

    // Oldest entry (t-0) should have been evicted
    await registry.resolveStream('soundcloud', 't-0');
    expect(sc.getStreamUrl).toHaveBeenCalledTimes(206);

    // invalidateStream forces re-resolve
    registry.invalidateStream('soundcloud', 't-204');
    await registry.resolveStream('soundcloud', 't-204');
    expect(sc.getStreamUrl).toHaveBeenCalledTimes(207);
  });
});
