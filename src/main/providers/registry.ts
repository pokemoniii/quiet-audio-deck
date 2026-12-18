import type { ProviderId, ProviderInfo, ResolvedStream, SearchResult, Track } from '../../shared/types';
import { ArchiveProvider } from './archiveProvider';
import { SoundCloudProvider } from './soundcloudProvider';
import type { MusicProvider } from './types';
import { YouTubeProvider } from './youtubeProvider';

interface CachedEntry<T> {
  value: T;
  expiresAt: number;
}

export class ProviderRegistry {
  private readonly providers = new Map<ProviderId, MusicProvider>();
  private readonly streamCache = new Map<string, CachedEntry<ResolvedStream>>();
  private readonly searchCache = new Map<string, CachedEntry<Track[]>>();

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
      return { provider: preferred, tracks: cached.value };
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
        if (tracks.length > 0 || i === 0) {
          this.searchCache.set(`${id}:${limit}:${normalized.toLowerCase()}`, {
            value: tracks,
            expiresAt: Date.now() + 10 * 60_000,
          });
          return {
            provider: id,
            tracks,
            fallbackUsed: i > 0,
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
      return { provider: preferred, tracks: cached.value };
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
          this.searchCache.set(`trending:${id}:${category}`, {
            value: tracks,
            expiresAt: Date.now() + 15 * 60_000,
          });
          return { provider: id, tracks, fallbackUsed: i > 0 };
        }
      } catch {
        // try next fallback provider
      }
    }
    return { provider: preferred, tracks: [], error: 'Источники временно недоступны' };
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
    this.streamCache.set(cacheKey, {
      value: resolved,
      expiresAt: ttlEnd - 60_000,
    });
    return resolved;
  }
}
