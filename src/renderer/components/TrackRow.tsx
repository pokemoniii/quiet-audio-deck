import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Heart,
  ListPlus,
  Loader2,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import type { Track } from '../../shared/types';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { formatDuration, getArtworkSrc, getProviderLabel } from '../utils/format';
import { ContextMenu, type ContextMenuItem } from './ContextMenu';

interface TrackRowProps {
  track: Track;
  index: number;
  contextTracks: Track[];
  playlistId?: string;
  draggable?: boolean;
  onDragStart?: (index: number) => void;
  onDropOnRow?: (targetIndex: number) => void;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  index,
  contextTracks,
  playlistId,
  draggable,
  onDragStart,
  onDropOnRow,
}) => {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  const queue = usePlayerStore((s) => s.queue);
  const currentIndex = usePlayerStore((s) => s.currentIndex);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const playNext = usePlayerStore((s) => s.playNext);

  const proxyPort = useLibraryStore((s) => s.proxyPort);
  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const playlists = useLibraryStore((s) => s.playlists);
  const offlineTracks = useLibraryStore((s) => s.offlineTracks);
  const downloadingProgress = useLibraryStore((s) => s.downloadingProgress);
  const toggleLike = useLibraryStore((s) => s.toggleLike);
  const addTrackToPlaylist = useLibraryStore((s) => s.addTrackToPlaylist);
  const removeTrackFromPlaylist = useLibraryStore((s) => s.removeTrackFromPlaylist);
  const downloadOffline = useLibraryStore((s) => s.downloadOffline);
  const removeOffline = useLibraryStore((s) => s.removeOffline);
  const setSearchQuery = useLibraryStore((s) => s.setSearchQuery);
  const addRecentSearch = useLibraryStore((s) => s.addRecentSearch);
  const navigate = useLibraryStore((s) => s.navigate);

  const currentTrack = currentIndex >= 0 ? queue[currentIndex] : null;
  const isActive = currentTrack?.id === track.id;
  const isLiked = likedTracks.some((t) => t.id === track.id);
  const isOffline = Boolean(offlineTracks[track.id]);
  const dlProgress = downloadingProgress[track.id];
  const artSrc = getArtworkSrc(proxyPort, track.artworkUrl);

  const handlePlayClick = () => {
    if (isActive) togglePlay();
    else playTrack(track, contextTracks);
  };

  const menuItems: ContextMenuItem[] = [
    {
      label: 'Воспроизвести следующим',
      icon: <Play className="h-4 w-4" />,
      onClick: () => playNext(track),
    },
    {
      label: 'Добавить в очередь',
      icon: <ListPlus className="h-4 w-4" />,
      onClick: () => addToQueue(track),
    },
    {
      label: isLiked ? 'Убрать из любимых' : 'В любимые треки',
      icon: <Heart className="h-4 w-4" />,
      onClick: () => void toggleLike(track),
    },
    {
      label: 'Добавить в плейлист',
      icon: <Plus className="h-4 w-4" />,
      children:
        playlists.length > 0
          ? playlists.map((pl) => ({
              label: pl.name,
              onClick: () => void addTrackToPlaylist(pl.id, track),
            }))
          : [{ label: 'Нет плейлистов', onClick: () => {} }],
    },
    { divider: true, label: '' },
    {
      label: isOffline ? 'Удалить из оффлайн-кэша' : 'Сохранить для оффлайн',
      icon: <Download className="h-4 w-4" />,
      onClick: () => {
        if (isOffline) void removeOffline(track.id);
        else void downloadOffline(track);
      },
    },
  ];

  if (playlistId) {
    menuItems.push({
      label: 'Удалить из плейлиста',
      icon: <Trash2 className="h-4 w-4" />,
      danger: true,
      onClick: () => void removeTrackFromPlaylist(playlistId, track.id),
    });
  }

  return (
    <>
      <div
        draggable={draggable}
        onDragStart={() => onDragStart?.(index)}
        onDragOver={(e) => {
          if (draggable) e.preventDefault();
        }}
        onDrop={() => onDropOnRow?.(index)}
        onDoubleClick={handlePlayClick}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenu({ x: e.clientX, y: e.clientY });
        }}
        className={`group grid grid-cols-[36px_minmax(0,1fr)_auto_70px_52px_36px] items-center gap-3 rounded-md px-3 py-2 transition-colors ${
          isActive ? 'bg-white/10' : 'hover:bg-white/8'
        }`}
      >
        {/* Index / Play / Equalizer */}
        <div className="flex items-center justify-center text-sm text-[#b3b3b3] tabular-nums">
          <button
            type="button"
            onClick={handlePlayClick}
            className="hidden group-hover:flex group-focus-within:flex h-7 w-7 items-center justify-center text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-white/60 rounded-full"
            title={isActive && isPlaying ? 'Пауза' : 'Воспроизвести'}
            aria-label={isActive && isPlaying ? 'Пауза' : 'Воспроизвести'}
          >
            {isActive && isPlaying ? (
              <Pause className="h-4 w-4 fill-white" />
            ) : (
              <Play className="h-4 w-4 fill-white ml-0.5" />
            )}
          </button>

          <span className="flex group-hover:hidden group-focus-within:hidden items-center justify-center">
            {isActive && isPlaying ? (
              <span className="flex h-3.5 items-end gap-[2px]">
                <span className="eq-bar w-[3px] h-full bg-[#1DB954] rounded-xs" />
                <span className="eq-bar w-[3px] h-full bg-[#1DB954] rounded-xs" />
                <span className="eq-bar w-[3px] h-full bg-[#1DB954] rounded-xs" />
              </span>
            ) : (
              <span className={isActive ? 'text-[#1DB954] font-semibold' : ''}>{index + 1}</span>
            )}
          </span>
        </div>

        {/* Artwork + Title + Artist */}
        <div className="flex min-w-0 items-center gap-3">
          <div className="h-10 w-10 shrink-0 overflow-hidden rounded bg-[#282828]">
            {artSrc ? (
              <img src={artSrc} alt="" loading="lazy" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-xs text-[#727272]">♪</div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className={`truncate text-sm font-medium ${isActive ? 'text-[#1DB954]' : 'text-white'}`}>
              {track.title}
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSearchQuery(track.artist);
                addRecentSearch(track.artist);
                navigate({ view: 'search' });
              }}
              onDoubleClick={(e) => e.stopPropagation()}
              className="block max-w-full truncate text-left text-xs text-[#b3b3b3] hover:text-white hover:underline transition-colors"
              title={`Найти «${track.artist}»`}
            >
              {track.artist}
            </button>
          </div>
        </div>

        {/* Source badge + Offline status */}
        <div className="flex items-center gap-2">
          <span className="rounded bg-white/8 px-1.5 py-0.5 text-[10px] font-semibold text-[#b3b3b3]">
            {getProviderLabel(track.provider)}
          </span>
          {dlProgress !== undefined ? (
            <span className="flex items-center gap-1 text-[11px] text-[#1DB954] tabular-nums">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {dlProgress}%
            </span>
          ) : isOffline ? (
            <span title="Доступно оффлайн">
              <CheckCircle2 className="h-4 w-4 text-[#1DB954]" />
            </span>
          ) : null}
        </div>

        {/* Like button */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => void toggleLike(track)}
            className={`transition-opacity ${
              isLiked ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
            }`}
            title={isLiked ? 'Убрать из любимых' : 'В любимые'}
            aria-label={isLiked ? 'Убрать из любимых' : 'В любимые'}
          >
            <Heart className={`h-4 w-4 ${isLiked ? 'fill-[#1DB954] text-[#1DB954]' : 'text-[#b3b3b3] hover:text-white'}`} />
          </button>
        </div>

        {/* Duration */}
        <div className="text-right text-xs text-[#b3b3b3] tabular-nums">
          {formatDuration(track.duration)}
        </div>

        {/* More options */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              setMenu({ x: rect.left - 160, y: rect.bottom + 4 });
            }}
            className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 flex h-7 w-7 items-center justify-center rounded-full text-[#b3b3b3] hover:text-white transition-opacity"
            title="Ещё"
            aria-label="Ещё"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </div>
      </div>

      {menu && (
        <ContextMenu x={menu.x} y={menu.y} items={menuItems} onClose={() => setMenu(null)} />
      )}
    </>
  );
};
