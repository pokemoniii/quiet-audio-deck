import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  HelpCircle,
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
import { getProviderLabel } from '../utils/format';

interface TitleBarProps {
  searchInputRef: React.RefObject<HTMLInputElement | null>;
}

const FALLBACK_PROVIDER_IDS: ProviderId[] = ['youtube', 'soundcloud', 'archive'];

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
  const setShowShortcutsModal = useLibraryStore((s) => s.setShowShortcutsModal);

  const currentRoute = navStack[navIndex];

  useEffect(() => {
    void window.spotApi.isMaximized().then(setIsMaximized);
    return window.spotApi.onWindowMaximized(setIsMaximized);
  }, []);

  const providerOptions =
    providers.length > 0
      ? providers
      : FALLBACK_PROVIDER_IDS.map((id) => ({
          id,
          name: getProviderLabel(id),
          available: true,
        }));

  return (
    <header className="drag-region flex h-12 shrink-0 items-center justify-between bg-black px-3 gap-3">
      {/* Left: App Brand + Back / Forward */}
      <div className="no-drag flex items-center gap-2">
        <button
          type="button"
          onClick={() => navigate({ view: 'home' })}
          className="flex items-center gap-2 rounded-full px-2 py-1 hover:bg-[#181818] transition-colors"
          title="Quiet Audio Deck — Главная"
          aria-label="Quiet Audio Deck — Главная"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1DB954] text-black">
            <Radio className="h-4 w-4 stroke-[2.5]" />
          </span>
          <span className="text-sm font-bold tracking-tight text-white">Quiet Audio Deck</span>
        </button>

        <div className="ml-2 flex items-center gap-1">
          <button
            type="button"
            onClick={goBack}
            disabled={navIndex <= 0}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#121212] text-[#b3b3b3] hover:text-white disabled:opacity-35 transition-colors"
            title="Назад (Alt+←)"
            aria-label="Назад"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={goForward}
            disabled={navIndex >= navStack.length - 1}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#121212] text-[#b3b3b3] hover:text-white disabled:opacity-35 transition-colors"
            title="Вперёд (Alt+→)"
            aria-label="Вперёд"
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
          aria-label="Главная"
          aria-current={currentRoute?.view === 'home' ? 'page' : undefined}
        >
          <Home className="h-4 w-4" />
        </button>

        <div className="relative flex flex-1 items-center">
          <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#b3b3b3]" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => {
              const val = e.target.value;
              setSearchQuery(val);
              if (val.trim().length > 0 && currentRoute?.view !== 'search') {
                navigate({ view: 'search' });
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && currentRoute?.view !== 'search') {
                navigate({ view: 'search' });
              }
            }}
            placeholder="Что хочешь послушать? (Ctrl+K)"
            aria-label="Поиск музыки"
            className="h-9 w-full rounded-full bg-[#1f1f1f] pl-10 pr-8 text-sm text-white placeholder-[#727272] border border-transparent hover:bg-[#2a2a2a] focus:border-white/30 focus:bg-[#242424] focus:outline-none transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 flex h-5 w-5 items-center justify-center rounded-full text-[#b3b3b3] hover:text-white"
              title="Очистить поиск"
              aria-label="Очистить поиск"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Right: Provider Selector, Shortcuts, Settings, Windows 11 Caption Controls */}
      <div className="no-drag flex items-center gap-1.5">
        <select
          value={activeProvider}
          onChange={(e) => setActiveProvider(e.target.value as ProviderId)}
          title="Источник музыки"
          aria-label="Источник музыки"
          className="h-8 rounded-full bg-[#181818] px-3 text-xs font-medium text-[#b3b3b3] hover:bg-[#282828] hover:text-white border border-white/10 focus:outline-none cursor-pointer"
        >
          {providerOptions.map((p) => (
            <option
              key={p.id}
              value={p.id}
              disabled={p.available === false}
              className="bg-[#181818] text-white disabled:text-[#666666]"
            >
              {p.name}
              {p.available === false ? ' (недоступен)' : ''}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setShowShortcutsModal(true)}
          className="flex h-8 w-8 items-center justify-center rounded-full text-[#b3b3b3] hover:bg-[#1f1f1f] hover:text-white transition-colors"
          title="Горячие клавиши (?)"
          aria-label="Горячие клавиши"
        >
          <HelpCircle className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => navigate({ view: 'settings' })}
          className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
            currentRoute?.view === 'settings'
              ? 'bg-[#282828] text-white'
              : 'text-[#b3b3b3] hover:bg-[#1f1f1f] hover:text-white'
          }`}
          title="Настройки"
          aria-label="Настройки"
          aria-current={currentRoute?.view === 'settings' ? 'page' : undefined}
        >
          <Settings className="h-4 w-4" />
        </button>

        <div className="ml-2 flex items-center">
          <button
            type="button"
            onClick={() => void window.spotApi.minimizeWindow()}
            className="flex h-8 w-10 items-center justify-center rounded text-[#b3b3b3] hover:bg-white/10 hover:text-white transition-colors"
            title="Свернуть"
            aria-label="Свернуть окно"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void window.spotApi.maximizeWindow()}
            className="flex h-8 w-10 items-center justify-center rounded text-[#b3b3b3] hover:bg-white/10 hover:text-white transition-colors"
            title={isMaximized ? 'Восстановить' : 'Развернуть'}
            aria-label={isMaximized ? 'Восстановить окно' : 'Развернуть окно'}
          >
            {isMaximized ? <Copy className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => void window.spotApi.closeWindow()}
            className="flex h-8 w-10 items-center justify-center rounded text-[#b3b3b3] hover:bg-[#e81123] hover:text-white transition-colors"
            title="Закрыть"
            aria-label="Закрыть окно"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
