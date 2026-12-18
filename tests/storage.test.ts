import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { StorageService } from '../src/main/services/storageService';
import type { Track } from '../src/shared/types';

const tempDirs: string[] = [];

function createTempStorage(): StorageService {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spotnew-test-'));
  tempDirs.push(dir);
  return new StorageService(dir);
}

const sampleTrack = (id: string): Track => ({
  id: `youtube:${id}`,
  provider: 'youtube',
  providerTrackId: id,
  title: `Song ${id}`,
  artist: 'Tester',
  duration: 210,
});

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('StorageService', () => {
  it('persists likes, playlists, track reordering, and history atomically', () => {
    const store = createTempStorage();
    const t1 = sampleTrack('a1');
    const t2 = sampleTrack('b2');

    store.toggleLike(t1);
    expect(store.getSnapshot().likedTracks).toHaveLength(1);
    store.toggleLike(t1);
    expect(store.getSnapshot().likedTracks).toHaveLength(0);

    const pl = store.createPlaylist('Вечерний чилл');
    store.addTrackToPlaylist(pl.id, t1);
    store.addTrackToPlaylist(pl.id, t2);
    store.reorderPlaylistTracks(pl.id, 0, 1);
    store.renamePlaylist(pl.id, 'Ночной микс');

    store.recordHistory(t1);
    store.recordHistory(t2);
    store.recordHistory(t1);

    // Reload from disk into fresh instance
    const reloaded = new StorageService(store.baseDir);
    const snap = reloaded.getSnapshot();
    expect(snap.playlists).toHaveLength(1);
    expect(snap.playlists[0].name).toBe('Ночной микс');
    expect(snap.playlists[0].tracks.map((t) => t.id)).toEqual(['youtube:b2', 'youtube:a1']);
    expect(snap.history.map((t) => t.id)).toEqual(['youtube:a1', 'youtube:b2']);
  });

  it('backs up corrupt library.json and recovers with defaults', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spotnew-test-'));
    tempDirs.push(dir);
    const libPath = path.join(dir, 'library.json');
    fs.writeFileSync(libPath, '{corrupt json!!!', 'utf8');

    const store = new StorageService(dir);
    const snap = store.getSnapshot();
    expect(snap.likedTracks).toEqual([]);
    expect(snap.playlists).toEqual([]);
    expect(snap.settings.defaultProvider).toBe('soundcloud');

    const files = fs.readdirSync(dir);
    const bak = files.find((f) => f.startsWith('library.json.corrupt-') && f.endsWith('.bak'));
    expect(bak).toBeDefined();
    expect(fs.readFileSync(path.join(dir, bak!), 'utf8')).toBe('{corrupt json!!!');
  });

  it('reconciles stale offline track entries in getSnapshot and getCacheStats', () => {
    const store = createTempStorage();
    const realFile = path.join(store.audioCacheDir, 'real.mp3');
    const missingFile = path.join(store.audioCacheDir, 'missing.mp3');
    fs.writeFileSync(realFile, Buffer.from('audio-data'));

    store.setOfflineTrack({
      trackId: 'youtube:real',
      provider: 'youtube',
      filePath: realFile,
      sizeBytes: 10,
      mimeType: 'audio/mpeg',
      downloadedAt: Date.now(),
      track: sampleTrack('real'),
    });
    store.setOfflineTrack({
      trackId: 'youtube:missing',
      provider: 'youtube',
      filePath: missingFile,
      sizeBytes: 10,
      mimeType: 'audio/mpeg',
      downloadedAt: Date.now(),
    });

    const stats = store.getCacheStats();
    expect(stats.offlineFiles).toBe(1);

    const snap = store.getSnapshot();
    expect(Object.keys(snap.offlineTracks)).toEqual(['youtube:real']);
    expect(snap.offlineTracks['youtube:real'].track?.title).toBe('Song real');
  });

  it('batches addTracksToPlaylist with deduplication', () => {
    const store = createTempStorage();
    const pl = store.createPlaylist('Batch');
    const t1 = sampleTrack('1');
    const t2 = sampleTrack('2');
    const t3 = sampleTrack('3');

    const updated = store.addTracksToPlaylist(pl.id, [t1, t2, t1, t3, t2]);
    expect(updated[0].tracks.map((t) => t.id)).toEqual(['youtube:1', 'youtube:2', 'youtube:3']);
  });

  it('clears listening history', () => {
    const store = createTempStorage();
    store.recordHistory(sampleTrack('h1'));
    store.recordHistory(sampleTrack('h2'));
    expect(store.getSnapshot().history).toHaveLength(2);

    const cleared = store.clearHistory();
    expect(cleared).toEqual([]);
    expect(new StorageService(store.baseDir).getSnapshot().history).toEqual([]);
  });

  it('exports and merges imported library data with validation', () => {
    const source = createTempStorage();
    const t1 = sampleTrack('e1');
    const t2 = sampleTrack('e2');
    source.toggleLike(t1);
    const pl = source.createPlaylist('Exported');
    source.addTracksToPlaylist(pl.id, [t1, t2]);
    source.recordHistory(t1);
    source.updateSettings({ defaultProvider: 'archive', volume: 0.4 });

    const exported = source.exportLibraryData();

    const dest = createTempStorage();
    dest.toggleLike(sampleTrack('existing'));
    const merged = dest.importLibraryData({
      ...exported,
      likedTracks: [...exported.likedTracks, { invalid: true }],
    });

    expect(merged.likedTracks.map((t) => t.id)).toEqual(['youtube:existing', 'youtube:e1']);
    expect(merged.playlists).toHaveLength(1);
    expect(merged.playlists[0].name).toBe('Exported');
    expect(merged.playlists[0].tracks).toHaveLength(2);
    expect(merged.history.map((t) => t.id)).toEqual(['youtube:e1']);
    expect(merged.settings.defaultProvider).toBe('archive');
    expect(merged.settings.volume).toBe(0.4);

    expect(() => dest.importLibraryData({ unrelated: 123 })).toThrow();
  });

  it('sanitizes and validates updateSettings inputs', () => {
    const store = createTempStorage();
    const updated = store.updateSettings({
      volume: 2.5,
      audioQuality: 'ultra' as 'high',
      defaultProvider: 'invalid' as 'youtube',
    });
    expect(updated.volume).toBe(1);
    expect(updated.audioQuality).toBe('high');
    expect(updated.defaultProvider).toBe('soundcloud');

    const clampedLow = store.updateSettings({ volume: -0.5, audioQuality: 'medium', defaultProvider: 'youtube' });
    expect(clampedLow.volume).toBe(0);
    expect(clampedLow.audioQuality).toBe('medium');
    expect(clampedLow.defaultProvider).toBe('youtube');
  });
});
