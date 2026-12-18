import type { LyricLine, LyricsResult } from '../../shared/types';

export function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const timeRegex = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const rawLine of lrc.split(/\r?\n/)) {
    const matches = [...rawLine.matchAll(timeRegex)];
    if (matches.length === 0) continue;

    const text = rawLine.replace(timeRegex, '').trim();
    if (!text) continue;

    for (const m of matches) {
      const minutes = Number(m[1]);
      const seconds = Number(m[2]);
      const fracRaw = m[3] ?? '0';
      const millis = fracRaw.length === 3 ? Number(fracRaw) : Number(fracRaw) * 10;
      const time = minutes * 60 + seconds + millis / 1000;
      lines.push({ time, text });
    }
  }

  return lines.sort((a, b) => a.time - b.time);
}

interface LrclibItem {
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

export async function fetchLyrics(title: string, artist: string, duration?: number): Promise<LyricsResult> {
  const cleanTitle = title.replace(/\(.*?\)|\[.*?\]/g, '').trim();
  const cleanArtist = artist.split(/,|feat\.|ft\./i)[0].trim();

  try {
    const params = new URLSearchParams({
      track_name: cleanTitle,
      artist_name: cleanArtist,
    });
    if (duration && duration > 0) {
      params.set('duration', String(Math.round(duration)));
    }
    const directRes = await fetch(`https://lrclib.net/api/get?${params.toString()}`, {
      signal: AbortSignal.timeout(7000),
    });
    if (directRes.ok) {
      const item = (await directRes.json()) as LrclibItem;
      if (item.syncedLyrics || item.plainLyrics) {
        return {
          synced: item.syncedLyrics ? parseLrc(item.syncedLyrics) : [],
          plain: item.plainLyrics ?? undefined,
          source: 'LRCLIB',
        };
      }
    }
  } catch {
    // fallback to search endpoint
  }

  try {
    const searchUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(`${cleanArtist} ${cleanTitle}`)}`;
    const searchRes = await fetch(searchUrl, { signal: AbortSignal.timeout(7000) });
    if (searchRes.ok) {
      const list = (await searchRes.json()) as LrclibItem[];
      const match = list.find((i) => i.syncedLyrics) ?? list.find((i) => i.plainLyrics);
      if (match) {
        return {
          synced: match.syncedLyrics ? parseLrc(match.syncedLyrics) : [],
          plain: match.plainLyrics ?? undefined,
          source: 'LRCLIB',
        };
      }
    }
  } catch {
    // ignore
  }

  return { synced: [] };
}
