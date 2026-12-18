import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FolderOpen,
  HardDrive,
  Keyboard,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AppSettings, CacheStats, ProviderId } from '../../shared/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useLibraryStore } from '../store/useLibraryStore';
import { useToastStore } from '../store/useToastStore';
import { formatBytes, pluralizeRu } from '../utils/format';

export const SettingsView: React.FC = () => {
  const settings = useLibraryStore((s) => s.settings);
  const providers = useLibraryStore((s) => s.providers);
  const updateSettings = useLibraryStore((s) => s.updateSettings);
  const refreshProviders = useLibraryStore((s) => s.refreshProviders);
  const setOfflineTracks = useLibraryStore((s) => s.setOfflineTracks);
  const exportLibrary = useLibraryStore((s) => s.exportLibrary);
  const importLibrary = useLibraryStore((s) => s.importLibrary);
  const setShowShortcutsModal = useLibraryStore((s) => s.setShowShortcutsModal);

  const [ytPath, setYtPath] = useState(settings.ytDlpPath);
  const [ytStatus, setYtStatus] = useState<{ found: boolean; path: string | null; version: string | null } | null>(null);
  const [cacheStats, setCacheStats] = useState<CacheStats | null>(null);
  const [clearingArtwork, setClearingArtwork] = useState(false);
  const [clearingOffline, setClearingOffline] = useState(false);
  const [confirmClearArtwork, setConfirmClearArtwork] = useState(false);
  const [confirmClearOffline, setConfirmClearOffline] = useState(false);
  const [backupBusy, setBackupBusy] = useState<'export' | 'import' | null>(null);

  useEffect(() => {
    setYtPath(settings.ytDlpPath);
  }, [settings.ytDlpPath]);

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

        {/* Audio Quality */}
        <section className="rounded-lg bg-[#181818] p-5 space-y-3">
          <div>
            <h2 className="text-base font-bold text-white">Качество аудио</h2>
            <p className="text-xs text-[#b3b3b3]">
              Влияет на битрейт потокового воспроизведения и оффлайн-загрузки.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(
              [
                { id: 'high', title: 'Высокое', desc: 'Максимально доступный битрейт' },
                { id: 'medium', title: 'Среднее', desc: 'Экономия трафика и места на диске' },
              ] as { id: AppSettings['audioQuality']; title: string; desc: string }[]
            ).map((opt) => (
              <label
                key={opt.id}
                className={`flex items-center gap-3 rounded-md p-3 border cursor-pointer transition-colors ${
                  settings.audioQuality === opt.id
                    ? 'border-[#1DB954] bg-[#1DB954]/10'
                    : 'border-white/10 bg-[#202020] hover:bg-[#262626]'
                }`}
              >
                <input
                  type="radio"
                  name="audioQuality"
                  checked={settings.audioQuality === opt.id}
                  onChange={() => void updateSettings({ audioQuality: opt.id })}
                  className="accent-[#1DB954]"
                />
                <div>
                  <div className="text-sm font-semibold text-white">{opt.title}</div>
                  <div className="text-xs text-[#b3b3b3]">{opt.desc}</div>
                </div>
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
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={ytPath}
              onChange={(e) => setYtPath(e.target.value)}
              placeholder="Автопоиск (или путь к yt-dlp.exe)"
              className="flex-1 min-w-[200px] rounded bg-[#242424] px-3 py-2 text-sm text-white placeholder-[#727272] border border-white/10 focus:border-[#1DB954] focus:outline-none"
            />
            <button
              type="button"
              onClick={async () => {
                const picked = await window.spotApi.pickYtDlpPath();
                if (!picked) return;
                setYtPath(picked);
                await updateSettings({ ytDlpPath: picked });
                await refreshProviders();
                await loadDiagnostics();
              }}
              className="flex items-center gap-1.5 rounded-full bg-[#282828] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#333]"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              Выбрать…
            </button>
            <button
              type="button"
              onClick={async () => {
                setYtPath('');
                await updateSettings({ ytDlpPath: '' });
                await refreshProviders();
                await loadDiagnostics();
              }}
              className="rounded-full bg-[#282828] px-3.5 py-2 text-xs font-semibold text-[#b3b3b3] hover:text-white hover:bg-[#333]"
            >
              Сбросить
            </button>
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

        {/* Backup / Restore */}
        <section className="rounded-lg bg-[#181818] p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-white">Резервное копирование</h2>
            <p className="text-xs text-[#b3b3b3]">
              Сохраните плейлисты, любимые треки, историю и настройки в JSON-файл или восстановите их.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={backupBusy !== null}
              onClick={async () => {
                setBackupBusy('export');
                try {
                  await exportLibrary();
                } finally {
                  setBackupBusy(null);
                }
              }}
              className="flex items-center gap-2 rounded-full bg-[#282828] px-4 py-2 text-xs font-semibold text-white hover:bg-[#333] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {backupBusy === 'export' ? 'Экспорт…' : 'Экспорт библиотеки'}
            </button>
            <button
              type="button"
              disabled={backupBusy !== null}
              onClick={async () => {
                setBackupBusy('import');
                try {
                  await importLibrary();
                } finally {
                  setBackupBusy(null);
                }
              }}
              className="flex items-center gap-2 rounded-full bg-[#282828] px-4 py-2 text-xs font-semibold text-white hover:bg-[#333] disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {backupBusy === 'import' ? 'Импорт…' : 'Импорт библиотеки'}
            </button>
          </div>
        </section>

        {/* Keyboard Shortcuts */}
        <section className="flex items-center justify-between rounded-lg bg-[#181818] p-5">
          <div className="flex items-center gap-3">
            <Keyboard className="h-5 w-5 text-[#1DB954]" />
            <div>
              <h2 className="text-base font-bold text-white">Горячие клавиши</h2>
              <p className="text-xs text-[#b3b3b3]">Управление воспроизведением и навигацией с клавиатуры.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowShortcutsModal(true)}
            className="rounded-full bg-[#282828] px-4 py-2 text-xs font-semibold text-white hover:bg-[#333]"
          >
            Показать список
          </button>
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
                  {cacheStats
                    ? `${formatBytes(cacheStats.artworkBytes)} · ${cacheStats.artworkFiles} ${pluralizeRu(cacheStats.artworkFiles, 'файл', 'файла', 'файлов')}`
                    : '...'}
                </div>
              </div>
              <button
                type="button"
                disabled={clearingArtwork || (cacheStats?.artworkFiles ?? 0) === 0}
                onClick={() => setConfirmClearArtwork(true)}
                className="flex items-center gap-1 rounded bg-white/10 px-2.5 py-1.5 text-xs text-white hover:bg-white/20 disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {clearingArtwork ? 'Очистка…' : 'Очистить'}
              </button>
            </div>

            <div className="flex items-center justify-between rounded-md bg-[#202020] p-3">
              <div>
                <div className="text-sm font-medium text-white">Оффлайн-треки</div>
                <div className="text-xs text-[#b3b3b3] tabular-nums">
                  {cacheStats
                    ? `${formatBytes(cacheStats.offlineBytes)} · ${cacheStats.offlineFiles} ${pluralizeRu(cacheStats.offlineFiles, 'файл', 'файла', 'файлов')}`
                    : '...'}
                </div>
              </div>
              <button
                type="button"
                disabled={clearingOffline || (cacheStats?.offlineFiles ?? 0) === 0}
                onClick={() => setConfirmClearOffline(true)}
                className="flex items-center gap-1 rounded bg-white/10 px-2.5 py-1.5 text-xs text-white hover:bg-white/20 disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {clearingOffline ? 'Очистка…' : 'Очистить'}
              </button>
            </div>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={confirmClearArtwork}
        title="Очистить кэш обложек?"
        description="Все сохранённые обложки будут удалены и загружены заново при просмотре."
        confirmLabel="Очистить"
        danger
        onConfirm={async () => {
          setConfirmClearArtwork(false);
          setClearingArtwork(true);
          try {
            setCacheStats(await window.spotApi.clearArtworkCache());
            useToastStore.getState().showToast('Кэш обложек очищен', 'success');
          } catch (err) {
            useToastStore
              .getState()
              .showToast(
                err instanceof Error ? `Ошибка очистки кэша: ${err.message}` : 'Не удалось очистить кэш обложек',
                'error',
              );
          } finally {
            setClearingArtwork(false);
          }
        }}
        onCancel={() => setConfirmClearArtwork(false)}
      />

      <ConfirmDialog
        open={confirmClearOffline}
        title="Очистить оффлайн-треки?"
        description="Все загруженные для прослушивания без интернета треки будут удалены с диска."
        confirmLabel="Очистить"
        danger
        onConfirm={async () => {
          setConfirmClearOffline(false);
          setClearingOffline(true);
          try {
            const res = await window.spotApi.clearOfflineCache();
            setCacheStats(res.stats);
            setOfflineTracks(res.offlineTracks);
            useToastStore.getState().showToast('Оффлайн-кэш очищен', 'success');
          } catch (err) {
            useToastStore
              .getState()
              .showToast(
                err instanceof Error ? `Ошибка очистки кэша: ${err.message}` : 'Не удалось очистить оффлайн-кэш',
                'error',
              );
          } finally {
            setClearingOffline(false);
          }
        }}
        onCancel={() => setConfirmClearOffline(false)}
      />
    </div>
  );
};
