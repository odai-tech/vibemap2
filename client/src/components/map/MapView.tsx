import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import maplibregl from 'maplibre-gl';
import { MapPin } from 'lucide-react';
import { useStore, setState, getState, flyTo } from '@/state/store';
import { selectPin } from '@/state/actions';
import { buildMapStyle } from './mapStyles';
import { VibeMarker } from './VibeMarker';
import { CATEGORY_META } from '@shared/vibes';
import { setMapInstance } from '@/lib/mapRef';
import type { PinSummary } from '@shared/types';

export const DEFAULT_CENTER: [number, number] = [-122.418, 37.781]; // lng, lat
export const DEFAULT_ZOOM = 13.5;

const MapCtx = createContext<maplibregl.Map | null>(null);

/* Phones pay for antialiasing and big tile caches in frames and battery. */
export const IS_PHONE =
  typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse) and (max-width: 820px)').matches;

/** The live MapLibre instance — available to anything rendered inside <MapView>. */
export function useMapInstance(): maplibregl.Map | null {
  return useContext(MapCtx);
}

function reportBbox(map: maplibregl.Map) {
  const b = map.getBounds();
  setState({ bbox: `${b.getWest()},${b.getSouth()},${b.getEast()},${b.getNorth()}` });
}

/** Keeps the sunset heatmap layer in sync with pins + toggle, surviving style swaps. */
function useHeatLayer(map: maplibregl.Map | null) {
  const enabled = useStore((s) => s.heatmap);
  const pins = useStore((s) => s.pins);
  const mapStyle = useStore((s) => s.mapStyle);

  useEffect(() => {
    if (!map) return;

    const data: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: enabled
        ? Object.values(pins).map((p) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
            properties: { weight: Math.min(1, 0.25 + p.attendees * 0.12) },
          }))
        : [],
    };

    const sync = () => {
      try {
        const src = map.getSource('vibe-heat') as maplibregl.GeoJSONSource | undefined;
        if (!enabled) {
          if (map.getLayer('vibe-heat')) map.removeLayer('vibe-heat');
          if (src) map.removeSource('vibe-heat');
          return;
        }
        if (src) {
          src.setData(data);
          return;
        }
        map.addSource('vibe-heat', { type: 'geojson', data });
        map.addLayer({
          id: 'vibe-heat',
          type: 'heatmap',
          source: 'vibe-heat',
          paint: {
            'heatmap-weight': ['get', 'weight'],
            'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 10, 1.5, 16, 3.4],
            'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 10, 34, 16, 70],
            'heatmap-color': [
              'interpolate',
              ['linear'],
              ['heatmap-density'],
              0,
              'rgba(8,12,24,0)',
              0.12,
              'rgba(43,84,134,0.45)',
              0.3,
              'rgba(34,211,238,0.6)',
              0.5,
              'rgba(255,180,92,0.75)',
              0.72,
              'rgba(255,106,60,0.85)',
              1,
              'rgba(255,236,214,0.95)',
            ],
            'heatmap-opacity': 0.9,
          },
        });
      } catch {
        /* style mid-swap — the styledata listener below retries */
      }
    };

    sync();
    map.on('styledata', sync);
    return () => {
      map.off('styledata', sync);
    };
  }, [map, enabled, pins, mapStyle]);
}

function AtmosphereGlow({ map }: { map: maplibregl.Map | null }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!map) return;
    const update = () => {
      const el = ref.current;
      if (!el) return;
      const z = map.getZoom();
      const opacity = z < 4.5 ? 1 : Math.max(0, 1 - (z - 4.5) / 1.5);
      if (opacity <= 0.02) {
        el.style.display = 'none';
        return;
      }
      const lat = (map.getCenter().lat * Math.PI) / 180;
      const r = (512 * 2 ** z) / (2 * Math.PI * Math.max(0.3, Math.cos(lat)));
      const h = map.getContainer().clientHeight;
      const f = h / 2 / Math.tan((36.87 * Math.PI) / 360);
      const d = f + r;
      const size = ((f * r) / Math.sqrt(d * d - r * r)) * 2 - 2;
      el.style.display = '';
      el.style.width = `${size}px`;
      el.style.height = `${size}px`;
      el.style.opacity = `${opacity}`;
    };
    update();
    map.on('move', update);
    map.on('resize', update);
    return () => {
      map.off('move', update);
      map.off('resize', update);
    };
  }, [map]);

  return <div ref={ref} className="atmosphere-glow" style={{ display: 'none' }} aria-hidden />;
}

