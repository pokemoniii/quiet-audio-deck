import { create } from 'zustand';
import type {
  AppSettings,
  OfflineTrackMeta,
  Playlist,
  ProviderId,
  ProviderInfo,
  Track,
} from '../../shared/types';
import { useToastStore } from './useToastStore';

export type NavRoute =
  | { view: 'home' }
  | { view: 'search'; query?: string }
  | { view: 'liked' }
  | { view: 'offline' }
  | { view: 'history' }
  | { view: 'playlist'; playlistId: string }
  | { view: 'settings' };

const RECENT_SEARCHES_KEY = 'qad:recent-searches';
const MAX_RECENT_SEARCHES = 8;

function loadRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

function saveRecentSearches(items: string[]): void {
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

interface LibraryStore {
  initialized: boolean;
  proxyPort: number;
  likedTracks: Track[];
  playlists: Playlist[];
  history: Track[];
  offlineTracks: Record<string, OfflineTrackMeta>;
  downloadingProgress: Record<string, number>;
  settings: AppSettings;
  providers: ProviderInfo[];
  activeProvider: ProviderId;
  recentSearches: string[];
  showShortcutsModal: boolean;

  navStack: NavRoute[];
  navIndex: number;
  searchQuery: string;

  init: () => Promise<void>;
  navigate: (route: NavRoute) => void;
  goBack: () => void;
  goForward: () => void;
  setSearchQuery: (q: string) => void;
  setActiveProvider: (p: ProviderId) => void;
  setShowShortcutsModal: (open: boolean) => void;

  addRecentSearch: (q: string) => void;
  removeRecentSearch: (q: string) => void;
  clearRecentSearches: () => void;

  toggleLike: (track: Track) => Promise<void>;
  createPlaylist: (name: string, description?: string) => Promise<Playlist>;
  saveQueueAsPlaylist: (name: string, tracks: Track[]) => Promise<Playlist | null>;
  renamePlaylist: (id: string, name: string, description?: string) => Promise<void>;
  updatePlaylistCover: (id: string, coverUrl: string) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, track: Track) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  reorderPlaylistTracks: (playlistId: string, fromIndex: number, toIndex: number) => Promise<void>;
  recordHistory: (track: Track) => Promise<void>;
  clearHistory: () => Promise<void>;
  downloadOffline: (track: Track) => Promise<void>;
  removeOffline: (trackId: string) => Promise<void>;
  exportLibrary: () => Promise<void>;
  importLibrary: () => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  refreshProviders: () => Promise<void>;
  refreshLibrary: () => Promise<void>;
  setOfflineTracks: (offlineTracks: Record<string, OfflineTrackMeta>) => void;
}

const DEFAULT_SETTINGS: AppSettings = {
  defaultProvider: 'soundcloud',
  ytDlpPath: '',
  minimizeToTray: true,
  audioQuality: 'high',
  volume: 0.75,
};

const toast = () => useToastStore.getState();

