import { useEffect, useMemo, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { MessageCircle, Radio, Search, X, Zap } from 'lucide-react';
import { useStore, setState } from '@/state/store';
import { openMessages } from '@/lib/dm';
import { Avatar } from '@/components/ui/Avatar';
import { PIN_TYPES, VIBE_CATEGORIES } from '@shared/types';
import { CATEGORY_META, TYPE_META } from '@shared/vibes';

export function TopBar() {
  const me = useStore((s) => s.me);
  const online = useStore((s) => s.online);
  const dmUnread = useStore((s) => s.dm.unread);
  const pins = useStore((s) => s.pins);
  const searchQuery = useStore((s) => s.searchQuery);
  const filterCategory = useStore((s) => s.filterCategory);
  const filterType = useStore((s) => s.filterType);
  const liveOnly = useStore((s) => s.liveOnly);
  const [searchOpen, setSearchOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if ((e.key === '/' && !inInput) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        setSearchOpen(true);
        requestAnimationFrame(() => inputRef.current?.focus());
      } else if (e.key === 'Escape' && document.activeElement === inputRef.current) {
        if (searchQuery) setState({ searchQuery: '' });
        else inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchQuery]);

  const matchCount = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return Object.values(pins).filter((p) => {
      if (filterCategory !== 'ALL' && p.category !== filterCategory) return false;
      if (filterType !== 'ALL' && p.type !== filterType) return false;
      if (liveOnly && !p.live) return false;
      if (q) {
        const hay = `${p.title} ${p.description} ${p.tags.join(' ')} ${CATEGORY_META[p.category].label} ${p.author.name} ${p.author.handle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).length;
  }, [pins, filterCategory, filterType, liveOnly, searchQuery]);

  const hasFilters = filterCategory !== 'ALL' || filterType !== 'ALL' || liveOnly || searchQuery.trim().length > 0;

  return (
    <div className="absolute top-0 inset-x-0 z-[500] pointer-events-none">
      <div className="px-3 md:px-5 space-y-2.5 pt-safe px-safe">
        {/* Bar */}
        <div className="glass-strong rounded-2xl pl-3 pr-2 py-2 flex items-center gap-3 max-w-3xl mx-auto pointer-events-auto shadow-xl shadow-black/30">
          <button
            type="button"
            className="flex items-center gap-2 cursor-pointer shrink-0"
            onClick={() => setState({ searchQuery: '', filterCategory: 'ALL', filterType: 'ALL', liveOnly: false })}
            aria-label="VibeMap home — reset filters"
          >
            <span className="w-8 h-8 rounded-xl gradient-brand flex items-center justify-center shadow-[0_0_18px_rgba(255,106,60,0.45)]">
              <Zap size={16} className="text-white fill-white relative z-10" />
            </span>
            <span className={clsx('font-display font-bold text-lg tracking-tight', searchOpen && 'hidden sm:inline')}>
              VibeMap
            </span>
          </button>

          {/* Search */}
          <div className={clsx('flex items-center gap-2 flex-1 min-w-0', !searchOpen && 'justify-end sm:justify-start')}>
            <div
              className={clsx(
                'flex items-center gap-2 glass-well rounded-xl px-3 transition-all duration-200 focus-within:border-accent/40',
                searchOpen ? 'flex-1 py-2' : 'flex-none sm:flex-1 py-2',
              )}
            >
              <Search size={15} className="text-mist shrink-0" />
              <input
                ref={inputRef}
                value={searchQuery}
                onChange={(e) => setState({ searchQuery: e.target.value })}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setSearchOpen(false)}
                placeholder="Search vibes, tags, people… (/)"
                aria-label="Search the map"
                className={clsx(
                  'bg-transparent outline-none text-sm text-frost placeholder-faint min-w-0',
                  searchOpen ? 'w-full' : 'w-0 sm:w-full',
                )}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setState({ searchQuery: '' })}
                  className="text-mist hover:text-frost cursor-pointer"
                  aria-label="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Presence + profile */}
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={clsx(
                'items-center gap-1.5 text-[11px] font-semibold text-mist glass-well rounded-full px-2.5 py-1.5',
                searchOpen ? 'hidden md:flex' : 'hidden xs:flex sm:flex',
              )}
              title={`${online} live users · ${matchCount} matching vibes`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-live shadow-[0_0_8px_#3DDC97]" />
              {online} live · {matchCount}
            </span>
            <button
              type="button"
              onClick={() => openMessages()}
              aria-label={dmUnread > 0 ? `Messages, ${dmUnread} unread` : 'Messages'}
              className="relative w-9 h-9 rounded-xl glass-well flex items-center justify-center text-mist hover:text-frost cursor-pointer transition-colors"
            >
              <MessageCircle size={17} />
              {dmUnread > 0 && (
                <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full gradient-brand text-white text-[9px] font-bold flex items-center justify-center">
                  <span className="relative z-10">{dmUnread > 9 ? '9+' : dmUnread}</span>
                </span>
              )}
            </button>
            {me && (
              <button
                type="button"
                onClick={() => setState({ profileOpen: true })}
                className="cursor-pointer rounded-full transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-accent"
                aria-label="Open profile"
              >
                <Avatar id={me.id} name={me.name} size="sm" />
              </button>
            )}
          </div>
        </div>

        {/* Category + quick filters */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 max-w-3xl mx-auto pointer-events-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => setState({ liveOnly: !liveOnly })}
            className={clsx(
              'shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-200 cursor-pointer border flex items-center gap-1.5',
              liveOnly ? 'bg-live/20 border-live/60 text-live shadow-lg' : 'glass text-mist hover:text-frost',
            )}
          >
            <Radio size={12} className={liveOnly ? 'animate-pulse' : ''} /> Live now
          </button>

          <button
            type="button"
            onClick={() => {
              const order = ['ALL', ...PIN_TYPES] as const;
              const next = order[(order.indexOf(filterType) + 1) % order.length];
              setState({ filterType: next });
            }}
            className={clsx(
              'shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-200 cursor-pointer border',
              filterType !== 'ALL' ? 'bg-accent/20 border-accent/60 text-accent2' : 'glass text-mist hover:text-frost',
            )}
            title="Cycle pin type filter"
          >
            {filterType === 'ALL' ? 'All types' : `${TYPE_META[filterType].label}s`}
          </button>

          <FilterChip active={filterCategory === 'ALL'} onClick={() => setState({ filterCategory: 'ALL' })} color="#FFB45C">
            All vibes
          </FilterChip>
          {VIBE_CATEGORIES.map((cat) => (
            <FilterChip
              key={cat}
              active={filterCategory === cat}
              onClick={() => setState({ filterCategory: filterCategory === cat ? 'ALL' : cat })}
              color={CATEGORY_META[cat].color}
            >
              {CATEGORY_META[cat].label}
            </FilterChip>
          ))}
          {hasFilters && (
            <button
              type="button"
              onClick={() => setState({ searchQuery: '', filterCategory: 'ALL', filterType: 'ALL', liveOnly: false })}
              className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-semibold glass text-rose-300 hover:text-white cursor-pointer transition-colors"
            >
              Clear
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  color,
  children,
}: {
  active: boolean;
  onClick: () => void;
  color: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        'shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-200 cursor-pointer border flex items-center gap-1.5',
        active ? 'text-ink shadow-lg' : 'glass text-mist hover:text-frost',
      )}
      style={active ? { background: color, borderColor: color } : undefined}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: active ? '#05070B' : color }} />
      {children}
    </button>
  );
}
