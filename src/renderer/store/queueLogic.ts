import type { RepeatMode, Track } from '../../shared/types';

export interface QueueState {
  queue: Track[];
  originalQueue: Track[];
  currentIndex: number;
  shuffle: boolean;
  repeat: RepeatMode;
}

export function shuffleWithCurrentFirst(tracks: Track[], currentIndex: number): Track[] {
  if (tracks.length <= 1) return [...tracks];
  const current = tracks[currentIndex];
  const rest = tracks.filter((_, idx) => idx !== currentIndex);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return current ? [current, ...rest] : rest;
}

export function computeNextIndex(state: QueueState, manual = false): number {
  const { queue, currentIndex, repeat } = state;
  if (queue.length === 0) return -1;
  if (!manual && repeat === 'one') return currentIndex;
  if (currentIndex + 1 < queue.length) return currentIndex + 1;
  if (repeat === 'all' || manual) {
    return repeat === 'all' ? 0 : -1;
  }
  return -1;
}

export function computePrevIndex(state: QueueState): number {
  const { queue, currentIndex, repeat } = state;
  if (queue.length === 0) return -1;
  if (currentIndex > 0) return currentIndex - 1;
  if (repeat === 'all') return queue.length - 1;
  return 0;
}

export function reorderArray<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }
  const copy = [...items];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export function insertPlayNext(queue: Track[], currentIndex: number, track: Track): Track[] {
  const copy = [...queue];
  const insertAt = currentIndex >= 0 ? currentIndex + 1 : 0;
  copy.splice(insertAt, 0, track);
  return copy;
}
