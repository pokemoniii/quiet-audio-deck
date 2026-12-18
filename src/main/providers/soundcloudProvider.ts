import type { ResolvedStream, Track } from '../../shared/types';
import { rankSearchResults } from './searchRanker';
import type { MusicProvider } from './types';
import { runYtDlp } from './ytdlpHelper';

interface ScTranscoding {
  url?: string;
  preset?: string;
  format?: {
    protocol?: string;
    mime_type?: string;
  };
}

interface ScApiTrack {
  id?: number | string;
  title?: string;
  duration?: number;
  playback_count?: number;
  artwork_url?: string | null;
  permalink_url?: string;
  policy?: string;
  user?: {
    username?: string;
    verified?: boolean;
    avatar_url?: string | null;
  };
  media?: {
    transcodings?: ScTranscoding[];
  };
}

interface CachedTranscoding {
  url: string;
  protocol: string;
  mimeType: string;
}

export class SoundCloudProvider implements MusicProvider {
  readonly id = 'soundcloud' as const;
  readonly name = 'SoundCloud';
  readonly description = 'Быстрый прямой поиск SoundCloud API v2 без рекламы и ключей';
  readonly capabilities = {
    search: true,
    trending: true,
    offlineDownload: true,
  };

  private clientId: string | null = null;
  private clientIdPromise: Promise<string | null> | null = null;
  private readonly transcodingCache = new Map<string, CachedTranscoding>();
  private static readonly MAX_TRANSCODING_CACHE = 300;

  private cacheTranscoding(id: string, tc: CachedTranscoding): void {
    if (this.transcodingCache.has(id)) {
      this.transcodingCache.delete(id);
    }
    while (this.transcodingCache.size >= SoundCloudProvider.MAX_TRANSCODING_CACHE) {
      const oldestKey = this.transcodingCache.keys().next().value;
      if (oldestKey === undefined) break;
      this.transcodingCache.delete(oldestKey);
    }
    this.transcodingCache.set(id, tc);
  }

  async isAvailable(): Promise<boolean> {
    return true;
  }

  async warmUp(): Promise<void> {
    await this.ensureClientId().catch(() => null);
  }

  private async ensureClientId(forceRefresh = false): Promise<string | null> {
    if (this.clientId && !forceRefresh) return this.clientId;
    if (this.clientIdPromise && !forceRefresh) return this.clientIdPromise;

    this.clientIdPromise = (async () => {
      try {
        const html = await (
          await fetch('https://soundcloud.com', {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
            signal: AbortSignal.timeout(6000),
          })
        ).text();

        const scripts = [
          ...html.matchAll(/src="(https:\/\/a-v2\.sndcdn\.com\/assets\/[^"]+\.js)"/g),
        ].map((m) => m[1]);

        for (const url of scripts.slice(-6).reverse()) {
          const js = await (await fetch(url, { signal: AbortSignal.timeout(5000) })).text();
          const m =
            /client_id:"([a-zA-Z0-9]{20,40})"/.exec(js) ||
            /client_id=([a-zA-Z0-9]{20,40})/.exec(js);
          if (m?.[1]) {
            this.clientId = m[1];
            return this.clientId;
          }
        }
      } catch {
        // ignore, caller will fallback to yt-dlp
      } finally {
        this.clientIdPromise = null;
      }
      return null;
    })();

