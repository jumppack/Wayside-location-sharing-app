import { type ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/**
 * Wayside UI primitives (NativeWind). Colors come from tailwind.config.js and
 * match the brand mockups. Every control has an accessibility label, and touch
 * targets are at least 44 pt (NFR-6).
 */

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const body = <View className="flex-1 px-6 pb-8 pt-4">{children}</View>;
  return (
    <SafeAreaView className="flex-1 bg-paper dark:bg-night" edges={['top', 'bottom']}>
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? (
          <ScrollView contentContainerClassName="flex-grow" keyboardShouldPersistTaps="handled">
            {body}
          </ScrollView>
        ) : (
          body
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Title({ children, subtitle }: { children: ReactNode; subtitle?: ReactNode }) {
  return (
    <View className="mb-6">
      <Text accessibilityRole="header" className="text-3xl font-bold tracking-tight text-ink dark:text-sand">
        {children}
      </Text>
      {subtitle ? <Text className="mt-2 text-base leading-6 text-ink-2 dark:text-ink-3">{subtitle}</Text> : null}
    </View>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost';

export function Button(props: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  hint?: string;
}) {
  const { label, onPress, variant = 'primary', loading, disabled, icon, hint } = props;
  const base = 'min-h-[50px] flex-row items-center justify-center gap-2 rounded-xl px-5';
  const styles: Record<ButtonVariant, string> = {
    primary: 'bg-coral active:opacity-80',
    secondary: 'border border-line bg-card active:bg-sand dark:border-night-line dark:bg-night-card',
    ghost: 'active:opacity-60',
  };
  const text: Record<ButtonVariant, string> = {
    primary: 'text-white',
    secondary: 'text-ink dark:text-sand',
    ghost: 'text-ink dark:text-sand underline',
  };
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      className={`${base} ${styles[variant]} ${disabled ? 'opacity-40' : ''}`}
    >
      {loading ? <ActivityIndicator color={variant === 'primary' ? '#fff' : '#0E3B43'} /> : icon}
      <Text className={`text-base font-semibold ${text[variant]}`}>{label}</Text>
    </Pressable>
  );
}

export function TextField({
  label,
  error,
  hint,
  secureTextEntry,
  ...input
}: TextInputProps & { label: string; error?: string; hint?: string }) {
  {
    const [hidden, setHidden] = useState(!!secureTextEntry);
    return (
      <View className="mb-4">
        <Text className="mb-1.5 text-sm font-semibold text-ink dark:text-sand">{label}</Text>
        <View
          className={`min-h-[50px] flex-row items-center rounded-xl border bg-card px-4 dark:bg-night-card ${
            error ? 'border-danger' : 'border-line dark:border-night-line'
          }`}
        >
          <TextInput
            accessibilityLabel={label}
            accessibilityHint={hint}
            placeholderTextColor="#8AA0A3"
            className="flex-1 py-3 text-base tracking-normal text-ink dark:text-sand"
            secureTextEntry={hidden}
            {...input}
          />
          {secureTextEntry ? (
            <Pressable
              onPress={() => setHidden((h) => !h)}
              accessibilityRole="button"
              accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
              className="min-h-[44px] justify-center pl-3"
            >
              <Text className="text-sm font-semibold text-ink-2">{hidden ? 'Show' : 'Hide'}</Text>
            </Pressable>
          ) : null}
        </View>
        {error ? (
          <Text accessibilityLiveRegion="polite" className="mt-1.5 text-sm text-danger">
            {error}
          </Text>
        ) : hint ? (
          <Text className="mt-1.5 text-sm text-ink-2 dark:text-ink-3">{hint}</Text>
        ) : null}
      </View>
    );
  }
}

/** Date of birth as three numeric fields, MM / DD / YYYY (US order). Emits "YYYY-MM-DD". */
export function DateOfBirthField({ onChange, error }: { onChange: (iso: string) => void; error?: string }) {
  const [parts, setParts] = useState({ m: '', d: '', y: '' });
  const update = (key: 'm' | 'd' | 'y', value: string) => {
    const next = { ...parts, [key]: value.replace(/\D/g, '') };
    setParts(next);
    const iso = next.y.length === 4 && next.m && next.d ? `${next.y}-${next.m.padStart(2, '0')}-${next.d.padStart(2, '0')}` : '';
    onChange(iso);
  };
  const box = `min-h-[50px] rounded-xl border bg-card px-3 text-center text-base tracking-normal text-ink dark:bg-night-card dark:text-sand ${
    error ? 'border-danger' : 'border-line dark:border-night-line'
  }`;
  return (
    <View className="mb-4">
      <Text className="mb-1.5 text-sm font-semibold text-ink dark:text-sand">Date of birth</Text>
      <View className="flex-row gap-2">
        <TextInput accessibilityLabel="Birth month" placeholder="MM" maxLength={2} keyboardType="number-pad" value={parts.m} onChangeText={(v) => update('m', v)} className={`${box} w-16`} placeholderTextColor="#8AA0A3" />
        <TextInput accessibilityLabel="Birth day" placeholder="DD" maxLength={2} keyboardType="number-pad" value={parts.d} onChangeText={(v) => update('d', v)} className={`${box} w-16`} placeholderTextColor="#8AA0A3" />
        <TextInput accessibilityLabel="Birth year" placeholder="YYYY" maxLength={4} keyboardType="number-pad" value={parts.y} onChangeText={(v) => update('y', v)} className={`${box} w-24`} placeholderTextColor="#8AA0A3" />
      </View>
      <Text className={`mt-1.5 text-sm ${error ? 'text-danger' : 'text-ink-2 dark:text-ink-3'}`}>
        {error ?? "Wayside is for people 13 and older. We don't store your birth date."}
      </Text>
    </View>
  );
}

/** A 6-digit code input that supports iOS and Android one-time-code autofill. */
export function CodeField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <View className="mb-4">
      <Text className="mb-1.5 text-sm font-semibold text-ink dark:text-sand">Verification code</Text>
      <TextInput
        accessibilityLabel="6-digit verification code"
        value={value}
        onChangeText={(v) => onChange(v.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={6}
        autoFocus
        placeholder="••••••"
        placeholderTextColor="#C9BFA8"
        className={`min-h-[60px] rounded-xl border bg-card text-center text-3xl font-bold tracking-[12px] text-ink dark:bg-night-card dark:text-sand ${
          error ? 'border-danger' : 'border-line dark:border-night-line'
        }`}
      />
      {error ? <Text accessibilityLiveRegion="polite" className="mt-1.5 text-sm text-danger">{error}</Text> : null}
    </View>
  );
}

export function Notice({ tone = 'error', children }: { tone?: 'error' | 'info'; children: ReactNode }) {
  return (
    <View
      accessibilityLiveRegion="polite"
      className={`mb-4 rounded-xl px-4 py-3 ${tone === 'error' ? 'bg-coral-soft' : 'bg-sand dark:bg-night-card'}`}
    >
      <Text className={`text-[15px] leading-5 ${tone === 'error' ? 'text-coral-deep' : 'text-ink dark:text-sand'}`}>{children}</Text>
    </View>
  );
}

export function Divider({ label }: { label: string }) {
  return (
    <View className="my-5 flex-row items-center gap-3" accessible={false}>
      <View className="h-px flex-1 bg-line dark:bg-night-line" />
      <Text className="text-sm text-ink-3">{label}</Text>
      <View className="h-px flex-1 bg-line dark:bg-night-line" />
    </View>
  );
}

export function Logo({ size = 88 }: { size?: number }) {
  return (
    <Image
      source={require('../../assets/icon.png')}
      accessibilityIgnoresInvertColors
      accessible
      accessibilityLabel="Wayside"
      style={{ width: size, height: size, borderRadius: size * 0.23 }}
    />
  );
}

export function LinkText({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" className="min-h-[44px] justify-center self-center">
      <Text className="text-base font-semibold text-ink underline dark:text-sand">{label}</Text>
    </Pressable>
  );
}
