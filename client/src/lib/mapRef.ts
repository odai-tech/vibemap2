/**
 * Neutral holder for the live MapLibre instance.
 *
 * Kept out of MapView on purpose: the socket handlers need the map to place
 * effects, and importing MapView from ws.ts would close an
 * actions -> ws -> MapView -> actions cycle. This module imports nothing but a
 * type, so anyone can read it.
 */

import type maplibregl from 'maplibre-gl';

let current: maplibregl.Map | null = null;

export function setMapInstance(map: maplibregl.Map | null): void {
  current = map;
}

/** The current map, or null before it mounts. For use outside the React tree. */
export function getMapInstance(): maplibregl.Map | null {
  return current;
}
