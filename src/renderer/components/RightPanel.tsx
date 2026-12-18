import React, { useEffect, useRef, useState } from 'react';
import { GripVertical, Loader2, Mic2, Trash2, X } from 'lucide-react';
import type { LyricsResult } from '../../shared/types';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { getArtworkSrc } from '../utils/format';

export const RightPanel: React.FC = () => {
  const rightPanel = usePlayerStore((s) => s.rightPanel);
  const queue = usePlayerStore((s) => s.queue);
  const currentIndex = usePlayerStore((s) => s.currentIndex);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const setRightPanel = usePlayerStore((s) => s.setRightPanel);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const reorderQueue = usePlayerStore((s) => s.reorderQueue);
  const seek = usePlayerStore((s) => s.seek);

  const proxyPort = useLibraryStore((s) => s.proxyPort);
  const history = useLibraryStore((s) => s.history);

  const currentTrack = currentIndex >= 0 ? queue[currentIndex] ?? null : null;

  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [lyrics, setLyrics] = useState<LyricsResult | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  // Load lyrics whenever current track changes and lyrics panel is open
  useEffect(() => {
    if (rightPanel !== 'lyrics' || !currentTrack) return;
    let cancelled = false;
    setLyricsLoading(true);
    setLyrics(null);

    void window.spotApi
      .getLyrics(currentTrack.title, currentTrack.artist, currentTrack.duration)
      .then((res) => {
        if (!cancelled) setLyrics(res);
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
    if (rightPanel === 'lyrics' && activeLyricIdx >= 0) {
      activeLineRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricIdx, rightPanel]);

  const isOpen = rightPanel !== 'none';
  const upcoming = queue.slice(currentIndex + 1);

  return (
    <aside
      className={`flex shrink-0 flex-col rounded-lg bg-[#121212] overflow-hidden transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isOpen ? 'w-[320px] opacity-100' : 'w-0 opacity-0 pointer-events-none'
      }`}
    >
      {/* Header Tabs */}
      <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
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
          className="flex h-7 w-7 items-center justify-center rounded-full text-[#b3b3b3] hover:bg-white/10 hover:text-white"
          title="Закрыть панель"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Queue View */}
      {rightPanel === 'queue' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {currentTrack && (
            <div>
              <div className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-[#b3b3b3]">
                Сейчас играет
              </div>
              <div className="flex items-center gap-3 rounded-md bg-white/8 p-2">
                <img
                  src={getArtworkSrc(proxyPort, currentTrack.artworkUrl)}
                  alt=""
                  className="h-10 w-10 rounded object-cover bg-[#282828]"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-[#1DB954]">{currentTrack.title}</div>
                  <div className="truncate text-xs text-[#b3b3b3]">{currentTrack.artist}</div>
                </div>
              </div>
            </div>
          )}

          <div>
            <div className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-[#b3b3b3]">
              Далее в очереди ({upcoming.length})
            </div>
            {upcoming.length === 0 ? (
              <div className="px-1 text-xs text-[#727272]">Очередь пуста. Добавьте треки через контекстное меню.</div>
            ) : (
              <div className="space-y-1">
                {upcoming.map((t, offset) => {
                  const realIdx = currentIndex + 1 + offset;
                  return (
                    <div
                      key={`${t.id}-${realIdx}`}
                      draggable
                      onDragStart={() => setDragIdx(realIdx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIdx !== null && dragIdx !== realIdx) {
                          reorderQueue(dragIdx, realIdx);
                        }
                        setDragIdx(null);
                      }}
                      className="group flex items-center gap-2 rounded-md p-1.5 hover:bg-white/8 cursor-pointer"
                      onDoubleClick={() => playTrack(t)}
                    >
                      <GripVertical className="h-4 w-4 shrink-0 text-[#727272] opacity-0 group-hover:opacity-100 cursor-grab" />
                      <img
                        src={getArtworkSrc(proxyPort, t.artworkUrl)}
                        alt=""
                        className="h-9 w-9 shrink-0 rounded object-cover bg-[#282828]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-medium text-white">{t.title}</div>
                        <div className="truncate text-[11px] text-[#b3b3b3]">{t.artist}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromQueue(realIdx)}
                        className="opacity-0 group-hover:opacity-100 flex h-6 w-6 items-center justify-center rounded text-[#b3b3b3] hover:text-red-400"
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
                    <img
                      src={getArtworkSrc(proxyPort, t.artworkUrl)}
                      alt=""
                      className="h-8 w-8 shrink-0 rounded object-cover bg-[#282828]"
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
          ) : lyrics && lyrics.synced.length > 0 ? (
            <div className="space-y-3 py-4">
              {lyrics.synced.map((line, idx) => {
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
          ) : lyrics?.plain ? (
            <pre className="whitespace-pre-wrap font-sans text-sm leading-7 text-[#e0e0e0]">
              {lyrics.plain}
            </pre>
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-center text-sm text-[#727272]">
              <Mic2 className="mb-2 h-8 w-8 opacity-40" />
              Текст для «{currentTrack.title}» не найден
            </div>
          )}
        </div>
      )}
    </aside>
  );
};
