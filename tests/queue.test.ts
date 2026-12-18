import { beforeEach, describe, expect, it } from 'vitest';
import type { Track } from '../src/shared/types';
import {
  computeNextIndex,
  computePrevIndex,
  findTrackIndex,
  insertPlayNext,
  removeOneTrack,
  removeTracksOnce,
  reorderArray,
  shuffleWithCurrentFirst,
} from '../src/renderer/store/queueLogic';
import { usePlayerStore } from '../src/renderer/store/usePlayerStore';

const makeTrack = (n: number): Track => ({
  id: `youtube:t${n}`,
  provider: 'youtube',
  providerTrackId: `t${n}`,
  title: `Track ${n}`,
  artist: `Artist ${n}`,
  duration: 180,
});

const resetPlayerStore = () => {
  usePlayerStore.setState({
    queue: [],
    originalQueue: [],
    currentIndex: -1,
    isPlaying: false,
    isLoading: false,
    currentTime: 0,
    duration: 0,
    volume: 0.75,
    isMuted: false,
    shuffle: false,
    repeat: 'off',
    error: null,
    rightPanel: 'none',
    seekRequest: null,
    reloadNonce: 0,
    playbackRate: 1,
    sleepTimerEndsAt: null,
  });
};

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

  it('matches by reference first for duplicate tracks and removes single occurrences', () => {
    const a1 = makeTrack(1);
    const b = makeTrack(2);
    const a2 = makeTrack(1);
    const list = [a1, b, a2];

    expect(findTrackIndex(list, a2)).toBe(2);
    expect(removeOneTrack(list, a2)).toEqual([a1, b]);
    expect(removeTracksOnce(list, [a1, b])).toEqual([a2]);
  });
});

