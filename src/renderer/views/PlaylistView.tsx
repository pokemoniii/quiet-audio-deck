import React, { useMemo, useState } from 'react';
import { Clock, Download, Heart, ImagePlus, ListMusic, Pencil, Play, Search, Shuffle, Trash2 } from 'lucide-react';
import type { Track } from '../../shared/types';
import { TrackRow } from '../components/TrackRow';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { formatDuration, getArtworkSrc } from '../utils/format';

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
  const reorderPlaylistTracks = useLibraryStore((s) => s.reorderPlaylistTracks);

  const playTrack = usePlayerStore((s) => s.playTrack);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const shuffle = usePlayerStore((s) => s.shuffle);

  const [filter, setFilter] = useState('');
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [editingCover, setEditingCover] = useState(false);
  const [coverDraft, setCoverDraft] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const playlist = mode === 'playlist' ? playlists.find((p) => p.id === playlistId) : undefined;

  const allTracks: Track[] = useMemo(() => {
    if (mode === 'liked') return likedTracks;
    if (mode === 'history') return history;
    if (mode === 'offline') {
      const ids = new Set(Object.keys(offlineTracks));
      const pool = new Map<string, Track>();
      for (const t of [...likedTracks, ...history, ...playlists.flatMap((p) => p.tracks)]) {
        if (ids.has(t.id)) pool.set(t.id, t);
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
                  if (titleDraft.trim()) void renamePlaylist(playlist.id, titleDraft.trim());
                  setEditingTitle(false);
                }}
              >
                <input
                  autoFocus
                  type="text"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={() => {
                    if (titleDraft.trim()) void renamePlaylist(playlist.id, titleDraft.trim());
                    setEditingTitle(false);
                  }}
                  className="w-full max-w-lg rounded bg-[#242424] px-3 py-1 text-3xl font-extrabold text-white border border-[#1DB954] focus:outline-none"
                />
              </form>
            ) : (
              <div className="flex items-center gap-3">
                <h1 className="truncate text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
                  {title}
                </h1>
                {mode === 'playlist' && playlist && (
                  <button
                    type="button"
                    onClick={() => {
                      setTitleDraft(playlist.name);
                      setEditingTitle(true);
                    }}
                    className="text-[#b3b3b3] hover:text-white"
                    title="Переименовать плейлист"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}

            <div className="text-sm text-[#b3b3b3] tabular-nums">
              {allTracks.length} трек. {totalDuration > 0 ? `· ${formatDuration(totalDuration)}` : ''}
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
            onClick={toggleShuffle}
            className={`flex h-9 items-center gap-2 rounded-full px-3 text-xs font-semibold transition-colors ${
              shuffle ? 'text-[#1DB954] bg-white/10' : 'text-[#b3b3b3] hover:text-white'
            }`}
          >
            <Shuffle className="h-4 w-4" />
            <span>Перемешать</span>
          </button>

          {mode === 'playlist' && playlist && (
            <button
              type="button"
              onClick={() => void deletePlaylist(playlist.id)}
              className="flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[#b3b3b3] hover:text-red-400 transition-colors"
              title="Удалить плейлист"
            >
              <Trash2 className="h-4 w-4" />
              <span>Удалить</span>
            </button>
          )}
        </div>

        <div className="relative w-60">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#727272]" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Фильтр в списке..."
            className="h-8 w-full rounded-full bg-[#242424] pl-8 pr-3 text-xs text-white placeholder-[#727272] focus:outline-none focus:ring-1 focus:ring-white/30"
          />
        </div>
      </div>

      {/* Tracks Table */}
      <div className="px-6 pb-8">
        {filteredTracks.length === 0 ? (
          <div className="rounded-lg bg-[#181818] p-8 text-center text-sm text-[#b3b3b3]">
            {allTracks.length === 0
              ? 'Здесь пока пусто. Найдите треки через поиск и добавьте их сюда.'
              : 'По вашему фильтру ничего не найдено.'}
          </div>
        ) : (
          <div className="space-y-0.5">
            {filteredTracks.map((track, idx) => (
              <TrackRow
                key={`${track.id}-${idx}`}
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
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
