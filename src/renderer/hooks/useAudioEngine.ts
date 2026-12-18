import { useEffect, useRef } from 'react';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useToastStore } from '../store/useToastStore';
import { getArtworkSrc, getStreamSrc } from '../utils/format';

export function useAudioEngine(): void {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const loadedKeyRef = useRef<string | null>(null);
  const historyRecordedForRef = useRef<string | null>(null);
  const volumeHydratedRef = useRef(false);
  const lastSavedVolumeRef = useRef<number | null>(null);

  const initialized = useLibraryStore((s) => s.initialized);
  const proxyPort = useLibraryStore((s) => s.proxyPort);
  const recordHistory = useLibraryStore((s) => s.recordHistory);
  const savedVolume = useLibraryStore((s) => s.settings.volume);
  const updateSettings = useLibraryStore((s) => s.updateSettings);

  const queue = usePlayerStore((s) => s.queue);
  const currentIndex = usePlayerStore((s) => s.currentIndex);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const volume = usePlayerStore((s) => s.volume);
  const isMuted = usePlayerStore((s) => s.isMuted);
  const seekRequest = usePlayerStore((s) => s.seekRequest);
  const reloadNonce = usePlayerStore((s) => s.reloadNonce);
  const playbackRate = usePlayerStore((s) => s.playbackRate);
  const sleepTimerEndsAt = usePlayerStore((s) => s.sleepTimerEndsAt);

  const currentTrack = currentIndex >= 0 ? queue[currentIndex] ?? null : null;

  // Initialize singleton <audio> element
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    audioRef.current = audio;

    const onTimeUpdate = () => {
      usePlayerStore.getState().setTime(audio.currentTime, audio.duration);
      if ('mediaSession' in navigator && Number.isFinite(audio.duration) && audio.duration > 0) {
        try {
          navigator.mediaSession.setPositionState({
            duration: audio.duration,
            playbackRate: audio.playbackRate || 1,
            position: Math.min(audio.currentTime, audio.duration),
          });
        } catch {
          // ignore invalid position state
        }
      }
    };

    const onCanPlay = () => {
      usePlayerStore.getState().setLoading(false);
    };

    const onWaiting = () => {
      usePlayerStore.getState().setLoading(true);
    };

    const onEnded = () => {
      usePlayerStore.getState().next(false);
    };

    const onError = () => {
      const store = usePlayerStore.getState();
      store.setError('Не удалось воспроизвести трек. Попробуйте другой источник или проверьте сеть.');
      store.setPlaying(false);
    };

    const onPlay = () => usePlayerStore.getState().setPlaying(true);
    const onPause = () => usePlayerStore.getState().setPlaying(false);

    const onPlaying = () => {
      const state = usePlayerStore.getState();
      const track = state.currentIndex >= 0 ? state.queue[state.currentIndex] : null;
      const key = loadedKeyRef.current;
      if (track && key && historyRecordedForRef.current !== key) {
        historyRecordedForRef.current = key;
        void useLibraryStore.getState().recordHistory(track);
      }
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('playing', onPlaying);

    return () => {
      audio.pause();
      audio.src = '';
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('playing', onPlaying);
    };
  }, []);

  // Sync saved volume from settings on startup hydration
  useEffect(() => {
    if (!initialized || volumeHydratedRef.current) return;
    if (savedVolume >= 0 && savedVolume <= 1) {
      lastSavedVolumeRef.current = savedVolume;
      usePlayerStore.getState().setVolume(savedVolume);
    }
    volumeHydratedRef.current = true;
  }, [initialized, savedVolume]);

  // Persist volume changes only after hydration and when changed by user
  useEffect(() => {
    if (!initialized || !volumeHydratedRef.current) return;
    if (lastSavedVolumeRef.current !== null && Math.abs(volume - lastSavedVolumeRef.current) < 0.001) {
      return;
    }
    const timer = setTimeout(() => {
      lastSavedVolumeRef.current = volume;
      void updateSettings({ volume });
    }, 400);
    return () => clearTimeout(timer);
  }, [volume, initialized, updateSettings]);

  // Apply volume & mute
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = isMuted ? 0 : volume;
  }, [volume, isMuted]);

  // Apply playback rate
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = playbackRate;
  }, [playbackRate, currentTrack, reloadNonce]);

  // Sleep timer
  useEffect(() => {
    if (!sleepTimerEndsAt) return;
    const check = () => {
      if (Date.now() >= sleepTimerEndsAt) {
        const player = usePlayerStore.getState();
        player.setPlaying(false);
        player.setSleepTimer(null);
        useToastStore.getState().showToast('Таймер сна: воспроизведение остановлено', 'info');
      }
    };
    check();
    const timer = setInterval(check, 1000);
    return () => clearInterval(timer);
  }, [sleepTimerEndsAt]);

  // Load new track when currentTrack or reloadNonce changes
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !proxyPort) return;

    if (!currentTrack) {
      audio.pause();
      audio.removeAttribute('src');
      loadedKeyRef.current = null;
      historyRecordedForRef.current = null;
      void window.spotApi.updateTrayTrack(null);
      return;
    }

    const loadKey = `${currentTrack.id}::${reloadNonce}`;
    if (loadedKeyRef.current !== loadKey) {
      loadedKeyRef.current = loadKey;
      historyRecordedForRef.current = null;

      const src = getStreamSrc(
        proxyPort,
        currentTrack.provider,
        currentTrack.providerTrackId,
        currentTrack.sourceUrl,
      );
      audio.src = src;
      audio.playbackRate = usePlayerStore.getState().playbackRate;
      audio.load();

      if (usePlayerStore.getState().isPlaying) {
        void audio.play().catch(() => {
          // play() may reject if interrupted by rapid skip
        });
      }

      // Prefetch the next track in queue (wrapping to index 0 when repeat === 'all')
      const state = usePlayerStore.getState();
      const nextTrack =
        state.queue[state.currentIndex + 1] ??
        (state.repeat === 'all' && state.queue.length > 1 ? state.queue[0] : undefined);
      if (nextTrack) {
        void window.spotApi.prefetchTrack(nextTrack);
      }
    }
  }, [currentTrack, reloadNonce, proxyPort, recordHistory]);

  // Sync play/pause state
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;

    if (isPlaying && audio.paused) {
      void audio.play().catch(() => {
        // ignore abort
      });
    } else if (!isPlaying && !audio.paused) {
      audio.pause();
    }

    void window.spotApi.updateTrayTrack({
      title: currentTrack.title,
      artist: currentTrack.artist,
      isPlaying,
    });
  }, [isPlaying, currentTrack]);

  // Handle seek requests
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !seekRequest) return;
    if (Number.isFinite(seekRequest.time)) {
      audio.currentTime = Math.max(0, seekRequest.time);
    }
  }, [seekRequest]);

  // Windows 11 SMTC via navigator.mediaSession + System Tray commands
  useEffect(() => {
    if ('mediaSession' in navigator) {
      if (currentTrack) {
        const art = getArtworkSrc(proxyPort, currentTrack.artworkUrl);
        navigator.mediaSession.metadata = new MediaMetadata({
          title: currentTrack.title,
          artist: currentTrack.artist,
          album: currentTrack.album || 'Quiet Audio Deck',
          artwork: art ? [{ src: art, sizes: '512x512', type: 'image/jpeg' }] : [],
        });
        navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      } else {
        navigator.mediaSession.metadata = null;
        navigator.mediaSession.playbackState = 'none';
      }

      navigator.mediaSession.setActionHandler('play', () => usePlayerStore.getState().setPlaying(true));
      navigator.mediaSession.setActionHandler('pause', () => usePlayerStore.getState().setPlaying(false));
      navigator.mediaSession.setActionHandler('previoustrack', () => usePlayerStore.getState().prev());
      navigator.mediaSession.setActionHandler('nexttrack', () => usePlayerStore.getState().next(true));
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime !== undefined) {
          usePlayerStore.getState().seek(details.seekTime);
        }
      });
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        const offset = details.seekOffset ?? 5;
        const cur = usePlayerStore.getState().currentTime;
        usePlayerStore.getState().seek(Math.max(0, cur - offset));
      });
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        const offset = details.seekOffset ?? 5;
        const { currentTime, duration } = usePlayerStore.getState();
        usePlayerStore.getState().seek(Math.min(duration || currentTime + offset, currentTime + offset));
      });
    }
  }, [currentTrack, isPlaying, proxyPort]);

  // Listen for System Tray media commands
  useEffect(() => {
    return window.spotApi.onMediaCommand((cmd) => {
      const store = usePlayerStore.getState();
      if (cmd === 'toggle') store.togglePlay();
      else if (cmd === 'next') store.next(true);
      else if (cmd === 'prev') store.prev();
    });
  }, []);
}
