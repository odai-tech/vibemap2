import { useMemo, useState } from 'react';
import { clsx } from 'clsx';
import { Check, Compass, MapPin, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import { VIBE_CATEGORIES, type VibeCategory } from '@shared/types';
import { useStore, type ExploreWhen } from '@/state/store';
import { invalidateExplore, loadExplore, openPinFromList, setTab } from '@/state/actions';
import { timeUntil } from '@/lib/format';
import { CATEGORY_META } from '@shared/vibes';
import { Sheet } from '@/components/ui/Sheet';
import { CoverArt } from '@/components/ui/CoverArt';
import { MatchRing, ReasonChip, EmptyState, RowSkeleton } from '@/components/ui/bits';

const WHEN_OPTIONS: Array<[ExploreWhen, string]> = [
  ['now', 'Live now'],
  ['today', 'Today'],
  ['week', 'This week'],
  ['all', 'Everything'],
];

export function ExplorePanel() {
  const open = useStore((s) => s.tab === 'explore');
  const { when, items, loading } = useStore((s) => s.explore);
  const [cat, setCat] = useState<VibeCategory | 'ALL'>('ALL');
  const [openSeatsOnly, setOpenSeatsOnly] = useState(false);

  const filtered = useMemo(() => {
    return items.filter(({ pin }) => {
      if (cat !== 'ALL' && pin.category !== cat) return false;
      if (openSeatsOnly && pin.capacity !== null && pin.attendees >= pin.capacity) return false;
      return true;
    });
  }, [items, cat, openSeatsOnly]);

  return (
    <Sheet open={open} onClose={() => setTab('map')} label="For you" height="tall">
      <div className="px-5 pb-6">
        <div className="mb-1 flex items-center justify-between gap-2">
          <h2 className="font-display font-bold text-2xl">For you</h2>
          <div className="flex items-center gap-2">
            <span className="hidden xs:flex items-center gap-1 text-[10px] font-semibold text-faint">
              <ShieldCheck size={12} className="text-emerald-400/80" /> Private ranking
            </span>
            <button
              type="button"
              onClick={() => {
                invalidateExplore();
                void loadExplore(when);
              }}
              aria-label="Refresh recommendations"
              className="w-7 h-7 rounded-full glass flex items-center justify-center text-mist hover:text-frost cursor-pointer"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
        <p className="text-sm text-mist mb-4">Matched to your interests, friends, proximity, and timing — no ad model.</p>

        {/* When filter */}
        <div className="flex gap-1.5 mb-2.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {WHEN_OPTIONS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => void loadExplore(value)}
              className={clsx(
                'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-all duration-200 border',
                when === value ? 'gradient-brand text-white border-transparent' : 'glass text-mist hover:text-frost',
              )}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setOpenSeatsOnly((v) => !v)}
            className={clsx(
              'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-all duration-200 border',
              openSeatsOnly ? 'bg-accent/20 border-accent/50 text-accent2' : 'glass text-mist hover:text-frost',
            )}
          >
            Open seats
          </button>
        </div>

        {/* Category chips */}
        <div className="flex gap-1.5 mb-4 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => setCat('ALL')}
            className={clsx(
              'shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer border',
              cat === 'ALL' ? 'bg-white/15 border-white/25 text-frost' : 'glass text-mist hover:text-frost',
            )}
          >
            All
          </button>
          {VIBE_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(cat === c ? 'ALL' : c)}
              className={clsx(
                'shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer border',
                cat === c ? 'text-ink' : 'glass text-mist hover:text-frost',
              )}
              style={cat === c ? { background: CATEGORY_META[c].color, borderColor: CATEGORY_META[c].color } : undefined}
            >
              {CATEGORY_META[c].label}
            </button>
          ))}
        </div>

        {loading && items.length === 0 ? (
          <RowSkeleton count={4} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Compass size={24} />}
            title="Nothing matches yet"
            hint="Try a wider time window or clear filters — or drop your own pin."
          />
        ) : (
          <div className="space-y-2.5">
            {filtered.map(({ pin, match, reasons, distanceKm }) => (
              <button
                key={pin.id}
                type="button"
                onClick={() => openPinFromList(pin)}
                className="w-full text-left glass rounded-2xl p-3 flex items-center gap-3 cursor-pointer transition-all duration-200 hover:border-accent/40 hover:bg-accent/5"
              >
                <CoverArt category={pin.category} cover={pin.cover} className="w-14 h-14 rounded-xl shrink-0" iconSize={36} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="font-display font-bold text-sm truncate">{pin.title}</p>
                    {pin.joined && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-live/15 text-live px-1.5 py-0.5 text-[9px] font-bold shrink-0">
                        <Check size={9} /> In
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-mist mt-0.5 flex items-center gap-1.5 flex-wrap">
                    <span className={pin.live ? 'text-rose-300 font-semibold' : ''}>{timeUntil(pin.startsAt, pin.live)}</span>
                    <span className="text-faint">·</span>
                    <span style={{ color: CATEGORY_META[pin.category].color }}>{CATEGORY_META[pin.category].label}</span>
                    <span className="text-faint">·</span>
                    <span className="flex items-center gap-0.5">
                      <Users size={11} /> {pin.attendees}
                    </span>
                    {distanceKm !== undefined && (
                      <>
                        <span className="text-faint">·</span>
                        <span className="flex items-center gap-0.5 text-faint">
                          <MapPin size={10} /> {distanceKm < 1 ? `${Math.round(distanceKm * 1000)}m` : `${distanceKm}km`}
                        </span>
                      </>
                    )}
                  </p>
                  <div className="flex gap-1 mt-1.5 flex-wrap">
                    {reasons.slice(0, 2).map((r) => (
                      <ReasonChip key={r}>{r}</ReasonChip>
                    ))}
                  </div>
                </div>
                <MatchRing value={match} />
              </button>
            ))}
          </div>
        )}
      </div>
    </Sheet>
  );
}
