import { describe, expect, it } from 'vitest';
import {
  distanceMeters,
  pinsContaining,
  REFRESH_FENCE_ID,
  REFRESH_FENCE_MAX_M,
  REFRESH_FENCE_MIN_M,
  selectFences,
  type LatLng,
  type WatchedPin,
} from '../src';

const ORIGIN: LatLng = { latitude: 37.3349, longitude: -122.009 };

/** A point `meters` north of the origin (1° of latitude ≈ 111,195 m). */
const north = (meters: number): LatLng => ({
  latitude: ORIGIN.latitude + meters / 111_195,
  longitude: ORIGIN.longitude,
});

const pin = (id: string, metersNorth: number, radiusM = 200): WatchedPin => ({
  pinId: id,
  radiusM,
  label: id,
  ...north(metersNorth),
});

describe('distanceMeters', () => {
  it('is about 111 km per degree of latitude', () => {
    expect(distanceMeters(ORIGIN, north(1000))).toBeCloseTo(1000, -1);
  });
});

describe('selectFences', () => {
  it('monitors everything without a refresh fence when watches fit within the limit', () => {
    const watches = [pin('a', 500), pin('b', 5000)];
    const sel = selectFences(ORIGIN, watches, 20);
    expect(sel.refreshFence).toBeUndefined();
    expect(sel.monitoredPinIds).toEqual(['a', 'b']);
    expect(sel.regions).toHaveLength(2);
  });

  it('uses exactly `limit` regions: limit-1 nearest-edge pins plus the refresh fence', () => {
    const watches = Array.from({ length: 30 }, (_, i) => pin(`p${i}`, (i + 1) * 1000));
    const sel = selectFences(ORIGIN, watches, 20);
    expect(sel.regions).toHaveLength(20);
    expect(sel.monitoredPinIds).toEqual(Array.from({ length: 19 }, (_, i) => `p${i}`));
    expect(sel.regions.at(-1)?.identifier).toBe(REFRESH_FENCE_ID);
  });

  it('ranks by distance to the radius edge, not to the center', () => {
    // 'big' is farther away but has a 3 km radius, so its edge is closer.
    const watches = [
      pin('near', 1500, 100),
      pin('big', 3500, 3000),
      pin('far', 2000, 100),
      pin('farther', 9000, 100),
    ];
    const sel = selectFences(ORIGIN, watches, 3);
    expect(sel.monitoredPinIds).toEqual(['big', 'near']);
  });

  it('sizes the refresh fence inside the nearest unmonitored edge, minus a margin', () => {
    const watches = Array.from({ length: 25 }, (_, i) => pin(`p${i}`, (i + 1) * 1000, 200));
    const sel = selectFences(ORIGIN, watches, 20);
    // The first unmonitored pin is p19 at 20 km with a 200 m radius → edge 19.8 km.
    // Margin = max(300 m, 10% × 19.8 km) = 1.98 km → radius ≈ 17.82 km.
    expect(sel.refreshFence!.radius).toBeCloseTo(17_820, -1);
    expect(sel.refreshFence).toMatchObject({ notifyOnEnter: false, notifyOnExit: true });

    for (const w of watches.filter((x) => !sel.monitoredPinIds.includes(x.pinId))) {
      expect(distanceMeters(ORIGIN, w) - w.radiusM).toBeGreaterThanOrEqual(sel.refreshFence!.radius - 1);
    }
  });

  it('keeps at least a 300 m margin for nearby unmonitored pins', () => {
    // 19 pins 1–2 km away fill the monitored slots; the first unmonitored pin's edge is at 2.8 km.
    const watches = [
      ...Array.from({ length: 19 }, (_, i) => pin(`n${i}`, 1000 + i * 50, 200)),
      pin('next', 3000, 200),
      pin('far', 9000, 200),
    ];
    const sel = selectFences(ORIGIN, watches, 20);
    expect(sel.refreshFence!.radius).toBeCloseTo(2800 - 300, -1);
  });

  it('clamps the refresh fence radius', () => {
    const dense = Array.from({ length: 25 }, (_, i) => pin(`d${i}`, i * 10, 200));
    expect(selectFences(ORIGIN, dense, 20).refreshFence!.radius).toBe(REFRESH_FENCE_MIN_M);

    const sparse = Array.from({ length: 3 }, (_, i) => pin(`s${i}`, (i + 1) * 200_000));
    expect(selectFences(ORIGIN, sparse, 2).refreshFence!.radius).toBe(REFRESH_FENCE_MAX_M);
  });

  it('breaks ties by pinId so the result is deterministic', () => {
    const watches = [pin('b', 1000), pin('a', 1000), pin('c', 1000)];
    expect(selectFences(ORIGIN, watches, 2).monitoredPinIds).toEqual(['a']);
  });

  it('rejects a limit below 2', () => {
    expect(() => selectFences(ORIGIN, [], 1)).toThrow();
  });
});

describe('pinsContaining', () => {
  it('returns pins whose radius contains the position', () => {
    const watches = [pin('in', 150, 200), pin('edge', 199, 200), pin('out', 500, 200)];
    expect(pinsContaining(ORIGIN, watches)).toEqual(['in', 'edge']);
  });
});
