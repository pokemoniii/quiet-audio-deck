import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.46;

  // Spotify-inspired green circle with 3 crisp curved soundwave bars
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const d = Math.hypot(px - cx, py - cy);
      const idx = (y * size + x) * 4;

      if (d > r + 1) {
        buf[idx] = 0;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
        buf[idx + 3] = 0;
        continue;
      }

      const circleAlpha = Math.max(0, Math.min(1, r + 0.7 - d));

      // Subtle vertical gradient on #1DB954 -> #179443
      const tY = y / size;
      let R = Math.round(29 + (22 - 29) * tY);
      let G = Math.round(185 + (148 - 185) * tY);
      let B = Math.round(84 + (67 - 84) * tY);

      // Draw 3 diagonal-curved audio bars in dark #121212
      const nx = (px - cx) / r;
      const ny = (py - cy) / r;

      const bars = [
        { yOff: -0.26, halfW: 0.48, arch: 0.14, thick: 0.11 },
        { yOff: 0.02, halfW: 0.40, arch: 0.11, thick: 0.095 },
        { yOff: 0.28, halfW: 0.30, arch: 0.08, thick: 0.08 },
      ];

      let barCov = 0;
      for (const bar of bars) {
        // Quadratic curve approximated by 10 segments
        let minD = 99;
        for (let s = 0; s < 10; s++) {
          const t0 = -1 + (2 * s) / 10;
          const t1 = -1 + (2 * (s + 1)) / 10;
          const x0 = t0 * bar.halfW;
          const x1 = t1 * bar.halfW;
          const y0 = bar.yOff - bar.arch * (1 - t0 * t0) + t0 * 0.06;
          const y1 = bar.yOff - bar.arch * (1 - t1 * t1) + t1 * 0.06;
          const segD = distToSegment(nx, ny, x0, y0, x1, y1);
          if (segD < minD) minD = segD;
        }
        const aa = 2.2 / size;
        const cov = Math.max(0, Math.min(1, (bar.thick - minD) / aa));
        if (cov > barCov) barCov = cov;
      }

      if (barCov > 0) {
        R = Math.round(R * (1 - barCov) + 18 * barCov);
        G = Math.round(G * (1 - barCov) + 18 * barCov);
        B = Math.round(B * (1 - barCov) + 18 * barCov);
      }

      buf[idx] = R;
      buf[idx + 1] = G;
      buf[idx + 2] = B;
      buf[idx + 3] = Math.round(circleAlpha * 255);
    }
  }
  return encodePng(size, size, buf);
}

function createIco(pngEntries) {
  // ICO header: 6 bytes + 16 bytes per entry
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(pngEntries.length, 4);

  let offset = 6 + pngEntries.length * 16;
  const dir = [];
  const bodies = [];

  for (const { size, png } of pngEntries) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0; // palette
    entry[3] = 0; // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dir.push(entry);
    bodies.push(png);
    offset += png.length;
  }

  return Buffer.concat([header, ...dir, ...bodies]);
}

const outDir = path.join(process.cwd(), 'resources');
fs.mkdirSync(outDir, { recursive: true });

const png256 = renderIcon(256);
const png32 = renderIcon(32);
const ico = createIco([
  { size: 256, png: png256 },
  { size: 32, png: png32 },
]);

fs.writeFileSync(path.join(outDir, 'icon.png'), png256);
fs.writeFileSync(path.join(outDir, 'tray-icon.png'), png32);
fs.writeFileSync(path.join(outDir, 'icon.ico'), ico);
console.log('Generated resources/icon.png, resources/tray-icon.png, resources/icon.ico');
