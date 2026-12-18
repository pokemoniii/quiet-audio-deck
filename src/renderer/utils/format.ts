import type { ProviderId } from '../../shared/types';

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 Б';
  const units = ['Б', 'КБ', 'МБ', 'ГБ'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function pluralizeRu(count: number, one: string, few: string, many: string): string {
  const abs = Math.abs(Math.floor(count));
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod100 >= 11 && mod100 <= 19) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

export function getProviderLabel(id: ProviderId): string {
  switch (id) {
    case 'youtube':
      return 'YouTube Music';
    case 'soundcloud':
      return 'SoundCloud';
    case 'archive':
      return 'Internet Archive';
    default:
      return id;
  }
}

export function getArtworkSrc(proxyPort: number, artworkUrl?: string): string | undefined {
  if (!artworkUrl) return undefined;
  if (artworkUrl.startsWith('data:') || artworkUrl.startsWith('blob:')) return artworkUrl;
  if (!proxyPort) return artworkUrl;
  return `http://127.0.0.1:${proxyPort}/artwork?url=${encodeURIComponent(artworkUrl)}`;
}

export function getStreamSrc(
  proxyPort: number,
  provider: string,
  providerTrackId: string,
  sourceUrl?: string,
): string {
  const qs = sourceUrl ? `?sourceUrl=${encodeURIComponent(sourceUrl)}` : '';
  return `http://127.0.0.1:${proxyPort}/stream/${encodeURIComponent(provider)}/${encodeURIComponent(providerTrackId)}${qs}`;
}