function RadarSweep() {
  const phase = useStore((s) => s.radar.phase);
  if (phase !== 'scanning') return null;
  return (
    <div className="absolute inset-0 z-[450] pointer-events-none flex items-center justify-center" aria-hidden>
      <div className="relative w-[420px] h-[420px] max-w-[88vw] max-h-[88vw]">
        <div className="radar-sweep inset-0 absolute" />
        <div className="radar-ring inset-0" />
        <div className="radar-ring inset-0" style={{ animationDelay: '0.45s' }} />
        <div className="radar-ring inset-0" style={{ animationDelay: '0.9s' }} />
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-2.5 h-2.5 rounded-full bg-radar shadow-[0_0_18px_#22D3EE]" />
        </div>
      </div>
      <p className="absolute bottom-[30%] text-xs font-display font-bold tracking-[0.25em] uppercase text-radar">
        Reading the vibe…
      </p>
    </div>
  );
}

function CreateCrosshair() {
  const creating = useStore((s) => s.creating);
  if (!creating) return null;
  return (
    <div className="absolute inset-0 z-[460] pointer-events-none flex items-center justify-center" aria-hidden>
      <div className="relative -translate-y-5">
        <div className="crosshair-bob">
          <div className="w-11 h-11 rounded-full gradient-brand shadow-[0_0_30px_rgba(255,106,60,0.6)] flex items-center justify-center">
            <MapPin size={22} className="text-white relative z-10" />
          </div>
        </div>
        <div className="absolute left-1/2 -bottom-2 -translate-x-1/2 w-2 h-2 rounded-full bg-accent/90 shadow-[0_0_12px_rgba(255,106,60,0.8)]" />
      </div>
    </div>
  );
}

interface PinCluster {
  key: string;
  lat: number;
  lng: number;
  pins: PinSummary[];
  hasLive: boolean;
}

function ClusterMarker({ cluster, zoom }: { cluster: PinCluster; zoom: number }) {
  const map = useMapInstance();
  const el = useMemo(() => document.createElement('div'), []);

  useEffect(() => {
    if (!map) return;
    const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
      .setLngLat([cluster.lng, cluster.lat])
      .addTo(map);
    const onClick = (e: MouseEvent) => {
      e.stopPropagation();
      flyTo(cluster.lat, cluster.lng, Math.min(16, Math.max(14.8, zoom + 2.2)));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        flyTo(cluster.lat, cluster.lng, Math.min(16, Math.max(14.8, zoom + 2.2)));
      }
    };
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.setAttribute('aria-label', `${cluster.pins.length} vibes clustered here — zoom in`);
    el.addEventListener('click', onClick);
    el.addEventListener('keydown', onKey);
    return () => {
      el.removeEventListener('click', onClick);
      el.removeEventListener('keydown', onKey);
      marker.remove();
    };
  }, [map, el, cluster.lat, cluster.lng, cluster.pins.length, zoom]);

  const colors = [...new Set(cluster.pins.map((p) => CATEGORY_META[p.category].color))].slice(0, 3);
  return createPortal(
    <div className="cluster-marker">
      <span className="flex items-center -space-x-1">
        {colors.map((c) => (
          <span key={c} className="w-2.5 h-2.5 rounded-full ring-1 ring-ink" style={{ background: c }} />
        ))}
      </span>
      <span className="tabular-nums">{cluster.pins.length}</span>
      {cluster.hasLive && <span className="w-1.5 h-1.5 rounded-full bg-live shadow-[0_0_8px_#3DDC97]" />}
    </div>,
    el,
  );
}

