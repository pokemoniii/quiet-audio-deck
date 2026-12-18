import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { OfflineTrackMeta, ProviderId, Track } from '../../shared/types';
import type { ProviderRegistry } from '../providers/registry';
import { resolveYtDlpPath } from '../providers/ytdlpHelper';
import { spawn } from 'node:child_process';
import type { StorageService } from './storageService';

function detectImageMime(filePath: string): string {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, buf, 0, 12, 0);
    fs.closeSync(fd);
    if (bytesRead >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
      return 'image/png';
    }
    if (
      bytesRead >= 12 &&
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WEBP'
    ) {
      return 'image/webp';
    }
    if (bytesRead >= 3 && buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) {
      return 'image/gif';
    }
    if (bytesRead >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      return 'image/jpeg';
    }
  } catch {
    // fallback
  }
  return 'image/jpeg';
}

export class MediaProxyServer {
  private server: http.Server | null = null;
  private port = 0;

  constructor(
    private readonly registry: ProviderRegistry,
    private readonly storage: StorageService,
  ) {}

  async start(): Promise<number> {
    if (this.server && this.port > 0) return this.port;

    this.server = http.createServer((req, res) => {
      void this.handleRequest(req, res);
    });

    await new Promise<void>((resolve, reject) => {
      this.server!.once('error', reject);
      this.server!.listen(0, '127.0.0.1', () => {
        const addr = this.server!.address();
        if (addr && typeof addr === 'object') {
          this.port = addr.port;
          resolve();
        } else {
          reject(new Error('Failed to bind MediaProxyServer'));
        }
      });
    });

    return this.port;
  }

  getPort(): number {
    return this.port;
  }

  async stop(): Promise<void> {
    if (!this.server) return;
    const srv = this.server;
    this.server = null;
    this.port = 0;
    await new Promise<void>((resolve) => {
      srv.close(() => resolve());
      srv.closeAllConnections?.();
    });
  }

  private async handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Range');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${this.port}`);

