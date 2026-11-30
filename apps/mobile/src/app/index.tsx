import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { Button, Logo, Notice, Screen, Title } from '../ui';

/** Launch router: sends people to the right place for their session state. */
export default function Index() {
  const { status, user, retry } = useAuth();

  if (status === 'loading') {
    return (
      <View className="flex-1 items-center justify-center bg-paper dark:bg-night">
        <ActivityIndicator color="#0E3B43" accessibilityLabel="Loading" />
      </View>
    );
  }
  if (status === 'unreachable') {
    return (
      <Screen scroll={false}>
        <View className="flex-1 justify-center">
          <Logo size={72} />
          <View className="mt-6">
            <Title subtitle="We couldn't reach the Wayside server. If you're running it locally, start it with pnpm dev:api.">
              Can't connect
            </Title>
          </View>
          <Notice tone="info">You're still signed in. Nothing was lost.</Notice>
          <Button label="Try again" onPress={retry} />
        </View>
      </Screen>
    );
  }
  if (status === 'signedOut' || !user) return <Redirect href="/welcome" />;
  if (user.needsOnboarding) return <Redirect href="/onboarding" />;
  return <Redirect href="/home" />;
}
