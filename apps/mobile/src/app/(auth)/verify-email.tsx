import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useAuth } from '../../auth/AuthProvider';
import { ApiError } from '../../lib/api';
import { Button, CodeField, LinkText, Notice, Screen, Title } from '../../ui';

const RESEND_COOLDOWN_SEC = 60;

/** Enter the emailed 6-digit code. Success signs in, and the router moves on to onboarding. */
export default function VerifyEmail() {
  const { email = '' } = useLocalSearchParams<{ email: string }>();
  const { verifyEmail, resendCode } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SEC);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const submit = async (value = code) => {
    if (value.length !== 6) {
      setError('Enter the 6-digit code');
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await verifyEmail({ email, code: value });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
      setBusy(false);
    }
  };

  const resend = async () => {
    setInfo(null);
    try {
      await resendCode(email);
      setInfo(`We sent a new code to ${email}.`);
      setCooldown(RESEND_COOLDOWN_SEC);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
    }
  };

  return (
    <Screen>
      <Title subtitle={`We sent a 6-digit code to ${email}. It expires in 15 minutes.`}>Check your email</Title>
      {info ? <Notice tone="info">{info}</Notice> : null}
      <CodeField
        value={code}
        error={error}
        onChange={(v) => {
          setCode(v);
          if (v.length === 6) void submit(v);
        }}
      />
      <Button label="Verify" onPress={() => void submit()} loading={busy} />
      <View className="mt-6">
        {cooldown > 0 ? (
          <Text className="text-center text-sm text-ink-2" accessibilityLiveRegion="polite">
            You can ask for a new code in {cooldown} s
          </Text>
        ) : (
          <LinkText label="Send a new code" onPress={() => void resend()} />
        )}
      </View>
      <Text className="mt-6 text-center text-xs text-ink-3">
        Running locally? Codes land in Mailpit at http://localhost:8025.
      </Text>
    </Screen>
  );
}
