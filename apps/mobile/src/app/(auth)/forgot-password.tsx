import { codeSchema, emailSchema, passwordSchema } from '@wayside/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '../../auth/AuthProvider';
import { ApiError } from '../../lib/api';
import { Button, CodeField, Notice, Screen, TextField, Title } from '../../ui';

/** FR-AUTH-7: email → code → new password. Success signs in and signs out every other device. */
export default function ForgotPassword() {
  const { forgotPassword, resetPassword } = useAuth();
  const [step, setStep] = useState<'email' | 'reset'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setFormError(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'VALIDATION_FAILED') setErrors(e.fieldErrors);
      else setFormError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const sendCode = () =>
    run(async () => {
      const parsed = emailSchema.safeParse(email);
      if (!parsed.success) {
        setErrors({ email: 'Enter a valid email address' });
        return;
      }
      setErrors({});
      await forgotPassword(parsed.data);
      setEmail(parsed.data);
      setStep('reset');
    });

  const reset = () =>
    run(async () => {
      const c = codeSchema.safeParse(code);
      const p = passwordSchema.safeParse(password);
      if (!c.success || !p.success) {
        setErrors({
          ...(c.success ? {} : { code: c.error.issues[0]?.message ?? 'Enter the code' }),
          ...(p.success ? {} : { newPassword: p.error.issues[0]?.message ?? 'Choose a password' }),
        });
        return;
      }
      setErrors({});
      await resetPassword({ email, code: c.data, newPassword: p.data });
    });

  if (step === 'email') {
    return (
      <Screen>
        <Title subtitle="We'll email you a code to set a new password.">Reset your password</Title>
        {formError ? <Notice>{formError}</Notice> : null}
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          error={errors.email}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          placeholder="maya@example.com"
        />
        <Button label="Send code" onPress={() => void sendCode()} loading={busy} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Title subtitle={`If ${email} has a Wayside account, we sent it a 6-digit code.`}>Choose a new password</Title>
      {formError ? <Notice>{formError}</Notice> : null}
      <CodeField value={code} onChange={setCode} error={errors.code} />
      <TextField
        label="New password"
        value={password}
        onChangeText={setPassword}
        error={errors.newPassword}
        hint="At least 10 characters. You'll be signed out on your other devices."
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <View className="mt-2">
        <Button label="Set new password" onPress={() => void reset()} loading={busy} />
      </View>
    </Screen>
  );
}
