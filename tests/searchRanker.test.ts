import { describe, expect, it } from 'vitest';
import { rankSearchResults } from '../src/main/providers/searchRanker';
import type { Track } from '../src/shared/types';

const mk = (overrides: Partial<Track>): Track => ({
  id: overrides.id ?? 'soundcloud:1',
  provider: 'soundcloud',
  providerTrackId: overrides.providerTrackId ?? '1',
  title: overrides.title ?? 'Track',
  artist: overrides.artist ?? 'Artist',
  duration: overrides.duration ?? 200,
  playCount: overrides.playCount,
  isVerified: overrides.isVerified,
});

describe('rankSearchResults', () => {
  it('ranks verified original artist tracks above covers, slowed, and karaoke', () => {
    const tracks: Track[] = [
      mk({ id: '1', title: 'Blinding Lights (Acoustic Cover)', artist: 'Random Cover Guy', playCount: 50000 }),
      mk({ id: '2', title: 'Blinding Lights (Slowed + Reverb)', artist: 'Nightcore Edits', playCount: 900000 }),
      mk({ id: '3', title: 'Blinding Lights', artist: 'The Weeknd', playCount: 50000000, isVerified: true }),
      mk({ id: '4', title: 'Save Your Tears (Karaoke)', artist: 'Karaoke Channel', playCount: 10000 }),
    ];

    const ranked = rankSearchResults(tracks, 'the weeknd');
    expect(ranked[0].id).toBe('3');
    expect(ranked[0].artist).toBe('The Weeknd');
  });

  it('does not penalize remixes when user explicitly searches for remix', () => {
    const tracks: Track[] = [
      mk({ id: '1', title: 'Starboy (Kygo Remix)', artist: 'The Weeknd', playCount: 2000000, isVerified: true }),
      mk({ id: '2', title: 'Starboy (Piano Cover)', artist: 'Piano Guy', playCount: 100000 }),
    ];

    const ranked = rankSearchResults(tracks, 'the weeknd starboy remix');
    expect(ranked[0].id).toBe('1');
  });

  it('demotes 30-second previews and deduplicates identical artist+title', () => {
    const tracks: Track[] = [
      mk({ id: '1', title: 'Often', artist: 'The Weeknd', duration: 30, playCount: 5000000, isVerified: true }),
      mk({ id: '2', title: 'Often', artist: 'The Weeknd', duration: 249, playCount: 10000000, isVerified: true }),
    ];

    const ranked = rankSearchResults(tracks, 'the weeknd often');
    expect(ranked).toHaveLength(1);
    expect(ranked[0].id).toBe('2');
  });
});
