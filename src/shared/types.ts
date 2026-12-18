export type ProviderId = 'youtube' | 'soundcloud' | 'archive';

export interface Track {
  id: string;
  provider: ProviderId;
  providerTrackId: string;
  title: string;
  artist: string;
  album?: string;
  duration: number;
  artworkUrl?: string;
  sourceUrl?: string;
  addedAt?: number;
  playCount?: number;
  isVerified?: boolean;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  coverUrl?: string;
  tracks: Track[];
  createdAt: number;
  updatedAt: number;
}

export interface SearchResult {
  provider: ProviderId;
  tracks: Track[];
  fallbackUsed?: boolean;
  error?: string;
}

export interface ProviderInfo {
  id: ProviderId;
  name: string;
  description: string;
  available: boolean;
  capabilities: {
    search: boolean;
    trending: boolean;
    offlineDownload: boolean;
  };
}

export interface ResolvedStream {
  url: string;
  headers?: Record<string, string>;
  mimeType?: string;
  expiresAt?: number;
}

export interface LyricLine {
  time: number;
  text: string;
}

export interface LyricsResult {
  synced: LyricLine[];
  plain?: string;
  source?: string;
}

export interface OfflineTrackMeta {
  trackId: string;
  provider: ProviderId;
  filePath: string;
  sizeBytes: number;
  mimeType: string;
  downloadedAt: number;
  track?: Track;
}

export interface AppSettings {
  defaultProvider: ProviderId;
  ytDlpPath: string;
  minimizeToTray: boolean;
  audioQuality: 'high' | 'medium';
  volume: number;
}

export interface LibrarySnapshot {
  likedTracks: Track[];
  playlists: Playlist[];
  history: Track[];
  offlineTracks: Record<string, OfflineTrackMeta>;
  settings: AppSettings;
}

export interface CacheStats {
  artworkBytes: number;
  artworkFiles: number;
  offlineBytes: number;
  offlineFiles: number;
}

export type RepeatMode = 'off' | 'all' | 'one';
export type MediaCommand = 'toggle' | 'next' | 'prev';

export interface SpotifyImportProgress {
  status: 'fetching' | 'matching' | 'done' | 'error';
  playlistName?: string;
  current: number;
  total: number;
  matched: number;
  currentTrack?: string;
  error?: string;
}

export interface SpotifyImportResult {
  playlist: Playlist;
  total: number;
  matched: number;
  unmatched: string[];
}

export interface SpotApi {
  // Window controls
  minimizeWindow: () => Promise<void>;
  maximizeWindow: () => Promise<void>;
  closeWindow: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  onWindowMaximized: (cb: (maximized: boolean) => void) => () => void;

  // Proxy & system
  getProxyPort: () => Promise<number>;
  getYtDlpStatus: () => Promise<{ found: boolean; path: string | null; version: string | null }>;
  pickYtDlpPath: () => Promise<string | null>;
  onMediaCommand: (cb: (cmd: MediaCommand) => void) => () => void;
  updateTrayTrack: (info: { title: string; artist: string; isPlaying: boolean } | null) => Promise<void>;

  // Providers & search
  getProviders: () => Promise<ProviderInfo[]>;
  searchTracks: (query: string, provider?: ProviderId, limit?: number) => Promise<SearchResult>;
  getTrending: (category?: string, provider?: ProviderId) => Promise<SearchResult>;
  getLyrics: (title: string, artist: string, duration?: number) => Promise<LyricsResult>;
  prefetchTrack: (track: Track) => Promise<void>;

  // Library & playlists
  getLibrary: () => Promise<LibrarySnapshot>;
  toggleLike: (track: Track) => Promise<Track[]>;
  createPlaylist: (name: string, description?: string) => Promise<Playlist>;
  renamePlaylist: (id: string, name: string, description?: string) => Promise<Playlist[]>;
  updatePlaylistCover: (id: string, coverUrl: string) => Promise<Playlist[]>;
  deletePlaylist: (id: string) => Promise<Playlist[]>;
  addTrackToPlaylist: (playlistId: string, track: Track) => Promise<Playlist[]>;
  addTracksToPlaylist: (playlistId: string, tracks: Track[]) => Promise<Playlist[]>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<Playlist[]>;
  reorderPlaylistTracks: (playlistId: string, fromIndex: number, toIndex: number) => Promise<Playlist[]>;
  recordHistory: (track: Track) => Promise<Track[]>;
  clearHistory: () => Promise<Track[]>;
  exportLibrary: () => Promise<{ canceled: boolean; filePath?: string }>;
  importLibrary: () => Promise<{ canceled: boolean; snapshot?: LibrarySnapshot; error?: string }>;

  // Offline & cache
  downloadOffline: (track: Track) => Promise<Record<string, OfflineTrackMeta>>;
  removeOffline: (trackId: string) => Promise<Record<string, OfflineTrackMeta>>;
  onOfflineProgress: (cb: (payload: { trackId: string; progress: number; status: 'downloading' | 'done' | 'error'; error?: string }) => void) => () => void;
  getCacheStats: () => Promise<CacheStats>;
  clearArtworkCache: () => Promise<CacheStats>;
  clearOfflineCache: () => Promise<{ stats: CacheStats; offlineTracks: Record<string, OfflineTrackMeta> }>;

  // Settings
  updateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;

  // Spotify import
  importSpotifyUrl: (url: string, provider?: ProviderId) => Promise<SpotifyImportResult>;
  importTrackList: (name: string, text: string, provider?: ProviderId) => Promise<SpotifyImportResult>;
  onSpotifyImportProgress: (cb: (progress: SpotifyImportProgress) => void) => () => void;
}
