import { ipcMain, type BrowserWindow } from 'electron';
import type { AppSettings, Playlist, ProviderId, SpotifyImportProgress, Track } from '../shared/types';
import { fetchLyrics } from './providers/lyricsProvider';
import type { ProviderRegistry } from './providers/registry';
import { getYtDlpStatus, setConfiguredYtDlpPath } from './providers/ytdlpHelper';
import type { MediaProxyServer } from './services/mediaProxyServer';
import {
  fetchSpotifyCollection,
  matchAndCreatePlaylist,
  parseTrackListText,
} from './services/spotifyImportService';
import type { StorageService } from './services/storageService';
import type { TrayManager } from './tray';

export function registerIpcHandlers(deps: {
  getWindow: () => BrowserWindow | null;
  registry: ProviderRegistry;
  storage: StorageService;
  proxy: MediaProxyServer;
  tray: TrayManager;
  onCloseAction: () => void;
}): void {
  const { getWindow, registry, storage, proxy, tray, onCloseAction } = deps;

  // Window controls
  ipcMain.handle('window:minimize', () => {
    getWindow()?.minimize();
  });
  ipcMain.handle('window:maximize', () => {
    const win = getWindow();
    if (!win) return;
    if (win.isMaximized()) {
      win.unmaximize();
    } else {
      win.maximize();
    }
  });
  ipcMain.handle('window:close', () => {
    onCloseAction();
  });
  ipcMain.handle('window:isMaximized', () => {
    return getWindow()?.isMaximized() ?? false;
  });

  // Proxy & system
  ipcMain.handle('proxy:getPort', () => proxy.getPort());
  ipcMain.handle('system:ytdlpStatus', () => getYtDlpStatus());
  ipcMain.handle('tray:updateTrack', (_e, info: { title: string; artist: string; isPlaying: boolean } | null) => {
    tray.updateTrack(info);
  });

  // Providers & search
  ipcMain.handle('providers:list', () => registry.listProviders());
  ipcMain.handle('search:query', (_e, query: string, provider?: ProviderId, limit?: number) => {
    return registry.search(query, provider ?? storage.getSnapshot().settings.defaultProvider, limit);
  });
  ipcMain.handle('trending:get', (_e, category?: string, provider?: ProviderId) => {
    return registry.getTrending(category, provider ?? storage.getSnapshot().settings.defaultProvider);
  });
  ipcMain.handle('lyrics:get', (_e, title: string, artist: string, duration?: number) => {
    return fetchLyrics(title, artist, duration);
  });
  ipcMain.handle('stream:prefetch', (_e, track: Track) => {
    void registry.resolveStream(track.provider, track.providerTrackId, track.sourceUrl).catch(() => {});
  });

  // Library & playlists
  ipcMain.handle('library:get', () => storage.getSnapshot());
  ipcMain.handle('library:toggleLike', (_e, track: Track) => storage.toggleLike(track));
  ipcMain.handle('library:createPlaylist', (_e, name: string, description?: string): Playlist => {
    return storage.createPlaylist(name, description);
  });
  ipcMain.handle('library:renamePlaylist', (_e, id: string, name: string, description?: string) => {
    return storage.renamePlaylist(id, name, description);
  });
  ipcMain.handle('library:updatePlaylistCover', (_e, id: string, coverUrl: string) => {
    return storage.updatePlaylistCover(id, coverUrl);
  });
  ipcMain.handle('library:deletePlaylist', (_e, id: string) => storage.deletePlaylist(id));
  ipcMain.handle('library:addTrackToPlaylist', (_e, playlistId: string, track: Track) => {
    return storage.addTrackToPlaylist(playlistId, track);
  });
  ipcMain.handle('library:removeTrackFromPlaylist', (_e, playlistId: string, trackId: string) => {
    return storage.removeTrackFromPlaylist(playlistId, trackId);
  });
  ipcMain.handle('library:reorderPlaylistTracks', (_e, playlistId: string, fromIndex: number, toIndex: number) => {
    return storage.reorderPlaylistTracks(playlistId, fromIndex, toIndex);
  });
  ipcMain.handle('library:recordHistory', (_e, track: Track) => storage.recordHistory(track));

  // Offline & cache
  ipcMain.handle('offline:download', async (_e, track: Track) => {
    const win = getWindow();
    const sendProgress = (progress: number, status: 'downloading' | 'done' | 'error', error?: string) => {
      win?.webContents.send('offline:progress', { trackId: track.id, progress, status, error });
    };
    try {
      sendProgress(1, 'downloading');
      await proxy.downloadTrackOffline(track, (progress) => sendProgress(progress, 'downloading'));
      sendProgress(100, 'done');
      return storage.getSnapshot().offlineTracks;
    } catch (err) {
      sendProgress(0, 'error', err instanceof Error ? err.message : String(err));
      throw err;
    }
  });
  ipcMain.handle('offline:remove', (_e, trackId: string) => storage.removeOfflineTrack(trackId));
  ipcMain.handle('cache:stats', () => storage.getCacheStats());
  ipcMain.handle('cache:clearArtwork', () => storage.clearArtworkCache());
  ipcMain.handle('cache:clearOffline', () => storage.clearOfflineCache());

  // Settings
  ipcMain.handle('settings:update', (_e, partial: Partial<AppSettings>) => {
    const next = storage.updateSettings(partial);
    if (partial.ytDlpPath !== undefined) {
      setConfiguredYtDlpPath(partial.ytDlpPath);
    }
    return next;
  });

  // Spotify playlist / album import
  const sendImportProgress = (progress: SpotifyImportProgress) => {
    getWindow()?.webContents.send('import:progress', progress);
  };

  ipcMain.handle('import:spotifyUrl', async (_e, url: string, provider?: ProviderId) => {
    sendImportProgress({ status: 'fetching', current: 0, total: 0, matched: 0 });
    try {
      const col = await fetchSpotifyCollection(url);
      return await matchAndCreatePlaylist({
        name: col.name,
        coverUrl: col.coverUrl,
        items: col.tracks,
        provider: provider ?? storage.getSnapshot().settings.defaultProvider,
        registry,
        storage,
        onProgress: sendImportProgress,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sendImportProgress({ status: 'error', current: 0, total: 0, matched: 0, error: msg });
      throw err;
    }
  });

  ipcMain.handle('import:trackList', async (_e, name: string, text: string, provider?: ProviderId) => {
    const items = parseTrackListText(text);
    if (items.length === 0) {
      throw new Error('Не удалось распознать треки. Введите строки вида «Исполнитель - Название» или CSV из Exportify.');
    }
    return matchAndCreatePlaylist({
      name: name.trim() || 'Импорт из списка',
      items,
      provider: provider ?? storage.getSnapshot().settings.defaultProvider,
      registry,
      storage,
      onProgress: sendImportProgress,
    });
  });
}
