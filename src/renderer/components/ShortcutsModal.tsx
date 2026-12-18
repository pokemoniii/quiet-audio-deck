import React, { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';
import { useLibraryStore } from '../store/useLibraryStore';

interface ShortcutItem {
  keys: string[];
  label: string;
}

interface ShortcutGroup {
  title: string;
  items: ShortcutItem[];
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Воспроизведение',
    items: [
      { keys: ['Space'], label: 'Воспроизвести / Пауза' },
      { keys: ['←', '/', '→'], label: 'Перемотка на −5 / +5 секунд' },
      { keys: ['Shift', '←', '/', '→'], label: 'Предыдущий / следующий трек (также Ctrl+←/→)' },
      { keys: ['Ctrl', '↑', '/', '↓'], label: 'Громкость +5% / −5%' },
      { keys: ['M'], label: 'Выключить / включить звук' },
      { keys: ['S'], label: 'Перемешать очередь (Shuffle)' },
      { keys: ['R'], label: 'Режим повтора (Выкл / Все / Один)' },
    ],
  },
  {
    title: 'Навигация и интерфейс',
    items: [
      { keys: ['Ctrl', 'K'], label: 'Фокус на поиск (также /)' },
      { keys: ['Ctrl', 'F'], label: 'Фильтр внутри плейлиста' },
      { keys: ['Alt', '←', '/', '→'], label: 'Назад / вперёд по истории' },
      { keys: ['Q'], label: 'Показать / скрыть очередь' },
      { keys: ['L'], label: 'Показать / скрыть текст песни' },
      { keys: ['?'], label: 'Показать список горячих клавиш' },
    ],
  },
];

export const ShortcutsModal: React.FC = () => {
  const showShortcutsModal = useLibraryStore((s) => s.showShortcutsModal);
  const setShowShortcutsModal = useLibraryStore((s) => s.setShowShortcutsModal);

  useEffect(() => {
    if (!showShortcutsModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setShowShortcutsModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [showShortcutsModal, setShowShortcutsModal]);

  if (!showShortcutsModal) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setShowShortcutsModal(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-modal-title"
        className="animate-modal-enter w-full max-w-lg rounded-xl bg-[#1f1f1f] p-6 text-white shadow-[0_24px_48px_rgba(0,0,0,0.75)] border border-white/10"
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1DB954]/15 text-[#1DB954]">
              <Keyboard className="h-4 w-4" />
            </span>
            <h2 id="shortcuts-modal-title" className="text-lg font-bold tracking-tight">
              Горячие клавиши
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowShortcutsModal(false)}
            aria-label="Закрыть окно горячих клавиш"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#b3b3b3] hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-5 max-h-[65vh] overflow-y-auto pr-1">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title}>
              <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#b3b3b3]">
                {group.title}
              </h3>
              <div className="space-y-1.5">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-4 rounded-md bg-white/[0.03] px-3 py-2"
                  >
                    <span className="text-sm text-[#eaeaea]">{item.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) =>
                        k === '/' ? (
                          <span key={`${item.label}-${idx}`} className="text-xs text-[#727272] px-0.5">
                            /
                          </span>
                        ) : (
                          <kbd
                            key={`${item.label}-${idx}`}
                            className="inline-flex min-w-[26px] items-center justify-center rounded bg-[#2a2a2a] px-2 py-0.5 text-[11px] font-semibold text-white border border-white/15 shadow-sm"
                          >
                            {k}
                          </kbd>
                        ),
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 flex justify-end border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={() => setShowShortcutsModal(false)}
            className="rounded-full bg-[#282828] px-5 py-1.5 text-sm font-semibold text-white hover:bg-[#333333] transition-colors"
          >
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
};
