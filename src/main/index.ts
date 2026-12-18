import { app, BrowserWindow, screen } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { registerIpcHandlers } from './ipc';
import { ProviderRegistry } from './providers/registry';
import { setConfiguredYtDlpPath } from './providers/ytdlpHelper';
import { MediaProxyServer } from './services/mediaProxyServer';
import { StorageService } from './services/storageService';
import { TrayManager } from './tray';

interface WindowState {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized?: boolean;
}

const DEFAULT_WINDOW_STATE: WindowState = { width: 1360, height: 860, isMaximized: false };

function getWindowStatePath(): string {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function loadWindowState(): WindowState {
  try {
    const p = getWindowStatePath();
    if (!fs.existsSync(p)) return { ...DEFAULT_WINDOW_STATE };
    const raw = JSON.parse(fs.readFileSync(p, 'utf8')) as Partial<WindowState>;
    const width = typeof raw.width === 'number' && raw.width >= 960 ? Math.round(raw.width) : DEFAULT_WINDOW_STATE.width;
    const height = typeof raw.height === 'number' && raw.height >= 620 ? Math.round(raw.height) : DEFAULT_WINDOW_STATE.height;
    const isMaximized = Boolean(raw.isMaximized);

    if (typeof raw.x === 'number' && typeof raw.y === 'number') {
      const display = screen.getDisplayMatching({ x: raw.x, y: raw.y, width, height });
      const wa = display.workArea;
      const clampedW = Math.min(width, wa.width);
      const clampedH = Math.min(height, wa.height);
      const clampedX = Math.max(wa.x, Math.min(raw.x, wa.x + wa.width - clampedW));
      const clampedY = Math.max(wa.y, Math.min(raw.y, wa.y + wa.height - clampedH));
      return { x: clampedX, y: clampedY, width: clampedW, height: clampedH, isMaximized };
    }
    return { width, height, isMaximized };
  } catch {
    return { ...DEFAULT_WINDOW_STATE };
  }
}

function saveWindowState(win: BrowserWindow): void {
  if (win.isDestroyed()) return;
  try {
    const isMaximized = win.isMaximized();
    const bounds = isMaximized ? win.getNormalBounds() : win.getBounds();
    const state: WindowState = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      isMaximized,
    };
    const p = getWindowStatePath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // ignore window state write error
  }
}

let mainWindow: BrowserWindow | null = null;
let isQuitting = false;
let proxyServer: MediaProxyServer | null = null;
let trayManager: TrayManager | null = null;
let storageService: StorageService | null = null;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function resolveIconPath(): string | undefined {
  const candidates = [
    path.join(app.getAppPath(), 'resources', 'icon.png'),
    path.join(process.cwd(), 'resources', 'icon.png'),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function createWindow(): void {
  const winState = loadWindowState();
  mainWindow = new BrowserWindow({
    x: winState.x,
    y: winState.y,
    width: winState.width,
    height: winState.height,
    minWidth: 960,
    minHeight: 620,
    frame: false,
    backgroundColor: '#000000',
    show: false,
    icon: resolveIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (winState.isMaximized) {
    mainWindow.maximize();
  }

  let saveTimer: NodeJS.Timeout | null = null;
  const scheduleSave = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        saveWindowState(mainWindow);
      }
    }, 300);
  };

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('maximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('window:maximized', true);
    }
    scheduleSave();
  });
  mainWindow.on('unmaximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('window:maximized', false);
    }
    scheduleSave();
  });
  mainWindow.on('resize', scheduleSave);
  mainWindow.on('move', scheduleSave);

  mainWindow.on('close', (e) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      saveWindowState(mainWindow);
    }
    const minimizeToTray = storageService?.getSnapshot().settings.minimizeToTray ?? false;
    if (minimizeToTray && !isQuitting) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    if (saveTimer) clearTimeout(saveTimer);
    mainWindow = null;
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL || (!app.isPackaged ? 'http://127.0.0.1:5173' : '');
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'));
  }
}

app.whenReady().then(async () => {
  app.setAppUserModelId('com.spotnew.app');

  const storage = new StorageService(app.getPath('userData'));
  storageService = storage;
  const settings = storage.getSnapshot().settings;
  if (settings.ytDlpPath) {
    setConfiguredYtDlpPath(settings.ytDlpPath);
  }

  const registry = new ProviderRegistry();
  void registry.warmUp();
  proxyServer = new MediaProxyServer(registry, storage);
  await proxyServer.start();

  trayManager = new TrayManager(
    () => mainWindow,
    () => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        createWindow();
      } else {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
    },
    () => {
      isQuitting = true;
      app.quit();
    },
    (cmd) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('media:command', cmd);
      }
    },
  );
  trayManager.init();

  registerIpcHandlers({
    getWindow: () => mainWindow,
    registry,
    storage,
    proxy: proxyServer,
    tray: trayManager,
    onCloseAction: () => {
      const minimizeToTray = storage.getSnapshot().settings.minimizeToTray;
      if (minimizeToTray && !isQuitting) {
        mainWindow?.hide();
      } else {
        isQuitting = true;
        app.quit();
      }
    },
  });

  createWindow();
});

app.on('before-quit', () => {
  isQuitting = true;
  trayManager?.destroy();
  void proxyServer?.stop();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    if (isQuitting) app.quit();
  }
});
