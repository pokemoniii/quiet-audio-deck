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
});
