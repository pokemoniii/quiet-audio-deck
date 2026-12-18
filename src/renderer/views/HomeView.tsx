import React, { useEffect, useState } from 'react';
import { Clock, Download, Heart, ListMusic, Play, RotateCcw, Sparkles } from 'lucide-react';
import type { Track } from '../../shared/types';
import { TrackRow } from '../components/TrackRow';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { getArtworkSrc } from '../utils/format';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Доброе утро';
  if (hour >= 12 && hour < 18) return 'Добрый день';
  if (hour >= 18 && hour < 23) return 'Добрый вечер';
  return 'Доброй ночи';
}

export const HomeView: React.FC = () => {
  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const playlists = useLibraryStore((s) => s.playlists);
  const history = useLibraryStore((s) => s.history);
  const offlineTracks = useLibraryStore((s) => s.offlineTracks);
  const proxyPort = useLibraryStore((s) => s.proxyPort);
  const activeProvider = useLibraryStore((s) => s.activeProvider);
  const navigate = useLibraryStore((s) => s.navigate);
  const playTrack = usePlayerStore((s) => s.playTrack);

  const [trending, setTrending] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState('all');
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void window.spotApi
      .getTrending(category, activeProvider)
      .then((res) => {
        if (cancelled) return;
        setTrending(res.tracks);
        if (res.error) setError(res.error);
      })
      .catch((err) => {
        if (cancelled) return;
        setTrending([]);
        setError(err instanceof Error ? err.message : 'Ошибка загрузки подборки');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [category, activeProvider, retryKey]);

  const categories = [
    { id: 'all', label: 'Всё' },
    { id: 'pop', label: 'Поп' },
    { id: 'rock', label: 'Рок' },
    { id: 'hiphop', label: 'Хип-хоп' },
    { id: 'electronic', label: 'Электроника' },
    { id: 'lofi', label: 'Lo-Fi' },
  ];

  return (
    <div className="min-h-full bg-gradient-to-b from-[#1f2937]/45 via-[#121212] to-[#121212] p-6 space-y-8">
      {/* Greeting + Category Pills */}
      <div className="space-y-4">
        <h1 className="text-3xl font-bold tracking-tight text-white">{getGreeting()}</h1>
        <div className="flex flex-wrap items-center gap-2">
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                category === c.id
                  ? 'bg-white text-black'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Access Grid (Spotify 6-tile) */}
      <section className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => navigate({ view: 'liked' })}
          className="group flex items-center gap-3 overflow-hidden rounded-md bg-white/8 hover:bg-white/15 transition-colors text-left"
        >
          <div className="flex h-14 w-14 shrink-0 items-center justify-center bg-gradient-to-br from-[#450af5] to-[#c4efd9]">
            <Heart className="h-6 w-6 fill-white text-white" />
          </div>
          <span className="flex-1 truncate text-sm font-bold text-white pr-2">Любимые треки</span>
          {likedTracks.length > 0 && (
            <span
              onClick={(e) => {
                e.stopPropagation();
                playTrack(likedTracks[0], likedTracks);
              }}
              className="mr-3 flex h-9 w-9 items-center justify-center rounded-full bg-[#1DB954] text-black opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 shadow-lg hover:scale-105 transition-all"
            >
              <Play className="h-4 w-4 fill-black ml-0.5" />
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => navigate({ view: 'offline' })}
          className="group flex items-center gap-3 overflow-hidden rounded-md bg-white/8 hover:bg-white/15 transition-colors text-left"
        >
          <div className="flex h-14 w-14 shrink-0 items-center justify-center bg-[#006450] text-[#1DB954]">
            <Download className="h-6 w-6" />
          </div>
          <span className="flex-1 truncate text-sm font-bold text-white pr-2">
            Оффлайн ({Object.keys(offlineTracks).length})
          </span>
        </button>

        <button
          type="button"
          onClick={() => navigate({ view: 'history' })}
          className="group flex items-center gap-3 overflow-hidden rounded-md bg-white/8 hover:bg-white/15 transition-colors text-left"
        >
          <div className="flex h-14 w-14 shrink-0 items-center justify-center bg-[#282828] text-white">
            <Clock className="h-6 w-6" />
          </div>
          <span className="flex-1 truncate text-sm font-bold text-white pr-2">Недавно прослушанные</span>
        </button>

        {playlists.slice(0, 3).map((pl) => {
          const thumb = getArtworkSrc(proxyPort, pl.coverUrl || pl.tracks[0]?.artworkUrl);
          return (
            <button
              key={pl.id}
              type="button"
              onClick={() => navigate({ view: 'playlist', playlistId: pl.id })}
              className="group flex items-center gap-3 overflow-hidden rounded-md bg-white/8 hover:bg-white/15 transition-colors text-left"
            >
              <div className="flex h-14 w-14 shrink-0 items-center justify-center bg-[#282828] text-[#b3b3b3]">
                {thumb ? (
                  <img src={thumb} alt="" className="h-full w-full object-cover" />
                ) : (
                  <ListMusic className="h-6 w-6" />
                )}
              </div>
              <span className="flex-1 truncate text-sm font-bold text-white pr-2">{pl.name}</span>
              {pl.tracks.length > 0 && (
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    playTrack(pl.tracks[0], pl.tracks);
                  }}
                  className="mr-3 flex h-9 w-9 items-center justify-center rounded-full bg-[#1DB954] text-black opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 shadow-lg hover:scale-105 transition-all"
                >
                  <Play className="h-4 w-4 fill-black ml-0.5" />
                </span>
              )}
            </button>
          );
        })}
      </section>

      {/* Recently Played Cards */}
      {history.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-white">Недавно прослушанные</h2>
            <button
              type="button"
              onClick={() => navigate({ view: 'history' })}
              className="text-xs font-bold text-[#b3b3b3] hover:underline"
            >
              Показать все
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
            {history.slice(0, 6).map((t) => {
              const art = getArtworkSrc(proxyPort, t.artworkUrl);
              return (
                <div
                  key={`recent-${t.id}`}
                  onClick={() => playTrack(t, history)}
                  className="group cursor-pointer rounded-lg bg-[#181818] p-3 hover:bg-[#282828] transition-colors"
                >
                  <div className="relative mb-3 aspect-square overflow-hidden rounded-md bg-[#242424] shadow-md">
                    {art ? (
                      <img src={art} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-2xl text-[#727272]">♪</div>
                    )}
                    <button
                      type="button"
                      aria-label={`Воспроизвести ${t.title}`}
                      className="absolute bottom-2 right-2 flex h-10 w-10 translate-y-2 items-center justify-center rounded-full bg-[#1DB954] text-black opacity-0 shadow-xl group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100 hover:scale-105 transition-all"
                    >
                      <Play className="h-5 w-5 fill-black ml-0.5" />
                    </button>
                  </div>
                  <div className="truncate text-sm font-semibold text-white">{t.title}</div>
                  <div className="truncate text-xs text-[#b3b3b3] mt-0.5">{t.artist}</div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Trending / Recommendations */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#1DB954]" />
          <h2 className="text-xl font-bold text-white">Подборка для вас</h2>
        </div>

        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-14 rounded-md bg-white/5 animate-pulse" />
            ))}
          </div>
        ) : error || trending.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-[#181818] p-6 text-sm text-[#b3b3b3]">
            <span>
              {error
                ? `Не удалось загрузить подборку: ${error}`
                : 'Не удалось загрузить подборку. Проверьте подключение к интернету или переключите источник в верхней панели.'}
            </span>
            <button
              type="button"
              onClick={() => setRetryKey((k) => k + 1)}
              className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Повторить
            </button>
          </div>
        ) : (
          <div className="space-y-0.5">
            {trending.map((track, idx) => (
              <TrackRow key={track.id} track={track} index={idx} contextTracks={trending} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
