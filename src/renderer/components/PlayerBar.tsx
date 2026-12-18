import React from 'react';
import {
  CheckCircle2,
  Download,
  Heart,
  ListOrdered,
  Loader2,
  Mic2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { formatDuration, getArtworkSrc } from '../utils/format';

export const PlayerBar: React.FC = () => {
  const queue = usePlayerStore((s) => s.queue);
  const currentIndex = usePlayerStore((s) => s.currentIndex);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isLoading = usePlayerStore((s) => s.isLoading);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const volume = usePlayerStore((s) => s.volume);
  const isMuted = usePlayerStore((s) => s.isMuted);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeat = usePlayerStore((s) => s.repeat);
  const error = usePlayerStore((s) => s.error);
  const rightPanel = usePlayerStore((s) => s.rightPanel);

  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const prev = usePlayerStore((s) => s.prev);
  const seek = usePlayerStore((s) => s.seek);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeat = usePlayerStore((s) => s.cycleRepeat);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleMute = usePlayerStore((s) => s.toggleMute);
  const toggleRightPanel = usePlayerStore((s) => s.toggleRightPanel);

  const proxyPort = useLibraryStore((s) => s.proxyPort);
  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const offlineTracks = useLibraryStore((s) => s.offlineTracks);
  const downloadingProgress = useLibraryStore((s) => s.downloadingProgress);
  const toggleLike = useLibraryStore((s) => s.toggleLike);
  const downloadOffline = useLibraryStore((s) => s.downloadOffline);
  const removeOffline = useLibraryStore((s) => s.removeOffline);

  const track = currentIndex >= 0 ? queue[currentIndex] ?? null : null;
  const isLiked = track ? likedTracks.some((t) => t.id === track.id) : false;
  const isOffline = track ? Boolean(offlineTracks[track.id]) : false;
  const dlProgress = track ? downloadingProgress[track.id] : undefined;

  const totalDur = duration || track?.duration || 0;
  const progressPct = totalDur > 0 ? Math.min(100, (currentTime / totalDur) * 100) : 0;
  const effectiveVol = isMuted ? 0 : volume;
  const artSrc = getArtworkSrc(proxyPort, track?.artworkUrl);

  return (
    <footer className="flex h-[88px] shrink-0 items-center justify-between bg-black px-4 gap-4">
      {/* Left: Current Track Info */}
      <div className="flex w-[30%] min-w-[200px] items-center gap-3">
        {track ? (
          <>
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md bg-[#282828] shadow-md">
              {artSrc ? (
                <img src={artSrc} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs text-[#727272]">♪</div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-white">{track.title}</div>
              <div className="truncate text-xs text-[#b3b3b3]">{track.artist}</div>
              {error && <div className="truncate text-[11px] text-red-400">{error}</div>}
            </div>
            <button
              type="button"
              onClick={() => void toggleLike(track)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#b3b3b3] hover:text-white transition-colors"
              title={isLiked ? 'Убрать из любимых' : 'Добавить в любимые'}
            >
              <Heart className={`h-4 w-4 ${isLiked ? 'fill-[#1DB954] text-[#1DB954]' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => {
                if (dlProgress !== undefined) return;
                if (isOffline) void removeOffline(track.id);
                else void downloadOffline(track);
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#b3b3b3] hover:text-white transition-colors"
              title={isOffline ? 'Удалить из оффлайн-кэша' : 'Сохранить оффлайн'}
            >
              {dlProgress !== undefined ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#1DB954]" />
              ) : isOffline ? (
                <CheckCircle2 className="h-4 w-4 text-[#1DB954]" />
              ) : (
                <Download className="h-4 w-4" />
              )}
            </button>
          </>
        ) : (
          <div className="text-xs text-[#727272]">Выберите трек для воспроизведения</div>
        )}
      </div>

      {/* Center: Playback Controls & Progress Bar */}
      <div className="flex w-[40%] max-w-[600px] flex-col items-center gap-1.5">
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={toggleShuffle}
            className={`relative flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
              shuffle ? 'text-[#1DB954]' : 'text-[#b3b3b3] hover:text-white'
            }`}
            title="Перемешать"
          >
            <Shuffle className="h-4 w-4" />
            {shuffle && <span className="absolute -bottom-0.5 h-1 w-1 rounded-full bg-[#1DB954]" />}
          </button>

          <button
            type="button"
            onClick={() => prev()}
            disabled={!track}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#b3b3b3] hover:text-white disabled:opacity-35 transition-colors"
            title="Предыдущий трек (Ctrl+←)"
          >
            <SkipBack className="h-5 w-5 fill-current" />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            disabled={!track}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black hover:scale-105 active:scale-95 disabled:opacity-40 transition-transform"
            title={isPlaying ? 'Пауза (Пробел)' : 'Воспроизвести (Пробел)'}
          >
            {isLoading && isPlaying ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="h-4 w-4 fill-black" />
            ) : (
              <Play className="h-4 w-4 fill-black ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => next(true)}
            disabled={!track}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#b3b3b3] hover:text-white disabled:opacity-35 transition-colors"
            title="Следующий трек (Ctrl+→)"
          >
            <SkipForward className="h-5 w-5 fill-current" />
          </button>

          <button
            type="button"
            onClick={cycleRepeat}
            className={`relative flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
              repeat !== 'off' ? 'text-[#1DB954]' : 'text-[#b3b3b3] hover:text-white'
            }`}
            title={
              repeat === 'off'
                ? 'Повтор выключен'
                : repeat === 'all'
                  ? 'Повтор очереди'
                  : 'Повтор текущего трека'
            }
          >
            {repeat === 'one' ? <Repeat1 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
            {repeat !== 'off' && <span className="absolute -bottom-0.5 h-1 w-1 rounded-full bg-[#1DB954]" />}
          </button>
        </div>

        {/* Progress Bar */}
        <div className="flex w-full items-center gap-2">
          <span className="w-10 text-right text-[11px] text-[#b3b3b3] tabular-nums">
            {formatDuration(currentTime)}
          </span>
          <div className="group relative flex h-4 flex-1 items-center cursor-pointer">
            <div className="h-1 w-full rounded-full bg-[#4d4d4d] overflow-hidden">
              <div
                className="h-full bg-white group-hover:bg-[#1DB954] transition-colors"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={totalDur || 1}
              step={0.5}
              value={Math.min(currentTime, totalDur || 1)}
              disabled={!track || totalDur <= 0}
              onChange={(e) => seek(Number(e.target.value))}
              className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
              aria-label="Позиция воспроизведения"
            />
          </div>
          <span className="w-10 text-left text-[11px] text-[#b3b3b3] tabular-nums">
            {formatDuration(totalDur)}
          </span>
        </div>
      </div>

      {/* Right: Lyrics, Queue, Volume */}
      <div className="flex w-[30%] min-w-[200px] items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => toggleRightPanel('lyrics')}
          className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
            rightPanel === 'lyrics' ? 'text-[#1DB954]' : 'text-[#b3b3b3] hover:text-white'
          }`}
          title="Текст песни (L)"
        >
          <Mic2 className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => toggleRightPanel('queue')}
          className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
            rightPanel === 'queue' ? 'text-[#1DB954]' : 'text-[#b3b3b3] hover:text-white'
          }`}
          title="Очередь воспроизведения (Q)"
        >
          <ListOrdered className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-1.5 w-32 ml-1">
          <button
            type="button"
            onClick={toggleMute}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#b3b3b3] hover:text-white transition-colors"
            title={isMuted ? 'Включить звук (M)' : 'Выключить звук (M)'}
          >
            {effectiveVol === 0 ? (
              <VolumeX className="h-4 w-4" />
            ) : effectiveVol < 0.5 ? (
              <Volume1 className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>

          <div className="group relative flex h-4 flex-1 items-center cursor-pointer">
            <div className="h-1 w-full rounded-full bg-[#4d4d4d] overflow-hidden">
              <div
                className="h-full bg-white group-hover:bg-[#1DB954] transition-colors"
                style={{ width: `${effectiveVol * 100}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={effectiveVol}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
              aria-label="Громкость"
            />
          </div>
        </div>
      </div>
    </footer>
  );
};
