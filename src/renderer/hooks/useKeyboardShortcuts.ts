import { useEffect } from 'react';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';

export function useKeyboardShortcuts(focusSearch: () => void): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if ((e.ctrlKey && e.key.toLowerCase() === 'k') || (!isInput && e.key === '/')) {
        e.preventDefault();
        useLibraryStore.getState().navigate({ view: 'search' });
        setTimeout(() => focusSearch(), 20);
        return;
      }

      if (isInput) return;

      const player = usePlayerStore.getState();

      if (e.code === 'Space') {
        e.preventDefault();
        player.togglePlay();
      } else if (e.ctrlKey && e.key === 'ArrowRight') {
        e.preventDefault();
        player.next(true);
      } else if (e.ctrlKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        player.prev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        player.seek(Math.min(player.duration || player.currentTime + 5, player.currentTime + 5));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        player.seek(Math.max(0, player.currentTime - 5));
      } else if (e.ctrlKey && e.key === 'ArrowUp') {
        e.preventDefault();
        player.setVolume(player.volume + 0.05);
      } else if (e.ctrlKey && e.key === 'ArrowDown') {
        e.preventDefault();
        player.setVolume(player.volume - 0.05);
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        player.toggleMute();
      } else if (e.key.toLowerCase() === 'q') {
        e.preventDefault();
        player.toggleRightPanel('queue');
      } else if (e.key.toLowerCase() === 'l') {
        e.preventDefault();
        player.toggleRightPanel('lyrics');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusSearch]);
}
