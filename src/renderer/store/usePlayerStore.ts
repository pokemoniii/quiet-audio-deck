import { create } from 'zustand';
import type { RepeatMode, Track } from '../../shared/types';
import {
  computeNextIndex,
  computePrevIndex,
  insertPlayNext,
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

  playTrack: (track: Track, contextTracks?: Track[]) => void;
  togglePlay: () => void;
  setPlaying: (playing: boolean) => void;
  setLoading: (loading: boolean) => void;
  setTime: (currentTime: number, duration?: number) => void;
  setError: (error: string | null) => void;
  seek: (time: number) => void;
  next: (manual?: boolean) => void;
  prev: (restartThreshold?: number) => void;
  addToQueue: (track: Track) => void;
  playNext: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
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

  playTrack: (track, contextTracks) => {
    const state = get();
    if (contextTracks && contextTracks.length > 0) {
      const idx = Math.max(
        0,
        contextTracks.findIndex((t) => t.id === track.id),
      );
      const originalQueue = [...contextTracks];
      const queue = state.shuffle ? shuffleWithCurrentFirst(originalQueue, idx) : originalQueue;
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
    set((s) => ({
      queue: insertPlayNext(s.queue, s.currentIndex, track),
      originalQueue: insertPlayNext(s.originalQueue, s.currentIndex, track),
    })),

  removeFromQueue: (index) =>
    set((s) => {
      if (index < 0 || index >= s.queue.length) return s;
      const nextQueue = s.queue.filter((_, i) => i !== index);
      let nextIdx = s.currentIndex;
      if (index < s.currentIndex) nextIdx -= 1;
      else if (index === s.currentIndex) nextIdx = Math.min(nextIdx, nextQueue.length - 1);
      return { queue: nextQueue, currentIndex: nextIdx };
    }),

  reorderQueue: (fromIndex, toIndex) =>
    set((s) => {
      const nextQueue = reorderArray(s.queue, fromIndex, toIndex);
      let nextIdx = s.currentIndex;
      if (s.currentIndex === fromIndex) nextIdx = toIndex;
      else if (fromIndex < s.currentIndex && toIndex >= s.currentIndex) nextIdx -= 1;
      else if (fromIndex > s.currentIndex && toIndex <= s.currentIndex) nextIdx += 1;
      return { queue: nextQueue, currentIndex: nextIdx };
    }),

  toggleShuffle: () =>
    set((s) => {
      const nextShuffle = !s.shuffle;
      const current = s.queue[s.currentIndex];
      if (nextShuffle) {
        const shuffled = shuffleWithCurrentFirst(s.originalQueue.length ? s.originalQueue : s.queue, s.currentIndex);
        return {
          shuffle: true,
          queue: shuffled,
          currentIndex: current ? 0 : -1,
        };
      }
      const restored = s.originalQueue.length ? [...s.originalQueue] : [...s.queue];
      const idx = current ? Math.max(0, restored.findIndex((t) => t.id === current.id)) : -1;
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

  setRightPanel: (rightPanel) => set({ rightPanel }),
  toggleRightPanel: (mode) =>
    set((s) => ({ rightPanel: s.rightPanel === mode ? 'none' : mode })),
}));
