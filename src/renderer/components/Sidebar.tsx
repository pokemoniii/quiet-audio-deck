import React, { useState } from 'react';
import {
  Clock,
  Download,
  Heart,
  Home,
  Import,
  Library,
  ListMusic,
  Plus,
  Search,
  Trash2,
  Pencil,
} from 'lucide-react';
import { useLibraryStore } from '../store/useLibraryStore';
import { getArtworkSrc } from '../utils/format';
import { ContextMenu, type ContextMenuItem } from './ContextMenu';
import { SpotifyImportModal } from './SpotifyImportModal';

export const Sidebar: React.FC = () => {
  const navStack = useLibraryStore((s) => s.navStack);
  const navIndex = useLibraryStore((s) => s.navIndex);
  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const playlists = useLibraryStore((s) => s.playlists);
  const offlineTracks = useLibraryStore((s) => s.offlineTracks);
  const history = useLibraryStore((s) => s.history);
  const proxyPort = useLibraryStore((s) => s.proxyPort);

  const navigate = useLibraryStore((s) => s.navigate);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const renamePlaylist = useLibraryStore((s) => s.renamePlaylist);
  const deletePlaylist = useLibraryStore((s) => s.deletePlaylist);

  const current = navStack[navIndex];
  const offlineCount = Object.keys(offlineTracks).length;

  const [creating, setCreating] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [menu, setMenu] = useState<{ x: number; y: number; playlistId: string; name: string } | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newName.trim() || `Мой плейлист #${playlists.length + 1}`;
    const pl = await createPlaylist(title);
    setNewName('');
    setCreating(false);
    navigate({ view: 'playlist', playlistId: pl.id });
  };

  const handleRenameSubmit = async (id: string) => {
    if (editName.trim()) {
      await renamePlaylist(id, editName.trim());
    }
    setEditingId(null);
  };

  const menuItems: ContextMenuItem[] = menu
    ? [
        {
          label: 'Переименовать',
          icon: <Pencil className="h-4 w-4" />,
          onClick: () => {
            setEditingId(menu.playlistId);
            setEditName(menu.name);
          },
        },
        {
          label: 'Удалить плейлист',
          icon: <Trash2 className="h-4 w-4" />,
          danger: true,
          onClick: () => void deletePlaylist(menu.playlistId),
        },
      ]
    : [];

  return (
    <aside className="flex w-[264px] shrink-0 flex-col gap-2">
      {/* Top Navigation Card */}
      <nav className="rounded-lg bg-[#121212] p-2 flex flex-col gap-1">
        <button
          type="button"
          onClick={() => navigate({ view: 'home' })}
          className={`flex items-center gap-4 rounded-md px-3 py-2.5 text-sm font-semibold transition-colors ${
            current?.view === 'home' ? 'text-white bg-[#1f1f1f]' : 'text-[#b3b3b3] hover:text-white'
          }`}
        >
          <Home className="h-5 w-5" />
          <span>Главная</span>
        </button>
        <button
          type="button"
          onClick={() => navigate({ view: 'search' })}
          className={`flex items-center gap-4 rounded-md px-3 py-2.5 text-sm font-semibold transition-colors ${
            current?.view === 'search' ? 'text-white bg-[#1f1f1f]' : 'text-[#b3b3b3] hover:text-white'
          }`}
        >
          <Search className="h-5 w-5" />
          <span>Поиск</span>
        </button>
      </nav>

      {/* Library & Playlists Card */}
      <div className="flex flex-1 min-h-0 flex-col rounded-lg bg-[#121212] p-2">
        <div className="flex items-center justify-between px-3 py-2">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[#b3b3b3]">
            <Library className="h-5 w-5" />
            <span>Моя медиатека</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="flex h-7 items-center gap-1 rounded-full bg-[#1DB954]/15 px-2.5 text-[11px] font-semibold text-[#1DB954] hover:bg-[#1DB954]/25 transition-colors"
              title="Авто-перенос плейлиста из Spotify"
            >
              <Import className="h-3.5 w-3.5" />
              <span>Spotify</span>
            </button>
            <button
              type="button"
              onClick={() => setCreating((v) => !v)}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#b3b3b3] hover:bg-[#1f1f1f] hover:text-white transition-colors"
              title="Создать плейлист"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        {creating && (
          <form onSubmit={handleCreate} className="px-2 pb-2">
            <input
              autoFocus
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setCreating(false);
              }}
              placeholder="Название плейлиста..."
              className="w-full rounded bg-[#242424] px-2.5 py-1.5 text-xs text-white placeholder-[#727272] border border-white/15 focus:border-[#1DB954] focus:outline-none"
            />
          </form>
        )}

        <div className="flex-1 overflow-y-auto space-y-0.5 pr-0.5">
          {/* Liked Songs */}
          <button
            type="button"
            onClick={() => navigate({ view: 'liked' })}
            className={`flex w-full items-center gap-3 rounded-md p-2 text-left transition-colors ${
              current?.view === 'liked' ? 'bg-[#282828]' : 'hover:bg-[#1a1a1a]'
            }`}
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded bg-gradient-to-br from-[#450af5] to-[#c4efd9]">
              <Heart className="h-5 w-5 fill-white text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-white">Любимые треки</div>
              <div className="truncate text-xs text-[#b3b3b3] tabular-nums">
                Плейлист · {likedTracks.length} трек.
              </div>
            </div>
          </button>

          {/* Offline Cache */}
          <button
            type="button"
            onClick={() => navigate({ view: 'offline' })}
            className={`flex w-full items-center gap-3 rounded-md p-2 text-left transition-colors ${
              current?.view === 'offline' ? 'bg-[#282828]' : 'hover:bg-[#1a1a1a]'
            }`}
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded bg-[#006450] text-[#1DB954]">
              <Download className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-white">Оффлайн-кэш</div>
              <div className="truncate text-xs text-[#b3b3b3] tabular-nums">
                Локально · {offlineCount} трек.
              </div>
            </div>
          </button>

          {/* History */}
          <button
            type="button"
            onClick={() => navigate({ view: 'history' })}
            className={`flex w-full items-center gap-3 rounded-md p-2 text-left transition-colors ${
              current?.view === 'history' ? 'bg-[#282828]' : 'hover:bg-[#1a1a1a]'
            }`}
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded bg-[#242424] text-[#b3b3b3]">
              <Clock className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-white">История</div>
              <div className="truncate text-xs text-[#b3b3b3] tabular-nums">
                Недавние · {history.length} трек.
              </div>
            </div>
          </button>

          {playlists.length > 0 && <div className="my-2 h-px bg-white/8 mx-2" />}

          {/* User Playlists */}
          {playlists.map((pl) => {
            const active = current?.view === 'playlist' && current.playlistId === pl.id;
            const thumb = pl.coverUrl || pl.tracks[0]?.artworkUrl;
            const thumbSrc = getArtworkSrc(proxyPort, thumb);

            return (
              <div
                key={pl.id}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setMenu({ x: e.clientX, y: e.clientY, playlistId: pl.id, name: pl.name });
                }}
                className={`group flex w-full items-center gap-3 rounded-md p-2 transition-colors cursor-pointer ${
                  active ? 'bg-[#282828]' : 'hover:bg-[#1a1a1a]'
                }`}
                onClick={() => {
                  if (editingId !== pl.id) {
                    navigate({ view: 'playlist', playlistId: pl.id });
                  }
                }}
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded bg-[#242424] text-[#b3b3b3]">
                  {thumbSrc ? (
                    <img src={thumbSrc} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <ListMusic className="h-5 w-5" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  {editingId === pl.id ? (
                    <input
                      autoFocus
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onBlur={() => void handleRenameSubmit(pl.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleRenameSubmit(pl.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className="w-full rounded bg-[#181818] px-1.5 py-0.5 text-sm text-white border border-[#1DB954] focus:outline-none"
                    />
                  ) : (
                    <div className={`truncate text-sm font-medium ${active ? 'text-[#1DB954]' : 'text-white'}`}>
                      {pl.name}
                    </div>
                  )}
                  <div className="truncate text-xs text-[#b3b3b3] tabular-nums">
                    Плейлист · {pl.tracks.length} трек.
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {menu && (
        <ContextMenu x={menu.x} y={menu.y} items={menuItems} onClose={() => setMenu(null)} />
      )}

      <SpotifyImportModal open={importOpen} onClose={() => setImportOpen(false)} />
    </aside>
  );
};
