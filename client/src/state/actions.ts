import { api, ApiError } from '@/lib/api';
import { connectWs, disconnectWs } from '@/lib/ws';
import {
  flyTo,
  getState,
  removePin,
  resetStore,
  setBrowserAlerts,
  setState,
  toast,
  upsertPins,
  type ExploreWhen,
  type ReportDraft,
  type Tab,
} from './store';
import type { CreatePinBody, PersonCard, PinSummary, RegisterBody, ReportReason, UpdatePinBody } from '@shared/types';

function applyDeepLink(): void {
  const params = new URLSearchParams(window.location.search);
  const pinId = params.get('pin');
  const userId = params.get('user');
  if (pinId) {
    const pin = getState().pins[pinId];
    if (pin) openPinFromList(pin);
    else setState({ selectedPinId: pinId });
  } else if (userId) {
    setState({ viewProfileId: userId });
  }
}

/* ---------------- boot & auth ---------------- */

export async function boot(): Promise<void> {
  try {
    const { user, unread, unreadDm } = await api.me();
    setState((s) => ({ boot: 'ready', me: user, unread, dm: { ...s.dm, unread: unreadDm } }));
    connectWs();
    await refreshPins();
    applyDeepLink();
  } catch {
    setState({ boot: 'guest' });
  }
}

async function enter(user: Awaited<ReturnType<typeof api.me>>['user'], greeting: string): Promise<void> {
  setState({ boot: 'ready', me: user });
  connectWs();
  await refreshPins();
  applyDeepLink();
  const { unread, unreadDm } = await api.me().catch(() => ({ unread: 0, unreadDm: 0 }));
  setState((s) => ({ unread, dm: { ...s.dm, unread: unreadDm } }));
  toast(greeting, 'success');
}

export async function loginDemo(): Promise<void> {
  const { user } = await api.demo();
  await enter(user, `Welcome back, ${user.name.split(' ')[0]} — the city is live`);
}

export async function login(email: string, password: string): Promise<void> {
  const { user } = await api.login(email, password);
  await enter(user, `Good to see you, ${user.name.split(' ')[0]}`);
}

export async function register(body: RegisterBody): Promise<void> {
  const { user } = await api.register(body);
  await enter(user, 'Welcome to VibeMap — drop your first pin');
}

export async function logout(): Promise<void> {
  await api.logout().catch(() => undefined);
  disconnectWs();
  resetStore();
}

/* ---------------- pins ---------------- */

export async function refreshPins(): Promise<void> {
  try {
    const { pins } = await api.pins();
    setState(() => {
      const map: Record<string, PinSummary> = {};
      for (const p of pins) map[p.id] = p;
      return { pins: map };
    });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) setState({ boot: 'guest' });
  }
}

export function selectPin(pinId: string | null): void {
  setState({ selectedPinId: pinId, creating: false });
  const url = new URL(window.location.href);
  if (pinId) url.searchParams.set('pin', pinId);
  else url.searchParams.delete('pin');
  url.searchParams.delete('user');
  window.history.replaceState(null, '', url.pathname + url.search);
}

export function openPinFromList(pin: PinSummary): void {
  setState({ tab: 'map', profileOpen: false, viewProfileId: null, selectedPinId: pin.id });
  const url = new URL(window.location.href);
  url.searchParams.set('pin', pin.id);
  url.searchParams.delete('user');
  window.history.replaceState(null, '', url.pathname + url.search);
  // Offset south so the bottom sheet doesn't cover the marker.
  flyTo(pin.lat - 0.0022, pin.lng, 15.5);
}

export async function createPin(body: CreatePinBody): Promise<PinSummary> {
  const { pin } = await api.createPin(body);
  upsertPins([pin]);
  setState({ draftLocation: null, creating: false, selectedPinId: pin.id });
  invalidateExplore();
  toast('Pin dropped — you are hosting', 'success');
  return pin;
}

export async function updatePin(pinId: string, body: UpdatePinBody): Promise<PinSummary> {
  const { pin } = await api.updatePin(pinId, body);
  upsertPins([pin]);
  setState({ editingPinId: null });
  invalidateExplore();
  toast('Pin updated', 'success');
  return pin;
}

export async function joinPin(pinId: string): Promise<void> {
  const { pin } = await api.joinPin(pinId);
  upsertPins([pin]);
  invalidateExplore();
}

export async function leavePin(pinId: string): Promise<void> {
  const { pin } = await api.leavePin(pinId);
  upsertPins([pin]);
  invalidateExplore();
}

