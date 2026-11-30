import { isOldEnough, MIN_AGE_YEARS, signupRequestSchema } from '@wayside/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '../../auth/AuthProvider';
import { ApiError } from '../../lib/api';
import { Button, DateOfBirthField, LinkText, Notice, Screen, TextField, Title } from '../../ui';

/** FR-AUTH-1, FR-AUTH-5. Validates with the same schema the API uses. */
export default function SignUp() {
  const { signUp } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [dob, setDob] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const clear = (field: string) => setErrors(({ [field]: _removed, ...rest }) => rest);

  const submit = async () => {
    setFormError(null);
    const parsed = signupRequestSchema.safeParse({ email, password, dateOfBirth: dob });
    if (!parsed.success) {
      const next = Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message]));
      if (!dob) next.dateOfBirth = 'Enter your date of birth';
      setErrors(next);
      return;
    }
    if (!isOldEnough(parsed.data.dateOfBirth)) {
      setErrors({ dateOfBirth: `You need to be at least ${MIN_AGE_YEARS} to use Wayside.` });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const res = await signUp(parsed.data);
      router.push({ pathname: '/verify-email', params: { email: res.email } });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'VALIDATION_FAILED') setErrors(e.fieldErrors);
      else setFormError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Title subtitle="We'll email you a code to confirm it's you.">Create your account</Title>
      {formError ? <Notice>{formError}</Notice> : null}
      <TextField
        label="Email"
        value={email}
        onChangeText={(v) => {
          setEmail(v);
          clear('email');
        }}
        error={errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        placeholder="maya@example.com"
      />
      <TextField
        label="Password"
        value={password}
        onChangeText={(v) => {
          setPassword(v);
          clear('password');
        }}
        error={errors.password}
        hint="At least 10 characters."
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <DateOfBirthField
        onChange={(v) => {
          setDob(v);
          clear('dateOfBirth');
        }}
        error={errors.dateOfBirth}
      />
      <View className="mt-2">
        <Button label="Create account" onPress={submit} loading={busy} />
      </View>
      <View className="mt-4">
        <LinkText label="I already have an account" onPress={() => router.replace('/sign-in')} />
      </View>
    </Screen>
  );
}
