import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';

export interface ContextMenuItem {
  label: string;
  icon?: React.ReactNode;
  danger?: boolean;
  divider?: boolean;
  onClick?: () => void;
  children?: ContextMenuItem[];
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({ x, y, items, onClose }) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const [openSubIdx, setOpenSubIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const clampedX = Math.min(x, window.innerWidth - rect.width - 12);
    const clampedY = Math.min(y, window.innerHeight - rect.height - 12);
    setPos({ left: Math.max(8, clampedX), top: Math.max(8, clampedY) });
  }, [x, y]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      style={{ left: pos.left, top: pos.top }}
      className="animate-menu-pop fixed z-50 min-w-[210px] rounded-md bg-[#282828] p-1 text-sm text-white shadow-[0_16px_28px_rgba(0,0,0,0.6)] border border-white/10"
    >
      {items.map((item, idx) => {
        if (item.divider) {
          return <div key={idx} className="my-1 h-px bg-white/10" />;
        }
        const hasChildren = Boolean(item.children && item.children.length > 0);
        return (
          <div
            key={idx}
            className="relative"
            onMouseEnter={() => setOpenSubIdx(hasChildren ? idx : null)}
          >
            <button
              type="button"
              onClick={() => {
                if (hasChildren) return;
                item.onClick?.();
                onClose();
              }}
              className={`flex w-full items-center justify-between gap-3 rounded px-3 py-2 text-left text-[13px] transition-colors ${
                item.danger
                  ? 'text-red-400 hover:bg-white/10'
                  : 'text-[#eaeaea] hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                {item.icon && <span className="text-[#b3b3b3]">{item.icon}</span>}
                <span className="truncate">{item.label}</span>
              </span>
              {hasChildren && <ChevronRight className="h-4 w-4 text-[#b3b3b3] shrink-0" />}
            </button>

            {hasChildren && openSubIdx === idx && (
              <div className="animate-menu-pop absolute left-full top-0 ml-1 min-w-[190px] max-h-[260px] overflow-y-auto rounded-md bg-[#282828] p-1 shadow-[0_16px_28px_rgba(0,0,0,0.6)] border border-white/10">
                {item.children!.map((sub, sIdx) => (
                  <button
                    key={sIdx}
                    type="button"
                    onClick={() => {
                      sub.onClick?.();
                      onClose();
                    }}
                    className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-[13px] text-[#eaeaea] hover:bg-white/10 hover:text-white"
                  >
                    <span className="truncate">{sub.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
