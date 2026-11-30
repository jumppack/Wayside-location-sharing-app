import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { useAuth } from '../../auth/AuthProvider';
import { Button, Logo, Screen } from '../../ui';

/**
 * Placeholder home for M1: confirms the signed-in account. The map and list
 * arrive in M3 (DESIGN.md §14).
 */
export default function Home() {
  const { user, signOut } = useAuth();
  if (!user) return null;
  return (
    <Screen>
      <View className="flex-row items-center gap-4">
        <Logo size={56} />
        <View className="flex-1">
          <Text accessibilityRole="header" className="text-2xl font-bold text-ink dark:text-sand">
            Hi, {user.displayName}
          </Text>
          <Text className="text-base text-ink-2 dark:text-ink-3">@{user.username}</Text>
        </View>
      </View>

      <View className="mt-8 rounded-2xl border border-line bg-card p-5 dark:border-night-line dark:bg-night-card">
        <Text className="text-base font-semibold text-ink dark:text-sand">You're signed in</Text>
        <Text className="mt-2 text-[15px] leading-6 text-ink-2 dark:text-ink-3">
          The map, pins and nearby alerts arrive in the next milestones. For now you can try the geofence spike from M0.
        </Text>
        <View className="mt-4 gap-1">
          <Row label="Email" value={user.email ?? '—'} />
          <Row label="Signs in with" value={user.providers.map((p) => (p === 'password' ? 'email' : p)).join(', ')} />
        </View>
      </View>

      <View className="mt-auto gap-3 pt-8">
        <Button variant="secondary" label="Open the geofence spike" onPress={() => router.push('/dev/geofence')} />
        <Button variant="ghost" label="Sign out" onPress={() => void signOut()} />
      </View>
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row justify-between py-1" accessible accessibilityLabel={`${label}: ${value}`}>
      <Text className="text-sm text-ink-2 dark:text-ink-3">{label}</Text>
      <Text className="text-sm font-semibold text-ink dark:text-sand">{value}</Text>
    </View>
  );
}
