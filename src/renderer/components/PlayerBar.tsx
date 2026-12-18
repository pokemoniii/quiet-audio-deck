import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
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
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
  Timer,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { formatDuration, getArtworkSrc } from '../utils/format';

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];
const SLEEP_OPTIONS: Array<{ label: string; minutes: number | null }> = [
  { label: 'Выкл', minutes: null },
  { label: '15 мин', minutes: 15 },
  { label: '30 мин', minutes: 30 },
  { label: '45 мин', minutes: 45 },
  { label: '60 мин', minutes: 60 },
];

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
  const playbackRate = usePlayerStore((s) => s.playbackRate);
  const sleepTimerEndsAt = usePlayerStore((s) => s.sleepTimerEndsAt);

  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const prev = usePlayerStore((s) => s.prev);
  const seek = usePlayerStore((s) => s.seek);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeat = usePlayerStore((s) => s.cycleRepeat);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleMute = usePlayerStore((s) => s.toggleMute);
  const toggleRightPanel = usePlayerStore((s) => s.toggleRightPanel);
  const setError = usePlayerStore((s) => s.setError);
  const retryCurrentTrack = usePlayerStore((s) => s.retryCurrentTrack);
  const setPlaybackRate = usePlayerStore((s) => s.setPlaybackRate);
  const setSleepTimer = usePlayerStore((s) => s.setSleepTimer);

  const proxyPort = useLibraryStore((s) => s.proxyPort);
  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const offlineTracks = useLibraryStore((s) => s.offlineTracks);
  const downloadingProgress = useLibraryStore((s) => s.downloadingProgress);
  const toggleLike = useLibraryStore((s) => s.toggleLike);
  const downloadOffline = useLibraryStore((s) => s.downloadOffline);
  const removeOffline = useLibraryStore((s) => s.removeOffline);

  const [hoverTime, setHoverTime] = useState<{ time: number; pct: number } | null>(null);
  const [draggingProgress, setDraggingProgress] = useState(false);
  const [hoverVolume, setHoverVolume] = useState(false);
  const [draggingVolume, setDraggingVolume] = useState(false);
  const [openPopover, setOpenPopover] = useState<'speed' | 'sleep' | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const speedRef = useRef<HTMLDivElement | null>(null);
  const sleepRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!sleepTimerEndsAt) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, [sleepTimerEndsAt]);

  useEffect(() => {
    if (!openPopover) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (openPopover === 'speed' && speedRef.current?.contains(target)) return;
      if (openPopover === 'sleep' && sleepRef.current?.contains(target)) return;
      setOpenPopover(null);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPopover(null);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [openPopover]);

  const track = currentIndex >= 0 ? queue[currentIndex] ?? null : null;
  const isLiked = track ? likedTracks.some((t) => t.id === track.id) : false;
  const isOffline = track ? Boolean(offlineTracks[track.id]) : false;
  const dlProgress = track ? downloadingProgress[track.id] : undefined;

  const totalDur = duration || track?.duration || 0;
  const progressPct = totalDur > 0 ? Math.min(100, (currentTime / totalDur) * 100) : 0;
  const effectiveVol = isMuted ? 0 : volume;
  const volPct = Math.round(effectiveVol * 100);
  const artSrc = getArtworkSrc(proxyPort, track?.artworkUrl);

  const sleepRemainingMin =
    sleepTimerEndsAt && sleepTimerEndsAt > nowMs
      ? Math.max(1, Math.ceil((sleepTimerEndsAt - nowMs) / 60_000))
      : null;

  const handleProgressMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!track || totalDur <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverTime({ time: ratio * totalDur, pct: ratio * 100 });
  };

  const handleVolumeWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.05 : -0.05;
    setVolume(effectiveVol + delta);
  };

  return (
    <footer className="relative flex h-[88px] shrink-0 items-center justify-between bg-black px-4 gap-4">
      {/* Actionable playback error chip */}
      {error && (
        <div
          role="alert"
          className="animate-toast-enter absolute -top-11 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#2a1717]/95 px-3.5 py-1.5 text-xs text-red-100 border border-red-500/35 shadow-[0_8px_24px_rgba(0,0,0,0.65)] max-w-[min(92%,560px)]"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-400" />
          <span className="truncate">{error}</span>
          <button
            type="button"
            onClick={() => retryCurrentTrack()}
            className="flex shrink-0 items-center gap-1 rounded-full bg-red-500/25 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-red-500/40 transition-colors"
          >
            <RotateCcw className="h-3 w-3" />
            Повторить
          </button>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Скрыть ошибку"
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-red-200/80 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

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
            </div>
            <button
              type="button"
              onClick={() => void toggleLike(track)}
              aria-label={isLiked ? 'Убрать из любимых' : 'Добавить в любимые'}
              aria-pressed={isLiked}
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
              aria-label={isOffline ? 'Удалить из оффлайн-кэша' : 'Сохранить оффлайн'}
              aria-pressed={isOffline}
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
            aria-label="Перемешать"
            aria-pressed={shuffle}
            className={`relative flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
              shuffle ? 'text-[#1DB954]' : 'text-[#b3b3b3] hover:text-white'
            }`}
            title="Перемешать (S)"
          >
            <Shuffle className="h-4 w-4" />
            {shuffle && <span className="absolute -bottom-0.5 h-1 w-1 rounded-full bg-[#1DB954]" />}
          </button>

          <button
            type="button"
            onClick={() => prev()}
            disabled={!track}
            aria-label="Предыдущий трек"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#b3b3b3] hover:text-white disabled:opacity-35 transition-colors"
            title="Предыдущий трек (Ctrl+← / Shift+←)"
          >
            <SkipBack className="h-5 w-5 fill-current" />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            disabled={!track}
            aria-label={isPlaying ? 'Пауза' : 'Воспроизвести'}
            aria-pressed={isPlaying}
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
            aria-label="Следующий трек"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#b3b3b3] hover:text-white disabled:opacity-35 transition-colors"
            title="Следующий трек (Ctrl+→ / Shift+→)"
          >
            <SkipForward className="h-5 w-5 fill-current" />
          </button>

          <button
            type="button"
            onClick={cycleRepeat}
            aria-label={
              repeat === 'off'
                ? 'Повтор выключен'
                : repeat === 'all'
                  ? 'Повтор очереди'
                  : 'Повтор текущего трека'
            }
            aria-pressed={repeat !== 'off'}
            className={`relative flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
              repeat !== 'off' ? 'text-[#1DB954]' : 'text-[#b3b3b3] hover:text-white'
            }`}
            title={
              repeat === 'off'
                ? 'Повтор выключен (R)'
                : repeat === 'all'
                  ? 'Повтор очереди (R)'
                  : 'Повтор текущего трека (R)'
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
          <div
            className="slider-wrapper group relative flex h-4 flex-1 items-center cursor-pointer"
            onMouseMove={handleProgressMouseMove}
            onMouseLeave={() => setHoverTime(null)}
          >
            {hoverTime && track && totalDur > 0 && (
              <div
                style={{ left: `${hoverTime.pct}%` }}
                className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded bg-[#282828] px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums shadow border border-white/10"
              >
                {formatDuration(hoverTime.time)}
              </div>
            )}
            <div className="relative h-1 w-full rounded-full bg-[#4d4d4d]">
              <div
                className={`h-full rounded-full transition-colors ${
                  draggingProgress ? 'bg-[#1DB954]' : 'bg-white group-hover:bg-[#1DB954]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
              {track && totalDur > 0 && (
                <div
                  style={{ left: `${progressPct}%` }}
                  className={`pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow transition-opacity ${
                    draggingProgress
                      ? 'opacity-100 scale-110'
                      : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                  }`}
                />
              )}
            </div>
            <input
              type="range"
              min={0}
              max={totalDur || 1}
              step={0.5}
              value={Math.min(currentTime, totalDur || 1)}
              disabled={!track || totalDur <= 0}
              onPointerDown={() => setDraggingProgress(true)}
              onPointerUp={() => setDraggingProgress(false)}
              onPointerCancel={() => setDraggingProgress(false)}
              onBlur={() => setDraggingProgress(false)}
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

      {/* Right: Speed, Sleep Timer, Lyrics, Queue, Volume */}
      <div className="flex w-[30%] min-w-[240px] items-center justify-end gap-1.5">
        {/* Playback Speed Selector */}
        <div ref={speedRef} className="relative">
          <button
            type="button"
            onClick={() => setOpenPopover((p) => (p === 'speed' ? null : 'speed'))}
            aria-label="Скорость воспроизведения"
            aria-haspopup="menu"
            aria-expanded={openPopover === 'speed'}
            title="Скорость воспроизведения"
            className={`flex h-8 min-w-[36px] items-center justify-center rounded-full px-2 text-[11px] font-semibold tabular-nums transition-colors ${
              playbackRate !== 1
                ? 'bg-[#1DB954]/15 text-[#1DB954]'
                : 'text-[#b3b3b3] hover:bg-[#1f1f1f] hover:text-white'
            }`}
          >
            {playbackRate}x
          </button>

          {openPopover === 'speed' && (
            <div
              role="menu"
              className="animate-menu-pop absolute bottom-10 right-0 z-40 min-w-[96px] rounded-lg bg-[#242424] p-1 shadow-[0_12px_28px_rgba(0,0,0,0.65)] border border-white/10"
            >
              {SPEED_OPTIONS.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setPlaybackRate(rate);
                    setOpenPopover(null);
                  }}
                  className={`flex w-full items-center justify-between rounded px-2.5 py-1.5 text-xs tabular-nums transition-colors ${
                    playbackRate === rate
                      ? 'bg-[#1DB954]/20 font-semibold text-[#1DB954]'
                      : 'text-[#eaeaea] hover:bg-white/10'
                  }`}
                >
                  <span>{rate}x</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Sleep Timer */}
        <div ref={sleepRef} className="relative">
          <button
            type="button"
            onClick={() => setOpenPopover((p) => (p === 'sleep' ? null : 'sleep'))}
            aria-label="Таймер сна"
            aria-haspopup="menu"
            aria-expanded={openPopover === 'sleep'}
            aria-pressed={Boolean(sleepRemainingMin)}
            title={
              sleepRemainingMin
                ? `Таймер сна: осталось ~${sleepRemainingMin} мин`
                : 'Таймер сна'
            }
            className={`relative flex h-8 items-center justify-center gap-1 rounded-full px-1.5 transition-colors ${
              sleepRemainingMin
                ? 'bg-[#1DB954]/15 text-[#1DB954]'
                : 'w-8 text-[#b3b3b3] hover:bg-[#1f1f1f] hover:text-white'
            }`}
          >
            <Timer className="h-4 w-4" />
            {sleepRemainingMin !== null && (
              <span className="text-[10px] font-bold tabular-nums pr-0.5">{sleepRemainingMin}м</span>
            )}
          </button>

          {openPopover === 'sleep' && (
            <div
              role="menu"
              className="animate-menu-pop absolute bottom-10 right-0 z-40 min-w-[120px] rounded-lg bg-[#242424] p-1 shadow-[0_12px_28px_rgba(0,0,0,0.65)] border border-white/10"
            >
              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#727272]">
                Таймер сна
              </div>
              {SLEEP_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSleepTimer(opt.minutes);
                    setOpenPopover(null);
                  }}
                  className={`flex w-full items-center justify-between rounded px-2.5 py-1.5 text-xs transition-colors ${
                    (opt.minutes === null && !sleepRemainingMin)
                      ? 'bg-white/10 font-semibold text-white'
                      : 'text-[#eaeaea] hover:bg-white/10'
                  }`}
                >
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => toggleRightPanel('lyrics')}
          aria-label="Текст песни"
          aria-pressed={rightPanel === 'lyrics'}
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
          aria-label="Очередь воспроизведения"
          aria-pressed={rightPanel === 'queue'}
          className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
            rightPanel === 'queue' ? 'text-[#1DB954]' : 'text-[#b3b3b3] hover:text-white'
          }`}
          title="Очередь воспроизведения (Q)"
        >
          <ListOrdered className="h-4 w-4" />
        </button>

        <div
          className="flex items-center gap-1.5 w-32 ml-0.5"
          onWheel={handleVolumeWheel}
          onMouseEnter={() => setHoverVolume(true)}
          onMouseLeave={() => setHoverVolume(false)}
        >
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Включить звук' : 'Выключить звук'}
            aria-pressed={isMuted}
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

          <div className="slider-wrapper group relative flex h-4 flex-1 items-center cursor-pointer">
            {(hoverVolume || draggingVolume) && (
              <div
                style={{ left: `${effectiveVol * 100}%` }}
                className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded bg-[#282828] px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums shadow border border-white/10"
              >
                {volPct}%
              </div>
            )}
            <div className="relative h-1 w-full rounded-full bg-[#4d4d4d]">
              <div
                className={`h-full rounded-full transition-colors ${
                  draggingVolume ? 'bg-[#1DB954]' : 'bg-white group-hover:bg-[#1DB954]'
                }`}
                style={{ width: `${effectiveVol * 100}%` }}
              />
              <div
                style={{ left: `${effectiveVol * 100}%` }}
                className={`pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow transition-opacity ${
                  draggingVolume
                    ? 'opacity-100 scale-110'
                    : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                }`}
              />
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={effectiveVol}
              onPointerDown={() => setDraggingVolume(true)}
              onPointerUp={() => setDraggingVolume(false)}
              onPointerCancel={() => setDraggingVolume(false)}
              onBlur={() => setDraggingVolume(false)}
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
