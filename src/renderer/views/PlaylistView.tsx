import React, { useMemo, useState } from 'react';
import { Clock, Download, Heart, ImagePlus, ListMusic, Pencil, Play, Search, Shuffle, Trash2, X } from 'lucide-react';
import type { Track } from '../../shared/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { TrackRow } from '../components/TrackRow';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { formatDuration, getArtworkSrc, pluralizeRu } from '../utils/format';

interface PlaylistViewProps {
  mode: 'liked' | 'offline' | 'history' | 'playlist';
  playlistId?: string;
}

export const PlaylistView: React.FC<PlaylistViewProps> = ({ mode, playlistId }) => {
  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const playlists = useLibraryStore((s) => s.playlists);
  const history = useLibraryStore((s) => s.history);
  const offlineTracks = useLibraryStore((s) => s.offlineTracks);
  const proxyPort = useLibraryStore((s) => s.proxyPort);

  const renamePlaylist = useLibraryStore((s) => s.renamePlaylist);
  const updatePlaylistCover = useLibraryStore((s) => s.updatePlaylistCover);
  const deletePlaylist = useLibraryStore((s) => s.deletePlaylist);
  const clearHistory = useLibraryStore((s) => s.clearHistory);
  const reorderPlaylistTracks = useLibraryStore((s) => s.reorderPlaylistTracks);

  const playTrack = usePlayerStore((s) => s.playTrack);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const shuffle = usePlayerStore((s) => s.shuffle);

  const [filter, setFilter] = useState('');
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');
  const [editingCover, setEditingCover] = useState(false);
  const [coverDraft, setCoverDraft] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmClearHistoryOpen, setConfirmClearHistoryOpen] = useState(false);

  const playlist = mode === 'playlist' ? playlists.find((p) => p.id === playlistId) : undefined;

  const allTracks: Track[] = useMemo(() => {
    if (mode === 'liked') return likedTracks;
    if (mode === 'history') return history;
    if (mode === 'offline') {
      const ids = new Set(Object.keys(offlineTracks));
      const pool = new Map<string, Track>();
      for (const meta of Object.values(offlineTracks)) {
        if (meta.track) {
          pool.set(meta.trackId, meta.track);
        }
      }
      for (const t of [...likedTracks, ...history, ...playlists.flatMap((p) => p.tracks)]) {
        if (ids.has(t.id) && !pool.has(t.id)) pool.set(t.id, t);
      }
      for (const meta of Object.values(offlineTracks)) {
        if (!pool.has(meta.trackId)) {
          const [, rawId = meta.trackId] = meta.trackId.split(':');
          pool.set(meta.trackId, {
            id: meta.trackId,
            provider: meta.provider,
            providerTrackId: rawId,
            title: rawId,
            artist: 'Локальный кэш',
            duration: 0,
          });
        }
      }
      return [...pool.values()];
    }
    return playlist?.tracks ?? [];
  }, [mode, likedTracks, history, offlineTracks, playlists, playlist]);

  const filteredTracks = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return allTracks;
    return allTracks.filter(
      (t) => t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q),
    );
  }, [allTracks, filter]);

  const totalDuration = useMemo(
    () => allTracks.reduce((acc, t) => acc + (t.duration || 0), 0),
    [allTracks],
  );

  if (mode === 'playlist' && !playlist) {
    return (
      <div className="p-8 text-sm text-[#b3b3b3]">
        Плейлист не найден.
      </div>
    );
  }

  const title =
    mode === 'liked'
      ? 'Любимые треки'
      : mode === 'offline'
        ? 'Оффлайн-кэш'
        : mode === 'history'
          ? 'История прослушиваний'
          : playlist!.name;

  const headerGradient =
    mode === 'liked'
      ? 'from-[#5038a0]/80'
      : mode === 'offline'
        ? 'from-[#006450]/80'
        : mode === 'history'
          ? 'from-[#334155]/80'
          : 'from-[#282828]';

  const customCover = playlist?.coverUrl ? getArtworkSrc(proxyPort, playlist.coverUrl) : undefined;
  const mosaicArts = allTracks.slice(0, 4).map((t) => getArtworkSrc(proxyPort, t.artworkUrl)).filter(Boolean);

  return (
    <div className="min-h-full bg-[#121212]">
      {/* Header Banner */}
      <div className={`bg-gradient-to-b ${headerGradient} to-[#121212] p-6 pb-8`}>
        <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6">
          {/* Cover */}
          <div className="relative group h-44 w-44 shrink-0 overflow-hidden rounded-lg bg-[#282828] shadow-[0_12px_32px_rgba(0,0,0,0.55)]">
            {mode === 'liked' ? (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#450af5] to-[#c4efd9]">
                <Heart className="h-16 w-16 fill-white text-white" />
              </div>
            ) : mode === 'offline' ? (
              <div className="flex h-full w-full items-center justify-center bg-[#006450] text-[#1DB954]">
                <Download className="h-16 w-16" />
              </div>
            ) : mode === 'history' ? (
              <div className="flex h-full w-full items-center justify-center bg-[#282828] text-white">
                <Clock className="h-16 w-16" />
              </div>
            ) : customCover ? (
              <img src={customCover} alt="" className="h-full w-full object-cover" />
            ) : mosaicArts.length >= 4 ? (
              <div className="grid h-full w-full grid-cols-2 grid-rows-2">
                {mosaicArts.slice(0, 4).map((src, i) => (
                  <img key={i} src={src} alt="" className="h-full w-full object-cover" />
                ))}
              </div>
            ) : mosaicArts[0] ? (
              <img src={mosaicArts[0]} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[#727272]">
                <ListMusic className="h-16 w-16" />
              </div>
            )}

            {mode === 'playlist' && playlist && (
              <button
                type="button"
                onClick={() => {
                  setCoverDraft(playlist.coverUrl || '');
                  setEditingCover((v) => !v);
                }}
                className="absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity text-xs font-semibold text-white gap-1.5"
              >
                <ImagePlus className="h-4 w-4" />
                Обложка
              </button>
            )}
          </div>

          {/* Info */}
          <div className="min-w-0 flex-1 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-white/80">
              {mode === 'playlist' ? 'Плейлист' : 'Коллекция'}
            </div>

            {editingTitle && playlist ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const nextName = titleDraft.trim();
                  if (nextName) void renamePlaylist(playlist.id, nextName, descDraft.trim());
                  setEditingTitle(false);
                }}
                className="space-y-2 max-w-lg"
              >
                <input
                  autoFocus
                  type="text"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  placeholder="Название плейлиста"
                  className="w-full rounded bg-[#242424] px-3 py-1 text-2xl sm:text-3xl font-extrabold text-white border border-[#1DB954] focus:outline-none"
                />
                <input
                  type="text"
                  value={descDraft}
                  onChange={(e) => setDescDraft(e.target.value)}
                  placeholder="Описание (необязательно)"
                  className="w-full rounded bg-[#242424] px-3 py-1.5 text-sm text-white placeholder-[#727272] border border-white/15 focus:border-[#1DB954] focus:outline-none"
                />
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    className="rounded-full bg-[#1DB954] px-4 py-1.5 text-xs font-bold text-black hover:bg-[#1ed760]"
                  >
                    Сохранить
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingTitle(false)}
                    className="rounded-full bg-[#282828] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#333]"
                  >
                    Отмена
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-1">
                <div className="flex items-center gap-3">
                  <h1 className="truncate text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
                    {title}
                  </h1>
                  {mode === 'playlist' && playlist && (
                    <button
                      type="button"
                      onClick={() => {
                        setTitleDraft(playlist.name);
                        setDescDraft(playlist.description || '');
                        setEditingTitle(true);
                      }}
                      className="text-[#b3b3b3] hover:text-white"
                      title="Редактировать плейлист"
                      aria-label="Редактировать плейлист"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  )}
                </div>
                {mode === 'playlist' && playlist?.description && (
                  <p className="text-sm text-[#b3b3b3] max-w-2xl line-clamp-2">{playlist.description}</p>
                )}
              </div>
            )}

            <div className="text-sm text-[#b3b3b3] tabular-nums">
              {allTracks.length} {pluralizeRu(allTracks.length, 'трек', 'трека', 'треков')}{' '}
              {totalDuration > 0 ? `· ${formatDuration(totalDuration)}` : ''}
            </div>

            {editingCover && playlist && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void updatePlaylistCover(playlist.id, coverDraft);
                  setEditingCover(false);
                }}
                className="flex items-center gap-2 pt-2 max-w-md"
              >
                <input
                  type="url"
                  value={coverDraft}
                  onChange={(e) => setCoverDraft(e.target.value)}
                  placeholder="Вставьте URL обложки..."
                  className="flex-1 rounded bg-[#242424] px-3 py-1.5 text-xs text-white placeholder-[#727272] border border-white/15 focus:border-[#1DB954] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded bg-[#1DB954] px-3 py-1.5 text-xs font-bold text-black hover:bg-[#1ed760]"
                >
                  Сохранить
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 pb-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            disabled={allTracks.length === 0}
            onClick={() => playTrack(allTracks[0], allTracks)}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-[#1DB954] text-black hover:bg-[#1ed760] hover:scale-105 disabled:opacity-40 transition-all shadow-lg"
            title="Воспроизвести"
          >
            <Play className="h-5 w-5 fill-black ml-0.5" />
          </button>

          <button
            type="button"
            disabled={allTracks.length === 0}
            onClick={() => {
              if (allTracks.length === 0) return;
              if (!shuffle) toggleShuffle();
              const randomTrack = allTracks[Math.floor(Math.random() * allTracks.length)];
              playTrack(randomTrack, allTracks);
            }}
            className={`flex h-9 items-center gap-2 rounded-full px-3 text-xs font-semibold transition-colors disabled:opacity-40 ${
              shuffle ? 'text-[#1DB954] bg-white/10' : 'text-[#b3b3b3] hover:text-white'
            }`}
          >
            <Shuffle className="h-4 w-4" />
            <span>Перемешать</span>
          </button>

          {mode === 'playlist' && playlist && (
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[#b3b3b3] hover:text-red-400 transition-colors"
              title="Удалить плейлист"
            >
              <Trash2 className="h-4 w-4" />
              <span>Удалить</span>
            </button>
          )}

          {mode === 'history' && allTracks.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClearHistoryOpen(true)}
              className="flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[#b3b3b3] hover:text-red-400 transition-colors"
              title="Очистить историю"
            >
              <Trash2 className="h-4 w-4" />
              <span>Очистить историю</span>
            </button>
          )}
        </div>

        <div className="relative w-60">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#727272]" />
          <input
            type="text"
            data-playlist-filter
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Фильтр в списке..."
            className="h-8 w-full rounded-full bg-[#242424] pl-8 pr-8 text-xs text-white placeholder-[#727272] focus:outline-none focus:ring-1 focus:ring-white/30"
          />
          {filter && (
            <button
              type="button"
              onClick={() => setFilter('')}
              aria-label="Сбросить фильтр"
              className="absolute right-2 top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded-full text-[#b3b3b3] hover:bg-white/10 hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Tracks Table */}
      <div className="px-6 pb-8">
        {filteredTracks.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-lg bg-[#181818] p-8 text-center text-sm text-[#b3b3b3]">
            {allTracks.length === 0 ? (
              <span>Здесь пока пусто. Найдите треки через поиск и добавьте их сюда.</span>
            ) : (
              <>
                <span className="font-semibold text-white">Ничего не найдено</span>
                <span className="text-xs text-[#b3b3b3]">
                  По фильтру «{filter}» совпадений нет.
                </span>
                <button
                  type="button"
                  onClick={() => setFilter('')}
                  className="mt-1 rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/20 transition-colors"
                >
                  Сбросить фильтр
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-0.5">
            {/* Table Header */}
            <div className="grid grid-cols-[36px_minmax(0,1fr)_auto_70px_52px_36px] items-center gap-3 border-b border-white/8 px-3 pb-2 mb-1 text-[11px] font-medium uppercase tracking-wider text-[#b3b3b3]">
              <div className="text-center">#</div>
              <div>Название</div>
              <div>Источник</div>
              <div />
              <div className="flex justify-end">
                <Clock className="h-3.5 w-3.5" />
              </div>
              <div />
            </div>

            {filteredTracks.map((track, idx) => {
              const isDropTarget =
                mode === 'playlist' &&
                !filter &&
                dragIndex !== null &&
                dragOverIndex === idx &&
                dragIndex !== idx;
              const dropBelow = isDropTarget && dragIndex < idx;

              return (
                <div
                  key={`${track.id}-${idx}`}
                  onDragOver={(e) => {
                    if (mode === 'playlist' && !filter && dragIndex !== null) {
                      e.preventDefault();
                      setDragOverIndex(idx);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverIndex === idx) setDragOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  className="relative"
                >
                  {isDropTarget && !dropBelow && (
                    <div className="pointer-events-none absolute -top-[1px] left-2 right-2 z-10 h-[2px] rounded-full bg-[#1DB954]" />
                  )}
                  <TrackRow
                    track={track}
                    index={idx}
                    contextTracks={filteredTracks}
                    playlistId={mode === 'playlist' ? playlist?.id : undefined}
                    draggable={mode === 'playlist' && !filter}
                    onDragStart={(i) => setDragIndex(i)}
                    onDropOnRow={(targetIdx) => {
                      if (mode === 'playlist' && playlist && dragIndex !== null && dragIndex !== targetIdx) {
                        void reorderPlaylistTracks(playlist.id, dragIndex, targetIdx);
                      }
                      setDragIndex(null);
                      setDragOverIndex(null);
                    }}
                  />
                  {isDropTarget && dropBelow && (
                    <div className="pointer-events-none absolute -bottom-[1px] left-2 right-2 z-10 h-[2px] rounded-full bg-[#1DB954]" />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {mode === 'playlist' && playlist && (
        <ConfirmDialog
          open={confirmDeleteOpen}
          title="Удалить плейлист?"
          description={`Плейлист «${playlist.name}» будет удалён без возможности восстановления.`}
          confirmLabel="Удалить"
          danger
          onConfirm={() => {
            setConfirmDeleteOpen(false);
            void deletePlaylist(playlist.id);
          }}
          onCancel={() => setConfirmDeleteOpen(false)}
        />
      )}

      {mode === 'history' && (
        <ConfirmDialog
          open={confirmClearHistoryOpen}
          title="Очистить историю?"
          description="Весь список недавно прослушанных треков будет удалён."
          confirmLabel="Очистить"
          danger
          onConfirm={() => {
            setConfirmClearHistoryOpen(false);
            void clearHistory();
          }}
          onCancel={() => setConfirmClearHistoryOpen(false)}
        />
      )}
    </div>
  );
};
