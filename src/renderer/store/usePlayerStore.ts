import { create } from 'zustand';
import type { RepeatMode, Track } from '../../shared/types';
import {
  computeNextIndex,
  computePrevIndex,
  findTrackIndex,
  insertPlayNext,
  removeOneTrack,
  removeTracksOnce,
  reorderArray,
  shuffleWithCurrentFirst,
} from './queueLogic';

export type RightPanelMode = 'none' | 'queue' | 'lyrics';

interface PlayerStore {
  queue: Track[];
  originalQueue: Track[];
  currentIndex: number;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  error: string | null;
  rightPanel: RightPanelMode;
  seekRequest: { time: number; seq: number } | null;
  reloadNonce: number;
  playbackRate: number;
  sleepTimerEndsAt: number | null;

  playTrack: (track: Track, contextTracks?: Track[]) => void;
  playAtIndex: (index: number) => void;
  togglePlay: () => void;
  setPlaying: (playing: boolean) => void;
  setLoading: (loading: boolean) => void;
  setTime: (currentTime: number, duration?: number) => void;
  setError: (error: string | null) => void;
  retryCurrentTrack: () => void;
  seek: (time: number) => void;
  next: (manual?: boolean) => void;
  prev: (restartThreshold?: number) => void;
  addToQueue: (track: Track) => void;
  playNext: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  clearUpcoming: () => void;
  clearQueue: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  setPlaybackRate: (rate: number) => void;
  setSleepTimer: (minutes: number | null) => void;
  setRightPanel: (mode: RightPanelMode) => void;
  toggleRightPanel: (mode: Exclude<RightPanelMode, 'none'>) => void;
}