export async function deletePin(pinId: string): Promise<void> {
  await api.deletePin(pinId);
  removePin(pinId);
  invalidateExplore();
  toast('Pin removed', 'info');
}

export async function sharePin(pin: PinSummary): Promise<void> {
  const url = new URL(window.location.href);
  url.search = `?pin=${encodeURIComponent(pin.id)}`;
  const shareUrl = url.toString();
  if (navigator.share) {
    try {
      await navigator.share({ title: pin.title, text: `Check out "${pin.title}" on VibeMap`, url: shareUrl });
      return;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(shareUrl);
    toast('Pin link copied to clipboard', 'success');
  } catch {
    toast('Could not copy link', 'error');
  }
}

/* ---------------- radar ---------------- */

export async function runRadar(): Promise<void> {
  const { bbox, radar } = getState();
  if (!bbox || radar.phase === 'scanning') return;
  setState({ radar: { phase: 'scanning', report: null } });
  const started = Date.now();
  try {
    const { report } = await api.radar(bbox);
    // Let the sweep animation breathe even when the engine is instant.
    const minSweep = 1700;
    const wait = Math.max(0, minSweep - (Date.now() - started));
    setTimeout(() => setState({ radar: { phase: 'done', report } }), wait);
  } catch {
    setState({ radar: { phase: 'idle', report: null } });
    toast('Radar failed — try again', 'error');
  }
}

export function dismissRadar(): void {
  setState({ radar: { phase: 'idle', report: null } });
}

/* ---------------- explore / people / friends ---------------- */

export function invalidateExplore(): void {
  setState((s) => ({ explore: { ...s.explore, loadedAt: 0 } }));
}

function currentOrigin(): { lat: number; lng: number } | null {
  const { userLocation, bbox } = getState();
  if (userLocation) return userLocation;
  if (!bbox) return null;
  const [w, s, e, n] = bbox.split(',').map(Number);
  if ([w, s, e, n].some((v) => !Number.isFinite(v))) return null;
  return { lat: (s + n) / 2, lng: (w + e) / 2 };
}

export async function loadExplore(when?: ExploreWhen): Promise<void> {
  const s = getState();
  const target = when ?? s.explore.when;
  if (when === undefined && s.explore.loadedAt > Date.now() - 45_000) return;
  setState({ explore: { ...s.explore, when: target, loading: true } });
  try {
    const { items } = await api.explore(target, currentOrigin());
    setState({ explore: { when: target, items, loading: false, loadedAt: Date.now() } });
  } catch {
    setState((cur) => ({ explore: { ...cur.explore, loading: false } }));
  }
}

export async function loadPeople(force = false): Promise<void> {
  const s = getState();
  if (!force && s.people.loadedAt > Date.now() - 45_000) return;
  setState({ people: { ...s.people, loading: true } });
  try {
    const [{ people }, friends] = await Promise.all([api.people(), api.friends()]);
    setState({ people: { cards: people, loading: false, loadedAt: Date.now() }, friends });
  } catch {
    setState((cur) => ({ people: { ...cur.people, loading: false } }));
  }
}

export async function wave(card: PersonCard): Promise<void> {
  const { state: newState } = await api.wave(card.user.id);
  setState((s) => ({
    people: {
      ...s.people,
      cards: s.people.cards.map((c) => (c.user.id === card.user.id ? { ...c, friendState: newState } : c)),
    },
  }));
  if (newState === 'friends') toast(`You and ${card.user.name.split(' ')[0]} are connected`, 'success');
  else toast(`Waved at ${card.user.name.split(' ')[0]}`, 'success');
  void loadPeople(true);
}

export async function respondToWave(userId: string, accept: boolean): Promise<void> {
  await api.respond(userId, accept);
  if (accept) toast('New friend added', 'success');
  await loadPeople(true);
}

export async function unfriendOrCancel(userId: string, label: string): Promise<void> {
  await api.unfriend(userId);
  toast(label, 'info');
  await loadPeople(true);
}

/* ---------------- profile & my vibes ---------------- */

export async function loadMyPins(): Promise<void> {
  setState((s) => ({ myPins: { ...s.myPins, loading: true } }));
  try {
    const { hosted, joined } = await api.myPins();
    setState({ myPins: { hosted, joined, loading: false } });
  } catch {
    setState((s) => ({ myPins: { ...s.myPins, loading: false } }));
  }
}

export async function toggleBrowserAlerts(enable: boolean): Promise<void> {
  if (!enable) {
    setBrowserAlerts(false);
    toast('Browser alerts paused', 'info');
    return;
  }
  if (!('Notification' in window)) {
    toast('Notifications are not supported in this browser', 'error');
    return;
  }
  if (Notification.permission === 'granted') {
    setBrowserAlerts(true);
    toast('Live browser alerts enabled', 'success');
    return;
  }
  if (Notification.permission === 'denied') {
    toast('Notifications are blocked in your browser site settings', 'error');
    return;
  }
  const perm = await Notification.requestPermission();
  if (perm === 'granted') {
    setBrowserAlerts(true);
    toast('Live browser alerts enabled', 'success');
  } else {
    setBrowserAlerts(false);
    toast('Notification permission not granted', 'info');
  }
}

export function triggerBrowserAlert(title: string, body: string): void {
  if (!getState().browserAlerts) return;
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  if (!document.hidden) return;
  try {
    new Notification(title, { body, icon: '/icon-192.png' });
  } catch {
    /* ignore in unsupported contexts */
  }
}

/* ---------------- trust & safety ---------------- */

export async function loadBlocks(): Promise<void> {
  try {
    const { blocks } = await api.blocks();
    setState({ blocks });
  } catch {
    /* ignore */
  }
}

export async function blockUser(userId: string, name: string): Promise<void> {
  await api.blockUser(userId);
  setState((s) => ({
    viewProfileId: s.viewProfileId === userId ? null : s.viewProfileId,
    dm:
      s.dm.withUser?.id === userId
        ? { ...s.dm, open: false, withUser: null, threads: s.dm.threads.filter((t) => t.user.id !== userId) }
        : { ...s.dm, threads: s.dm.threads.filter((t) => t.user.id !== userId) },
  }));
  invalidateExplore();
  await Promise.all([refreshPins(), loadPeople(true), loadBlocks()]);
  toast(`Blocked ${name.split(' ')[0]}`, 'info');
}

export async function unblockUser(userId: string, name: string): Promise<void> {
  await api.unblockUser(userId);
  setState((s) => ({ blocks: s.blocks.filter((b) => b.id !== userId) }));
  invalidateExplore();
  await Promise.all([refreshPins(), loadPeople(true)]);
  toast(`Unblocked ${name.split(' ')[0]}`, 'success');
}

export function openReport(draft: ReportDraft): void {
  setState({ reportDraft: draft });
}

export function closeReport(): void {
  setState({ reportDraft: null });
}

export async function submitReport(reason: ReportReason, details: string): Promise<void> {
  const draft = getState().reportDraft;
  if (!draft) return;
  const res = await api.report({ targetType: draft.targetType, targetId: draft.targetId, reason, details });
  if (res.hiddenPinId) removePin(res.hiddenPinId);
  setState({ reportDraft: null });
  invalidateExplore();
  toast('Report submitted — thank you for keeping VibeMap safe', 'success');
}

/* ---------------- notifications ---------------- */

export async function loadNotifications(): Promise<void> {
  const { notifications } = await api.notifications();
  setState({ notifications, notifLoaded: true });
}

export async function markAllRead(): Promise<void> {
  await api.markRead().catch(() => undefined);
  setState((s) => ({
    unread: 0,
    notifications: s.notifications.map((n) => ({ ...n, read: true })),
  }));
}

/* ---------------- profiles ---------------- */

export function openProfile(userId: string): void {
  setState({ viewProfileId: userId });
}

export function closeProfile(): void {
  setState({ viewProfileId: null });
}

/* ---------------- ui ---------------- */

export function setTab(tab: Tab): void {
  setState({ tab, profileOpen: false });
  if (tab === 'explore') void loadExplore();
  if (tab === 'people') void loadPeople();
  if (tab === 'activity') void loadNotifications();
}

export function startCreating(): void {
  setState({ creating: true, selectedPinId: null, tab: 'map', draftLocation: null, editingPinId: null });
}

export function startEditingPin(pinId: string): void {
  setState({ editingPinId: pinId, creating: false, draftLocation: null });
}

export function cancelCreating(): void {
  setState({ creating: false, draftLocation: null, editingPinId: null });
}

export function locateMe(): void {
  if (!('geolocation' in navigator)) {
    toast('Location is not available in this browser', 'error');
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      setState({ userLocation: { lat: latitude, lng: longitude } });
      flyTo(latitude, longitude, 15);
      invalidateExplore();
      void api.beacon(latitude, longitude).catch(() => undefined);
    },
    () => toast('Could not get your location', 'error'),
    { enableHighAccuracy: true, timeout: 8000 },
  );
}
