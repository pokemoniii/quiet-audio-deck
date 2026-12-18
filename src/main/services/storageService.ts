import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppSettings,
  CacheStats,
  LibrarySnapshot,
  OfflineTrackMeta,
  Playlist,
  ProviderId,
  Track,
} from '../../shared/types';

const VALID_PROVIDERS: readonly ProviderId[] = ['youtube', 'soundcloud', 'archive'];
const VALID_QUALITIES: readonly AppSettings['audioQuality'][] = ['high', 'medium'];

export function sanitizeSettings(partial: Partial<AppSettings>): Partial<AppSettings> {
  const clean: Partial<AppSettings> = {};
  if (partial.defaultProvider !== undefined && VALID_PROVIDERS.includes(partial.defaultProvider)) {
    clean.defaultProvider = partial.defaultProvider;
  }
  if (typeof partial.ytDlpPath === 'string') {
    clean.ytDlpPath = partial.ytDlpPath;
  }
  if (typeof partial.minimizeToTray === 'boolean') {
    clean.minimizeToTray = partial.minimizeToTray;
  }
  if (partial.audioQuality !== undefined && VALID_QUALITIES.includes(partial.audioQuality)) {
    clean.audioQuality = partial.audioQuality;
  }
  if (typeof partial.volume === 'number' && Number.isFinite(partial.volume)) {
    clean.volume = Math.max(0, Math.min(1, partial.volume));
  }
  return clean;
}

function isValidTrack(t: unknown): t is Track {
  if (!t || typeof t !== 'object') return false;
  const obj = t as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.provider === 'string' &&
    VALID_PROVIDERS.includes(obj.provider as ProviderId) &&
    typeof obj.providerTrackId === 'string' &&
    typeof obj.title === 'string' &&
    typeof obj.artist === 'string' &&
    typeof obj.duration === 'number' &&
    Number.isFinite(obj.duration)
  );
}

function isValidPlaylist(p: unknown): p is Playlist {
  if (!p || typeof p !== 'object') return false;
  const obj = p as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.name === 'string' &&
    Array.isArray(obj.tracks) &&
    typeof obj.createdAt === 'number' &&
    typeof obj.updatedAt === 'number'
  );
}

const DEFAULT_SETTINGS: AppSettings = {
  defaultProvider: 'soundcloud',
  ytDlpPath: '',
  minimizeToTray: true,
  audioQuality: 'high',
  volume: 0.75,
};

function createEmptySnapshot(): LibrarySnapshot {
  return {
    likedTracks: [],
    playlists: [],
    history: [],
    offlineTracks: {},
    settings: { ...DEFAULT_SETTINGS },
  };
}

function atomicWriteJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    try {
      fs.renameSync(tmpPath, filePath);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'EPERM' || code === 'EBUSY') {
        // Brief retry on Windows when AV/indexer momentarily locks the target file
        const start = Date.now();
        while (Date.now() - start < 25) {
          // spin wait briefly
        }
        fs.renameSync(tmpPath, filePath);
      } else {
        throw err;
      }
    }
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

function readJsonSafe<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    try {
      if (fs.existsSync(filePath)) {
        const bakPath = `${filePath}.corrupt-${Date.now()}.bak`;
        fs.copyFileSync(filePath, bakPath);
      }
    } catch {
      // ignore backup error
    }
    return fallback;
  }
}

function dirStats(dirPath: string): { bytes: number; files: number } {
  if (!fs.existsSync(dirPath)) return { bytes: 0, files: 0 };
  let bytes = 0;
  let files = 0;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isFile()) {
      bytes += fs.statSync(full).size;
      files += 1;
    }
  }
  return { bytes, files };
}

export class StorageService {
  readonly baseDir: string;
  readonly libraryPath: string;
  readonly artworkCacheDir: string;
  readonly audioCacheDir: string;
  private state: LibrarySnapshot;

  constructor(baseDir: string) {
    this.baseDir = baseDir;
    this.libraryPath = path.join(baseDir, 'library.json');
    this.artworkCacheDir = path.join(baseDir, 'cache', 'artwork');
    this.audioCacheDir = path.join(baseDir, 'cache', 'audio');
    fs.mkdirSync(this.artworkCacheDir, { recursive: true });
    fs.mkdirSync(this.audioCacheDir, { recursive: true });

    const loaded = readJsonSafe<Partial<LibrarySnapshot>>(this.libraryPath, {});
    this.state = {
      likedTracks: Array.isArray(loaded.likedTracks) ? loaded.likedTracks : [],
      playlists: Array.isArray(loaded.playlists) ? loaded.playlists : [],
      history: Array.isArray(loaded.history) ? loaded.history : [],
      offlineTracks: loaded.offlineTracks && typeof loaded.offlineTracks === 'object' ? loaded.offlineTracks : {},
      settings: { ...DEFAULT_SETTINGS, ...sanitizeSettings(loaded.settings ?? {}) },
    };
  }

