import type { WatchedPin } from '@wayside/shared';

/**
 * Test data for the M0 geofence spike, placed along the route that
 * scripts/geofence/walk.mjs drives north from DEMO_ROUTE_START in Cupertino, CA.
 * The scripts and the app must stay in sync, so both keep these numbers.
 */
export const DEMO_LONGITUDE = -122.0322;
export const DEMO_ROUTE_START = { latitude: 37.32, longitude: DEMO_LONGITUDE };

export const DEMO_PINS: WatchedPin[] = [
  { pinId: 'demo-coffee', label: 'Coffee spot', latitude: 37.328, longitude: DEMO_LONGITUDE, radiusM: 200 },
  { pinId: 'demo-mural', label: 'Street mural', latitude: 37.336, longitude: DEMO_LONGITUDE, radiusM: 100 },
  { pinId: 'demo-view', label: 'Viewpoint', latitude: 37.346, longitude: DEMO_LONGITUDE, radiusM: 500 },
];

/**
 * 30 extra pins every 1 km north of the route. Together with the demo pins
 * they exceed iOS's 20-region limit, so the refresh fence is used
 * (DESIGN.md §8.3). The "long" route drives through them.
 */
export const DECOY_PINS: WatchedPin[] = Array.from({ length: 30 }, (_, i) => ({
  pinId: `decoy-${String(i + 1).padStart(2, '0')}`,
  label: `Decoy ${i + 1}`,
  latitude: 37.36 + (i * 1000) / 111_195,
  longitude: DEMO_LONGITUDE,
  radiusM: 200,
}));
