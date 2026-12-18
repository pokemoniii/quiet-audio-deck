import { useEffect } from 'react';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';

function isEditableElement(target: HTMLElement | null): boolean {
  if (!target) return false;
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  );
}

function isInteractiveForSpace(target: HTMLElement | null): boolean {
  if (!target) return false;
  if (isEditableElement(target)) return true;
  if (target.tagName === 'BUTTON' || target.tagName === 'A') return true;
  return Boolean(target.closest('button, select, input, textarea, a, [contenteditable]'));
}

export function useKeyboardShortcuts(focusSearch: () => void): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput = isEditableElement(target);

      if ((e.ctrlKey && e.key.toLowerCase() === 'k') || (!isInput && e.key === '/')) {
        e.preventDefault();
        useLibraryStore.getState().navigate({ view: 'search' });
        setTimeout(() => focusSearch(), 20);
        return;
      }

      if (e.ctrlKey && e.key.toLowerCase() === 'f') {
        const playlistFilter = document.querySelector<HTMLInputElement>('[data-playlist-filter]');
        if (playlistFilter) {
          e.preventDefault();
          playlistFilter.focus();
          playlistFilter.select();
          return;
        }
        e.preventDefault();
        useLibraryStore.getState().navigate({ view: 'search' });
        setTimeout(() => focusSearch(), 20);
        return;
      }

      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        useLibraryStore.getState().goBack();
        return;
      }

      if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        useLibraryStore.getState().goForward();
        return;
      }

      if (isInput) return;

      const player = usePlayerStore.getState();
      const library = useLibraryStore.getState();

      if (e.code === 'Space') {
        if (isInteractiveForSpace(target)) return;
        e.preventDefault();
        player.togglePlay();
      } else if (e.key === '?') {
        e.preventDefault();
        library.setShowShortcutsModal(!library.showShortcutsModal);
      } else if ((e.ctrlKey || e.shiftKey) && e.key === 'ArrowRight') {
        e.preventDefault();
        player.next(true);
      } else if ((e.ctrlKey || e.shiftKey) && e.key === 'ArrowLeft') {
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
      } else if (e.key.toLowerCase() === 's' && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        player.toggleShuffle();
      } else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        player.cycleRepeat();
      } else if (e.key.toLowerCase() === 'q') {
        e.preventDefault();
        player.toggleRightPanel('queue');
      } else if (e.key.toLowerCase() === 'l') {
        e.preventDefault();
        player.toggleRightPanel('lyrics');
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 3) {
        e.preventDefault();
        useLibraryStore.getState().goBack();
      } else if (e.button === 4) {
        e.preventDefault();
        useLibraryStore.getState().goForward();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [focusSearch]);
}
