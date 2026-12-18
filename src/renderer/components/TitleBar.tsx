import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Home,
  Minus,
  Radio,
  Search,
  Settings,
  Square,
  Copy,
  X,
} from 'lucide-react';
import type { ProviderId } from '../../shared/types';
import { useLibraryStore } from '../store/useLibraryStore';

interface TitleBarProps {
  searchInputRef: React.RefObject<HTMLInputElement | null>;
}

const PROVIDER_LABELS: Record<ProviderId, string> = {
  youtube: 'YouTube Music',
  soundcloud: 'SoundCloud',
  archive: 'Internet Archive',
};

export const TitleBar: React.FC<TitleBarProps> = ({ searchInputRef }) => {
  const [isMaximized, setIsMaximized] = useState(false);

  const navStack = useLibraryStore((s) => s.navStack);
  const navIndex = useLibraryStore((s) => s.navIndex);
  const searchQuery = useLibraryStore((s) => s.searchQuery);
  const activeProvider = useLibraryStore((s) => s.activeProvider);
  const providers = useLibraryStore((s) => s.providers);

  const navigate = useLibraryStore((s) => s.navigate);
  const goBack = useLibraryStore((s) => s.goBack);
  const goForward = useLibraryStore((s) => s.goForward);
  const setSearchQuery = useLibraryStore((s) => s.setSearchQuery);
  const setActiveProvider = useLibraryStore((s) => s.setActiveProvider);

  const currentRoute = navStack[navIndex];

  useEffect(() => {
    void window.spotApi.isMaximized().then(setIsMaximized);
    return window.spotApi.onWindowMaximized(setIsMaximized);
  }, []);

  return (
    <header className="drag-region flex h-12 shrink-0 items-center justify-between bg-black px-3 gap-3">
      {/* Left: App Brand + Back / Forward */}
      <div className="no-drag flex items-center gap-2">
        <button
          type="button"
          onClick={() => navigate({ view: 'home' })}
          className="flex items-center gap-2 rounded-full px-2 py-1 hover:bg-[#181818] transition-colors"
          title="SpotNew — Главная"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1DB954] text-black">
            <Radio className="h-4 w-4 stroke-[2.5]" />
          </span>
          <span className="text-sm font-bold tracking-tight text-white">SpotNew</span>
        </button>

        <div className="ml-2 flex items-center gap-1">
          <button
            type="button"
            onClick={goBack}
            disabled={navIndex <= 0}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#121212] text-[#b3b3b3] hover:text-white disabled:opacity-35 transition-colors"
            title="Назад"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={goForward}
            disabled={navIndex >= navStack.length - 1}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#121212] text-[#b3b3b3] hover:text-white disabled:opacity-35 transition-colors"
            title="Вперёд"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Center: Home button + Spotify Search Pill */}
      <div className="no-drag flex flex-1 max-w-[560px] items-center gap-2">
        <button
          type="button"
          onClick={() => navigate({ view: 'home' })}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
            currentRoute?.view === 'home'
              ? 'bg-[#282828] text-white'
              : 'bg-[#181818] text-[#b3b3b3] hover:bg-[#282828] hover:text-white'
          }`}
          title="Главная"
        >
          <Home className="h-4 w-4" />
        </button>

        <div className="relative flex flex-1 items-center">
          <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#b3b3b3]" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onFocus={() => {
              if (currentRoute?.view !== 'search') {
                navigate({ view: 'search' });
              }
            }}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (currentRoute?.view !== 'search') {
                navigate({ view: 'search' });
              }
            }}
            placeholder="Что хочешь послушать? (Ctrl+K)"
            className="h-9 w-full rounded-full bg-[#1f1f1f] pl-10 pr-8 text-sm text-white placeholder-[#727272] border border-transparent hover:bg-[#2a2a2a] focus:border-white/30 focus:bg-[#242424] focus:outline-none transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 flex h-5 w-5 items-center justify-center rounded-full text-[#b3b3b3] hover:text-white"
              title="Очистить поиск"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Right: Provider Selector, Settings, Windows 11 Caption Controls */}
      <div className="no-drag flex items-center gap-1.5">
        <select
          value={activeProvider}
          onChange={(e) => setActiveProvider(e.target.value as ProviderId)}
          title="Источник музыки"
          className="h-8 rounded-full bg-[#181818] px-3 text-xs font-medium text-[#b3b3b3] hover:bg-[#282828] hover:text-white border border-white/10 focus:outline-none cursor-pointer"
        >
          {(providers.length > 0
            ? providers
            : (Object.keys(PROVIDER_LABELS) as ProviderId[]).map((id) => ({
                id,
                name: PROVIDER_LABELS[id],
                available: true,
              }))
          ).map((p) => (
            <option key={p.id} value={p.id} className="bg-[#181818] text-white">
              {p.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => navigate({ view: 'settings' })}
          className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
            currentRoute?.view === 'settings'
              ? 'bg-[#282828] text-white'
              : 'text-[#b3b3b3] hover:bg-[#1f1f1f] hover:text-white'
          }`}
          title="Настройки"
        >
          <Settings className="h-4 w-4" />
        </button>

        <div className="ml-2 flex items-center">
          <button
            type="button"
            onClick={() => void window.spotApi.minimizeWindow()}
            className="flex h-8 w-10 items-center justify-center rounded text-[#b3b3b3] hover:bg-white/10 hover:text-white transition-colors"
            title="Свернуть"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void window.spotApi.maximizeWindow()}
            className="flex h-8 w-10 items-center justify-center rounded text-[#b3b3b3] hover:bg-white/10 hover:text-white transition-colors"
            title={isMaximized ? 'Восстановить' : 'Развернуть'}
          >
            {isMaximized ? <Copy className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => void window.spotApi.closeWindow()}
            className="flex h-8 w-10 items-center justify-center rounded text-[#b3b3b3] hover:bg-[#e81123] hover:text-white transition-colors"
            title="Закрыть"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
