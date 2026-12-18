import type { ProviderId, ProviderInfo, ResolvedStream, SearchResult, Track } from '../../shared/types';
import { ArchiveProvider } from './archiveProvider';
import { SoundCloudProvider } from './soundcloudProvider';
import type { MusicProvider } from './types';
import { YouTubeProvider } from './youtubeProvider';

interface CachedEntry<T> {
  value: T;
  expiresAt: number;
}

interface CachedSearchEntry extends CachedEntry<Track[]> {
  provider: ProviderId;
  fallbackUsed: boolean;
}

const MAX_SEARCH_CACHE_SIZE = 100;
const MAX_STREAM_CACHE_SIZE = 200;

function setBounded<K, V>(map: Map<K, V>, key: K, value: V, maxSize: number): void {
  if (map.has(key)) {
    map.delete(key);
  }
  while (map.size >= maxSize) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
  map.set(key, value);
}

export class ProviderRegistry {
  private readonly providers = new Map<ProviderId, MusicProvider>();
  private readonly streamCache = new Map<string, CachedEntry<ResolvedStream>>();
  private readonly searchCache = new Map<string, CachedSearchEntry>();

  constructor() {
    this.register(new YouTubeProvider());
    this.register(new SoundCloudProvider());
    this.register(new ArchiveProvider());
  }

  register(provider: MusicProvider): void {
    this.providers.set(provider.id, provider);
  }

  async warmUp(): Promise<void> {
    const sc = this.providers.get('soundcloud');
    if (sc && 'warmUp' in sc && typeof (sc as { warmUp: () => Promise<void> }).warmUp === 'function') {
      await (sc as { warmUp: () => Promise<void> }).warmUp();
    }
  }

  get(id: ProviderId): MusicProvider {
    const p = this.providers.get(id);
    if (!p) throw new Error(`Провайдер ${id} не зарегистрирован`);
    return p;
  }

  async listProviders(): Promise<ProviderInfo[]> {
    const entries = [...this.providers.values()];
    return Promise.all(
      entries.map(async (p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        available: await p.isAvailable().catch(() => false),
        capabilities: p.capabilities,
      })),
    );
  }

  async search(query: string, preferred: ProviderId = 'youtube', limit = 20): Promise<SearchResult> {
    const normalized = query.trim();
    if (!normalized) {
      return { provider: preferred, tracks: [] };
    }

    const cacheKey = `${preferred}:${limit}:${normalized.toLowerCase()}`;
    const cached = this.searchCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return { provider: cached.provider, tracks: cached.value, fallbackUsed: cached.fallbackUsed };
    }

    const order: ProviderId[] = [preferred, ...([...this.providers.keys()].filter((id) => id !== preferred))];
    let lastError = '';

    for (let i = 0; i < order.length; i++) {
      const id = order[i];
      const provider = this.providers.get(id)!;
      try {
        const available = await provider.isAvailable();
        if (!available) continue;
        const tracks = await provider.search(normalized, limit);
        if (tracks.length > 0) {
          const fallbackUsed = i > 0;
          setBounded(
            this.searchCache,
            cacheKey,
            {
              value: tracks,
              provider: id,
              fallbackUsed,
              expiresAt: Date.now() + 10 * 60_000,
            },
            MAX_SEARCH_CACHE_SIZE,
          );
          if (id !== preferred) {
            setBounded(
              this.searchCache,
              `${id}:${limit}:${normalized.toLowerCase()}`,
              {
                value: tracks,
                provider: id,
                fallbackUsed: false,
                expiresAt: Date.now() + 10 * 60_000,
              },
              MAX_SEARCH_CACHE_SIZE,
            );
          }
          return {
            provider: id,
            tracks,
            fallbackUsed,
          };
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }
    }

    return {
      provider: preferred,
      tracks: [],
      error: lastError || 'Не удалось выполнить поиск ни через один источник',
    };
  }

  async getTrending(category = 'all', preferred: ProviderId = 'youtube'): Promise<SearchResult> {
    const cacheKey = `trending:${preferred}:${category}`;
    const cached = this.searchCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return { provider: cached.provider, tracks: cached.value, fallbackUsed: cached.fallbackUsed };
    }

    const order: ProviderId[] = [preferred, ...([...this.providers.keys()].filter((id) => id !== preferred))];
    for (let i = 0; i < order.length; i++) {
      const id = order[i];
      const provider = this.providers.get(id)!;
      try {
        const available = await provider.isAvailable();
        if (!available) continue;
        const tracks = await provider.getTrending(category);
        if (tracks.length > 0) {
          const fallbackUsed = i > 0;
          setBounded(
            this.searchCache,
            cacheKey,
            {
              value: tracks,
              provider: id,
              fallbackUsed,
              expiresAt: Date.now() + 15 * 60_000,
            },
            MAX_SEARCH_CACHE_SIZE,
          );
          return { provider: id, tracks, fallbackUsed };
        }
      } catch {
        // try next fallback provider
      }
    }
    return { provider: preferred, tracks: [], error: 'Источники временно недоступны' };
  }

  invalidateStream(providerId: ProviderId, providerTrackId: string): void {
    this.streamCache.delete(`${providerId}:${providerTrackId}`);
  }

  async resolveStream(providerId: ProviderId, providerTrackId: string, sourceUrl?: string): Promise<ResolvedStream> {
    const cacheKey = `${providerId}:${providerTrackId}`;
    const cached = this.streamCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const provider = this.get(providerId);
    const resolved = await provider.getStreamUrl(providerTrackId, sourceUrl);
    const ttlEnd = resolved.expiresAt ?? Date.now() + 60 * 60_000;
    setBounded(
      this.streamCache,
      cacheKey,
      {
        value: resolved,
        expiresAt: ttlEnd - 60_000,
      },
      MAX_STREAM_CACHE_SIZE,
    );
    return resolved;
  }
}
