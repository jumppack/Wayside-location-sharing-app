import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { reduceFenceEvent, REFRESH_FENCE_ID } from '@wayside/shared';
import { GEOFENCE_TASK, KEEPALIVE_TASK } from './constants';
import { REFRESH_FENCE_REASON, refreshFences, updateStates } from './fences';
import { showNearbyAlert } from './notify';
import { geofenceStore } from './store';

/**
 * Background geofence handler (DESIGN.md §8.2). It must be defined at module
 * scope: index.ts imports this file before the router loads. It can run while
 * the app has no UI, so it relies only on storage on the phone, never on the
 * network.
 */

interface GeofenceTaskData {
  eventType: Location.GeofencingEventType;
  region: Location.LocationRegion;
}

TaskManager.defineTask<GeofenceTaskData>(GEOFENCE_TASK, async ({ data, error }) => {
  if (error) {
    await geofenceStore.log({ kind: 'error', message: `Geofence task error: ${error.message}` });
    return;
  }
  const { eventType, region } = data;
  const event = eventType === Location.GeofencingEventType.Enter ? 'enter' : 'exit';
  const pinId = region.identifier ?? 'unknown';

  try {
    if (pinId === REFRESH_FENCE_ID) {
      if (event === 'exit') await refreshFences(REFRESH_FENCE_REASON);
      return;
    }

    const [settings, watches] = await Promise.all([
      geofenceStore.getSettings(),
      geofenceStore.getWatches(),
    ]);
    const watch = watches.find((w) => w.pinId === pinId);
    if (!watch) return; // This pin was unwatched after the regions were registered.

    const decision = await updateStates((states) => {
      const d = reduceFenceEvent(states[pinId], event, new Date(), settings, settings.cooldownMinutes * 60_000);
      states[pinId] = d.state;
      return d;
    });

    await geofenceStore.log({ kind: event, pinId, message: `${event.toUpperCase()} ${watch.label}` });
    if (decision.alert) {
      await showNearbyAlert(watch);
      await geofenceStore.log({ kind: 'alert', pinId, message: `Alerted: ${watch.label}` });
    } else if (event === 'enter') {
      await geofenceStore.log({
        kind: 'suppressed',
        pinId,
        message: `No alert for ${watch.label} (${decision.reason})`,
      });
    }
  } catch (e) {
    await geofenceStore.log({ kind: 'error', pinId, message: `Handler failed: ${(e as Error).message}` });
  }
});

/** Android keep-alive service. The updates only serve to keep the process alive, so they're only logged sparsely. */
let lastKeepAliveLog = 0;
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(KEEPALIVE_TASK, async ({ error }) => {
  if (error) return;
  if (Date.now() - lastKeepAliveLog > 10 * 60_000) {
    lastKeepAliveLog = Date.now();
    await geofenceStore.log({ kind: 'info', message: 'Keep-alive service is running' });
  }
});
