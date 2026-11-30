import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';

export default function RootLayout() {
  const dark = useColorScheme() === 'dark';
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: dark ? '#111418' : '#ffffff' },
          headerTintColor: dark ? '#f2f4f7' : '#111418',
          contentStyle: { backgroundColor: dark ? '#0b0d10' : '#f5f6f8' },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Geofence spike (M0)' }} />
      </Stack>
    </>
  );
}
