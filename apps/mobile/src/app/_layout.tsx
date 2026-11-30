import '../../global.css';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { AuthProvider, useAuth } from '../auth/AuthProvider';

void SplashScreen.preventAutoHideAsync();

/**
 * Route access follows the session (FR-AUTH-6, FR-AUTH-8):
 * - signed out → (auth): welcome, sign-up, sign-in, …
 * - signed in, setup not finished → onboarding
 * - signed in and set up → (app)
 * `index` picks the right place on launch.
 */
function RootStack() {
  const { status, user } = useAuth();
  const dark = useColorScheme() === 'dark';

  useEffect(() => {
    if (status !== 'loading') void SplashScreen.hideAsync();
  }, [status]);

  const signedIn = status === 'signedIn' && !!user;
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: dark ? '#0B1E22' : '#FBF6EC' } }}>
        <Stack.Screen name="index" />
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && user.needsOnboarding}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !user.needsOnboarding}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootStack />
    </AuthProvider>
  );
}
