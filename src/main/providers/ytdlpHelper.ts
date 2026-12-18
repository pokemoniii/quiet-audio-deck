import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

let cachedPath: string | null = null;
let configuredPath = '';

export function setConfiguredYtDlpPath(customPath: string): void {
  configuredPath = customPath.trim();
  cachedPath = null;
}

export async function resolveYtDlpPath(): Promise<string | null> {
  if (configuredPath && fs.existsSync(configuredPath)) {
    return configuredPath;
  }
  if (cachedPath && fs.existsSync(cachedPath)) {
    return cachedPath;
  }

  const localAppData = process.env.LOCALAPPDATA ?? '';
  const programFiles = process.env.ProgramFiles ?? 'C:\\Program Files';
  const candidates = [
    configuredPath,
    path.join(localAppData, 'Microsoft', 'WinGet', 'Links', 'yt-dlp.exe'),
    path.join(programFiles, 'WinGet', 'Links', 'yt-dlp.exe'),
    'yt-dlp',
    'yt-dlp.exe',
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      await execFileAsync(candidate, ['--version'], {
        timeout: 5000,
        windowsHide: true,
      });
      cachedPath = candidate;
      return candidate;
    } catch {
      // try next candidate
    }
  }
  return null;
}

export async function getYtDlpStatus(): Promise<{ found: boolean; path: string | null; version: string | null }> {
  const bin = await resolveYtDlpPath();
  if (!bin) {
    return { found: false, path: null, version: null };
  }
  try {
    const { stdout } = await execFileAsync(bin, ['--version'], {
      timeout: 5000,
      windowsHide: true,
    });
    return { found: true, path: bin, version: stdout.trim() };
  } catch {
    return { found: false, path: bin, version: null };
  }
}

export async function runYtDlp(args: string[], timeoutMs = 25000): Promise<string> {
  const bin = await resolveYtDlpPath();
  if (!bin) {
    throw new Error('yt-dlp не найден в системе. Укажите путь к yt-dlp.exe в настройках.');
  }
  const { stdout } = await execFileAsync(bin, args, {
    timeout: timeoutMs,
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
    encoding: 'utf8',
  });
  return stdout;
}
