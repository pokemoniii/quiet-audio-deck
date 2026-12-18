import { create } from 'zustand';
import type {
  AppSettings,
  OfflineTrackMeta,
  Playlist,
  ProviderId,
  ProviderInfo,
  Track,
} from '../../shared/types';

export type NavRoute =
  | { view: 'home' }
  | { view: 'search'; query?: string }
  | { view: 'liked' }
  | { view: 'offline' }
  | { view: 'history' }
  | { view: 'playlist'; playlistId: string }
  | { view: 'settings' };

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

  navStack: NavRoute[];
  navIndex: number;
  searchQuery: string;

  init: () => Promise<void>;
  navigate: (route: NavRoute) => void;
  goBack: () => void;
  goForward: () => void;
  setSearchQuery: (q: string) => void;
  setActiveProvider: (p: ProviderId) => void;

  toggleLike: (track: Track) => Promise<void>;
  createPlaylist: (name: string, description?: string) => Promise<Playlist>;
  renamePlaylist: (id: string, name: string, description?: string) => Promise<void>;
  updatePlaylistCover: (id: string, coverUrl: string) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, track: Track) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  reorderPlaylistTracks: (playlistId: string, fromIndex: number, toIndex: number) => Promise<void>;
  recordHistory: (track: Track) => Promise<void>;
  downloadOffline: (track: Track) => Promise<void>;
  removeOffline: (trackId: string) => Promise<void>;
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
  activeProvider: 'youtube',
  navStack: [{ view: 'home' }],
  navIndex: 0,
  searchQuery: '',

  init: async () => {
    const [proxyPort, snapshot, providers] = await Promise.all([
      window.spotApi.getProxyPort(),
      window.spotApi.getLibrary(),
      window.spotApi.getProviders(),
    ]);

    window.spotApi.onOfflineProgress(({ trackId, progress, status }) => {
      set((s) => {
        const next = { ...s.downloadingProgress };
        if (status === 'downloading') next[trackId] = progress;
        else delete next[trackId];
        return { downloadingProgress: next };
      });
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

  toggleLike: async (track) => {
    const likedTracks = await window.spotApi.toggleLike(track);
    set({ likedTracks });
  },

  createPlaylist: async (name, description) => {
    const pl = await window.spotApi.createPlaylist(name, description);
    set((s) => ({ playlists: [pl, ...s.playlists] }));
    return pl;
  },

  renamePlaylist: async (id, name, description) => {
    const playlists = await window.spotApi.renamePlaylist(id, name, description);
    set({ playlists });
  },

  updatePlaylistCover: async (id, coverUrl) => {
    const playlists = await window.spotApi.updatePlaylistCover(id, coverUrl);
    set({ playlists });
  },

  deletePlaylist: async (id) => {
    const playlists = await window.spotApi.deletePlaylist(id);
    const current = get().navStack[get().navIndex];
    set({ playlists });
    if (current?.view === 'playlist' && current.playlistId === id) {
      get().navigate({ view: 'home' });
    }
  },

  addTrackToPlaylist: async (playlistId, track) => {
    const playlists = await window.spotApi.addTrackToPlaylist(playlistId, track);
    set({ playlists });
  },

  removeTrackFromPlaylist: async (playlistId, trackId) => {
    const playlists = await window.spotApi.removeTrackFromPlaylist(playlistId, trackId);
    set({ playlists });
  },

  reorderPlaylistTracks: async (playlistId, fromIndex, toIndex) => {
    const playlists = await window.spotApi.reorderPlaylistTracks(playlistId, fromIndex, toIndex);
    set({ playlists });
  },

  recordHistory: async (track) => {
    const history = await window.spotApi.recordHistory(track);
    set({ history });
  },

  downloadOffline: async (track) => {
    const offlineTracks = await window.spotApi.downloadOffline(track);
    set({ offlineTracks });
  },

  removeOffline: async (trackId) => {
    const offlineTracks = await window.spotApi.removeOffline(trackId);
    set({ offlineTracks });
  },

  updateSettings: async (partial) => {
    const settings = await window.spotApi.updateSettings(partial);
    set({ settings });
    if (partial.defaultProvider) {
      set({ activeProvider: partial.defaultProvider });
    }
  },

  refreshProviders: async () => {
    const providers = await window.spotApi.getProviders();
    set({ providers });
  },

  refreshLibrary: async () => {
    const snapshot = await window.spotApi.getLibrary();
    set({
      likedTracks: snapshot.likedTracks,
      playlists: snapshot.playlists,
      history: snapshot.history,
      offlineTracks: snapshot.offlineTracks,
      settings: snapshot.settings,
    });
  },

  setOfflineTracks: (offlineTracks) => set({ offlineTracks }),
}));