  private save(): void {
    atomicWriteJson(this.libraryPath, this.state);
  }

  private reconcileOfflineTracks(): boolean {
    let changed = false;
    for (const [trackId, meta] of Object.entries(this.state.offlineTracks)) {
      if (!meta || !meta.filePath || !fs.existsSync(meta.filePath)) {
        delete this.state.offlineTracks[trackId];
        changed = true;
      }
    }
    if (changed) {
      this.save();
    }
    return changed;
  }

  getSnapshot(): LibrarySnapshot {
    this.reconcileOfflineTracks();
    return structuredClone(this.state);
  }

  toggleLike(track: Track): Track[] {
    const idx = this.state.likedTracks.findIndex((t) => t.id === track.id);
    if (idx >= 0) {
      this.state.likedTracks.splice(idx, 1);
    } else {
      this.state.likedTracks.unshift({ ...track, addedAt: Date.now() });
    }
    this.save();
    return structuredClone(this.state.likedTracks);
  }

  createPlaylist(name: string, description = ''): Playlist {
    const now = Date.now();
    const playlist: Playlist = {
      id: crypto.randomUUID(),
      name: name.trim() || 'Новый плейлист',
      description: description.trim(),
      tracks: [],
      createdAt: now,
      updatedAt: now,
    };
    this.state.playlists.unshift(playlist);
    this.save();
    return structuredClone(playlist);
  }

  renamePlaylist(id: string, name: string, description?: string): Playlist[] {
    const pl = this.state.playlists.find((p) => p.id === id);
    if (pl) {
      if (name.trim()) pl.name = name.trim();
      if (description !== undefined) pl.description = description.trim();
      pl.updatedAt = Date.now();
      this.save();
    }
    return structuredClone(this.state.playlists);
  }

  updatePlaylistCover(id: string, coverUrl: string): Playlist[] {
    const pl = this.state.playlists.find((p) => p.id === id);
    if (pl) {
      pl.coverUrl = coverUrl.trim() || undefined;
      pl.updatedAt = Date.now();
      this.save();
    }
    return structuredClone(this.state.playlists);
  }

  deletePlaylist(id: string): Playlist[] {
    this.state.playlists = this.state.playlists.filter((p) => p.id !== id);
    this.save();
    return structuredClone(this.state.playlists);
  }

  addTrackToPlaylist(playlistId: string, track: Track): Playlist[] {
    return this.addTracksToPlaylist(playlistId, [track]);
  }

  addTracksToPlaylist(playlistId: string, tracks: Track[]): Playlist[] {
    const pl = this.state.playlists.find((p) => p.id === playlistId);
    if (pl && tracks.length > 0) {
      const existing = new Set(pl.tracks.map((t) => t.id));
      let added = 0;
      const now = Date.now();
      for (const track of tracks) {
        if (!track || existing.has(track.id)) continue;
        existing.add(track.id);
        pl.tracks.push({ ...track, addedAt: now });
        added += 1;
      }
      if (added > 0) {
        pl.updatedAt = now;
        this.save();
      }
    }
    return structuredClone(this.state.playlists);
  }

  removeTrackFromPlaylist(playlistId: string, trackId: string): Playlist[] {
    const pl = this.state.playlists.find((p) => p.id === playlistId);
    if (pl) {
      pl.tracks = pl.tracks.filter((t) => t.id !== trackId);
      pl.updatedAt = Date.now();
      this.save();
    }
    return structuredClone(this.state.playlists);
  }

  reorderPlaylistTracks(playlistId: string, fromIndex: number, toIndex: number): Playlist[] {
    const pl = this.state.playlists.find((p) => p.id === playlistId);
    if (
      pl &&
      fromIndex >= 0 &&
      toIndex >= 0 &&
      fromIndex < pl.tracks.length &&
      toIndex < pl.tracks.length &&
      fromIndex !== toIndex
    ) {
      const [moved] = pl.tracks.splice(fromIndex, 1);
      pl.tracks.splice(toIndex, 0, moved);
      pl.updatedAt = Date.now();
      this.save();
    }
    return structuredClone(this.state.playlists);
  }

  recordHistory(track: Track): Track[] {
    const filtered = this.state.history.filter((t) => t.id !== track.id);
    filtered.unshift({ ...track, addedAt: Date.now() });
    this.state.history = filtered.slice(0, 200);
    this.save();
    return structuredClone(this.state.history);
  }

  clearHistory(): Track[] {
    this.state.history = [];
    this.save();
    return [];
  }

  exportLibraryData(): {
    version: 1;
    exportedAt: number;
    likedTracks: Track[];
    playlists: Playlist[];
    history: Track[];
    settings: AppSettings;
  } {
    return {
      version: 1,
      exportedAt: Date.now(),
      likedTracks: structuredClone(this.state.likedTracks),
      playlists: structuredClone(this.state.playlists),
      history: structuredClone(this.state.history),
      settings: structuredClone(this.state.settings),
    };
  }

