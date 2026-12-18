import React, { useCallback, useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import { PlayerBar } from './components/PlayerBar';
import { RightPanel } from './components/RightPanel';
import { ShortcutsModal } from './components/ShortcutsModal';
import { Sidebar } from './components/Sidebar';
import { TitleBar } from './components/TitleBar';
import { ToastContainer } from './components/ToastContainer';
import { useAudioEngine } from './hooks/useAudioEngine';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useLibraryStore } from './store/useLibraryStore';
import { HomeView } from './views/HomeView';
import { PlaylistView } from './views/PlaylistView';
import { SearchView } from './views/SearchView';
import { SettingsView } from './views/SettingsView';

export const App: React.FC = () => {
  const initialized = useLibraryStore((s) => s.initialized);
  const init = useLibraryStore((s) => s.init);
  const navStack = useLibraryStore((s) => s.navStack);
  const navIndex = useLibraryStore((s) => s.navIndex);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const focusSearch = useCallback(() => {
    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  }, []);

  useEffect(() => {
    void init();
  }, [init]);

  useAudioEngine();
  useKeyboardShortcuts(focusSearch);

  if (!initialized) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-black text-white">
        <div className="flex items-center gap-3 text-sm text-[#b3b3b3]">
          <Loader2 className="h-5 w-5 animate-spin text-[#1DB954]" />
          <span>Запуск Quiet Audio Deck...</span>
        </div>
      </div>
    );
  }

  const route = navStack[navIndex] ?? { view: 'home' };
  const routeKey = route.view === 'playlist' ? `playlist-${route.playlistId}` : route.view;

  return (
    <div className="flex h-screen w-screen flex-col bg-black text-white overflow-hidden">
      <TitleBar searchInputRef={searchInputRef} />

      <div className="flex flex-1 min-h-0 gap-2 px-2">
        <Sidebar />

        <main className="flex-1 min-w-0 overflow-y-auto rounded-lg bg-[#121212]">
          <div key={routeKey} className="animate-view-enter min-h-full">
            {route.view === 'home' && <HomeView />}
            {route.view === 'search' && <SearchView />}
            {route.view === 'liked' && <PlaylistView mode="liked" />}
            {route.view === 'offline' && <PlaylistView mode="offline" />}
            {route.view === 'history' && <PlaylistView mode="history" />}
            {route.view === 'playlist' && <PlaylistView mode="playlist" playlistId={route.playlistId} />}
            {route.view === 'settings' && <SettingsView />}
          </div>
        </main>

        <RightPanel />
      </div>

      <PlayerBar />

      <ToastContainer />
      <ShortcutsModal />
    </div>
  );
};
