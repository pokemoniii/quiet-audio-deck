import type { ResolvedStream, Track } from '../../shared/types';
import { rankSearchResults } from './searchRanker';
import type { MusicProvider } from './types';
import { resolveYtDlpPath, runYtDlp } from './ytdlpHelper';

const CATEGORY_QUERIES: Record<string, string> = {
  all: 'official audio music hits 2026',
  pop: 'pop music hits official audio',
  rock: 'rock classics hits audio',
  hiphop: 'hip hop rap beats official audio',
  electronic: 'electronic synthwave house mix',
  lofi: 'lofi hip hop chill beats',
  jazz: 'jazz instrumental smooth',
  classical: 'classical piano orchestra masterpiece',
  soundtrack: 'epic film soundtrack orchestral',
};

export function parseDurationText(text?: string): number {
  if (!text) return 0;
  const parts = text.trim().split(':').map((n) => Number(n));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0];
  return 0;
}

function collectVideoRenderers(node: unknown, out: Record<string, unknown>[]): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectVideoRenderers(item, out);
    return;
  }
  const obj = node as Record<string, unknown>;
  if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
    out.push(obj.videoRenderer as Record<string, unknown>);
    return;
  }
  for (const val of Object.values(obj)) {
    collectVideoRenderers(val, out);
  }
}

function readRunsText(field: unknown): string {
  if (!field || typeof field !== 'object') return '';
  const f = field as { simpleText?: string; runs?: Array<{ text?: string }> };
  if (typeof f.simpleText === 'string') return f.simpleText;
  if (Array.isArray(f.runs)) return f.runs.map((r) => r.text ?? '').join('');
  return '';
}

function cleanTrackTitle(rawTitle: string, channelName: string): { title: string; artist: string } {
  const cleaned = rawTitle
    .replace(/\s*\((official\s*(music\s*)?video|official\s*audio|lyric\s*video|lyrics|visualizer|hd|4k)\)/gi, '')
    .replace(/\s*\[(official\s*(music\s*)?video|official\s*audio|lyrics|visualizer)\]/gi, '')
    .trim();

  const dashIdx = cleaned.indexOf(' - ');
  if (dashIdx > 1 && dashIdx < cleaned.length - 3) {
    const possibleArtist = cleaned.slice(0, dashIdx).trim();
    const possibleTitle = cleaned.slice(dashIdx + 3).trim();
    if (possibleArtist.length <= 45) {
      return { artist: possibleArtist, title: possibleTitle };
    }
  }
  const artist = channelName.replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').trim() || 'Unknown Artist';
  return { title: cleaned || rawTitle, artist };
}

export class YouTubeProvider implements MusicProvider {
  readonly id = 'youtube' as const;
  readonly name = 'YouTube Music';
  readonly description = 'Быстрый поиск через Innertube и чистый аудиопоток без рекламы';
  readonly capabilities = {
    search: true,
    trending: true,
    offlineDownload: true,
  };

  async isAvailable(): Promise<boolean> {
    const bin = await resolveYtDlpPath();
    return bin !== null;
  }

  async search(query: string, limit = 20): Promise<Track[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];

    try {
      const tracks = await this.searchInnertube(trimmed, limit);
      if (tracks.length > 0) return tracks;
    } catch {
      // fallback to yt-dlp search below
    }
    return this.searchYtDlp(trimmed, limit);
  }

  private async searchInnertube(query: string, limit: number): Promise<Track[]> {
    const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'WEB',
            clientVersion: '2.20250101.00.00',
            hl: 'ru',
            gl: 'US',
          },
        },
        query,
        params: 'EgIQAQ%3D%3D',
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      throw new Error(`Innertube HTTP ${res.status}`);
    }

    const data = await res.json();
    const renderers: Record<string, unknown>[] = [];
    collectVideoRenderers(data, renderers);

    const tracks: Track[] = [];
    const seen = new Set<string>();

    for (const vr of renderers) {
      const videoId = typeof vr.videoId === 'string' ? vr.videoId : '';
      if (!videoId || seen.has(videoId)) continue;

      const durationText = readRunsText(vr.lengthText);
      const duration = parseDurationText(durationText);
      // Skip livestreams (0 duration) or ultra-long compilations (> 20 min)
      if (duration <= 0 || duration > 1200) continue;

      const rawTitle = readRunsText(vr.title);
      const channel = readRunsText(vr.ownerText) || readRunsText(vr.longBylineText);
      if (!rawTitle) continue;

      seen.add(videoId);
      const { title, artist } = cleanTrackTitle(rawTitle, channel);
      const viewText = readRunsText(vr.viewCountText);
      const viewDigits = viewText.replace(/[^\d]/g, '');
      const playCount = viewDigits ? Number(viewDigits) : undefined;
      const isVerified = Array.isArray(vr.ownerBadges) && vr.ownerBadges.length > 0;

      tracks.push({
        id: `youtube:${videoId}`,
        provider: 'youtube',
        providerTrackId: videoId,
        title,
        artist,
        duration,
        artworkUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        sourceUrl: `https://www.youtube.com/watch?v=${videoId}`,
        playCount,
        isVerified,
      });

      if (tracks.length >= Math.min(limit * 2, 40)) break;
    }

    return rankSearchResults(tracks, query).slice(0, limit);
  }

  private async searchYtDlp(query: string, limit: number): Promise<Track[]> {
    const fetchCount = Math.min(Math.max(limit * 2, 10), 25);
    const out = await runYtDlp([
      '--flat-playlist',
      '--dump-json',
      '--no-warnings',
      `ytsearch${fetchCount}:${query}`,
    ]);

    const tracks: Track[] = [];
    for (const line of out.split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        const item = JSON.parse(line) as {
          id?: string;
          title?: string;
          uploader?: string;
          channel?: string;
          duration?: number;
          thumbnail?: string;
        };
        if (!item.id || !item.title) continue;
        const duration = Math.round(item.duration ?? 0);
        if (duration <= 0 || duration > 1200) continue;
        const { title, artist } = cleanTrackTitle(item.title, item.channel ?? item.uploader ?? '');
        tracks.push({
          id: `youtube:${item.id}`,
          provider: 'youtube',
          providerTrackId: item.id,
          title,
          artist,
          duration,
          artworkUrl: item.thumbnail ?? `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`,
          sourceUrl: `https://www.youtube.com/watch?v=${item.id}`,
        });
      } catch {
        // ignore malformed json line
      }
    }
    return rankSearchResults(tracks, query).slice(0, limit);
  }

  async getStreamUrl(providerTrackId: string): Promise<ResolvedStream> {
    const url = `https://www.youtube.com/watch?v=${providerTrackId}`;
    const stdout = await runYtDlp([
      '-f',
      'bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio',
      '-g',
      '--no-playlist',
      '--no-warnings',
      url,
    ]);

    const streamUrl = stdout.trim().split(/\r?\n/).find((l) => l.startsWith('http'));
    if (!streamUrl) {
      throw new Error('Не удалось получить аудиопоток с YouTube');
    }

    const mimeType = streamUrl.includes('mime=audio%2Fwebm') || streamUrl.includes('.webm')
      ? 'audio/webm'
      : 'audio/mp4';

    return {
      url: streamUrl,
      mimeType,
      expiresAt: Date.now() + 90 * 60_000,
    };
  }

  async getTrending(category = 'all'): Promise<Track[]> {
    const query = CATEGORY_QUERIES[category] ?? `${category} music audio`;
    return this.search(query, 16);
  }
}