  importLibraryData(raw: unknown): LibrarySnapshot {
    if (!raw || typeof raw !== 'object') {
      throw new Error('Некорректный формат файла библиотеки');
    }
    const data = raw as Record<string, unknown>;
    const hasAnyKey =
      Array.isArray(data.likedTracks) ||
      Array.isArray(data.playlists) ||
      Array.isArray(data.history) ||
      (data.settings && typeof data.settings === 'object');
    if (!hasAnyKey) {
      throw new Error('Файл не содержит данных библиотеки SpotNew');
    }

    if (Array.isArray(data.likedTracks)) {
      const existingIds = new Set(this.state.likedTracks.map((t) => t.id));
      for (const item of data.likedTracks) {
        if (isValidTrack(item) && !existingIds.has(item.id)) {
          existingIds.add(item.id);
          this.state.likedTracks.push(item);
        }
      }
    }

    if (Array.isArray(data.playlists)) {
      const existingPlIds = new Set(this.state.playlists.map((p) => p.id));
      for (const item of data.playlists) {
        if (!isValidPlaylist(item)) continue;
        const validTracks = item.tracks.filter(isValidTrack);
        if (existingPlIds.has(item.id)) {
          const target = this.state.playlists.find((p) => p.id === item.id)!;
          const tIds = new Set(target.tracks.map((t) => t.id));
          for (const tr of validTracks) {
            if (!tIds.has(tr.id)) {
              tIds.add(tr.id);
              target.tracks.push(tr);
            }
          }
          target.updatedAt = Date.now();
        } else {
          existingPlIds.add(item.id);
          this.state.playlists.push({
            ...item,
            tracks: validTracks,
          });
        }
      }
    }

    if (Array.isArray(data.history)) {
      const existingHistIds = new Set(this.state.history.map((t) => t.id));
      for (const item of data.history) {
        if (isValidTrack(item) && !existingHistIds.has(item.id)) {
          existingHistIds.add(item.id);
          this.state.history.push(item);
        }
      }
      this.state.history = this.state.history.slice(0, 200);
    }

    if (data.settings && typeof data.settings === 'object') {
      this.state.settings = {
        ...this.state.settings,
        ...sanitizeSettings(data.settings as Partial<AppSettings>),
      };
    }

    this.save();
    return this.getSnapshot();
  }

  updateSettings(partial: Partial<AppSettings>): AppSettings {
    this.state.settings = { ...this.state.settings, ...sanitizeSettings(partial) };
    this.save();
    return structuredClone(this.state.settings);
  }

  getOfflineTrack(trackId: string): OfflineTrackMeta | undefined {
    const meta = this.state.offlineTracks[trackId];
    if (meta && fs.existsSync(meta.filePath)) {
      return meta;
    }
    return undefined;
  }

  setOfflineTrack(meta: OfflineTrackMeta): Record<string, OfflineTrackMeta> {
    this.state.offlineTracks[meta.trackId] = meta;
    this.save();
    return structuredClone(this.state.offlineTracks);
  }

  removeOfflineTrack(trackId: string): Record<string, OfflineTrackMeta> {
    const meta = this.state.offlineTracks[trackId];
    if (meta && fs.existsSync(meta.filePath)) {
      try {
        fs.unlinkSync(meta.filePath);
      } catch {
        // ignore file delete error
      }
    }
    delete this.state.offlineTracks[trackId];
    this.save();
    return structuredClone(this.state.offlineTracks);
  }

  getCacheStats(): CacheStats {
    this.reconcileOfflineTracks();
    const art = dirStats(this.artworkCacheDir);
    const off = dirStats(this.audioCacheDir);
    return {
      artworkBytes: art.bytes,
      artworkFiles: art.files,
      offlineBytes: off.bytes,
      offlineFiles: off.files,
    };
  }

  clearArtworkCache(): CacheStats {
    if (fs.existsSync(this.artworkCacheDir)) {
      for (const file of fs.readdirSync(this.artworkCacheDir)) {
        try {
          fs.unlinkSync(path.join(this.artworkCacheDir, file));
        } catch {
          // ignore
        }
      }
    }
    return this.getCacheStats();
  }

  clearOfflineCache(): { stats: CacheStats; offlineTracks: Record<string, OfflineTrackMeta> } {
    if (fs.existsSync(this.audioCacheDir)) {
      for (const file of fs.readdirSync(this.audioCacheDir)) {
        try {
          fs.unlinkSync(path.join(this.audioCacheDir, file));
        } catch {
          // ignore
        }
      }
    }
    this.state.offlineTracks = {};
    this.save();
    return {
      stats: this.getCacheStats(),
      offlineTracks: {},
    };
  }

  resetForTest(): void {
    this.state = createEmptySnapshot();
    this.save();
  }
}
