import React, { useEffect, useState } from 'react';
import { Play, Search as SearchIcon } from 'lucide-react';
import type { ProviderId, Track } from '../../shared/types';
import { TrackRow } from '../components/TrackRow';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { getArtworkSrc } from '../utils/format';

const BROWSE_CATEGORIES = [
  { id: 'pop', title: 'Поп-хиты', query: 'pop music hits', color: 'from-[#e11d48] to-[#9f1239]' },
  { id: 'rock', title: 'Рок', query: 'rock classics hits', color: 'from-[#dc2626] to-[#7f1d1d]' },
  { id: 'hiphop', title: 'Хип-хоп', query: 'hip hop beats', color: 'from-[#d97706] to-[#78350f]' },
  { id: 'electronic', title: 'Электроника', query: 'electronic synthwave', color: 'from-[#0284c7] to-[#1e3a8a]' },
  { id: 'lofi', title: 'Lo-Fi & Чилл', query: 'lofi chillhop beats', color: 'from-[#059669] to-[#064e3b]' },
  { id: 'jazz', title: 'Джаз', query: 'smooth jazz instrumental', color: 'from-[#7c3aed] to-[#4c1d95]' },
  { id: 'classical', title: 'Классика', query: 'classical piano symphony', color: 'from-[#4f46e5] to-[#1e1b4b]' },
  { id: 'soundtrack', title: 'Саундтреки', query: 'epic movie soundtrack', color: 'from-[#be185d] to-[#500724]' },
];

export const SearchView: React.FC = () => {
  const searchQuery = useLibraryStore((s) => s.searchQuery);
  const setSearchQuery = useLibraryStore((s) => s.setSearchQuery);
  const activeProvider = useLibraryStore((s) => s.activeProvider);
  const setActiveProvider = useLibraryStore((s) => s.setActiveProvider);
  const providers = useLibraryStore((s) => s.providers);
  const proxyPort = useLibraryStore((s) => s.proxyPort);

  const playTrack = usePlayerStore((s) => s.playTrack);

  const [results, setResults] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usedProvider, setUsedProvider] = useState<ProviderId>(activeProvider);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setResults([]);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const timer = setTimeout(() => {
      void window.spotApi
        .searchTracks(q, activeProvider, 24)
        .then((res) => {
          if (cancelled) return;
          setResults(res.tracks);
          setUsedProvider(res.provider);
          setError(res.error ?? null);
          if (res.tracks[0]) {
            void window.spotApi.prefetchTrack(res.tracks[0]);
          }
        })
        .catch((err) => {
          if (cancelled) return;
          setError(err instanceof Error ? err.message : 'Ошибка поиска');
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 140);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, activeProvider]);

  const topTrack = results[0];

  return (
    <div className="min-h-full bg-[#121212] p-6 space-y-6">
      {/* Provider Switcher Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {providers.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={!p.available}
              onClick={() => setActiveProvider(p.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                activeProvider === p.id
                  ? 'bg-[#1DB954] text-black'
                  : 'bg-[#242424] text-[#b3b3b3] hover:text-white disabled:opacity-40'
              }`}
              title={p.description}
            >
              {p.name}
            </button>
          ))}
        </div>

        {searchQuery.trim() && usedProvider !== activeProvider && (
          <span className="text-xs text-[#b3b3b3]">
            Использован резервный источник: <strong className="text-white">{usedProvider}</strong>
          </span>
        )}
      </div>

      {/* Empty Query -> Browse Categories */}
      {!searchQuery.trim() ? (
        <section className="space-y-4">
          <h2 className="text-xl font-bold text-white">Обзор категорий</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {BROWSE_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSearchQuery(cat.query)}
                className={`relative h-28 overflow-hidden rounded-lg bg-gradient-to-br ${cat.color} p-4 text-left hover:scale-[1.02] transition-transform`}
              >
                <span className="text-lg font-bold text-white">{cat.title}</span>
              </button>
            ))}
          </div>
        </section>
      ) : loading ? (
        <div className="space-y-3">
          <div className="h-40 rounded-lg bg-white/5 animate-pulse" />
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-14 rounded-md bg-white/5 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-lg bg-[#181818] p-6 text-sm text-red-400">
          {error}
        </div>
      ) : results.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <SearchIcon className="mb-3 h-10 w-10 text-[#727272]" />
          <div className="text-base font-semibold text-white">Ничего не найдено по запросу «{searchQuery}»</div>
          <div className="mt-1 text-sm text-[#b3b3b3]">Попробуйте изменить запрос или переключить источник музыки.</div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Top Result Card */}
          {topTrack && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-white">Лучший результат</h2>
              <div
                onClick={() => playTrack(topTrack, results)}
                className="group relative flex max-w-md cursor-pointer items-center gap-4 rounded-lg bg-[#181818] p-4 hover:bg-[#282828] transition-colors"
              >
                <img
                  src={getArtworkSrc(proxyPort, topTrack.artworkUrl)}
                  alt=""
                  className="h-24 w-24 shrink-0 rounded-md object-cover bg-[#242424] shadow-lg"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xl font-bold text-white">{topTrack.title}</div>
                  <div className="truncate text-sm text-[#b3b3b3] mt-1">{topTrack.artist}</div>
                  <span className="mt-2 inline-block rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    Трек
                  </span>
                </div>
                <button
                  type="button"
                  className="absolute bottom-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-[#1DB954] text-black opacity-0 shadow-xl group-hover:opacity-100 hover:scale-105 transition-all"
                >
                  <Play className="h-5 w-5 fill-black ml-0.5" />
                </button>
              </div>
            </section>
          )}

          {/* Track List */}
          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">Треки</h2>
            <div className="space-y-0.5">
              {results.map((track, idx) => (
                <TrackRow key={track.id} track={track} index={idx} contextTracks={results} />
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
