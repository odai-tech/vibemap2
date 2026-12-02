import { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { BellOff, CheckCheck, Hand, HeartHandshake, Sparkles, UserPlus, type LucideIcon } from 'lucide-react';
import type { NotificationKind } from '@shared/types';
import { ago } from '@/lib/format';
import { useStore } from '@/state/store';
import { markAllRead, openPinFromList, openProfile, selectPin, setTab } from '@/state/actions';
import { Sheet } from '@/components/ui/Sheet';
import { Avatar } from '@/components/ui/Avatar';
import { EmptyState, RowSkeleton } from '@/components/ui/bits';

const KIND_META: Record<NotificationKind, { icon: LucideIcon; color: string; bg: string }> = {
  wave: { icon: Hand, color: '#FFB45C', bg: 'rgba(255,180,92,0.15)' },
  join: { icon: UserPlus, color: '#34D399', bg: 'rgba(52,211,153,0.14)' },
  accept: { icon: HeartHandshake, color: '#F472B6', bg: 'rgba(244,114,182,0.14)' },
  system: { icon: Sparkles, color: '#22D3EE', bg: 'rgba(34,211,238,0.12)' },
};

export function ActivityPanel() {
  const open = useStore((s) => s.tab === 'activity');
  const notifications = useStore((s) => s.notifications);
  const loaded = useStore((s) => s.notifLoaded);
  const unread = useStore((s) => s.unread);
  const pins = useStore((s) => s.pins);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  useEffect(() => {
    if (!open || unread === 0) return;
    const timer = setTimeout(() => void markAllRead(), 1500);
    return () => clearTimeout(timer);
  }, [open, unread]);

  const shown = filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  return (
    <Sheet open={open} onClose={() => setTab('map')} label="Activity" height="tall">
      <div className="px-5 pb-6">
        <div className="flex items-center justify-between gap-2 mb-1">
          <h2 className="font-display font-bold text-2xl">Activity</h2>
          {unread > 0 && (
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="flex items-center gap-1 text-xs font-semibold text-accent2 hover:text-white cursor-pointer"
            >
              <CheckCheck size={14} /> Mark all read
            </button>
          )}
        </div>
        <p className="text-sm text-mist mb-3">Waves, joins, and everything happening around you.</p>

        <div className="flex gap-1.5 mb-4">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={clsx(
              'rounded-full px-3.5 py-1.5 text-xs font-semibold border cursor-pointer',
              filter === 'all' ? 'gradient-brand text-white border-transparent' : 'glass text-mist hover:text-frost',
            )}
          >
            All ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('unread')}
            className={clsx(
              'rounded-full px-3.5 py-1.5 text-xs font-semibold border cursor-pointer',
              filter === 'unread' ? 'gradient-brand text-white border-transparent' : 'glass text-mist hover:text-frost',
            )}
          >
            Unread ({unread})
          </button>
        </div>

        {!loaded ? (
          <RowSkeleton count={4} />
        ) : shown.length === 0 ? (
          <EmptyState
            icon={<BellOff size={24} />}
            title={filter === 'unread' ? 'All caught up' : 'All quiet for now'}
            hint={
              filter === 'unread'
                ? 'No unread notifications right now.'
                : 'Join a vibe or wave at someone — activity finds the active.'
            }
          />
        ) : (
          <div className="space-y-2">
            {shown.map((n) => {
              const meta = KIND_META[n.kind] ?? KIND_META.system;
              const Icon = meta.icon;
              const clickable = !!n.pin;
              return (
                <div
                  key={n.id}
                  className={clsx(
                    'rounded-2xl p-3 flex items-start gap-3 transition-colors duration-200 border',
                    !n.read ? 'bg-accent/8 border-accent/25' : 'glass',
                    clickable && 'hover:border-accent/40',
                  )}
                >
                  <span
                    className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                    style={{ background: meta.bg, color: meta.color }}
                  >
                    <Icon size={16} />
                  </span>
                  <button
                    type="button"
                    disabled={!clickable}
                    onClick={() => {
                      if (!n.pin) return;
                      const pinObj = pins[n.pin.id];
                      if (pinObj) openPinFromList(pinObj);
                      else {
                        setTab('map');
                        selectPin(n.pin.id);
                      }
                    }}
                    className={clsx('flex-1 min-w-0 text-left', clickable ? 'cursor-pointer' : 'cursor-default')}
                  >
                    <span className="block text-[13px] text-frost/95 leading-snug">{n.body}</span>
                    <span className="block text-[10px] text-faint mt-0.5">{ago(n.createdAt)} ago</span>
                  </button>
                  {n.actor && (
                    <button
                      type="button"
                      onClick={() => openProfile(n.actor!.id)}
                      aria-label={`View ${n.actor.name}'s profile`}
                      className="cursor-pointer rounded-full hover:scale-105 transition-transform shrink-0"
                    >
                      <Avatar id={n.actor.id} name={n.actor.name} size="sm" />
                    </button>
                  )}
                  {!n.read && <span className="w-2 h-2 rounded-full gradient-brand mt-1.5 shrink-0" aria-label="Unread" />}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Sheet>
  );
}