export const useLibraryStore = create<LibraryStore>((set, get) => ({
  initialized: false,
  proxyPort: 0,
  likedTracks: [],
  playlists: [],
  history: [],
  offlineTracks: {},
  downloadingProgress: {},
  settings: DEFAULT_SETTINGS,
  providers: [],
  activeProvider: 'soundcloud',
  recentSearches: loadRecentSearches(),
  showShortcutsModal: false,
  navStack: [{ view: 'home' }],
  navIndex: 0,
  searchQuery: '',

  init: async () => {
    try {
      const [proxyPort, snapshot, providers] = await Promise.all([
        window.spotApi.getProxyPort(),
        window.spotApi.getLibrary(),
        window.spotApi.getProviders(),
      ]);

      window.spotApi.onOfflineProgress(({ trackId, progress, status, error }) => {
        set((s) => {
          const next = { ...s.downloadingProgress };
          if (status === 'downloading') next[trackId] = progress;
          else delete next[trackId];
          return { downloadingProgress: next };
        });

        if (status === 'error') {
          toast().showToast(
            error ? `Ошибка скачивания: ${error}` : 'Не удалось скачать трек для оффлайна',
            'error',
          );
        }
      });

      set({
        initialized: true,
        proxyPort,
        likedTracks: snapshot.likedTracks,
        playlists: snapshot.playlists,
        history: snapshot.history,
        offlineTracks: snapshot.offlineTracks,
        settings: snapshot.settings,
        providers,
        activeProvider: snapshot.settings.defaultProvider,
      });
    } catch {
      toast().showToast('Не удалось загрузить библиотеку', 'error');
      set({ initialized: true });
    }
  },

  navigate: (route) =>
    set((s) => {
      const current = s.navStack[s.navIndex];
      if (JSON.stringify(current) === JSON.stringify(route)) return s;
      const sliced = s.navStack.slice(0, s.navIndex + 1);
      sliced.push(route);
      return { navStack: sliced, navIndex: sliced.length - 1 };
    }),

  goBack: () =>
    set((s) => ({
      navIndex: Math.max(0, s.navIndex - 1),
    })),

  goForward: () =>
    set((s) => ({
      navIndex: Math.min(s.navStack.length - 1, s.navIndex + 1),
    })),

  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setActiveProvider: (activeProvider) => set({ activeProvider }),
  setShowShortcutsModal: (showShortcutsModal) => set({ showShortcutsModal }),

  addRecentSearch: (q) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    set((s) => {
      const next = [
        trimmed,
        ...s.recentSearches.filter((item) => item.toLowerCase() !== trimmed.toLowerCase()),
      ].slice(0, MAX_RECENT_SEARCHES);
      saveRecentSearches(next);
      return { recentSearches: next };
    });
  },

  removeRecentSearch: (q) => {
    set((s) => {
      const next = s.recentSearches.filter((item) => item !== q);
      saveRecentSearches(next);
      return { recentSearches: next };
    });
  },

  clearRecentSearches: () => {
    saveRecentSearches([]);
    set({ recentSearches: [] });
  },

  toggleLike: async (track) => {
    const wasLiked = get().likedTracks.some((t) => t.id === track.id);
    try {
      const likedTracks = await window.spotApi.toggleLike(track);
      set({ likedTracks });
      toast().showToast(
        wasLiked ? `Удалено из любимых: ${track.title}` : `Добавлено в любимые: ${track.title}`,
        'success',
      );
    } catch {
      toast().showToast('Не удалось обновить любимые треки', 'error');
    }
  },

  createPlaylist: async (name, description) => {
    try {
      const pl = await window.spotApi.createPlaylist(name, description);
      set((s) => ({ playlists: [pl, ...s.playlists] }));
      toast().showToast(`Плейлист «${pl.name}» создан`, 'success');
      return pl;
    } catch (err) {
      toast().showToast('Не удалось создать плейлист', 'error');
      throw err;
    }
  },

  saveQueueAsPlaylist: async (name, tracks) => {
    const trimmed = name.trim();
    if (!trimmed || tracks.length === 0) return null;
    try {
      const pl = await window.spotApi.createPlaylist(trimmed);
      const playlists = await window.spotApi.addTracksToPlaylist(pl.id, tracks);
      set({ playlists });
      const created = playlists.find((p) => p.id === pl.id) ?? pl;
      toast().showToast(`Очередь сохранена в «${created.name}»`, 'success');
      return created;
    } catch {
      toast().showToast('Не удалось сохранить очередь как плейлист', 'error');
      return null;
    }
  },

  renamePlaylist: async (id, name, description) => {
    try {
      const playlists = await window.spotApi.renamePlaylist(id, name, description);
      set({ playlists });
      toast().showToast('Плейлист обновлён', 'success');
    } catch {
      toast().showToast('Не удалось переименовать плейлист', 'error');
    }
  },

  updatePlaylistCover: async (id, coverUrl) => {
    try {
      const playlists = await window.spotApi.updatePlaylistCover(id, coverUrl);
      set({ playlists });
      toast().showToast('Обложка плейлиста обновлена', 'success');
    } catch {
      toast().showToast('Не удалось обновить обложку', 'error');
    }
  },

  deletePlaylist: async (id) => {
    const target = get().playlists.find((p) => p.id === id);
    try {
      const playlists = await window.spotApi.deletePlaylist(id);
      const current = get().navStack[get().navIndex];
      set({ playlists });
      if (current?.view === 'playlist' && current.playlistId === id) {
        get().navigate({ view: 'home' });
      }
      toast().showToast(
        target ? `Плейлист «${target.name}» удалён` : 'Плейлист удалён',
        'info',
      );
    } catch {
      toast().showToast('Не удалось удалить плейлист', 'error');
    }
  },

  addTrackToPlaylist: async (playlistId, track) => {
    const pl = get().playlists.find((p) => p.id === playlistId);
    try {
      const playlists = await window.spotApi.addTrackToPlaylist(playlistId, track);
      set({ playlists });
      toast().showToast(
        pl ? `Добавлено в «${pl.name}»` : 'Трек добавлен в плейлист',
        'success',
      );
    } catch {
      toast().showToast('Не удалось добавить трек в плейлист', 'error');
    }
  },

  removeTrackFromPlaylist: async (playlistId, trackId) => {
    const pl = get().playlists.find((p) => p.id === playlistId);
    try {
      const playlists = await window.spotApi.removeTrackFromPlaylist(playlistId, trackId);
      set({ playlists });
      toast().showToast(
        pl ? `Удалено из «${pl.name}»` : 'Трек удалён из плейлиста',
        'info',
      );
    } catch {
      toast().showToast('Не удалось удалить трек из плейлиста', 'error');
    }
  },

  reorderPlaylistTracks: async (playlistId, fromIndex, toIndex) => {
    try {
      const playlists = await window.spotApi.reorderPlaylistTracks(playlistId, fromIndex, toIndex);
      set({ playlists });
    } catch {
      toast().showToast('Не удалось изменить порядок треков', 'error');
    }
  },

  recordHistory: async (track) => {
    try {
      const history = await window.spotApi.recordHistory(track);
      set({ history });
    } catch {
      // silent background failure
    }
  },

  clearHistory: async () => {
    try {
      const history = await window.spotApi.clearHistory();
      set({ history });
      toast().showToast('История прослушивания очищена', 'info');
    } catch {
      toast().showToast('Не удалось очистить историю', 'error');
    }
  },

  downloadOffline: async (track) => {
    try {
      const offlineTracks = await window.spotApi.downloadOffline(track);
      set({ offlineTracks });
      toast().showToast(`Сохранено оффлайн: ${track.title}`, 'success');
    } catch (err) {
      const message = err instanceof Error && err.message ? err.message : undefined;
      toast().showToast(
        message ? `Ошибка скачивания: ${message}` : `Не удалось скачать «${track.title}»`,
        'error',
      );
    }
  },

  removeOffline: async (trackId) => {
    try {
      const offlineTracks = await window.spotApi.removeOffline(trackId);
      set({ offlineTracks });
      toast().showToast('Трек удалён из оффлайн-кэша', 'info');
    } catch {
      toast().showToast('Не удалось удалить оффлайн-трек', 'error');
    }
  },

  exportLibrary: async () => {
    try {
      const result = await window.spotApi.exportLibrary();
      if (result.canceled) return;
      toast().showToast(
        result.filePath ? `Библиотека экспортирована: ${result.filePath}` : 'Библиотека экспортирована',
        'success',
      );
    } catch {
      toast().showToast('Не удалось экспортировать библиотеку', 'error');
    }
  },

  importLibrary: async () => {
    try {
      const result = await window.spotApi.importLibrary();
      if (result.canceled) return;
      if (result.error) {
        toast().showToast(`Ошибка импорта: ${result.error}`, 'error');
        return;
      }
      if (result.snapshot) {
        set({
          likedTracks: result.snapshot.likedTracks,
          playlists: result.snapshot.playlists,
          history: result.snapshot.history,
          offlineTracks: result.snapshot.offlineTracks,
          settings: result.snapshot.settings,
          activeProvider: result.snapshot.settings.defaultProvider,
        });
      }
      toast().showToast('Библиотека импортирована', 'success');
    } catch {
      toast().showToast('Не удалось импортировать библиотеку', 'error');
    }
  },

  updateSettings: async (partial) => {
    try {
      const settings = await window.spotApi.updateSettings(partial);
      set({ settings });
      if (partial.defaultProvider) {
        set({ activeProvider: partial.defaultProvider });
      }
    } catch {
      toast().showToast('Не удалось сохранить настройки', 'error');
    }
  },

  refreshProviders: async () => {
    try {
      const providers = await window.spotApi.getProviders();
      set({ providers });
    } catch {
      toast().showToast('Не удалось обновить список источников', 'error');
    }
  },

  refreshLibrary: async () => {
    try {
      const snapshot = await window.spotApi.getLibrary();
      set({
        likedTracks: snapshot.likedTracks,
        playlists: snapshot.playlists,
        history: snapshot.history,
        offlineTracks: snapshot.offlineTracks,
        settings: snapshot.settings,
      });
    } catch {
      toast().showToast('Не удалось обновить библиотеку', 'error');
    }
  },

  setOfflineTracks: (offlineTracks) => set({ offlineTracks }),
}));
