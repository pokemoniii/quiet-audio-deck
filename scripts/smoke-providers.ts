import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ProviderRegistry } from '../src/main/providers/registry';
import { MediaProxyServer } from '../src/main/services/mediaProxyServer';
import { StorageService } from '../src/main/services/storageService';

async function main() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spotnew-smoke-'));
  const storage = new StorageService(tempDir);
  const registry = new ProviderRegistry();
  const proxy = new MediaProxyServer(registry, storage);

  try {
    const port = await proxy.start();
    await registry.warmUp();

    const tSearch0 = Date.now();
    const scSearch = await registry.search('the weeknd', 'soundcloud', 8);
    const searchMs = Date.now() - tSearch0;
    console.log(`SoundCloud search ("the weeknd") count=${scSearch.tracks.length} in ${searchMs} ms`);
    for (const t of scSearch.tracks.slice(0, 5)) {
      console.log(`  - ${t.artist} — ${t.title} (verified=${Boolean(t.isVerified)}, plays=${t.playCount ?? 0})`);
    }
    if (scSearch.tracks.length === 0) throw new Error('SoundCloud search returned 0 tracks');

    const first = scSearch.tracks[0];
    const tStream0 = Date.now();
    const streamRes = await fetch(
      `http://127.0.0.1:${port}/stream/${first.provider}/${first.providerTrackId}?sourceUrl=${encodeURIComponent(first.sourceUrl ?? '')}`,
    );
    if (streamRes.status >= 400) {
      throw new Error(`Proxy error ${streamRes.status}: ${await streamRes.text()}`);
    }
    const reader = streamRes.body!.getReader();
    const firstChunk = await reader.read();
    const firstByteMs = Date.now() - tStream0;
    await reader.cancel();
    console.log(`Stream first chunk: ${firstChunk.value?.length ?? 0} bytes in ${firstByteMs} ms (status=${streamRes.status})`);
  } finally {
    await proxy.stop();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('SMOKE FAILED:', err);
  process.exit(1);
});