describe('usePlayerStore queue sync & controls', () => {
  beforeEach(resetPlayerStore);

  it('does not resurrect deleted tracks when toggling shuffle on and off', () => {
    const tracks = [makeTrack(1), makeTrack(2), makeTrack(3), makeTrack(4)];
    usePlayerStore.getState().playTrack(tracks[1], tracks);

    // Remove track 3 while unshuffled
    usePlayerStore.getState().removeFromQueue(2);
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual([
      'youtube:t1',
      'youtube:t2',
      'youtube:t4',
    ]);

    // Shuffle on -> off
    usePlayerStore.getState().toggleShuffle();
    expect(usePlayerStore.getState().shuffle).toBe(true);
    expect(usePlayerStore.getState().queue[0].id).toBe('youtube:t2');
    expect(usePlayerStore.getState().queue).toHaveLength(3);

    usePlayerStore.getState().toggleShuffle();
    expect(usePlayerStore.getState().shuffle).toBe(false);
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual([
      'youtube:t1',
      'youtube:t2',
      'youtube:t4',
    ]);
    expect(usePlayerStore.getState().currentIndex).toBe(1);
  });

  it('syncs removal made while shuffled back to originalQueue', () => {
    const tracks = [makeTrack(1), makeTrack(2), makeTrack(3), makeTrack(4)];
    usePlayerStore.getState().playTrack(tracks[0], tracks);
    usePlayerStore.getState().toggleShuffle();

    const removedId = usePlayerStore.getState().queue[2].id;
    usePlayerStore.getState().removeFromQueue(2);

    usePlayerStore.getState().toggleShuffle();
    expect(usePlayerStore.getState().queue.map((t) => t.id)).not.toContain(removedId);
    expect(usePlayerStore.getState().queue).toHaveLength(3);
  });

  it('syncs reorderQueue into originalQueue when unshuffled', () => {
    const tracks = [makeTrack(1), makeTrack(2), makeTrack(3), makeTrack(4)];
    usePlayerStore.getState().playTrack(tracks[0], tracks);

    usePlayerStore.getState().reorderQueue(3, 1);
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual([
      'youtube:t1',
      'youtube:t4',
      'youtube:t2',
      'youtube:t3',
    ]);
    expect(usePlayerStore.getState().originalQueue.map((t) => t.id)).toEqual([
      'youtube:t1',
      'youtube:t4',
      'youtube:t2',
      'youtube:t3',
    ]);

    usePlayerStore.getState().toggleShuffle();
    usePlayerStore.getState().toggleShuffle();
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual([
      'youtube:t1',
      'youtube:t4',
      'youtube:t2',
      'youtube:t3',
    ]);
  });

  it('preserves originalQueue order when reordering while shuffled', () => {
    const tracks = [makeTrack(1), makeTrack(2), makeTrack(3), makeTrack(4)];
    usePlayerStore.getState().playTrack(tracks[0], tracks);
    usePlayerStore.getState().toggleShuffle();
    const shuffledBefore = [...usePlayerStore.getState().queue];

    usePlayerStore.getState().reorderQueue(3, 1);
    expect(usePlayerStore.getState().queue[1].id).toBe(shuffledBefore[3].id);

    usePlayerStore.getState().toggleShuffle();
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual([
      'youtube:t1',
      'youtube:t2',
      'youtube:t3',
      'youtube:t4',
    ]);
  });

  it('inserts playNext right after current track in originalQueue even while shuffled', () => {
    const tracks = [makeTrack(1), makeTrack(2), makeTrack(3), makeTrack(4)];
    usePlayerStore.getState().playTrack(tracks[2], tracks); // current = t3
    usePlayerStore.getState().toggleShuffle();

    const extra = makeTrack(99);
    usePlayerStore.getState().playNext(extra);

    expect(usePlayerStore.getState().queue[1].id).toBe('youtube:t99');
    expect(usePlayerStore.getState().originalQueue.map((t) => t.id)).toEqual([
      'youtube:t1',
      'youtube:t2',
      'youtube:t3',
      'youtube:t99',
      'youtube:t4',
    ]);
  });

  it('handles duplicate tracks with playAtIndex and single-occurrence removal', () => {
    const t1a = makeTrack(1);
    const t2 = makeTrack(2);
    const t1b = makeTrack(1);
    const tracks = [t1a, t2, t1b];

    usePlayerStore.getState().playTrack(t1a, tracks);
    usePlayerStore.getState().playAtIndex(2);
    expect(usePlayerStore.getState().currentIndex).toBe(2);
    expect(usePlayerStore.getState().queue[2]).toBe(t1b);

    usePlayerStore.getState().removeFromQueue(2);
    expect(usePlayerStore.getState().queue).toEqual([t1a, t2]);
    expect(usePlayerStore.getState().originalQueue).toEqual([t1a, t2]);
    expect(usePlayerStore.getState().currentIndex).toBe(1);
  });

  it('handles duplicate tracks accurately when unshuffling', () => {
    const t1a = makeTrack(1);
    const t2 = makeTrack(2);
    const t1b = makeTrack(1);
    const tracks = [t1a, t2, t1b];

    usePlayerStore.getState().playTrack(t1a, tracks);
    usePlayerStore.getState().playAtIndex(2); // specifically the second occurrence
    usePlayerStore.getState().toggleShuffle();
    expect(usePlayerStore.getState().queue[0]).toBe(t1b);

    usePlayerStore.getState().toggleShuffle();
    expect(usePlayerStore.getState().currentIndex).toBe(2);
    expect(usePlayerStore.getState().queue[2]).toBe(t1b);
  });

  it('supports clearUpcoming, clearQueue, retryCurrentTrack, playbackRate clamping, and sleep timer', () => {
    const tracks = [makeTrack(1), makeTrack(2), makeTrack(3)];
    usePlayerStore.getState().playTrack(tracks[1], tracks);

    usePlayerStore.getState().clearUpcoming();
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual(['youtube:t1', 'youtube:t2']);
    expect(usePlayerStore.getState().originalQueue.map((t) => t.id)).toEqual(['youtube:t1', 'youtube:t2']);

    usePlayerStore.getState().setError('boom');
    usePlayerStore.getState().setPlaying(false);
    const prevNonce = usePlayerStore.getState().reloadNonce;
    usePlayerStore.getState().retryCurrentTrack();
    expect(usePlayerStore.getState().reloadNonce).toBe(prevNonce + 1);
    expect(usePlayerStore.getState().error).toBeNull();
    expect(usePlayerStore.getState().isLoading).toBe(true);
    expect(usePlayerStore.getState().isPlaying).toBe(true);

    usePlayerStore.getState().setPlaybackRate(5);
    expect(usePlayerStore.getState().playbackRate).toBe(2);
    usePlayerStore.getState().setPlaybackRate(0.1);
    expect(usePlayerStore.getState().playbackRate).toBe(0.5);
    usePlayerStore.getState().setPlaybackRate(1.25);
    expect(usePlayerStore.getState().playbackRate).toBe(1.25);

    const before = Date.now();
    usePlayerStore.getState().setSleepTimer(15);
    expect(usePlayerStore.getState().sleepTimerEndsAt).toBeGreaterThanOrEqual(before + 15 * 60_000 - 50);
    usePlayerStore.getState().setSleepTimer(null);
    expect(usePlayerStore.getState().sleepTimerEndsAt).toBeNull();

    usePlayerStore.getState().clearQueue();
    expect(usePlayerStore.getState().queue).toEqual([]);
    expect(usePlayerStore.getState().originalQueue).toEqual([]);
    expect(usePlayerStore.getState().currentIndex).toBe(-1);
    expect(usePlayerStore.getState().isPlaying).toBe(false);
  });
});
