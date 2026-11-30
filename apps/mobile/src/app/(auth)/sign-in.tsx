import { emailSchema } from '@wayside/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '../../auth/AuthProvider';
import { ApiError } from '../../lib/api';
import { Button, LinkText, Notice, Screen, TextField, Title } from '../../ui';

export default function SignIn() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const parsedEmail = emailSchema.safeParse(email);
    if (!parsedEmail.success || !password) {
      setError('Enter your email and password.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await signIn({ email: parsedEmail.data, password });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'EMAIL_NOT_VERIFIED') {
        router.push({ pathname: '/verify-email', params: { email: parsedEmail.data } });
      } else {
        setError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
      }
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Title subtitle="Good to see you again.">Sign in</Title>
      {error ? <Notice>{error}</Notice> : null}
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="username"
        placeholder="maya@example.com"
      />
      <TextField
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        onSubmitEditing={() => void submit()}
      />
      <View className="mt-2">
        <Button label="Sign in" onPress={() => void submit()} loading={busy} />
      </View>
      <View className="mt-4 gap-1">
        <LinkText label="Forgot your password?" onPress={() => router.push('/forgot-password')} />
        <LinkText label="Create an account" onPress={() => router.replace('/sign-up')} />
      </View>
    </Screen>
  );
}
