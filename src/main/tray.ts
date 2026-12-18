import { app, Menu, nativeImage, Tray, type BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { MediaCommand } from '../shared/types';

export class TrayManager {
  private tray: Tray | null = null;
  private currentInfo: { title: string; artist: string; isPlaying: boolean } | null = null;

  constructor(
    private readonly getWindow: () => BrowserWindow | null,
    private readonly onShowWindow: () => void,
    private readonly onQuit: () => void,
    private readonly sendCommand: (cmd: MediaCommand) => void,
  ) {}

  init(): void {
    const iconCandidates = [
      path.join(app.getAppPath(), 'resources', 'tray-icon.png'),
      path.join(process.cwd(), 'resources', 'tray-icon.png'),
      path.join(app.getAppPath(), 'resources', 'icon.png'),
    ];
    const iconPath = iconCandidates.find((p) => fs.existsSync(p));
    const image = iconPath
      ? nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 })
      : nativeImage.createEmpty();

    this.tray = new Tray(image);
    this.tray.setToolTip('SpotNew — Личный музыкальный плеер');
    this.tray.on('click', () => {
      const win = this.getWindow();
      if (win?.isVisible()) {
        win.focus();
      } else {
        this.onShowWindow();
      }
    });
    this.rebuildMenu();
  }

  updateTrack(info: { title: string; artist: string; isPlaying: boolean } | null): void {
    this.currentInfo = info;
    if (!this.tray) return;

    if (info) {
      this.tray.setToolTip(`SpotNew — ${info.artist} — ${info.title}`);
    } else {
      this.tray.setToolTip('SpotNew — Личный музыкальный плеер');
    }
    this.rebuildMenu();
  }

  private rebuildMenu(): void {
    if (!this.tray) return;
    const playLabel = this.currentInfo?.isPlaying ? 'Пауза' : 'Воспроизвести';
    const trackLabel = this.currentInfo
      ? `${this.currentInfo.artist} — ${this.currentInfo.title}`
      : 'Ничего не играет';

    const menu = Menu.buildFromTemplate([
      { label: trackLabel.slice(0, 48), enabled: false },
      { type: 'separator' },
      { label: playLabel, click: () => this.sendCommand('toggle') },
      { label: 'Следующий трек', click: () => this.sendCommand('next') },
      { label: 'Предыдущий трек', click: () => this.sendCommand('prev') },
      { type: 'separator' },
      { label: 'Открыть SpotNew', click: () => this.onShowWindow() },
      { label: 'Выход', click: () => this.onQuit() },
    ]);

    this.tray.setContextMenu(menu);
  }

  destroy(): void {
    this.tray?.destroy();
    this.tray = null;
  }
}