export const usePlayerStore = create<PlayerStore>((set, get) => ({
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

  playTrack: (track, contextTracks) => {
    const state = get();
    if (contextTracks && contextTracks.length > 0) {
      const idx = Math.max(
        0,
        contextTracks.findIndex((t) => t.id === track.id),
      );
      const originalQueue = [...contextTracks];
      const queue = state.shuffle ? shuffleWithCurrentFirst(originalQueue, idx) : [...originalQueue];
      const currentIndex = state.shuffle ? 0 : idx;
      set({
        originalQueue,
        queue,
        currentIndex,
        isPlaying: true,
        isLoading: true,
        currentTime: 0,
        duration: track.duration || 0,
        error: null,
      });
      return;
    }

    const existingIdx = state.queue.findIndex((t) => t.id === track.id);
    if (existingIdx >= 0) {
      set({
        currentIndex: existingIdx,
        isPlaying: true,
        isLoading: true,
        currentTime: 0,
        duration: track.duration || 0,
        error: null,
      });
      return;
    }

    const nextQueue = [...state.queue, track];
    const nextOriginal = [...state.originalQueue, track];
    set({
      queue: nextQueue,
      originalQueue: nextOriginal,
      currentIndex: nextQueue.length - 1,
      isPlaying: true,
      isLoading: true,
      currentTime: 0,
      duration: track.duration || 0,
      error: null,
    });
  },

  playAtIndex: (index) => {
    const state = get();
    if (index < 0 || index >= state.queue.length) return;
    const track = state.queue[index];
    set({
      currentIndex: index,
      isPlaying: true,
      isLoading: true,
      currentTime: 0,
      duration: track?.duration || 0,
      error: null,
    });
  },

  togglePlay: () => {
    const { queue, currentIndex, isPlaying } = get();
    if (queue.length === 0 || currentIndex < 0) return;
    set({ isPlaying: !isPlaying, error: null });
  },

  setPlaying: (isPlaying) => set({ isPlaying }),
  setLoading: (isLoading) => set({ isLoading }),
  setTime: (currentTime, duration) =>
    set((s) => ({
      currentTime,
      duration: duration !== undefined && Number.isFinite(duration) && duration > 0 ? duration : s.duration,
    })),
  setError: (error) => set({ error, isLoading: false }),

  retryCurrentTrack: () => {
    const { queue, currentIndex } = get();
    if (currentIndex < 0 || !queue[currentIndex]) return;
    set((s) => ({
      error: null,
      isLoading: true,
      isPlaying: true,
      reloadNonce: s.reloadNonce + 1,
    }));
  },

  seek: (time) =>
    set((s) => ({
      currentTime: time,
      seekRequest: { time, seq: (s.seekRequest?.seq ?? 0) + 1 },
    })),

  next: (manual = true) => {
    const state = get();
    const nextIdx = computeNextIndex(state, manual);
    if (nextIdx < 0) {
      set({ isPlaying: false, currentTime: 0 });
      return;
    }
    const nextTrack = state.queue[nextIdx];
    set({
      currentIndex: nextIdx,
      isPlaying: true,
      isLoading: true,
      currentTime: 0,
      duration: nextTrack?.duration || 0,
      error: null,
    });
  },

  prev: (restartThreshold = 3) => {
    const state = get();
    if (state.queue.length === 0) return;
    if (state.currentTime > restartThreshold) {
      get().seek(0);
      return;
    }
    const prevIdx = computePrevIndex(state);
    if (prevIdx < 0) return;
    const prevTrack = state.queue[prevIdx];
    set({
      currentIndex: prevIdx,
      isPlaying: true,
      isLoading: true,
      currentTime: 0,
      duration: prevTrack?.duration || 0,
      error: null,
    });
  },

  addToQueue: (track) =>
    set((s) => ({
      queue: [...s.queue, track],
      originalQueue: [...s.originalQueue, track],
    })),

  playNext: (track) =>
    set((s) => {
      const current = s.currentIndex >= 0 ? s.queue[s.currentIndex] : undefined;
      const nextQueue = insertPlayNext(s.queue, s.currentIndex, track);
      const nextOriginal = s.shuffle
        ? insertPlayNext(s.originalQueue, findTrackIndex(s.originalQueue, current), track)
        : insertPlayNext(s.originalQueue, s.currentIndex, track);
      return {
        queue: nextQueue,
        originalQueue: nextOriginal,
      };
    }),

  removeFromQueue: (index) =>
    set((s) => {
      if (index < 0 || index >= s.queue.length) return s;
      const removed = s.queue[index];
      const nextQueue = s.queue.filter((_, i) => i !== index);
      const nextOriginal = s.shuffle
        ? removeOneTrack(s.originalQueue, removed)
        : s.originalQueue.filter((_, i) => i !== index);

      let nextIdx = s.currentIndex;
      let isPlaying = s.isPlaying;
      if (nextQueue.length === 0) {
        nextIdx = -1;
        isPlaying = false;
      } else if (index < s.currentIndex) {
        nextIdx -= 1;
      } else if (index === s.currentIndex) {
        nextIdx = Math.min(nextIdx, nextQueue.length - 1);
      }

      return {
        queue: nextQueue,
        originalQueue: nextOriginal,
        currentIndex: nextIdx,
        isPlaying,
      };
    }),

  reorderQueue: (fromIndex, toIndex) =>
    set((s) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= s.queue.length ||
        toIndex >= s.queue.length ||
        fromIndex === toIndex
      ) {
        return s;
      }
      const nextQueue = reorderArray(s.queue, fromIndex, toIndex);
      const nextOriginal = s.shuffle
        ? s.originalQueue
        : reorderArray(s.originalQueue, fromIndex, toIndex);

      let nextIdx = s.currentIndex;
      if (s.currentIndex === fromIndex) nextIdx = toIndex;
      else if (fromIndex < s.currentIndex && toIndex >= s.currentIndex) nextIdx -= 1;
      else if (fromIndex > s.currentIndex && toIndex <= s.currentIndex) nextIdx += 1;

      return {
        queue: nextQueue,
        originalQueue: nextOriginal,
        currentIndex: nextIdx,
      };
    }),

  clearUpcoming: () =>
    set((s) => {
      if (s.queue.length === 0) return s;
      if (s.currentIndex < 0) {
        return {
          queue: [],
          originalQueue: [],
          currentIndex: -1,
          isPlaying: false,
          isLoading: false,
          currentTime: 0,
          duration: 0,
        };
      }
      const upcoming = s.queue.slice(s.currentIndex + 1);
      if (upcoming.length === 0) return s;
      const nextQueue = s.queue.slice(0, s.currentIndex + 1);
      const nextOriginal = s.shuffle
        ? removeTracksOnce(s.originalQueue, upcoming)
        : s.originalQueue.slice(0, s.currentIndex + 1);
      return {
        queue: nextQueue,
        originalQueue: nextOriginal,
      };
    }),

  clearQueue: () =>
    set({
      queue: [],
      originalQueue: [],
      currentIndex: -1,
      isPlaying: false,
      isLoading: false,
      currentTime: 0,
      duration: 0,
      error: null,
    }),

  toggleShuffle: () =>
    set((s) => {
      const nextShuffle = !s.shuffle;
      const current = s.currentIndex >= 0 ? s.queue[s.currentIndex] : undefined;
      if (nextShuffle) {
        const baseOriginal = s.originalQueue.length > 0 ? s.originalQueue : [...s.queue];
        const shuffled = shuffleWithCurrentFirst(s.queue, s.currentIndex);
        return {
          shuffle: true,
          originalQueue: baseOriginal,
          queue: shuffled,
          currentIndex: current ? 0 : -1,
        };
      }
      const restored = s.originalQueue.length > 0 ? [...s.originalQueue] : [...s.queue];
      const idx = current ? Math.max(0, findTrackIndex(restored, current)) : -1;
      return {
        shuffle: false,
        queue: restored,
        currentIndex: idx,
      };
    }),

  cycleRepeat: () =>
    set((s) => ({
      repeat: s.repeat === 'off' ? 'all' : s.repeat === 'all' ? 'one' : 'off',
    })),

  setVolume: (v) => {
    const clamped = Math.max(0, Math.min(1, v));
    set({ volume: clamped, isMuted: clamped === 0 });
  },

  toggleMute: () => set((s) => ({ isMuted: !s.isMuted })),

  setPlaybackRate: (rate) => {
    const clamped = Math.max(0.5, Math.min(2, rate));
    set({ playbackRate: Math.round(clamped * 100) / 100 });
  },

  setSleepTimer: (minutes) => {
    if (minutes === null || !Number.isFinite(minutes) || minutes <= 0) {
      set({ sleepTimerEndsAt: null });
      return;
    }
    set({ sleepTimerEndsAt: Date.now() + minutes * 60_000 });
  },

  setRightPanel: (rightPanel) => set({ rightPanel }),
  toggleRightPanel: (mode) =>
    set((s) => ({ rightPanel: s.rightPanel === mode ? 'none' : mode })),
}));
