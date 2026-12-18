import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileSpreadsheet, Link2, Loader2, X, AlertCircle } from 'lucide-react';
import type { SpotifyImportProgress, SpotifyImportResult } from '../../shared/types';
import { useLibraryStore } from '../store/useLibraryStore';
import { getProviderLabel } from '../utils/format';

interface SpotifyImportModalProps {
  open: boolean;
  onClose: () => void;
}

export const SpotifyImportModal: React.FC<SpotifyImportModalProps> = ({ open, onClose }) => {
  const activeProvider = useLibraryStore((s) => s.activeProvider);
  const refreshLibrary = useLibraryStore((s) => s.refreshLibrary);
  const navigate = useLibraryStore((s) => s.navigate);

  const [tab, setTab] = useState<'url' | 'text'>('url');
  const [url, setUrl] = useState('');
  const [listName, setListName] = useState('Мой плейлист из Spotify');
  const [listText, setListText] = useState('');
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<SpotifyImportProgress | null>(null);
  const [result, setResult] = useState<SpotifyImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    return window.spotApi.onSpotifyImportProgress((p) => {
      setProgress(p);
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !importing) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, importing, onClose]);

  if (!open) return null;

  const resetAndClose = () => {
    if (importing) return;
    setError(null);
    setResult(null);
    setProgress(null);
    onClose();
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    setImporting(true);

    try {
      const res =
        tab === 'url'
          ? await window.spotApi.importSpotifyUrl(url, activeProvider)
          : await window.spotApi.importTrackList(listName, listText, activeProvider);
      await refreshLibrary();
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка импорта');
    } finally {
      setImporting(false);
    }
  };

  const pct =
    progress && progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) resetAndClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="spotify-import-title"
        className="animate-menu-pop w-full max-w-lg rounded-xl bg-[#181818] border border-white/10 shadow-[0_24px_48px_rgba(0,0,0,0.75)] overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/8 px-5 py-4">
          <div>
            <h2 id="spotify-import-title" className="text-lg font-bold text-white">Авто-перенос из Spotify</h2>
            <p className="text-xs text-[#b3b3b3]">
              Без логина и API-ключей · треки автоматически найдутся в {getProviderLabel(activeProvider)}
            </p>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={resetAndClose}
            aria-label="Закрыть"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#b3b3b3] hover:bg-white/10 hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {!result && (
            <div role="tablist" aria-label="Способ импорта" className="flex gap-2">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'url'}
                disabled={importing}
                onClick={() => setTab('url')}
                className={`flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  tab === 'url'
                    ? 'bg-[#1DB954] text-black'
                    : 'bg-[#242424] text-[#b3b3b3] hover:text-white'
                }`}
              >
                <Link2 className="h-3.5 w-3.5" />
                Ссылка Spotify
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'text'}
                disabled={importing}
                onClick={() => setTab('text')}
                className={`flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  tab === 'text'
                    ? 'bg-[#1DB954] text-black'
                    : 'bg-[#242424] text-[#b3b3b3] hover:text-white'
                }`}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Список / CSV (Exportify)
              </button>
            </div>
          )}

          {result ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-lg bg-[#1DB954]/10 border border-[#1DB954]/30 p-4">
                <CheckCircle2 className="h-5 w-5 text-[#1DB954] shrink-0 mt-0.5" />
                <div className="space-y-1 text-sm">
                  <div className="font-bold text-white">
                    Плейлист «{result.playlist.name}» перенесён!
                  </div>
                  <div className="text-xs text-[#b3b3b3] tabular-nums">
                    Найдено и добавлено: <strong className="text-white">{result.matched}</strong> из{' '}
                    <strong className="text-white">{result.total}</strong> треков.
                  </div>
                </div>
              </div>

              {result.unmatched.length > 0 && (
                <div className="rounded-lg bg-[#202020] p-3 space-y-1.5">
                  <div className="text-xs font-semibold text-[#b3b3b3]">
                    Не удалось автоматически найти ({result.unmatched.length}):
                  </div>
                  <div className="max-h-28 overflow-y-auto text-xs text-[#727272] space-y-0.5">
                    {result.unmatched.map((item, idx) => (
                      <div key={idx} className="truncate">
                        • {item}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="rounded-full bg-[#282828] px-4 py-2 text-xs font-semibold text-white hover:bg-[#333]"
                >
                  Закрыть
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigate({ view: 'playlist', playlistId: result.playlist.id });
                    resetAndClose();
                  }}
                  className="rounded-full bg-[#1DB954] px-5 py-2 text-xs font-bold text-black hover:bg-[#1ed760]"
                >
                  Открыть плейлист
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleImport} className="space-y-4">
              {tab === 'url' ? (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[#b3b3b3]">
                    Ссылка на плейлист или альбом Spotify
                  </label>
                  <input
                    type="text"
                    required
                    disabled={importing}
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://open.spotify.com/playlist/..."
                    className="w-full rounded-md bg-[#242424] px-3 py-2.5 text-sm text-white placeholder-[#727272] border border-white/10 focus:border-[#1DB954] focus:outline-none"
                  />
                  <p className="text-[11px] text-[#727272]">
                    Поддерживаются открытые плейлисты и альбомы (до 100 треков за раз). Для приватных плейлистов или больших списков используйте вкладку «Список / CSV».
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#b3b3b3] mb-1">
                      Название плейлиста
                    </label>
                    <input
                      type="text"
                      required
                      disabled={importing}
                      value={listName}
                      onChange={(e) => setListName(e.target.value)}
                      className="w-full rounded-md bg-[#242424] px-3 py-2 text-sm text-white border border-white/10 focus:border-[#1DB954] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#b3b3b3] mb-1">
                      Треки («Исполнитель - Название» по строкам или CSV из Exportify)
                    </label>
                    <textarea
                      rows={5}
                      required
                      disabled={importing}
                      value={listText}
                      onChange={(e) => setListText(e.target.value)}
                      placeholder={'The Weeknd - Blinding Lights\nDaft Punk - Get Lucky\n...'}
                      className="w-full rounded-md bg-[#242424] px-3 py-2 text-xs text-white placeholder-[#727272] border border-white/10 focus:border-[#1DB954] focus:outline-none resize-none"
                    />
                  </div>
                </div>
              )}

              {importing && progress && (
                <div className="rounded-lg bg-[#202020] p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-white font-medium">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1DB954]" />
                      {progress.status === 'fetching'
                        ? 'Читаем плейлист Spotify...'
                        : `Подбираем треки (${progress.current}/${progress.total})`}
                    </span>
                    <span className="text-[#1DB954] font-semibold tabular-nums">{pct}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#333] overflow-hidden">
                    <div
                      className="h-full bg-[#1DB954] transition-all duration-200"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {progress.currentTrack && (
                    <div className="truncate text-[11px] text-[#b3b3b3]">{progress.currentTrack}</div>
                  )}
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-lg bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-300">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={importing}
                  onClick={resetAndClose}
                  className="rounded-full bg-[#282828] px-4 py-2 text-xs font-semibold text-white hover:bg-[#333] disabled:opacity-40"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={importing}
                  className="rounded-full bg-[#1DB954] px-5 py-2 text-xs font-bold text-black hover:bg-[#1ed760] disabled:opacity-50"
                >
                  {importing ? 'Переносим...' : 'Перенести плейлист'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