    try {
      if (reqUrl.pathname === '/artwork') {
        await this.handleArtwork(reqUrl, res);
        return;
      }

      if (reqUrl.pathname.startsWith('/stream/')) {
        await this.handleStream(reqUrl, req, res);
        return;
      }

      res.writeHead(404);
      res.end('Not found');
    } catch (err) {
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
      }
      res.end(err instanceof Error ? err.message : 'Proxy error');
    }
  }

  private async handleArtwork(reqUrl: URL, res: http.ServerResponse): Promise<void> {
    const target = reqUrl.searchParams.get('url');
    if (!target || !/^https?:\/\//i.test(target)) {
      res.writeHead(400);
      res.end('Invalid artwork URL');
      return;
    }

    const hash = crypto.createHash('sha256').update(target).digest('hex');
    const cacheFile = path.join(this.storage.artworkCacheDir, `${hash}.img`);

    if (fs.existsSync(cacheFile)) {
      res.writeHead(200, {
        'Content-Type': detectImageMime(cacheFile),
        'Cache-Control': 'public, max-age=2592000',
      });
      const rs = fs.createReadStream(cacheFile);
      res.on('close', () => rs.destroy());
      rs.pipe(res);
      return;
    }

    const upstream = await fetch(target, { signal: AbortSignal.timeout(10000) });
    if (!upstream.ok) {
      res.writeHead(upstream.status);
      res.end();
      return;
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    const contentType = upstream.headers.get('content-type') || 'image/jpeg';
    try {
      fs.writeFileSync(cacheFile, buf);
    } catch {
      // ignore disk cache write error
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=2592000',
    });
    res.end(buf);
  }

  private async handleStream(reqUrl: URL, req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const parts = reqUrl.pathname.split('/').filter(Boolean);
    if (parts.length < 3) {
      res.writeHead(400);
      res.end('Bad stream path');
      return;
    }

    const provider = decodeURIComponent(parts[1]) as ProviderId;
    const providerTrackId = decodeURIComponent(parts.slice(2).join('/'));
    const trackId = `${provider}:${providerTrackId}`;
    const sourceUrl = reqUrl.searchParams.get('sourceUrl') ?? undefined;

    // 1. Serve from offline cache if present
    const offline = this.storage.getOfflineTrack(trackId);
    if (offline) {
      this.serveLocalFile(offline.filePath, offline.mimeType, req, res);
      return;
    }

    // 2. Resolve upstream audio stream and proxy with Range support
    const fetchUpstream = async (url: string, extraHeaders?: Record<string, string>, signal?: AbortSignal) => {
      const headers: Record<string, string> = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        ...(extraHeaders ?? {}),
      };
      if (req.headers.range) {
        headers.Range = req.headers.range;
      }
      const timeoutId = setTimeout(() => abortController.abort(), 30_000);
      try {
        return await fetch(url, { headers, signal });
      } finally {
        clearTimeout(timeoutId);
      }
    };

    const abortController = new AbortController();
    const onReqClose = () => abortController.abort();
    req.on('close', onReqClose);

    let resolved = await this.registry.resolveStream(provider, providerTrackId, sourceUrl);

    // If upstream is an HLS playlist (.m3u8), pipe through ffmpeg as MP3 so HTML5 <audio> plays it cleanly
    if (resolved.url.includes('.m3u8')) {
      req.off('close', onReqClose);
      this.streamHlsViaFfmpeg(resolved.url, req, res);
      return;
    }

    let upstream: Response;
    try {
      upstream = await fetchUpstream(resolved.url, resolved.headers, abortController.signal);
      if (upstream.status === 403 || upstream.status === 404 || upstream.status === 410) {
        this.registry.invalidateStream(provider, providerTrackId);
        resolved = await this.registry.resolveStream(provider, providerTrackId, sourceUrl);
        if (resolved.url.includes('.m3u8')) {
          req.off('close', onReqClose);
          this.streamHlsViaFfmpeg(resolved.url, req, res);
          return;
        }
        upstream = await fetchUpstream(resolved.url, resolved.headers, abortController.signal);
      }
    } catch (err) {
      req.off('close', onReqClose);
      if (abortController.signal.aborted && req.destroyed) return;
      throw err;
    }

    if (!upstream.ok && upstream.status !== 206) {
      req.off('close', onReqClose);
      res.writeHead(upstream.status);
      res.end(`Upstream returned ${upstream.status}`);
      return;
    }

    const outHeaders: Record<string, string> = {
      'Content-Type': upstream.headers.get('content-type') || resolved.mimeType || 'audio/mp4',
      'Accept-Ranges': upstream.headers.get('accept-ranges') || 'bytes',
    };
    const contentLen = upstream.headers.get('content-length');
    if (contentLen) outHeaders['Content-Length'] = contentLen;
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) outHeaders['Content-Range'] = contentRange;

    res.writeHead(upstream.status, outHeaders);

    if (!upstream.body) {
      req.off('close', onReqClose);
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(upstream.body as unknown as import('node:stream/web').ReadableStream);
    const cleanup = () => {
      nodeStream.destroy();
      abortController.abort();
    };
    req.on('close', cleanup);
    nodeStream.on('error', () => {
      if (!res.writableEnded) res.end();
    });
    nodeStream.on('end', () => {
      req.off('close', onReqClose);
      req.off('close', cleanup);
    });
    nodeStream.pipe(res);
  }

  private streamHlsViaFfmpeg(hlsUrl: string, req: http.IncomingMessage, res: http.ServerResponse): void {
    const ff = spawn(
      'ffmpeg',
      [
        '-loglevel',
        'error',
        '-probesize',
        '32768',
        '-analyzeduration',
        '0',
        '-fflags',
        '+nobuffer',
        '-i',
        hlsUrl,
        '-vn',
        '-c:a',
        'libmp3lame',
        '-q:a',
        '4',
        '-f',
        'mp3',
        'pipe:1',
      ],
      { windowsHide: true },
    );

    let headersWritten = false;
    let stderr = '';

    ff.stderr?.on('data', (chunk: Buffer) => {
      if (stderr.length < 2048) stderr += chunk.toString('utf8');
    });

    req.on('close', () => {
      if (!ff.killed) ff.kill();
    });

    ff.on('error', (err) => {
      if (!headersWritten && !res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(`ffmpeg unavailable: ${err.message}`);
      } else if (!res.writableEnded) {
        res.end();
      }
    });

    ff.stdout.on('data', (chunk: Buffer) => {
      if (!headersWritten && !res.headersSent) {
        headersWritten = true;
        res.writeHead(200, {
          'Content-Type': 'audio/mpeg',
          'Transfer-Encoding': 'chunked',
        });
      }
      if (!res.writableEnded) res.write(chunk);
    });

    ff.stdout.on('end', () => {
      if (!headersWritten && !res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(stderr.trim() || 'HLS transcoding failed');
      } else if (!res.writableEnded) {
        res.end();
      }
    });
  }

  private serveLocalFile(filePath: string, mimeType: string, req: http.IncomingMessage, res: http.ServerResponse): void {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(filePath);
    } catch {
      res.writeHead(404);
      res.end('Offline file not found');
      return;
    }

    const total = stat.size;
    const range = req.headers.range;

    if (range) {
      const match = /bytes=(\d*)-(\d*)/.exec(range);
      if (!match) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end();
        return;
      }

      let start: number;
      let end: number;
      if (!match[1] && match[2]) {
        const suffix = Number(match[2]);
        start = Math.max(0, total - suffix);
        end = total - 1;
      } else {
        start = match[1] ? Number(match[1]) : 0;
        end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      }

      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        start >= total ||
        end < start
      ) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end();
        return;
      }

      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(chunkSize),
        'Content-Type': mimeType,
      });
      const rs = fs.createReadStream(filePath, { start, end });
      req.on('close', () => rs.destroy());
      rs.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      rs.pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Length': String(total),
      'Accept-Ranges': 'bytes',
      'Content-Type': mimeType,
    });
    const rs = fs.createReadStream(filePath);
    req.on('close', () => rs.destroy());
    rs.on('error', () => {
      if (!res.writableEnded) res.end();
    });
    rs.pipe(res);
  }

  async downloadTrackOffline(
    track: Track,
    onProgress: (progress: number) => void,
  ): Promise<OfflineTrackMeta> {
    const safeName = track.id.replace(/[^a-zA-Z0-9_-]/g, '_');

    if (track.provider === 'archive') {
      const resolved = await this.registry.resolveStream(track.provider, track.providerTrackId, track.sourceUrl);
      const outPath = path.join(this.storage.audioCacheDir, `${safeName}.mp3`);
      const partPath = `${outPath}.part`;
      const res = await fetch(resolved.url, { signal: AbortSignal.timeout(120000) });
      if (!res.ok || !res.body) throw new Error(`Ошибка загрузки (${res.status})`);
      const total = Number(res.headers.get('content-length') || 0);
      let downloaded = 0;
      const ws = fs.createWriteStream(partPath);
      const reader = res.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const buf = Buffer.from(value);
          if (!ws.write(buf)) {
            await new Promise<void>((resolve) => ws.once('drain', resolve));
          }
          downloaded += buf.length;
          if (total > 0) onProgress(Math.min(99, Math.round((downloaded / total) * 100)));
        }
        await new Promise<void>((resolve, reject) => {
          ws.end((err?: Error | null) => (err ? reject(err) : resolve()));
        });
        fs.renameSync(partPath, outPath);
      } catch (err) {
        ws.destroy();
        try {
          if (fs.existsSync(partPath)) fs.unlinkSync(partPath);
        } catch {
          // ignore cleanup error
        }
        throw err;
      }
      onProgress(100);
      const meta: OfflineTrackMeta = {
        trackId: track.id,
        provider: track.provider,
        filePath: outPath,
        sizeBytes: downloaded,
        mimeType: resolved.mimeType || 'audio/mpeg',
        downloadedAt: Date.now(),
        track,
      };
      this.storage.setOfflineTrack(meta);
      return meta;
    }

    const bin = await resolveYtDlpPath();
    if (!bin) throw new Error('yt-dlp не найден для загрузки трека');

    const targetUrl =
      track.sourceUrl ||
      (track.provider === 'soundcloud'
        ? `https://api.soundcloud.com/tracks/${track.providerTrackId}`
        : `https://www.youtube.com/watch?v=${track.providerTrackId}`);
    const outPath = path.join(this.storage.audioCacheDir, `${safeName}.m4a`);
    const partPath = `${outPath}.part`;

    try {
      await new Promise<void>((resolve, reject) => {
        const child = spawn(
          bin,
          [
            '-f',
            'bestaudio[ext=m4a]/bestaudio',
            '--no-playlist',
            '--newline',
            '-o',
            outPath,
            targetUrl,
          ],
          { windowsHide: true },
        );

        let stderr = '';
        child.stdout.on('data', (chunk: Buffer) => {
          const text = chunk.toString('utf8');
          const m = /(\d+(?:\.\d+)?)%/.exec(text);
          if (m) onProgress(Math.min(99, Math.round(Number(m[1]))));
        });
        child.stderr.on('data', (chunk: Buffer) => {
          stderr += chunk.toString('utf8');
        });
        child.on('error', reject);
        child.on('close', (code) => {
          if (code === 0 && fs.existsSync(outPath)) {
            resolve();
          } else {
            reject(new Error(stderr.trim() || `yt-dlp завершился с кодом ${code}`));
          }
        });
      });
    } catch (err) {
      try {
        if (fs.existsSync(partPath)) fs.unlinkSync(partPath);
        if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
      } catch {
        // ignore cleanup error
      }
      throw err;
    }

    onProgress(100);
    const stat = fs.statSync(outPath);
    const meta: OfflineTrackMeta = {
      trackId: track.id,
      provider: track.provider,
      filePath: outPath,
      sizeBytes: stat.size,
      mimeType: 'audio/mp4',
      downloadedAt: Date.now(),
      track,
    };
    this.storage.setOfflineTrack(meta);
    return meta;
  }
}
