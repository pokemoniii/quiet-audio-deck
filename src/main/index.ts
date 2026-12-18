import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { registerIpcHandlers } from './ipc';
import { ProviderRegistry } from './providers/registry';
import { setConfiguredYtDlpPath } from './providers/ytdlpHelper';
import { MediaProxyServer } from './services/mediaProxyServer';
import { StorageService } from './services/storageService';
import { TrayManager } from './tray';

let mainWindow: BrowserWindow | null = null;
let isQuitting = false;
let proxyServer: MediaProxyServer | null = null;
let trayManager: TrayManager | null = null;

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
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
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

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized', true);
  });
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized', false);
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
      if (!mainWindow) {
        createWindow();
      } else {
        mainWindow.show();
        mainWindow.focus();
      }
    },
    () => {
      isQuitting = true;
      app.quit();
    },
    (cmd) => {
      mainWindow?.webContents.send('media:command', cmd);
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

  mainWindow?.on('close', (e) => {
    const minimizeToTray = storage.getSnapshot().settings.minimizeToTray;
    if (minimizeToTray && !isQuitting) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });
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
