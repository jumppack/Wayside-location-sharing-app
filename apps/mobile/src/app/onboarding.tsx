import { displayNameSchema, isOldEnough, MIN_AGE_YEARS, usernameSchema } from '@wayside/shared';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { ApiError } from '../lib/api';
import { Button, DateOfBirthField, Notice, Screen, TextField, Title } from '../ui';

/** FR-AUTH-6 (username and display name), plus the age check for social sign-ups (FR-AUTH-5). */
export default function Onboarding() {
  const { user, completeOnboarding, isUsernameAvailable, signOut } = useAuth();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [dob, setDob] = useState('');
  const [availability, setAvailability] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const needsAge = !user?.ageVerified;

  // Check availability as they type (debounced).
  useEffect(() => {
    const parsed = usernameSchema.safeParse(username);
    if (!parsed.success) {
      setAvailability('idle');
      return;
    }
    setAvailability('checking');
    const t = setTimeout(() => {
      isUsernameAvailable(parsed.data)
        .then((ok) => setAvailability(ok ? 'available' : 'taken'))
        .catch(() => setAvailability('idle'));
    }, 350);
    return () => clearTimeout(t);
  }, [username, isUsernameAvailable]);

  const submit = async () => {
    setFormError(null);
    const u = usernameSchema.safeParse(username);
    const d = displayNameSchema.safeParse(displayName);
    const next: Record<string, string> = {};
    if (!u.success) next.username = u.error.issues[0]?.message ?? 'Choose a username';
    else if (availability === 'taken') next.username = 'That username is taken. Try another.';
    if (!d.success) next.displayName = d.error.issues[0]?.message ?? 'Enter a name';
    if (needsAge && !dob) next.dateOfBirth = 'Enter your date of birth';
    else if (needsAge && !isOldEnough(dob)) next.dateOfBirth = `You need to be at least ${MIN_AGE_YEARS} to use Wayside.`;
    setErrors(next);
    if (Object.keys(next).length || !u.success || !d.success) return;

    setBusy(true);
    try {
      await completeOnboarding({ username: u.data, displayName: d.data, ...(needsAge && { dateOfBirth: dob }) });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'USERNAME_TAKEN') setErrors({ username: e.message });
      else if (e instanceof ApiError && e.code === 'TOO_YOUNG') {
        setFormError(e.message);
        await signOut();
      } else setFormError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
      setBusy(false);
    }
  };

  const usernameHint =
    availability === 'checking' ? 'Checking…' : availability === 'available' ? `@${username.toLowerCase()} is available` : 'Letters, numbers and underscores.';

  return (
    <Screen>
      <Title subtitle="This is how people find and follow you.">Set up your profile</Title>
      {formError ? <Notice>{formError}</Notice> : null}
      <TextField
        label="Username"
        value={username}
        onChangeText={setUsername}
        error={errors.username ?? (availability === 'taken' ? 'That username is taken. Try another.' : undefined)}
        hint={usernameHint}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username-new"
        placeholder="maya_l"
      />
      <TextField
        label="Display name"
        value={displayName}
        onChangeText={setDisplayName}
        error={errors.displayName}
        autoComplete="name"
        placeholder="Maya Lopez"
      />
      {needsAge ? <DateOfBirthField onChange={setDob} error={errors.dateOfBirth} /> : null}
      <View className="mt-2">
        <Button label="Continue" onPress={() => void submit()} loading={busy} />
      </View>
      <Text className="mt-6 text-center text-xs leading-5 text-ink-3">
        Signed in as {user?.email ?? 'your social account'}.
      </Text>
    </Screen>
  );
}
