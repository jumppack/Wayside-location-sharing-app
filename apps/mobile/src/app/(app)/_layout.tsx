import { Stack } from 'expo-router';

export default function AppLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="home" />
      <Stack.Screen name="dev/geofence" options={{ headerShown: true, title: 'Geofence spike (M0)' }} />
    </Stack>
  );
}