function UserLocationMarker({ coords }: { coords: { lat: number; lng: number } }) {
  const map = useMapInstance();
  const el = useMemo(() => document.createElement('div'), []);

  useEffect(() => {
    if (!map) return;
    el.setAttribute('aria-label', 'Your location');
    const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
      .setLngLat([coords.lng, coords.lat])
      .addTo(map);
    return () => {
      marker.remove();
    };
  }, [map, el, coords.lat, coords.lng]);

  return createPortal(<div className="user-beacon" />, el);
}

export function MapView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);

  const pins = useStore((s) => s.pins);
  const filterCategory = useStore((s) => s.filterCategory);
  const filterType = useStore((s) => s.filterType);
  const liveOnly = useStore((s) => s.liveOnly);
  const searchQuery = useStore((s) => s.searchQuery);
  const selectedPinId = useStore((s) => s.selectedPinId);
  const userLocation = useStore((s) => s.userLocation);
  const mapStyle = useStore((s) => s.mapStyle);
  const flyTarget = useStore((s) => s.flyTo);
  const lastFly = useRef(0);
  const styleRef = useRef(mapStyle);
  const [view, setView] = useState<{ w: number; s: number; e: number; n: number; zoom: number } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const m = new maplibregl.Map({
      container: el,
      style: buildMapStyle(getState().mapStyle),
      center: DEFAULT_CENTER,
      zoom: 1.1,
      attributionControl: { compact: true },
      maxPitch: 70,
      fadeDuration: 180,
      canvasContextAttributes: { antialias: !IS_PHONE, powerPreference: 'high-performance' },
      maxTileCacheSize: IS_PHONE ? 60 : 200,
      refreshExpiredTiles: false,
    });
    m.touchZoomRotate.enableRotation();
    const onZoom = () => wrapRef.current?.classList.toggle('far-out', m.getZoom() < 4.5);
    onZoom();
    m.on('zoom', onZoom);
    const syncView = () => {
      const b = m.getBounds();
      setView({ w: b.getWest(), s: b.getSouth(), e: b.getEast(), n: b.getNorth(), zoom: m.getZoom() });
    };
    syncView();
    m.on('moveend', () => {
      reportBbox(m);
      syncView();
    });
    m.on('click', () => {
      const s = getState();
      if (!s.creating && s.selectedPinId) selectPin(null);
    });
    if ((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV) {
      (window as unknown as { __map?: maplibregl.Map }).__map = m;
    }
    setMapInstance(m);
    setMap(m);
    reportBbox(m);
    m.flyTo({
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      duration: 3400,
      curve: 1.3,
    });
    const ro = new ResizeObserver(() => m.resize());
    ro.observe(el);

    return () => {
      ro.disconnect();
      setMapInstance(null);
      setMap(null);
      m.remove();
    };
  }, []);

  useEffect(() => {
    if (!map || styleRef.current === mapStyle) return;
    styleRef.current = mapStyle;
    map.setStyle(buildMapStyle(mapStyle), { diff: false });
  }, [map, mapStyle]);

  useEffect(() => {
    if (!map || !flyTarget || flyTarget.ts === lastFly.current) return;
    lastFly.current = flyTarget.ts;
    const zoom = flyTarget.zoom ?? map.getZoom();
    map.flyTo({
      center: [flyTarget.lng, flyTarget.lat],
      zoom,
      pitch: zoom >= 15 ? 46 : 0,
      bearing: 0,
      duration: 2000,
      curve: 1.5,
    });
  }, [map, flyTarget]);

  useHeatLayer(map);

  /* Filtered pins in viewport + smart grid clustering at wider zooms (< 14.5). */
  const { singles, clusters } = useMemo(() => {
    const all = Object.values(pins);
    const query = searchQuery.trim().toLowerCase();
    if (view && view.zoom < 4.5) return { singles: [] as PinSummary[], clusters: [] as PinCluster[] };

    const box = view
      ? (() => {
          const padX = (view.e - view.w) * 0.5;
          const padY = (view.n - view.s) * 0.5;
          return { w: view.w - padX, e: view.e + padX, s: view.s - padY, n: view.n + padY };
        })()
      : null;

    const visible = all.filter((p) => {
      if (filterCategory !== 'ALL' && p.category !== filterCategory) return false;
      if (filterType !== 'ALL' && p.type !== filterType) return false;
      if (liveOnly && !p.live) return false;
      if (box && p.id !== selectedPinId) {
        if (p.lat < box.s || p.lat > box.n) return false;
        if (box.e - box.w < 360 && (p.lng < box.w || p.lng > box.e)) return false;
      }
      if (query) {
        const hay = `${p.title} ${p.description} ${p.tags.join(' ')} ${CATEGORY_META[p.category].label} ${p.author.name} ${p.author.handle}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    const zoom = view?.zoom ?? DEFAULT_ZOOM;
    if (zoom >= 14.5 || visible.length <= 2) {
      return { singles: visible, clusters: [] as PinCluster[] };
    }

    // Cell width ~60px at current zoom: 360 deg / (512 * 2^zoom / 60)
    const cellDeg = (360 * 60) / (512 * 2 ** zoom);
    const buckets = new Map<string, PinSummary[]>();
    const singlesOut: PinSummary[] = [];

    for (const p of visible) {
      if (p.id === selectedPinId) {
        singlesOut.push(p);
        continue;
      }
      const gx = Math.floor(p.lng / cellDeg);
      const gy = Math.floor(p.lat / cellDeg);
      const key = `${gx},${gy}`;
      const list = buckets.get(key) ?? [];
      list.push(p);
      buckets.set(key, list);
    }

    const clustersOut: PinCluster[] = [];
    for (const [key, list] of buckets) {
      if (list.length === 1) {
        singlesOut.push(list[0]);
      } else {
        const lat = list.reduce((s, p) => s + p.lat, 0) / list.length;
        const lng = list.reduce((s, p) => s + p.lng, 0) / list.length;
        clustersOut.push({
          key,
          lat,
          lng,
          pins: list,
          hasLive: list.some((p) => p.live),
        });
      }
    }
    return { singles: singlesOut, clusters: clustersOut };
  }, [pins, filterCategory, filterType, liveOnly, searchQuery, view, selectedPinId]);

  /* Lift a tapped marker clear of the bottom sheet instead of leaving it under. */
  useEffect(() => {
    if (!map || !selectedPinId) return;
    const pin = pins[selectedPinId];
    if (!pin) return;
    const pt = map.project([pin.lng, pin.lat]);
    const h = map.getContainer().clientHeight;
    const limit = h * (IS_PHONE ? 0.42 : 0.62);
    if (pt.y <= limit) return;
    map.easeTo({ offset: [0, limit - pt.y], duration: 420, essential: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, selectedPinId]);

  const zoom = view?.zoom ?? DEFAULT_ZOOM;

  return (
    <div ref={wrapRef} className="absolute inset-0 map-space">
      <div ref={containerRef} className="w-full h-full" />
      <AtmosphereGlow map={map} />
      <MapCtx.Provider value={map}>
        {map && userLocation && <UserLocationMarker coords={userLocation} />}
        {map && clusters.map((c) => <ClusterMarker key={c.key} cluster={c} zoom={zoom} />)}
        {map && singles.map((pin) => <VibeMarker key={pin.id} pin={pin} selected={pin.id === selectedPinId} />)}
      </MapCtx.Provider>
      <RadarSweep />
      <CreateCrosshair />
    </div>
  );
}
