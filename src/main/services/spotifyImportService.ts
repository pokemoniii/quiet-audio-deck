import type { ProviderId, SpotifyImportProgress, SpotifyImportResult, Track } from '../../shared/types';
import type { ProviderRegistry } from '../providers/registry';
import type { StorageService } from './storageService';

export interface ParsedTrackItem {
  title: string;
  artist: string;
  durationSec: number;
}

export interface ParsedSpotifyCollection {
  name: string;
  coverUrl?: string;
  tracks: ParsedTrackItem[];
}

export function parseSpotifyUrl(input: string): { type: 'playlist' | 'album'; id: string } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const uriMatch = /^spotify:(playlist|album):([a-zA-Z0-9]{10,40})$/i.exec(trimmed);
  if (uriMatch) {
    return { type: uriMatch[1].toLowerCase() as 'playlist' | 'album', id: uriMatch[2] };
  }

  const urlMatch = /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album)\/([a-zA-Z0-9]{10,40})/i.exec(trimmed);
  if (urlMatch) {
    return { type: urlMatch[1].toLowerCase() as 'playlist' | 'album', id: urlMatch[2] };
  }

  return null;
}

export function extractSpotifyEmbedData(html: string): ParsedSpotifyCollection {
  const m = /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/.exec(html);
  if (!m?.[1]) {
    throw new Error('Не удалось прочитать данные плейлиста Spotify. Убедитесь, что плейлист открытый (Public).');
  }

  const json = JSON.parse(m[1]) as {
    props?: {
      pageProps?: {
        state?: {
          data?: {
            entity?: {
              name?: string;
              title?: string;
              coverArt?: { sources?: Array<{ url?: string }> };
              trackList?: Array<{
                title?: string;
                subtitle?: string;
                duration?: number;
              }>;
            };
          };
        };
      };
    };
  };

  const entity = json?.props?.pageProps?.state?.data?.entity;
  if (!entity || !Array.isArray(entity.trackList) || entity.trackList.length === 0) {
    throw new Error('Плейлист пуст или является приватным. Сделайте его публичным в Spotify или вставьте список треков вручную.');
  }

  const name = (entity.name || entity.title || 'Импорт из Spotify').replace(/\u00a0/g, ' ').trim();
  const coverUrl = entity.coverArt?.sources?.[0]?.url;

  const tracks: ParsedTrackItem[] = entity.trackList
    .filter((t) => Boolean(t.title))
    .map((t) => ({
      title: (t.title ?? '').replace(/\u00a0/g, ' ').trim(),
      artist: (t.subtitle ?? 'Unknown Artist').replace(/\u00a0/g, ' ').trim(),
      durationSec: Math.round((t.duration ?? 0) / 1000),
    }));

  return { name, coverUrl, tracks };
}

function splitCsvRow(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseTrackListText(text: string): ParsedTrackItem[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  // Detect Exportify CSV format
  const headerCells = splitCsvRow(lines[0]).map((c) => c.toLowerCase());
  const trackIdx = headerCells.findIndex((c) => c === 'track name' || c === 'title' || c === 'название');
  const artistIdx = headerCells.findIndex(
    (c) => c === 'artist name(s)' || c === 'artist name' || c === 'artist' || c === 'исполнитель',
  );
  const durIdx = headerCells.findIndex((c) => c.includes('duration'));

  if (trackIdx >= 0 && artistIdx >= 0) {
    const parsed: ParsedTrackItem[] = [];
    for (const line of lines.slice(1)) {
      const cells = splitCsvRow(line);
      const title = cells[trackIdx]?.trim();
      const artist = cells[artistIdx]?.replace(/;/g, ', ').trim();
      if (!title || !artist) continue;
      const rawDur = durIdx >= 0 ? Number(cells[durIdx]) : 0;
      const durationSec = Number.isFinite(rawDur) && rawDur > 1000 ? Math.round(rawDur / 1000) : 0;
      parsed.push({ title, artist, durationSec });
    }
    return parsed;
  }

  // Plain "Artist - Title" lines
  const result: ParsedTrackItem[] = [];
  for (const raw of lines) {
    const cleaned = raw.replace(/^\d+[.)]\s+/, '').trim();
    const sepMatch = /\s[-–—]\s/.exec(cleaned);
    if (sepMatch && sepMatch.index > 0) {
      const artist = cleaned.slice(0, sepMatch.index).trim();
      const title = cleaned.slice(sepMatch.index + sepMatch[0].length).trim();
      if (artist && title) {
        result.push({ artist, title, durationSec: 0 });
      }
    } else if (cleaned.length > 1) {
      result.push({ artist: '', title: cleaned, durationSec: 0 });
    }
  }
  return result;
}

