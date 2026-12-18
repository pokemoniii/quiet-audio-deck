import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppSettings,
  CacheStats,
  LibrarySnapshot,
  OfflineTrackMeta,
  Playlist,
  Track,
} from '../../shared/types';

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
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function readJsonSafe<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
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
      settings: { ...DEFAULT_SETTINGS, ...(loaded.settings ?? {}) },
    };
  }

  private save(): void {
    atomicWriteJson(this.libraryPath, this.state);
  }

  getSnapshot(): LibrarySnapshot {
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
    const pl = this.state.playlists.find((p) => p.id === playlistId);
    if (pl && !pl.tracks.some((t) => t.id === track.id)) {
      pl.tracks.push({ ...track, addedAt: Date.now() });
      pl.updatedAt = Date.now();
      this.save();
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

  updateSettings(partial: Partial<AppSettings>): AppSettings {
    this.state.settings = { ...this.state.settings, ...partial };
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
