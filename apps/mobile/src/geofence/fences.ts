import * as Location from 'expo-location';
import { Platform } from 'react-native';
import {
  distanceMeters,
  reduceFenceEvent,
  REGION_LIMIT,
  selectFences,
  type FenceState,
  type LatLng,
  type WatchedPin,
} from '@wayside/shared';
import { GEOFENCE_TASK, KEEPALIVE_TASK } from './constants';
import { showNearbyAlert } from './notify';
import { geofenceStore } from './store';

const POSITION_TIMEOUT_MS = 8000;
const LAST_KNOWN_MAX_AGE_MS = 5 * 60 * 1000;

/**
 * Serializes read-modify-write on fence states. Geofence events can arrive
 * close together, and two handlers mustn't overwrite each other's changes.
 */
let statesQueue: Promise<unknown> = Promise.resolve();
export function updateStates<T>(
  fn: (states: Record<string, FenceState>) => T | Promise<T>,
): Promise<T> {
  const run = statesQueue.then(async () => {
    const states = await geofenceStore.getStates();
    const result = await fn(states);
    await geofenceStore.setStates(states);
    return result;
  });
  statesQueue = run.catch(() => undefined);
  return run;
}

const withTimeout = <T>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);

/**
 * Finds a position for re-selecting fences, recording which source worked
 * (spike S3: can a background task get a position in time?).
 */
export async function currentPosition(): Promise<{ position: LatLng; source: string } | null> {
  const last = await Location.getLastKnownPositionAsync({ maxAge: LAST_KNOWN_MAX_AGE_MS }).catch(() => null);
  if (last) return { position: last.coords, source: 'last-known' };
  const fresh = await withTimeout(
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null),
    POSITION_TIMEOUT_MS,
  );
  if (fresh) return { position: fresh.coords, source: 'current' };
  return null;
}

export const REFRESH_FENCE_REASON = 'Left refresh fence';

const platformLimit = () => (Platform.OS === 'ios' ? REGION_LIMIT.ios : REGION_LIMIT.android);

/** Refreshes started within this window, from roughly the same spot, are treated as duplicates. */
const REFRESH_DEDUPE_MS = 15_000;
const REFRESH_DEDUPE_M = 100;

let refreshInFlight: Promise<void> | null = null;
let lastRefresh: { at: number; center: LatLng } | null = null;

/**
 * Picks the watches to monitor and registers them with the OS (DESIGN.md §8.3).
 * Runs on app start, when the watch list changes, and when the refresh fence
 * is exited.
 *
 * Only one refresh runs at a time. In the M0 spike, iOS delivered the same
 * refresh-fence EXIT several times in a row, and the overlapping refreshes
 * raced each other. A refresh caused by the fence itself is also skipped if
 * one just ran from about the same position.
 */
export function refreshFences(reason: string, known?: LatLng): Promise<void> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = doRefresh(reason, known).finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

