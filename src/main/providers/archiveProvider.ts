import type { ResolvedStream, Track } from '../../shared/types';
import type { MusicProvider } from './types';

interface ArchiveDoc {
  identifier?: string;
  title?: string;
  creator?: string | string[];
}

interface ArchiveFile {
  name?: string;
  format?: string;
  length?: string;
}

export class ArchiveProvider implements MusicProvider {
  readonly id = 'archive' as const;
  readonly name = 'Internet Archive';
  readonly description = 'Открытая коллекция аудиозаписей archive.org (прямой HTTPS)';
  readonly capabilities = {
    search: true,
    trending: true,
    offlineDownload: true,
  };

  async isAvailable(): Promise<boolean> {
    return true;
  }

  async search(query: string, limit = 15): Promise<Track[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];

    const safeQ = trimmed.replace(/[()"]/g, ' ');
    const url = `https://archive.org/advancedsearch.php?q=(${encodeURIComponent(safeQ)})+AND+mediatype:(audio)&fl[]=identifier,title,creator&sort[]=downloads+desc&rows=${Math.min(limit, 20)}&output=json`;

    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) {
      throw new Error(`Internet Archive HTTP ${res.status}`);
    }
    const json = (await res.json()) as { response?: { docs?: ArchiveDoc[] } };
    const docs = json.response?.docs ?? [];

    return docs
      .filter((d) => Boolean(d.identifier && d.title))
      .map((d) => {
        const identifier = d.identifier!;
        const creator = Array.isArray(d.creator) ? d.creator[0] : d.creator;
        return {
          id: `archive:${identifier}`,
          provider: 'archive' as const,
          providerTrackId: identifier,
          title: d.title!,
          artist: creator || 'Internet Archive',
          duration: 0,
          artworkUrl: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
          sourceUrl: `https://archive.org/details/${encodeURIComponent(identifier)}`,
        };
      });
  }

  async getStreamUrl(providerTrackId: string): Promise<ResolvedStream> {
    const metaUrl = `https://archive.org/metadata/${encodeURIComponent(providerTrackId)}`;
    const res = await fetch(metaUrl, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) {
      throw new Error(`Archive metadata HTTP ${res.status}`);
    }
    const meta = (await res.json()) as { files?: ArchiveFile[] };
    const files = meta.files ?? [];

    const preferredExt = ['.mp3', '.m4a', '.ogg', '.flac', '.wav'];
    let picked: ArchiveFile | undefined;
    for (const ext of preferredExt) {
      picked = files.find((f) => f.name && f.name.toLowerCase().endsWith(ext) && !f.name.includes('_64kb'));
      if (picked) break;
    }
    if (!picked) {
      picked = files.find((f) => f.name && /\.(mp3|m4a|ogg|flac|wav)$/i.test(f.name));
    }

    if (!picked?.name) {
      throw new Error('В записи Internet Archive не найден аудиофайл');
    }

    const encodedPath = picked.name.split('/').map(encodeURIComponent).join('/');
    const mimeMap: Record<string, string> = {
      '.mp3': 'audio/mpeg',
      '.m4a': 'audio/mp4',
      '.ogg': 'audio/ogg',
      '.flac': 'audio/flac',
      '.wav': 'audio/wav',
    };
    const ext = Object.keys(mimeMap).find((e) => picked!.name!.toLowerCase().endsWith(e)) ?? '.mp3';

    return {
      url: `https://archive.org/download/${encodeURIComponent(providerTrackId)}/${encodedPath}`,
      mimeType: mimeMap[ext],
      expiresAt: Date.now() + 6 * 60 * 60_000,
    };
  }

  async getTrending(category = 'jazz'): Promise<Track[]> {
    const queryMap: Record<string, string> = {
      all: 'classical piano jazz instrumental',
      jazz: 'jazz instrumental',
      classical: 'beethoven piano symphony',
      electronic: 'ambient electronic synth',
      rock: 'live concert rock',
    };
    return this.search(queryMap[category] ?? category, 12);
  }
}
