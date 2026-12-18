import React, { useEffect, useState } from 'react';
import { CheckCircle2, HardDrive, RefreshCw, Trash2, AlertTriangle } from 'lucide-react';
import type { CacheStats, ProviderId } from '../../shared/types';
import { useLibraryStore } from '../store/useLibraryStore';
import { formatBytes } from '../utils/format';

export const SettingsView: React.FC = () => {
  const settings = useLibraryStore((s) => s.settings);
  const providers = useLibraryStore((s) => s.providers);
  const updateSettings = useLibraryStore((s) => s.updateSettings);
  const refreshProviders = useLibraryStore((s) => s.refreshProviders);
  const setOfflineTracks = useLibraryStore((s) => s.setOfflineTracks);

  const [ytPath, setYtPath] = useState(settings.ytDlpPath);
  const [ytStatus, setYtStatus] = useState<{ found: boolean; path: string | null; version: string | null } | null>(null);
  const [cacheStats, setCacheStats] = useState<CacheStats | null>(null);

  const loadDiagnostics = async () => {
    const [yt, stats] = await Promise.all([
      window.spotApi.getYtDlpStatus(),
      window.spotApi.getCacheStats(),
    ]);
    setYtStatus(yt);
    setCacheStats(stats);
  };

  useEffect(() => {
    void loadDiagnostics();
  }, []);

  return (
    <div className="min-h-full bg-[#121212] p-6">
      <div className="mx-auto max-w-2xl space-y-8">
        <h1 className="text-3xl font-bold text-white">Настройки</h1>

        {/* Music Provider */}
        <section className="rounded-lg bg-[#181818] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-white">Источник музыки по умолчанию</h2>
              <p className="text-xs text-[#b3b3b3]">При сбое основного источника приложение автоматически переключится на резервный.</p>
            </div>
            <button
              type="button"
              onClick={() => {
                void refreshProviders();
                void loadDiagnostics();
              }}
              className="flex items-center gap-1.5 rounded-full bg-[#282828] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#333]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Проверить
            </button>
          </div>

          <div className="space-y-2">
            {providers.map((p) => (
              <label
                key={p.id}
                className={`flex items-center justify-between rounded-md p-3 border cursor-pointer transition-colors ${
                  settings.defaultProvider === p.id
                    ? 'border-[#1DB954] bg-[#1DB954]/10'
                    : 'border-white/10 bg-[#202020] hover:bg-[#262626]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="defaultProvider"
                    checked={settings.defaultProvider === p.id}
                    onChange={() => void updateSettings({ defaultProvider: p.id as ProviderId })}
                    className="accent-[#1DB954]"
                  />
                  <div>
                    <div className="text-sm font-semibold text-white">{p.name}</div>
                    <div className="text-xs text-[#b3b3b3]">{p.description}</div>
                  </div>
                </div>
                <span
                  className={`flex items-center gap-1 text-xs font-medium ${
                    p.available ? 'text-[#1DB954]' : 'text-amber-400'
                  }`}
                >
                  {p.available ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                  {p.available ? 'Доступен' : 'Недоступен'}
                </span>
              </label>
            ))}
          </div>
        </section>

        {/* yt-dlp Diagnostics */}
        <section className="rounded-lg bg-[#181818] p-5 space-y-3">
          <h2 className="text-base font-bold text-white">Движок потокового аудио (yt-dlp)</h2>
          <div className="text-xs text-[#b3b3b3]">
            {ytStatus?.found ? (
              <span className="text-[#1DB954]">
                Обнаружен: {ytStatus.path} (версия {ytStatus.version})
              </span>
            ) : (
              <span className="text-amber-400">
                yt-dlp не найден в PATH. Укажите полный путь к yt-dlp.exe ниже или установите через winget install yt-dlp.
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={ytPath}
              onChange={(e) => setYtPath(e.target.value)}
              placeholder="Автопоиск (или путь к yt-dlp.exe)"
              className="flex-1 rounded bg-[#242424] px-3 py-2 text-sm text-white placeholder-[#727272] border border-white/10 focus:border-[#1DB954] focus:outline-none"
            />
            <button
              type="button"
              onClick={async () => {
                await updateSettings({ ytDlpPath: ytPath });
                await refreshProviders();
                await loadDiagnostics();
              }}
              className="rounded-full bg-[#1DB954] px-4 py-2 text-xs font-bold text-black hover:bg-[#1ed760]"
            >
              Применить
            </button>
          </div>
        </section>

        {/* Windows 11 Behavior */}
        <section className="rounded-lg bg-[#181818] p-5 space-y-4">
          <h2 className="text-base font-bold text-white">Поведение в Windows 11</h2>
          <label className="flex items-center justify-between cursor-pointer">
            <div>
              <div className="text-sm font-medium text-white">Сворачивать в системный трей при закрытии окна</div>
              <div className="text-xs text-[#b3b3b3]">Музыка продолжит играть в фоне, управление доступно из трея и медиа-клавиш.</div>
            </div>
            <input
              type="checkbox"
              checked={settings.minimizeToTray}
              onChange={(e) => void updateSettings({ minimizeToTray: e.target.checked })}
              className="h-4 w-4 accent-[#1DB954]"
            />
          </label>
        </section>

        {/* Cache & Offline Storage */}
        <section className="rounded-lg bg-[#181818] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <HardDrive className="h-5 w-5 text-[#1DB954]" />
            <h2 className="text-base font-bold text-white">Локальный кэш</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex items-center justify-between rounded-md bg-[#202020] p-3">
              <div>
                <div className="text-sm font-medium text-white">Кэш обложек</div>
                <div className="text-xs text-[#b3b3b3] tabular-nums">
                  {cacheStats ? `${formatBytes(cacheStats.artworkBytes)} · ${cacheStats.artworkFiles} файл.` : '...'}
                </div>
              </div>
              <button
                type="button"
                onClick={async () => setCacheStats(await window.spotApi.clearArtworkCache())}
                className="flex items-center gap-1 rounded bg-white/10 px-2.5 py-1.5 text-xs text-white hover:bg-white/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Очистить
              </button>
            </div>

            <div className="flex items-center justify-between rounded-md bg-[#202020] p-3">
              <div>
                <div className="text-sm font-medium text-white">Оффлайн-треки</div>
                <div className="text-xs text-[#b3b3b3] tabular-nums">
                  {cacheStats ? `${formatBytes(cacheStats.offlineBytes)} · ${cacheStats.offlineFiles} файл.` : '...'}
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await window.spotApi.clearOfflineCache();
                  setCacheStats(res.stats);
                  setOfflineTracks(res.offlineTracks);
                }}
                className="flex items-center gap-1 rounded bg-white/10 px-2.5 py-1.5 text-xs text-white hover:bg-white/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Очистить
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
