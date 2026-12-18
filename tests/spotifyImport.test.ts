import { describe, expect, it } from 'vitest';
import {
  extractSpotifyEmbedData,
  parseSpotifyUrl,
  parseTrackListText,
} from '../src/main/services/spotifyImportService';

describe('spotifyImportService', () => {
  it('parses Spotify playlist and album URLs and URIs', () => {
    expect(parseSpotifyUrl('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=123')).toEqual({
      type: 'playlist',
      id: '37i9dQZF1DXcBWIGoYBM5M',
    });
    expect(parseSpotifyUrl('https://open.spotify.com/intl-ru/album/4aawyAB9vmqN3uQ7FjRGTy')).toEqual({
      type: 'album',
      id: '4aawyAB9vmqN3uQ7FjRGTy',
    });
    expect(parseSpotifyUrl('spotify:playlist:37i9dQZF1DXcBWIGoYBM5M')).toEqual({
      type: 'playlist',
      id: '37i9dQZF1DXcBWIGoYBM5M',
    });
    expect(parseSpotifyUrl('https://example.com/not-spotify')).toBeNull();
  });

  it('extracts playlist name, cover, and tracks from embed __NEXT_DATA__', () => {
    const payload = {
      props: {
        pageProps: {
          state: {
            data: {
              entity: {
                name: 'Late Night Vibes',
                coverArt: { sources: [{ url: 'https://i.scdn.co/image/abc' }] },
                trackList: [
                  { title: 'Blinding Lights', subtitle: 'The\u00a0Weeknd', duration: 200040 },
                  { title: 'Get Lucky', subtitle: 'Daft Punk, Pharrell Williams', duration: 248000 },
                ],
              },
            },
          },
        },
      },
    };
    const html = `<html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(payload)}</script></body></html>`;
    const extracted = extractSpotifyEmbedData(html);
    expect(extracted.name).toBe('Late Night Vibes');
    expect(extracted.coverUrl).toBe('https://i.scdn.co/image/abc');
    expect(extracted.tracks).toEqual([
      { title: 'Blinding Lights', artist: 'The Weeknd', durationSec: 200 },
      { title: 'Get Lucky', artist: 'Daft Punk, Pharrell Williams', durationSec: 248 },
    ]);
  });

  it('parses both plain track lists and Exportify CSVs', () => {
    const plain = `
1. The Weeknd - Starboy
Daft Punk — Instant Crush
`;
    expect(parseTrackListText(plain)).toEqual([
      { artist: 'The Weeknd', title: 'Starboy', durationSec: 0 },
      { artist: 'Daft Punk', title: 'Instant Crush', durationSec: 0 },
    ]);

    const csv = `Track URI,Track Name,Artist Name(s),Duration (ms)
spotify:track:1,"Blinding Lights","The Weeknd",200040
spotify:track:2,"One More Time","Daft Punk;Romanthony",320000`;
    expect(parseTrackListText(csv)).toEqual([
      { title: 'Blinding Lights', artist: 'The Weeknd', durationSec: 200 },
      { title: 'One More Time', artist: 'Daft Punk, Romanthony', durationSec: 320 },
    ]);
  });
});