async function doRefresh(reason: string, known?: LatLng): Promise<void> {
  const watches = await geofenceStore.getWatches();
  if (watches.length === 0) {
    await stopFences();
    await geofenceStore.log({ kind: 'info', message: `No watches; monitoring stopped (${reason})` });
    return;
  }

  const found = known ? { position: known, source: 'provided' } : await currentPosition();
  if (!found) {
    await geofenceStore.log({ kind: 'error', message: `Refresh skipped: no position available (${reason})` });
    return;
  }
  const { position, source } = found;
  if (
    reason === REFRESH_FENCE_REASON &&
    lastRefresh &&
    Date.now() - lastRefresh.at < REFRESH_DEDUPE_MS &&
    distanceMeters(position, lastRefresh.center) < REFRESH_DEDUPE_M
  ) {
    return; // A duplicate of the refresh that just ran.
  }
  lastRefresh = { at: Date.now(), center: position };
  const selection = selectFences(position, watches, platformLimit());
  const settings = await geofenceStore.getSettings();
  const now = new Date();

  // Reconcile stored state with where the user really is, for every pin about
  // to be monitored:
  // - Inside a pin when the user starts watching it, or when the app starts:
  //   recorded without an alert (FR-ALR-3).
  // - Inside a pin that a refresh-fence refresh just swapped in: that's a
  //   real arrival the OS couldn't report, because the pin wasn't monitored
  //   yet. It's handled as an ENTER, subject to the cooldown. (Found in the M0
  //   spike: the refresh fence's radius equals the nearest unmonitored pin's
  //   edge, so leaving the fence and entering that pin happen together.)
  // - Marked inside but now outside: the user left while it wasn't monitored.
  const previouslyMonitored = new Set((await geofenceStore.getMonitored())?.pinIds ?? []);
  const isRotation = reason === REFRESH_FENCE_REASON;
  const monitored = new Set(selection.monitoredPinIds);
  type Change = { watch: WatchedPin; kind: 'registered-inside' | 'enter' | 'exit'; alert: boolean };
  const reconciled = await updateStates((states) => {
    const changes: Change[] = [];
    for (const w of watches) {
      if (!monitored.has(w.pinId)) continue;
      const inside = distanceMeters(position, w) <= w.radiusM;
      const prev = states[w.pinId];
      if (inside && !prev?.inside) {
        const kind = isRotation && !previouslyMonitored.has(w.pinId) ? 'enter' : 'registered-inside';
        const d = reduceFenceEvent(prev, kind, now, settings, settings.cooldownMinutes * 60_000);
        states[w.pinId] = d.state;
        changes.push({ watch: w, kind, alert: d.alert });
      } else if (!inside && prev?.inside) {
        states[w.pinId] = reduceFenceEvent(prev, 'exit', now, settings).state;
        changes.push({ watch: w, kind: 'exit', alert: false });
      }
    }
    return changes;
  });
  for (const r of reconciled) {
    const { watch, kind } = r;
    await geofenceStore.log({
      kind,
      pinId: watch.pinId,
      message:
        kind === 'registered-inside'
          ? `Already inside ${watch.label} at registration, so no alert`
          : kind === 'enter'
            ? `ENTER ${watch.label} (found inside a pin the refresh just added)`
            : `Left ${watch.label} while it wasn't monitored`,
    });
    if (r.alert) {
      await showNearbyAlert(watch);
      await geofenceStore.log({ kind: 'alert', pinId: watch.pinId, message: `Alerted: ${watch.label}` });
    }
  }

  await Location.startGeofencingAsync(GEOFENCE_TASK, selection.regions);
  await geofenceStore.setMonitored({
    at: Date.now(),
    pinIds: selection.monitoredPinIds,
    refreshRadiusM: selection.refreshFence?.radius,
    center: { latitude: position.latitude, longitude: position.longitude },
  });
  await geofenceStore.log({
    kind: 'refresh',
    message:
      `${reason}: monitoring ${selection.monitoredPinIds.length}/${watches.length} pins` +
      (selection.refreshFence ? `, refresh fence ${Math.round(selection.refreshFence.radius)} m` : '') +
      ` (position: ${source})`,
  });
}

export async function stopFences() {
  if (await Location.hasStartedGeofencingAsync(GEOFENCE_TASK).catch(() => false)) {
    await Location.stopGeofencingAsync(GEOFENCE_TASK);
  }
}

/**
 * Android only. Runs low-frequency location updates inside a foreground
 * service, so the OS keeps the process (and its geofences) alive and shows a
 * persistent notification. This is the fallback being evaluated for spike S1.
 */
export async function setAndroidKeepAlive(enabled: boolean) {
  if (Platform.OS !== 'android') return;
  const running = await Location.hasStartedLocationUpdatesAsync(KEEPALIVE_TASK).catch(() => false);
  if (enabled && !running) {
    await Location.startLocationUpdatesAsync(KEEPALIVE_TASK, {
      accuracy: Location.Accuracy.Low,
      distanceInterval: 250,
      timeInterval: 60_000,
      foregroundService: {
        notificationTitle: 'Wayside is watching your pins',
        notificationBody: "You'll get an alert when you're near one.",
        killServiceOnDestroy: false,
      },
    });
  } else if (!enabled && running) {
    await Location.stopLocationUpdatesAsync(KEEPALIVE_TASK);
  }
}
