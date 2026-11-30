import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export const NEARBY_CHANNEL_ID = 'nearby-alerts';

// Show alerts even while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function ensureNotificationChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(NEARBY_CHANNEL_ID, {
    name: 'Nearby alerts',
    description: "Alerts when you're near a pin you're watching",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 150, 250],
  });
}

/** A local notification created on the phone, so it needs no push service (Q2, Q10). */
export async function showNearbyAlert(pin: { pinId: string; label: string }, distanceM?: number) {
  const where =
    distanceM === undefined ? 'nearby' : `about ${Math.max(10, Math.round(distanceM / 10) * 10)} m away`;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: `📍 You're near "${pin.label}"`,
      body: `A pin you're watching is ${where}. Tap to open it.`,
      data: { pinId: pin.pinId, url: `wayside://pin/${pin.pinId}` },
    },
    // Deliver immediately. On Android the channel is chosen through the trigger.
    trigger: Platform.OS === 'android' ? { channelId: NEARBY_CHANNEL_ID } : null,
  });
}
