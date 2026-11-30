import {
  REFRESH_FENCE_ID,
  REFRESH_FENCE_MARGIN_M,
  REFRESH_FENCE_MARGIN_RATIO,
  REFRESH_FENCE_MAX_M,
  REFRESH_FENCE_MIN_M,
} from '../constants';
import { distanceMeters, type LatLng } from '../geo';

export interface WatchedPin extends LatLng {
  pinId: string;
  radiusM: number;
  label: string;
}

/** The same shape as expo-location's `LocationRegion`. */
export interface Region extends LatLng {
  identifier: string;
  radius: number;
  notifyOnEnter: boolean;
  notifyOnExit: boolean;
}

export interface FenceSelection {
  /** The regions to pass to `startGeofencingAsync`, including the refresh fence if there is one. */
  regions: Region[];
  /** Pin IDs being monitored. */
  monitoredPinIds: string[];
  /** Present only when there are more watches than the OS allows regions. */
  refreshFence?: Region;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const toRegion = (w: WatchedPin): Region => ({
  identifier: w.pinId,
  latitude: w.latitude,
  longitude: w.longitude,
  radius: w.radiusM,
  notifyOnEnter: true,
  notifyOnExit: true,
});

/**
 * Picks which watched pins the OS should monitor, given its region limit
 * (DESIGN.md §8.3).
 *
 * - If all the watches fit within `limit`, all of them are monitored.
 * - Otherwise, the `limit - 1` pins whose radius edge is nearest are monitored,
 *   plus a refresh fence centered on the user. Its radius is the distance to
 *   the nearest edge of an unmonitored pin, minus a safety margin. The user
 *   can't reach an unmonitored pin without first leaving the refresh fence,
 *   which triggers a new selection, and the margin leaves time for the OS's
 *   delayed exit report.
 */
export function selectFences(
  position: LatLng,
  watches: readonly WatchedPin[],
  limit: number,
): FenceSelection {
  if (limit < 2) throw new Error('limit must be at least 2');

  if (watches.length <= limit) {
    const regions = watches.map(toRegion);
    return { regions, monitoredPinIds: watches.map((w) => w.pinId) };
  }

  const ranked = watches
    .map((w) => ({ w, edge: distanceMeters(position, w) - w.radiusM }))
    .sort((a, b) => a.edge - b.edge || a.w.pinId.localeCompare(b.w.pinId));

  const chosen = ranked.slice(0, limit - 1);
  const nearestUnmonitoredEdge = ranked[limit - 1]!.edge;
  const margin = Math.max(REFRESH_FENCE_MARGIN_M, nearestUnmonitoredEdge * REFRESH_FENCE_MARGIN_RATIO);

  const refreshFence: Region = {
    identifier: REFRESH_FENCE_ID,
    latitude: position.latitude,
    longitude: position.longitude,
    radius: clamp(nearestUnmonitoredEdge - margin, REFRESH_FENCE_MIN_M, REFRESH_FENCE_MAX_M),
    notifyOnEnter: false,
    notifyOnExit: true,
  };

  return {
    regions: [...chosen.map((c) => toRegion(c.w)), refreshFence],
    monitoredPinIds: chosen.map((c) => c.w.pinId),
    refreshFence,
  };
}

/** Pins the user is inside right now. Used when fences are registered, to record `registered-inside` without alerting. */
export function pinsContaining(position: LatLng, watches: readonly WatchedPin[]): string[] {
  return watches.filter((w) => distanceMeters(position, w) <= w.radiusM).map((w) => w.pinId);
}
