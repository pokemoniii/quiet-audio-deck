import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  GripVertical,
  ListPlus,
  Loader2,
  Mic2,
  Music,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type { LyricsResult } from '../../shared/types';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useToastStore } from '../store/useToastStore';
import { getArtworkSrc } from '../utils/format';

const ArtworkThumb: React.FC<{ src?: string; className: string; iconSize?: string }> = ({
  src,
  className,
  iconSize = 'h-4 w-4',
}) => (
  <div className={`${className} shrink-0 overflow-hidden bg-[#282828] flex items-center justify-center text-[#727272]`}>
    {src ? (
      <img src={src} alt="" className="h-full w-full object-cover" />
    ) : (
      <Music className={iconSize} />
    )}
  </div>
);

export const RightPanel: React.FC = () => {
  const rightPanel = usePlayerStore((s) => s.rightPanel);
  const queue = usePlayerStore((s) => s.queue);
  const currentIndex = usePlayerStore((s) => s.currentIndex);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const setRightPanel = usePlayerStore((s) => s.setRightPanel);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playAtIndex = usePlayerStore((s) => s.playAtIndex);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const clearUpcoming = usePlayerStore((s) => s.clearUpcoming);
  const reorderQueue = usePlayerStore((s) => s.reorderQueue);
  const seek = usePlayerStore((s) => s.seek);

  const proxyPort = useLibraryStore((s) => s.proxyPort);
  const history = useLibraryStore((s) => s.history);
  const saveQueueAsPlaylist = useLibraryStore((s) => s.saveQueueAsPlaylist);
  const showToast = useToastStore((s) => s.showToast);

  const currentTrack = currentIndex >= 0 ? queue[currentIndex] ?? null : null;

  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dropIdx, setDropIdx] = useState<number | null>(null);
  const [lyrics, setLyrics] = useState<LyricsResult | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsError, setLyricsError] = useState<string | null>(null);
  const [lyricsMode, setLyricsMode] = useState<'synced' | 'plain'>('synced');
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  const fetchLyrics = useCallback(async () => {
    if (!currentTrack) return;
    setLyricsLoading(true);
    setLyricsError(null);
    try {
      const res = await window.spotApi.getLyrics(
        currentTrack.title,
        currentTrack.artist,
        currentTrack.duration,
      );
      setLyrics(res);
      if (res?.synced.length) setLyricsMode('synced');
      else if (res?.plain) setLyricsMode('plain');
    } catch {
      setLyrics(null);
      setLyricsError('Не удалось загрузить текст песни');
    } finally {
      setLyricsLoading(false);
    }
  }, [currentTrack?.id, currentTrack?.title, currentTrack?.artist, currentTrack?.duration]);

  // Load lyrics whenever current track changes and lyrics panel is open
  useEffect(() => {
    if (rightPanel !== 'lyrics' || !currentTrack) return;
    let cancelled = false;
    setLyricsLoading(true);
    setLyrics(null);
    setLyricsError(null);

    void window.spotApi
      .getLyrics(currentTrack.title, currentTrack.artist, currentTrack.duration)
      .then((res) => {
        if (cancelled) return;
        setLyrics(res);
        if (res?.synced.length) setLyricsMode('synced');
        else if (res?.plain) setLyricsMode('plain');
      })
      .catch(() => {
        if (!cancelled) {
          setLyrics(null);
          setLyricsError('Не удалось загрузить текст песни');
        }
      })
      .finally(() => {
        if (!cancelled) setLyricsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [rightPanel, currentTrack?.id]);

  // Auto-scroll active synced line
  const activeLyricIdx =
    lyrics?.synced.reduce((acc, line, idx) => (line.time <= currentTime + 0.25 ? idx : acc), -1) ?? -1;

  useEffect(() => {
    if (rightPanel === 'lyrics' && lyricsMode === 'synced' && activeLyricIdx >= 0) {
      activeLineRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricIdx, rightPanel, lyricsMode]);

  const isOpen = rightPanel !== 'none';
  const upcoming = queue.slice(currentIndex + 1);
  const hasSynced = Boolean(lyrics && lyrics.synced.length > 0);
  const hasPlain = Boolean(lyrics && lyrics.plain);

  const handleSaveQueue = async () => {
    const tracksToSave = currentTrack ? [currentTrack, ...upcoming] : upcoming;
    if (tracksToSave.length === 0) return;
    const label = currentTrack
      ? `Очередь · ${currentTrack.title}`
      : `Очередь (${tracksToSave.length})`;
    try {
      await saveQueueAsPlaylist(label, tracksToSave);
      showToast(`Сохранено в плейлист «${label}»`, 'success');
    } catch {
      showToast('Не удалось сохранить очередь', 'error');
    }
  };

  return (
    <aside
      aria-hidden={!isOpen}
      className={`flex shrink-0 flex-col rounded-lg bg-[#121212] overflow-hidden transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isOpen ? 'w-[320px] opacity-100' : 'w-0 opacity-0 pointer-events-none'
      }`}
    >
      {/* Header Tabs */}
      <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
        <div className="flex items-center gap-2" role="tablist" aria-label="Боковая панель">
          <button
            type="button"
            role="tab"
            aria-selected={rightPanel === 'queue'}
            onClick={() => setRightPanel('queue')}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
              rightPanel === 'queue'
                ? 'bg-white text-black'
                : 'bg-[#242424] text-[#b3b3b3] hover:text-white'
            }`}
          >
            Очередь
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={rightPanel === 'lyrics'}
            onClick={() => setRightPanel('lyrics')}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
              rightPanel === 'lyrics'
                ? 'bg-white text-black'
                : 'bg-[#242424] text-[#b3b3b3] hover:text-white'
            }`}
          >
            Текст песни
          </button>
        </div>

        <button
          type="button"
          onClick={() => setRightPanel('none')}
          aria-label="Закрыть панель"
          className="flex h-7 w-7 items-center justify-center rounded-full text-[#b3b3b3] hover:bg-white/10 hover:text-white"
          title="Закрыть панель"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Queue View */}
      {rightPanel === 'queue' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-4" role="tabpanel" aria-label="Очередь">
          {currentTrack && (
            <div>
              <div className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-[#b3b3b3]">
                Сейчас играет
              </div>
              <div className="flex items-center gap-3 rounded-md bg-white/8 p-2">
                <ArtworkThumb
                  src={getArtworkSrc(proxyPort, currentTrack.artworkUrl)}
                  className="h-10 w-10 rounded"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-[#1DB954]">{currentTrack.title}</div>
                  <div className="truncate text-xs text-[#b3b3b3]">{currentTrack.artist}</div>
                </div>
              </div>
            </div>
          )}

          <div>
            <div className="mb-2 flex items-center justify-between gap-2 px-1">
              <div className="text-xs font-bold uppercase tracking-wider text-[#b3b3b3]">
                Далее в очереди ({upcoming.length})
              </div>
              {upcoming.length > 0 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleSaveQueue()}
                    title="Сохранить очередь как плейлист"
                    aria-label="Сохранить очередь как плейлист"
                    className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#b3b3b3] hover:bg-white/10 hover:text-white transition-colors"
                  >
                    <ListPlus className="h-3.5 w-3.5" />
                    <span>Сохранить</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => clearUpcoming()}
                    title="Очистить очередь"
                    aria-label="Очистить очередь"
                    className="rounded px-1.5 py-0.5 text-[11px] font-medium text-[#b3b3b3] hover:bg-white/10 hover:text-red-400 transition-colors"
                  >
                    Очистить
                  </button>
                </div>
              )}
            </div>

            {upcoming.length === 0 ? (
              <div className="px-1 text-xs text-[#727272]">Очередь пуста. Добавьте треки через контекстное меню.</div>
            ) : (
              <div className="space-y-1">
                {upcoming.map((t, offset) => {
                  const realIdx = currentIndex + 1 + offset;
                  const isDropTarget = dropIdx === realIdx && dragIdx !== null && dragIdx !== realIdx;
                  const isDragging = dragIdx === realIdx;
                  return (
                    <div
                      key={`${t.id}-${realIdx}`}
                      draggable
                      onDragStart={() => {
                        setDragIdx(realIdx);
                        setDropIdx(realIdx);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dropIdx !== realIdx) setDropIdx(realIdx);
                      }}
                      onDragLeave={() => {
                        if (dropIdx === realIdx) setDropIdx(null);
                      }}
                      onDragEnd={() => {
                        setDragIdx(null);
                        setDropIdx(null);
                      }}
                      onDrop={() => {
                        if (dragIdx !== null && dragIdx !== realIdx) {
                          reorderQueue(dragIdx, realIdx);
                        }
                        setDragIdx(null);
                        setDropIdx(null);
                      }}
                      className={`group relative flex items-center gap-2 rounded-md p-1.5 hover:bg-white/8 cursor-pointer transition-opacity ${
                        isDragging ? 'opacity-50' : ''
                      } ${isDropTarget ? 'border-t-2 border-[#1DB954]' : 'border-t-2 border-transparent'}`}
                      onDoubleClick={() => playAtIndex(realIdx)}
                    >
                      <GripVertical className="h-4 w-4 shrink-0 text-[#727272] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 cursor-grab" />
                      <ArtworkThumb
                        src={getArtworkSrc(proxyPort, t.artworkUrl)}
                        className="h-9 w-9 rounded"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-medium text-white">{t.title}</div>
                        <div className="truncate text-[11px] text-[#b3b3b3]">{t.artist}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromQueue(realIdx)}
                        aria-label={`Убрать «${t.title}» из очереди`}
                        className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 flex h-6 w-6 items-center justify-center rounded text-[#b3b3b3] hover:text-red-400 transition-opacity"
                        title="Убрать из очереди"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {history.length > 0 && (
            <div>
              <div className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-[#b3b3b3]">
                Недавно прослушанные
              </div>
              <div className="space-y-1">
                {history.slice(0, 8).map((t) => (
                  <div
                    key={`hist-${t.id}`}
                    onDoubleClick={() => playTrack(t, history)}
                    className="flex items-center gap-2.5 rounded-md p-1.5 hover:bg-white/8 cursor-pointer"
                  >
                    <ArtworkThumb
                      src={getArtworkSrc(proxyPort, t.artworkUrl)}
                      className="h-8 w-8 rounded"
                      iconSize="h-3.5 w-3.5"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs text-white">{t.title}</div>
                      <div className="truncate text-[11px] text-[#727272]">{t.artist}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Lyrics View */}
      {rightPanel === 'lyrics' && (
        <div className="flex flex-1 min-h-0 flex-col" role="tabpanel" aria-label="Текст песни">
          {currentTrack && lyrics && (lyrics.source || (hasSynced && hasPlain)) && (
            <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-1">
              {lyrics.source ? (
                <span className="inline-flex items-center rounded bg-white/8 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#b3b3b3]">
                  {lyrics.source}
                </span>
              ) : (
                <span />
              )}

              {hasSynced && hasPlain && (
                <div className="flex items-center rounded-full bg-[#242424] p-0.5 text-[10px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setLyricsMode('synced')}
                    className={`rounded-full px-2 py-0.5 transition-colors ${
                      lyricsMode === 'synced' ? 'bg-white text-black' : 'text-[#b3b3b3] hover:text-white'
                    }`}
                  >
                    Синхр.
                  </button>
                  <button
                    type="button"
                    onClick={() => setLyricsMode('plain')}
                    className={`rounded-full px-2 py-0.5 transition-colors ${
                      lyricsMode === 'plain' ? 'bg-white text-black' : 'text-[#b3b3b3] hover:text-white'
                    }`}
                  >
                    Текст
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-4">
            {!currentTrack ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-sm text-[#727272]">
                <Mic2 className="mb-2 h-8 w-8 opacity-50" />
                Включите трек, чтобы увидеть текст песни
              </div>
            ) : lyricsLoading ? (
              <div className="flex h-full items-center justify-center gap-2 text-sm text-[#b3b3b3]">
                <Loader2 className="h-5 w-5 animate-spin text-[#1DB954]" />
                Ищем текст песни...
              </div>
            ) : hasSynced && lyricsMode === 'synced' ? (
              <div className="space-y-3 py-2">
                {lyrics!.synced.map((line, idx) => {
                  const isActive = idx === activeLyricIdx;
                  return (
                    <button
                      key={`${line.time}-${idx}`}
                      ref={isActive ? activeLineRef : undefined}
                      type="button"
                      onClick={() => seek(line.time)}
                      className={`block w-full text-left text-base leading-relaxed transition-all duration-150 ${
                        isActive
                          ? 'text-white font-bold scale-[1.02] origin-left'
                          : idx < activeLyricIdx
                            ? 'text-[#727272] hover:text-[#b3b3b3]'
                            : 'text-[#b3b3b3] hover:text-white'
                      }`}
                    >
                      {line.text}
                    </button>
                  );
                })}
              </div>
            ) : hasPlain ? (
              <pre className="whitespace-pre-wrap font-sans text-sm leading-7 text-[#e0e0e0]">
                {lyrics!.plain}
              </pre>
            ) : (
              <div className="flex h-full flex-col items-center justify-center text-center text-sm text-[#727272] gap-3">
                <Mic2 className="h-8 w-8 opacity-40" />
                <span>
                  {lyricsError ?? `Текст для «${currentTrack.title}» не найден`}
                </span>
                <button
                  type="button"
                  onClick={() => void fetchLyrics()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#242424] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#333333] transition-colors"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Обновить
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
