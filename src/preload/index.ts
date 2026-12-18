import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  MediaCommand,
  ProviderId,
  SpotApi,
  SpotifyImportProgress,
  Track,
} from '../shared/types';

const api: SpotApi = {
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  maximizeWindow: () => ipcRenderer.invoke('window:maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
  onWindowMaximized: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, val: boolean) => cb(val);
    ipcRenderer.on('window:maximized', listener);
    return () => ipcRenderer.removeListener('window:maximized', listener);
  },

  getProxyPort: () => ipcRenderer.invoke('proxy:getPort'),
  getYtDlpStatus: () => ipcRenderer.invoke('system:ytdlpStatus'),
  pickYtDlpPath: () => ipcRenderer.invoke('system:pickYtDlpPath'),
  onMediaCommand: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, cmd: MediaCommand) => cb(cmd);
    ipcRenderer.on('media:command', listener);
    return () => ipcRenderer.removeListener('media:command', listener);
  },
  updateTrayTrack: (info) => ipcRenderer.invoke('tray:updateTrack', info),

  getProviders: () => ipcRenderer.invoke('providers:list'),
  searchTracks: (query: string, provider?: ProviderId, limit?: number) =>
    ipcRenderer.invoke('search:query', query, provider, limit),
  getTrending: (category?: string, provider?: ProviderId) =>
    ipcRenderer.invoke('trending:get', category, provider),
  getLyrics: (title: string, artist: string, duration?: number) =>
    ipcRenderer.invoke('lyrics:get', title, artist, duration),
  prefetchTrack: (track: Track) => ipcRenderer.invoke('stream:prefetch', track),

  getLibrary: () => ipcRenderer.invoke('library:get'),
  toggleLike: (track: Track) => ipcRenderer.invoke('library:toggleLike', track),
  createPlaylist: (name: string, description?: string) =>
    ipcRenderer.invoke('library:createPlaylist', name, description),
  renamePlaylist: (id: string, name: string, description?: string) =>
    ipcRenderer.invoke('library:renamePlaylist', id, name, description),
  updatePlaylistCover: (id: string, coverUrl: string) =>
    ipcRenderer.invoke('library:updatePlaylistCover', id, coverUrl),
  deletePlaylist: (id: string) => ipcRenderer.invoke('library:deletePlaylist', id),
  addTrackToPlaylist: (playlistId: string, track: Track) =>
    ipcRenderer.invoke('library:addTrackToPlaylist', playlistId, track),
  addTracksToPlaylist: (playlistId: string, tracks: Track[]) =>
    ipcRenderer.invoke('library:addTracksToPlaylist', playlistId, tracks),
  removeTrackFromPlaylist: (playlistId: string, trackId: string) =>
    ipcRenderer.invoke('library:removeTrackFromPlaylist', playlistId, trackId),
  reorderPlaylistTracks: (playlistId: string, fromIndex: number, toIndex: number) =>
    ipcRenderer.invoke('library:reorderPlaylistTracks', playlistId, fromIndex, toIndex),
  recordHistory: (track: Track) => ipcRenderer.invoke('library:recordHistory', track),
  clearHistory: () => ipcRenderer.invoke('library:clearHistory'),
  exportLibrary: () => ipcRenderer.invoke('library:export'),
  importLibrary: () => ipcRenderer.invoke('library:import'),

  downloadOffline: (track: Track) => ipcRenderer.invoke('offline:download', track),
  removeOffline: (trackId: string) => ipcRenderer.invoke('offline:remove', trackId),
  onOfflineProgress: (cb) => {
    const listener = (
      _e: Electron.IpcRendererEvent,
      payload: { trackId: string; progress: number; status: 'downloading' | 'done' | 'error'; error?: string },
    ) => cb(payload);
    ipcRenderer.on('offline:progress', listener);
    return () => ipcRenderer.removeListener('offline:progress', listener);
  },
  getCacheStats: () => ipcRenderer.invoke('cache:stats'),
  clearArtworkCache: () => ipcRenderer.invoke('cache:clearArtwork'),
  clearOfflineCache: () => ipcRenderer.invoke('cache:clearOffline'),

  updateSettings: (partial: Partial<AppSettings>) => ipcRenderer.invoke('settings:update', partial),

  importSpotifyUrl: (url: string, provider?: ProviderId) =>
    ipcRenderer.invoke('import:spotifyUrl', url, provider),
  importTrackList: (name: string, text: string, provider?: ProviderId) =>
    ipcRenderer.invoke('import:trackList', name, text, provider),
  onSpotifyImportProgress: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, progress: SpotifyImportProgress) => cb(progress);
    ipcRenderer.on('import:progress', listener);
    return () => ipcRenderer.removeListener('import:progress', listener);
  },
};

contextBridge.exposeInMainWorld('spotApi', api);
