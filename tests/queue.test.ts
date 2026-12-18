import { describe, expect, it } from 'vitest';
import type { Track } from '../src/shared/types';
import {
  computeNextIndex,
  computePrevIndex,
  insertPlayNext,
  reorderArray,
  shuffleWithCurrentFirst,
} from '../src/renderer/store/queueLogic';

const makeTrack = (n: number): Track => ({
  id: `youtube:t${n}`,
  provider: 'youtube',
  providerTrackId: `t${n}`,
  title: `Track ${n}`,
  artist: `Artist ${n}`,
  duration: 180,
});

describe('queueLogic', () => {
  it('advances and wraps correctly with repeat modes', () => {
    const q = [makeTrack(1), makeTrack(2), makeTrack(3)];

    expect(computeNextIndex({ queue: q, originalQueue: q, currentIndex: 0, shuffle: false, repeat: 'off' })).toBe(1);
    expect(computeNextIndex({ queue: q, originalQueue: q, currentIndex: 2, shuffle: false, repeat: 'off' })).toBe(-1);
    expect(computeNextIndex({ queue: q, originalQueue: q, currentIndex: 2, shuffle: false, repeat: 'all' })).toBe(0);
    expect(computeNextIndex({ queue: q, originalQueue: q, currentIndex: 1, shuffle: false, repeat: 'one' }, false)).toBe(1);
    expect(computeNextIndex({ queue: q, originalQueue: q, currentIndex: 1, shuffle: false, repeat: 'one' }, true)).toBe(2);
  });

  it('computes previous index properly', () => {
    const q = [makeTrack(1), makeTrack(2), makeTrack(3)];
    expect(computePrevIndex({ queue: q, originalQueue: q, currentIndex: 2, shuffle: false, repeat: 'off' })).toBe(1);
    expect(computePrevIndex({ queue: q, originalQueue: q, currentIndex: 0, shuffle: false, repeat: 'off' })).toBe(0);
    expect(computePrevIndex({ queue: q, originalQueue: q, currentIndex: 0, shuffle: false, repeat: 'all' })).toBe(2);
  });

  it('keeps current track first when shuffling', () => {
    const q = [makeTrack(1), makeTrack(2), makeTrack(3), makeTrack(4)];
    const shuffled = shuffleWithCurrentFirst(q, 2);
    expect(shuffled).toHaveLength(4);
    expect(shuffled[0].id).toBe('youtube:t3');
  });

  it('inserts playNext right after current index and reorders cleanly', () => {
    const q = [makeTrack(1), makeTrack(2), makeTrack(3)];
    const withNext = insertPlayNext(q, 0, makeTrack(99));
    expect(withNext.map((t) => t.id)).toEqual(['youtube:t1', 'youtube:t99', 'youtube:t2', 'youtube:t3']);

    const reordered = reorderArray(withNext, 3, 1);
    expect(reordered.map((t) => t.id)).toEqual(['youtube:t1', 'youtube:t3', 'youtube:t99', 'youtube:t2']);
  });
});
