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
