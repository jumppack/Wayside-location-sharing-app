import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { SOCIAL } from '../../lib/config';
import { Button, Divider, Logo, Notice, Screen } from '../../ui';

/** Entry screen (FR-AUTH-1, -2, -3). Social buttons explain themselves until their client IDs are set up. */
export default function Welcome() {
  const [notice, setNotice] = useState<string | null>(null);

  const social = (provider: 'Google' | 'Facebook', enabled: boolean) => () => {
    if (!enabled) {
      setNotice(`${provider} sign-in isn't set up on this build yet. Use email for now. Setup steps are in docs/social-sign-in-setup.md.`);
      return;
    }
    setNotice(`${provider} sign-in arrives once its SDK is added (docs/social-sign-in-setup.md).`);
  };

  return (
    <Screen>
      <View className="flex-1 justify-center">
        <Logo />
        <Text accessibilityRole="header" className="mt-8 text-5xl font-extrabold tracking-tighter text-ink dark:text-sand">
          Wayside
        </Text>
        <Text className="mt-3 text-lg leading-7 text-ink-2 dark:text-ink-3">
          Leave something by the way. Get a nudge when you pass by again.
        </Text>
      </View>

      <View className="mt-10">
        {notice ? <Notice tone="info">{notice}</Notice> : null}
        <View className="gap-3">
          <Button variant="secondary" label="Continue with Google" onPress={social('Google', SOCIAL.google)} />
          <Button variant="secondary" label="Continue with Facebook" onPress={social('Facebook', SOCIAL.facebook)} />
        </View>
        <Divider label="or" />
        <Button label="Sign up with email" onPress={() => router.push('/sign-up')} />
        <View className="mt-3">
          <Button variant="ghost" label="I already have an account" onPress={() => router.push('/sign-in')} />
        </View>
        <Text className="mt-4 text-center text-xs leading-5 text-ink-3">
          Your location stays on your phone. Wayside only uses it to alert you near pins you watch.
        </Text>
      </View>
    </Screen>
  );
}