    return this.clientIdPromise;
  }

  private pickPlayableTranscoding(transcodings?: ScTranscoding[]): CachedTranscoding | null {
    if (!Array.isArray(transcodings) || transcodings.length === 0) return null;

    // Prefer progressive HTTP (instant start + native Range), then unencrypted HLS
    const progressive = transcodings.find(
      (t) => t.url && t.format?.protocol === 'progressive',
    );
    if (progressive?.url) {
      return {
        url: progressive.url,
        protocol: 'progressive',
        mimeType: progressive.format?.mime_type || 'audio/mpeg',
      };
    }

    const hls = transcodings.find(
      (t) => t.url && t.format?.protocol === 'hls',
    );
    if (hls?.url) {
      return {
        url: hls.url,
        protocol: 'hls',
        mimeType: hls.format?.mime_type || 'audio/mp4',
      };
    }

    return null;
  }

  async search(query: string, limit = 24): Promise<Track[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];

    try {
      const tracks = await this.searchApiV2(trimmed, limit);
      if (tracks.length > 0) return tracks;
    } catch {
      // fallback to yt-dlp below
    }

    return this.searchYtDlp(trimmed, limit);
  }

  private async searchApiV2(query: string, limit: number): Promise<Track[]> {
    let clientId = await this.ensureClientId();
    if (!clientId) throw new Error('No SoundCloud client_id');

    const url = `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(query)}&limit=50&client_id=${clientId}`;
    let res = await fetch(url, { signal: AbortSignal.timeout(6000) });

    if (res.status === 401 || res.status === 403) {
      clientId = await this.ensureClientId(true);
      if (!clientId) throw new Error('SoundCloud client_id refresh failed');
      res = await fetch(
        `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(query)}&limit=50&client_id=${clientId}`,
        { signal: AbortSignal.timeout(6000) },
      );
    }

    if (!res.ok) throw new Error(`SoundCloud API v2 HTTP ${res.status}`);

    const data = (await res.json()) as { collection?: ScApiTrack[] };
    const collection = data.collection ?? [];
    const tracks: Track[] = [];

    for (const item of collection) {
      if (!item.id || !item.title) continue;
      if (item.policy === 'SNIP' || item.policy === 'BLOCK') continue;

      const duration = Math.round((item.duration ?? 0) / 1000);
      if (duration <= 35 || duration > 1800) continue;

      const tc = this.pickPlayableTranscoding(item.media?.transcodings);
      if (!tc) continue;

      const rawId = String(item.id);
      this.cacheTranscoding(rawId, tc);

      const rawArt = item.artwork_url || item.user?.avatar_url || undefined;
      const artworkUrl = rawArt ? rawArt.replace('-large.', '-t500x500.') : undefined;

      tracks.push({
        id: `soundcloud:${rawId}`,
        provider: 'soundcloud',
        providerTrackId: rawId,
        title: item.title,
        artist: item.user?.username || 'SoundCloud Artist',
        duration,
        artworkUrl,
        sourceUrl: item.permalink_url,
        playCount: item.playback_count ?? 0,
        isVerified: Boolean(item.user?.verified),
      });
    }

    return rankSearchResults(tracks, query).slice(0, limit);
  }

  private async searchYtDlp(query: string, limit: number): Promise<Track[]> {
    const out = await runYtDlp([
      '--flat-playlist',
      '--dump-json',
      '--no-warnings',
      `scsearch${Math.min(limit, 15)}:${query}`,
    ]);

    const tracks: Track[] = [];
    for (const line of out.split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        const item = JSON.parse(line) as {
          id?: string | number;
          title?: string;
          uploader?: string;
          duration?: number;
          view_count?: number;
          thumbnail?: string;
          webpage_url?: string;
          url?: string;
        };
        const rawId = item.id !== undefined ? String(item.id) : '';
        const sourceUrl = item.webpage_url ?? item.url ?? '';
        if (!rawId || !item.title || !sourceUrl) continue;
        const duration = Math.round(item.duration ?? 0);
        if (duration <= 35 || duration > 1800) continue;

        tracks.push({
          id: `soundcloud:${rawId}`,
          provider: 'soundcloud',
          providerTrackId: rawId,
          title: item.title,
          artist: item.uploader || 'SoundCloud Artist',
          duration,
          artworkUrl: item.thumbnail,
          sourceUrl,
          playCount: item.view_count,
        });
      } catch {
        // ignore invalid line
      }
    }
    return rankSearchResults(tracks, query).slice(0, limit);
  }

  async getStreamUrl(providerTrackId: string, sourceUrl?: string): Promise<ResolvedStream> {
    try {
      let clientId = await this.ensureClientId();
      if (clientId) {
        let tc = this.transcodingCache.get(providerTrackId);
        if (!tc) {
          let trackRes = await fetch(
            `https://api-v2.soundcloud.com/tracks/${encodeURIComponent(providerTrackId)}?client_id=${clientId}`,
            { signal: AbortSignal.timeout(5000) },
          );
          if (trackRes.status === 401 || trackRes.status === 403) {
            clientId = await this.ensureClientId(true);
            if (clientId) {
              trackRes = await fetch(
                `https://api-v2.soundcloud.com/tracks/${encodeURIComponent(providerTrackId)}?client_id=${clientId}`,
                { signal: AbortSignal.timeout(5000) },
              );
            }
          }
          if (trackRes.ok) {
            const trackData = (await trackRes.json()) as ScApiTrack;
            const picked = this.pickPlayableTranscoding(trackData.media?.transcodings);
            if (picked) {
              tc = picked;
              this.cacheTranscoding(providerTrackId, tc);
            }
          }
        }

        if (tc && clientId) {
          const sep = tc.url.includes('?') ? '&' : '?';
          let res = await fetch(`${tc.url}${sep}client_id=${clientId}`, {
            signal: AbortSignal.timeout(5000),
          });
          if (res.status === 401 || res.status === 403) {
            clientId = await this.ensureClientId(true);
            if (clientId) {
              res = await fetch(`${tc.url}${sep}client_id=${clientId}`, {
                signal: AbortSignal.timeout(5000),
              });
            }
          }
          if (res.ok) {
            const data = (await res.json()) as { url?: string };
            if (data.url) {
              return {
                url: data.url,
                mimeType: tc.protocol === 'progressive' ? tc.mimeType : 'audio/mpeg',
                expiresAt: Date.now() + 55 * 60_000,
              };
            }
          }
        }
      }
    } catch {
      // fallback to yt-dlp below
    }

    const target = sourceUrl || `https://api.soundcloud.com/tracks/${providerTrackId}`;
    const stdout = await runYtDlp([
      '-f',
      'bestaudio/best',
      '-g',
      '--no-playlist',
      '--no-warnings',
      target,
    ]);
    const streamUrl = stdout.trim().split(/\r?\n/).find((l) => l.startsWith('http'));
    if (!streamUrl) {
      throw new Error('Не удалось получить аудиопоток с SoundCloud');
    }
    return {
      url: streamUrl,
      mimeType: 'audio/mpeg',
      expiresAt: Date.now() + 55 * 60_000,
    };
  }

  async getTrending(category = 'all'): Promise<Track[]> {
    const queryMap: Record<string, string> = {
      all: 'the weeknd',
      pop: 'pop hits',
      electronic: 'synthwave house mix',
      lofi: 'lofi chillhop beats',
      hiphop: 'hip hop rap',
      rock: 'rock classics',
    };
    return this.search(queryMap[category] ?? `${category} music`, 16);
  }
}
