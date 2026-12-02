import { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import {
  Bell,
  Compass,
  Crown,
  Flame,
  HeartHandshake,
  LogOut,
  PartyPopper,
  Pencil,
  ShieldBan,
  Sparkles,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { INTEREST_POOL, type PinSummary, type UserStats } from '@shared/types';
import { api } from '@/lib/api';
import { timeUntil } from '@/lib/format';
import { useStore, setState, toast } from '@/state/store';
import {
  loadBlocks,
  loadMyPins,
  logout,
  openPinFromList,
  toggleBrowserAlerts,
  unblockUser,
} from '@/state/actions';
import { Sheet } from '@/components/ui/Sheet';
import { Avatar } from '@/components/ui/Avatar';
import { CategoryChip, GhostButton, GradientButton, Switch, Verified } from '@/components/ui/bits';

interface Badge {
  id: string;
  label: string;
  hint: string;
  icon: LucideIcon;
  earned: (s: UserStats) => boolean;
}

const BADGES: Badge[] = [
  { id: 'first', label: 'First Vibe', hint: 'Join your first pin', icon: Sparkles, earned: (s) => s.joined >= 1 },
  { id: 'butterfly', label: 'Social Butterfly', hint: 'Join 5 vibes', icon: PartyPopper, earned: (s) => s.joined >= 5 },
  { id: 'host', label: 'Host', hint: 'Host your first vibe', icon: Crown, earned: (s) => s.hosted >= 1 },
  { id: 'magnet', label: 'Crowd Magnet', hint: 'Host 3 vibes', icon: Flame, earned: (s) => s.hosted >= 3 },
  { id: 'connector', label: 'Connector', hint: 'Make 3 friends', icon: HeartHandshake, earned: (s) => s.friends >= 3 },
  { id: 'explorer', label: 'Scene Explorer', hint: 'Try 4 categories', icon: Compass, earned: (s) => s.categories >= 4 },
];

export function ProfilePanel() {
  const open = useStore((s) => s.profileOpen);
  const me = useStore((s) => s.me);
  const myPins = useStore((s) => s.myPins);
  const blocks = useStore((s) => s.blocks);
  const browserAlerts = useStore((s) => s.browserAlerts);

  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [bioDraft, setBioDraft] = useState('');
  const [statusDraft, setStatusDraft] = useState('');
  const [interests, setInterests] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !me) return;
    setNameDraft(me.name);
    setBioDraft(me.bio);
    setStatusDraft(me.statusLine);
    void loadMyPins();
    void loadBlocks();
  }, [open, me?.id]);

  if (!me) return null;
  const draft = interests ?? me.interests;
  const dirty = interests !== null && JSON.stringify(interests) !== JSON.stringify(me.interests);

  const toggleInterest = (i: string) => {
    setInterests((cur) => {
      const base = cur ?? me.interests;
      return base.includes(i) ? base.filter((x) => x !== i) : base.length < 12 ? [...base, i] : base;
    });
  };

  const saveProfileDetails = async () => {
    const trimmedName = nameDraft.trim();
    if (trimmedName.length < 2) {
      toast('Name must be at least 2 characters', 'error');
      return;
    }
    setSaving(true);
    try {
      const { user } = await api.updateMe({
        name: trimmedName,
        bio: bioDraft.trim(),
        statusLine: statusDraft.trim(),
      });
      setState({ me: user });
      setEditing(false);
      toast('Profile saved', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  const saveInterests = async () => {
    if (!interests || interests.length < 3) {
      toast('Keep at least 3 interests', 'error');
      return;
    }
    setSaving(true);
    try {
      const { user } = await api.updateMe({ interests });
      setState({ me: user });
      setInterests(null);
      toast('Profile updated — recommendations will follow', 'success');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onClose={() => setState({ profileOpen: false })} label="Your profile" height="tall">
      <div className="px-5 pb-6 relative">
        <div className="flex justify-end gap-1.5 mb-1">
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            aria-label={editing ? 'Cancel editing profile' : 'Edit profile'}
            className="w-8 h-8 rounded-full glass flex items-center justify-center text-mist hover:text-frost cursor-pointer transition-colors"
          >
            {editing ? <X size={14} /> : <Pencil size={14} />}
          </button>
          <button
            type="button"
            onClick={() => setState({ profileOpen: false })}
            aria-label="Close profile"
            className="w-8 h-8 rounded-full glass flex items-center justify-center text-mist hover:text-frost cursor-pointer transition-colors"
          >
            <X size={14} />
          </button>
        </div>

        {/* Header */}
        <div className="flex flex-col items-center text-center pb-5">
          <Avatar id={me.id} name={me.name} size="xl" className="shadow-[0_0_36px_rgba(255,106,60,0.3)]" />
          <h2 className="mt-3 font-display font-bold text-xl flex items-center gap-1.5">
            {me.name} {me.verified && <Verified size={17} />}
          </h2>
          <p className="text-sm text-mist">@{me.handle}</p>
          {me.statusLine && <p className="mt-1 text-xs text-accent2 italic">“{me.statusLine}”</p>}
          {me.bio && <p className="mt-1.5 text-[13px] text-mist max-w-[300px] leading-relaxed">{me.bio}</p>}
        </div>

        {editing && (
          <div className="glass rounded-2xl p-4 mb-5 space-y-3">
            <SectionLabel>Edit profile</SectionLabel>
            <input
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              maxLength={40}
              placeholder="Display name"
              aria-label="Display name"
              className="w-full bg-ink/55 border border-line rounded-xl px-3.5 py-2.5 text-sm text-frost outline-none focus:border-accent/50"
            />
            <input
              value={statusDraft}
              onChange={(e) => setStatusDraft(e.target.value)}
              maxLength={80}
              placeholder="Status line (e.g. Free for coffee after 6)"
              aria-label="Status line"
              className="w-full bg-ink/55 border border-line rounded-xl px-3.5 py-2.5 text-sm text-frost outline-none focus:border-accent/50"
            />
            <textarea
              value={bioDraft}
              onChange={(e) => setBioDraft(e.target.value)}
              maxLength={200}
              rows={2}
              placeholder="Short bio…"
              aria-label="Bio"
              className="w-full bg-ink/55 border border-line rounded-xl px-3.5 py-2.5 text-sm text-frost outline-none focus:border-accent/50 resize-none"
            />
            <GradientButton onClick={() => void saveProfileDetails()} loading={saving} className="w-full !py-2.5">
              Save profile
            </GradientButton>
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-3 gap-2.5 mb-5">
          <StatCard value={me.stats.joined} label="Vibes joined" />
          <StatCard value={me.stats.hosted} label="Hosted" />
          <StatCard value={me.stats.friends} label="Friends" />
        </div>

        {/* My active vibes */}
        {(myPins.hosted.length > 0 || myPins.joined.length > 0) && (
          <div className="mb-5 space-y-2">
            <SectionLabel>Your active vibes ({myPins.hosted.length + myPins.joined.length})</SectionLabel>
            {myPins.hosted.map((pin) => (
              <MyPinRow key={pin.id} pin={pin} badge="Host" />
            ))}
            {myPins.joined.map((pin) => (
              <MyPinRow key={pin.id} pin={pin} badge="Joined" />
            ))}
          </div>
        )}

        {/* Badges */}
        <SectionLabel>Badges</SectionLabel>
        <div className="grid grid-cols-3 gap-2.5 mb-5">
          {BADGES.map((b) => {
            const earned = b.earned(me.stats);
            const Icon = b.icon;
            return (
              <div
                key={b.id}
                title={b.hint}
                className={clsx(
                  'rounded-2xl p-3 flex flex-col items-center text-center gap-1.5 border transition-colors',
                  earned ? 'bg-accent/10 border-accent/30' : 'glass opacity-45',
                )}
              >
                <Icon size={19} className={earned ? 'text-accent2' : 'text-faint'} />
                <p className="text-[10px] font-bold leading-tight">{b.label}</p>
                {!earned && <p className="text-[9px] text-faint leading-tight">{b.hint}</p>}
              </div>
            );
          })}
        </div>

        {/* Browser Alerts */}
        <div className="glass rounded-2xl p-3.5 mb-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Bell size={16} className="text-accent2 shrink-0" />
            <div>
              <p className="text-sm font-semibold">Live browser alerts</p>
              <p className="text-[11px] text-mist">Notify on DMs &amp; waves while tab is hidden.</p>
            </div>
          </div>
          <Switch checked={browserAlerts} onChange={(v) => void toggleBrowserAlerts(v)} label="Live browser alerts" />
        </div>

        {/* Interests */}
        <SectionLabel>
          Your interests <span className="normal-case tracking-normal text-faint">(drives your matches)</span>
        </SectionLabel>
        <div className="flex flex-wrap gap-1.5 mb-3">
          {INTEREST_POOL.map((i) => {
            const active = draft.includes(i);
            return (
              <button
                key={i}
                type="button"
                onClick={() => toggleInterest(i)}
                className={clsx(
                  'rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-all duration-200 border',
                  active ? 'bg-accent/20 border-accent/50 text-accent2' : 'glass text-mist hover:text-frost',
                )}
              >
                {i}
              </button>
            );
          })}
        </div>
        {dirty && (
          <GradientButton onClick={() => void saveInterests()} loading={saving} className="w-full mb-5">
            Save interests
          </GradientButton>
        )}

        {/* Blocked Users */}
        {blocks.length > 0 && (
          <div className="mb-5">
            <SectionLabel>Blocked users ({blocks.length})</SectionLabel>
            <div className="space-y-2">
              {blocks.map((b) => (
                <div key={b.id} className="glass rounded-2xl p-3 flex items-center gap-3">
                  <ShieldBan size={15} className="text-rose-300 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate">{b.name}</p>
                    <p className="text-[11px] text-mist truncate">@{b.handle}</p>
                  </div>
                  <GhostButton onClick={() => void unblockUser(b.id, b.name)} className="!px-3 !py-1.5 text-xs">
                    Unblock
                  </GhostButton>
                </div>
              ))}
            </div>
          </div>
        )}

        <GhostButton onClick={() => void logout()} className="w-full mt-2">
          <span className="flex items-center justify-center gap-2 text-rose-300/90">
            <LogOut size={15} /> Sign out
          </span>
        </GhostButton>
      </div>
    </Sheet>
  );
}

function MyPinRow({ pin, badge }: { pin: PinSummary; badge: string }) {
  return (
    <button
      type="button"
      onClick={() => openPinFromList(pin)}
      className="w-full glass rounded-2xl p-3 flex items-center gap-3 cursor-pointer text-left hover:border-white/25 transition-colors"
    >
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold truncate">{pin.title}</p>
        <p className="text-[11px] text-mist mt-0.5 flex items-center gap-2">
          <span>{timeUntil(pin.startsAt, pin.live)}</span>
          <span className="flex items-center gap-1">
            <Users size={11} /> {pin.attendees}
          </span>
        </p>
      </div>
      <span className="text-[10px] font-bold uppercase tracking-wider text-accent2">{badge}</span>
      <CategoryChip category={pin.category} small />
    </button>
  );
}

function StatCard({ value, label }: { value: number; label: string }) {
  return (
    <div className="glass rounded-2xl p-3.5 text-center">
      <p className="font-display font-bold text-2xl text-gradient">{value}</p>
      <p className="text-[10px] text-mist font-semibold mt-0.5">{label}</p>
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="text-[10px] font-display font-bold uppercase tracking-[0.2em] text-faint mb-2">{children}</p>;
}
