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
    await new Promise<void>((resolve) => {
      this.server!.close(() => resolve());
    });
    this.server = null;
    this.port = 0;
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
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'public, max-age=2592000',
      });
      fs.createReadStream(cacheFile).pipe(res);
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
    const resolved = await this.registry.resolveStream(provider, providerTrackId, sourceUrl);

    // If upstream is an HLS playlist (.m3u8), pipe through ffmpeg as MP3 so HTML5 <audio> plays it cleanly
    if (resolved.url.includes('.m3u8')) {
      this.streamHlsViaFfmpeg(resolved.url, req, res);
      return;
    }

    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      ...(resolved.headers ?? {}),
    };
    if (req.headers.range) {
      headers.Range = req.headers.range;
    }

    const upstream = await fetch(resolved.url, {
      headers,
      signal: AbortSignal.timeout(30000),
    });

    if (!upstream.ok && upstream.status !== 206) {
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
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(upstream.body as unknown as import('node:stream/web').ReadableStream);
    req.on('close', () => {
      nodeStream.destroy();
    });
    nodeStream.pipe(res);
  }

  private streamHlsViaFfmpeg(hlsUrl: string, req: http.IncomingMessage, res: http.ServerResponse): void {
    res.writeHead(200, {
      'Content-Type': 'audio/mpeg',
      'Transfer-Encoding': 'chunked',
    });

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

    req.on('close', () => {
      if (!ff.killed) ff.kill();
    });

    ff.on('error', () => {
      if (!res.writableEnded) res.end();
    });

    ff.stdout.pipe(res);
  }

  private serveLocalFile(filePath: string, mimeType: string, req: http.IncomingMessage, res: http.ServerResponse): void {
    const stat = fs.statSync(filePath);
    const total = stat.size;
    const range = req.headers.range;

    if (range) {
      const match = /bytes=(\d+)-(\d*)/.exec(range);
      const start = match ? Number(match[1]) : 0;
      const end = match && match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      const chunkSize = end - start + 1;

      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(chunkSize),
        'Content-Type': mimeType,
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Length': String(total),
      'Accept-Ranges': 'bytes',
      'Content-Type': mimeType,
    });
    fs.createReadStream(filePath).pipe(res);
  }

  async downloadTrackOffline(
    track: Track,
    onProgress: (progress: number) => void,
  ): Promise<OfflineTrackMeta> {
    const safeName = track.id.replace(/[^a-zA-Z0-9_-]/g, '_');

    if (track.provider === 'archive') {
      const resolved = await this.registry.resolveStream(track.provider, track.providerTrackId, track.sourceUrl);
      const outPath = path.join(this.storage.audioCacheDir, `${safeName}.mp3`);
      const res = await fetch(resolved.url, { signal: AbortSignal.timeout(60000) });
      if (!res.ok || !res.body) throw new Error(`Ошибка загрузки (${res.status})`);
      const total = Number(res.headers.get('content-length') || 0);
      let downloaded = 0;
      const chunks: Buffer[] = [];
      const reader = res.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const buf = Buffer.from(value);
        chunks.push(buf);
        downloaded += buf.length;
        if (total > 0) onProgress(Math.min(99, Math.round((downloaded / total) * 100)));
      }
      const finalBuf = Buffer.concat(chunks);
      fs.writeFileSync(outPath, finalBuf);
      onProgress(100);
      const meta: OfflineTrackMeta = {
        trackId: track.id,
        provider: track.provider,
        filePath: outPath,
        sizeBytes: finalBuf.length,
        mimeType: resolved.mimeType || 'audio/mpeg',
        downloadedAt: Date.now(),
      };
      this.storage.setOfflineTrack(meta);
      return meta;
    }

    const bin = await resolveYtDlpPath();
    if (!bin) throw new Error('yt-dlp не найден для загрузки трека');

    const targetUrl = track.sourceUrl || `https://www.youtube.com/watch?v=${track.providerTrackId}`;
    const outPath = path.join(this.storage.audioCacheDir, `${safeName}.m4a`);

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

    onProgress(100);
    const stat = fs.statSync(outPath);
    const meta: OfflineTrackMeta = {
      trackId: track.id,
      provider: track.provider,
      filePath: outPath,
      sizeBytes: stat.size,
      mimeType: 'audio/mp4',
      downloadedAt: Date.now(),
    };
    this.storage.setOfflineTrack(meta);
    return meta;
  }
}