function pickBestCandidate(candidates: Track[], durationSec: number): Track | undefined {
  if (candidates.length === 0) return undefined;
  if (durationSec <= 0) return candidates[0];

  // Prefer one of the top 3 ranked candidates whose duration is closest to Spotify's duration
  const top = candidates.slice(0, 3);
  let best = top[0];
  let bestDiff = Math.abs((best.duration || durationSec) - durationSec);

  for (const cand of top.slice(1)) {
    if (cand.duration <= 0) continue;
    const diff = Math.abs(cand.duration - durationSec);
    if (diff < bestDiff && diff <= 20) {
      best = cand;
      bestDiff = diff;
    }
  }
  return best;
}

export async function fetchSpotifyCollection(url: string): Promise<ParsedSpotifyCollection> {
  const parsed = parseSpotifyUrl(url);
  if (!parsed) {
    throw new Error('Некорректная ссылка Spotify. Вставьте ссылку вида https://open.spotify.com/playlist/...');
  }

  const embedUrl = `https://open.spotify.com/embed/${parsed.type}/${parsed.id}`;
  const res = await fetch(embedUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    },
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new Error(`Spotify вернул ошибку HTTP ${res.status}. Проверьте, что плейлист публичный.`);
  }

  const html = await res.text();
  return extractSpotifyEmbedData(html);
}

export async function matchAndCreatePlaylist(params: {
  name: string;
  coverUrl?: string;
  items: ParsedTrackItem[];
  provider: ProviderId;
  registry: ProviderRegistry;
  storage: StorageService;
  onProgress?: (p: SpotifyImportProgress) => void;
}): Promise<SpotifyImportResult> {
  const { name, coverUrl, items, provider, registry, storage, onProgress } = params;
  await registry.warmUp();

  const total = items.length;
  const matchedTracks: Array<Track | null> = new Array(total).fill(null);
  const unmatched: string[] = [];
  let completed = 0;
  let matchedCount = 0;
  let cursor = 0;

  const workerCount = Math.min(4, Math.max(1, total));
  const workers = Array.from({ length: workerCount }, async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= total) break;

      const item = items[idx];
      const primaryArtist = item.artist.split(',')[0].trim();
      const query = primaryArtist ? `${primaryArtist} ${item.title}` : item.title;

      let picked: Track | undefined;
      try {
        const res = await registry.search(query, provider, 6);
        picked = pickBestCandidate(res.tracks, item.durationSec);
      } catch {
        // leave unmatched
      }

      if (picked) {
        matchedTracks[idx] = picked;
        matchedCount += 1;
      } else {
        unmatched.push(item.artist ? `${item.artist} — ${item.title}` : item.title);
      }

      completed += 1;
      onProgress?.({
        status: 'matching',
        playlistName: name,
        current: completed,
        total,
        matched: matchedCount,
        currentTrack: item.artist ? `${item.artist} — ${item.title}` : item.title,
      });
    }
  });

  await Promise.all(workers);

  const playlist = storage.createPlaylist(name, 'Импортировано из Spotify');
  if (coverUrl) {
    storage.updatePlaylistCover(playlist.id, coverUrl);
  }
  const tracksToAdd = matchedTracks.filter((t): t is Track => Boolean(t));
  if (tracksToAdd.length > 0) {
    storage.addTracksToPlaylist(playlist.id, tracksToAdd);
  }

  const finalPlaylist = storage.getSnapshot().playlists.find((p) => p.id === playlist.id) ?? playlist;
  onProgress?.({
    status: 'done',
    playlistName: finalPlaylist.name,
    current: total,
    total,
    matched: matchedCount,
  });

  return {
    playlist: finalPlaylist,
    total,
    matched: matchedCount,
    unmatched,
  };
}
