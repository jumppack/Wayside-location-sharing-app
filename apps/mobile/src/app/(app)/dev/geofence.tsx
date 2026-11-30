import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import type { FenceState } from '@wayside/shared';
import { GEOFENCE_TASK } from '../../../geofence/constants';
import { DECOY_PINS, DEMO_PINS } from '../../../geofence/demoData';
import { refreshFences, setAndroidKeepAlive, stopFences } from '../../../geofence/fences';
import { ensureNotificationChannel, showNearbyAlert } from '../../../geofence/notify';
import { geofenceStore, type LogEntry, type MonitoredInfo, type StoredAlertSettings } from '../../../geofence/store';

/**
 * M0 geofence spike (DESIGN.md §8.6). A throwaway screen for checking that
 * geofencing on the phone and local notifications work on the iOS Simulator
 * and the Android emulator, including while the app is in the background or
 * closed. It will be replaced by the real app in later milestones.
 */

interface Permissions {
  foreground: string;
  background: string;
  notifications: string;
}

const POLL_MS = 1500;

export default function SpikeScreen() {
  const dark = useColorScheme() === 'dark';
  const c = dark ? darkColors : lightColors;

  const [perms, setPerms] = useState<Permissions | null>(null);
  const [running, setRunning] = useState(false);
  const [keepAlive, setKeepAlive] = useState(false);
  const [settings, setSettings] = useState<StoredAlertSettings | null>(null);
  const [watchCount, setWatchCount] = useState(0);
  const [monitored, setMonitored] = useState<MonitoredInfo | null>(null);
  const [states, setStates] = useState<Record<string, FenceState>>({});
  const [log, setLog] = useState<LogEntry[]>([]);
  const [busy, setBusy] = useState(false);

  const refreshPerms = useCallback(async () => {
    const [fg, bg, n] = await Promise.all([
      Location.getForegroundPermissionsAsync(),
      Location.getBackgroundPermissionsAsync(),
      Notifications.getPermissionsAsync(),
    ]);
    setPerms({ foreground: fg.status, background: bg.status, notifications: n.status });
  }, []);

  const poll = useCallback(async () => {
    const [r, s, w, m, st, l] = await Promise.all([
      Location.hasStartedGeofencingAsync(GEOFENCE_TASK).catch(() => false),
      geofenceStore.getSettings(),
      geofenceStore.getWatches(),
      geofenceStore.getMonitored(),
      geofenceStore.getStates(),
      geofenceStore.getLog(),
    ]);
    setRunning(r);
    setSettings(s);
    setWatchCount(w.length);
    setMonitored(m);
    setStates(st);
    setLog(l);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshPerms();
      void poll();
      const id = setInterval(() => void poll(), POLL_MS);
      return () => clearInterval(id);
    }, [poll, refreshPerms]),
  );

  // iOS shows the "Always" prompt after a delay, separately from the request
  // call, and the user can change permissions in Settings. So permissions are
  // read again whenever the app becomes active (FR-ALR-2, §8.5).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refreshPerms();
    });
    const id = setInterval(() => void refreshPerms(), 5000);
    return () => {
      sub.remove();
      clearInterval(id);
    };
  }, [refreshPerms]);

  // Log notification taps. The real app will deep-link to the pin.
  useEffect(() => {
    void ensureNotificationChannel();
    const sub = Notifications.addNotificationResponseReceivedListener((res) => {
      const pinId = res.notification.request.content.data?.pinId as string | undefined;
      void geofenceStore.log({ kind: 'info', pinId, message: `Notification tapped (${pinId})` });
    });
    return () => sub.remove();
  }, []);

  const act = (fn: () => Promise<unknown>) => async () => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      await geofenceStore.log({ kind: 'error', message: (e as Error).message });
    } finally {
      setBusy(false);
      await refreshPerms();
      await poll();
    }
  };

  const requestPermissions = act(async () => {
    // FR-ALR-2 / §8.5: foreground first, then "Always", then notifications.
    const fg = await Location.requestForegroundPermissionsAsync();
    if (fg.status === 'granted') await Location.requestBackgroundPermissionsAsync();
    await ensureNotificationChannel();
    await Notifications.requestPermissionsAsync();
  });

  const loadPins = (withDecoys: boolean) =>
    act(async () => {
      await geofenceStore.setWatches(withDecoys ? [...DEMO_PINS, ...DECOY_PINS] : DEMO_PINS);
      await geofenceStore.setStates({});
      await geofenceStore.log({
        kind: 'info',
        message: `Loaded ${withDecoys ? DEMO_PINS.length + DECOY_PINS.length : DEMO_PINS.length} watches`,
      });
      if (running) await refreshFences('Watch list changed');
    });

  const start = act(() => refreshFences('Started from spike screen'));
  const stop = act(async () => {
    await stopFences();
    await geofenceStore.log({ kind: 'info', message: 'Monitoring stopped' });
  });

  const updateSettings = (patch: Partial<StoredAlertSettings>) =>
    act(async () => {
      if (!settings) return;
      await geofenceStore.setSettings({ ...settings, ...patch });
    });

  const toggleKeepAlive = (v: boolean) =>
    act(async () => {
      await setAndroidKeepAlive(v);
      setKeepAlive(v);
    })();

  const allGranted =
    perms?.foreground === 'granted' && perms.background === 'granted' && perms.notifications === 'granted';

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Section title="1. Permissions" c={c}>
        <Row label="Location (while using)" value={perms?.foreground} c={c} />
        <Row label="Location (always / background)" value={perms?.background} c={c} />
        <Row label="Notifications" value={perms?.notifications} c={c} />
        <View style={styles.buttons}>
          <Button label="Request permissions" onPress={requestPermissions} disabled={busy} c={c} primary={!allGranted} />
          <Button label="Open system settings" onPress={() => void Linking.openSettings()} c={c} />
        </View>
      </Section>

      <Section title="2. Test data" c={c}>
        <Text style={[styles.body, { color: c.muted }]}>
          {watchCount} watches stored. The demo pins are on the route that scripts/geofence/walk.mjs drives.
        </Text>
        <View style={styles.buttons}>
          <Button label="Load 3 demo pins" onPress={loadPins(false)} disabled={busy} c={c} />
          <Button label="Demo + 30 decoys" onPress={loadPins(true)} disabled={busy} c={c} />
        </View>
      </Section>

      <Section title="3. Monitoring" c={c}>
        <Row label="Geofencing task" value={running ? 'running' : 'stopped'} c={c} />
        <Row
          label="Monitored"
          value={
            monitored
              ? `${monitored.pinIds.length} pins` +
                (monitored.refreshRadiusM ? ` + refresh fence ${Math.round(monitored.refreshRadiusM)} m` : '')
              : '—'
          }
          c={c}
        />
        <ToggleRow
          label={`Re-alert cooldown: ${settings?.cooldownMinutes ?? 30} min`}
          hint="Off = 30 min (product rule). On = 1 min, for quick tests."
          value={settings?.cooldownMinutes === 1}
          onChange={(v) => void updateSettings({ cooldownMinutes: v ? 1 : 30 })()}
          c={c}
        />
        <ToggleRow
          label="All nearby alerts"
          value={settings?.alertsEnabled ?? true}
          onChange={(v) => void updateSettings({ alertsEnabled: v })()}
          c={c}
        />
        {Platform.OS === 'android' && (
          <ToggleRow
            label="Android keep-alive service"
            hint="Foreground service with a persistent notification (spike S1)."
            value={keepAlive}
            onChange={toggleKeepAlive}
            c={c}
          />
        )}
        <View style={styles.buttons}>
          <Button label={running ? 'Re-select fences' : 'Start'} onPress={start} disabled={busy || watchCount === 0} c={c} primary />
          <Button label="Stop" onPress={stop} disabled={busy || !running} c={c} />
          <Button
            label="Test notification"
            onPress={act(() => showNearbyAlert({ pinId: 'test', label: 'Test pin' }))}
            disabled={busy}
            c={c}
          />
        </View>
      </Section>

      <Section title="4. Fence states" c={c}>
        {Object.keys(states).length === 0 ? (
          <Text style={[styles.body, { color: c.muted }]}>No events yet.</Text>
        ) : (
          Object.entries(states).map(([id, s]) => (
            <Row
              key={id}
              label={id}
              value={`${s.inside ? 'inside' : 'outside'}${s.lastAlertAt ? ` · alerted ${time(s.lastAlertAt)}` : ''}`}
              c={c}
            />
          ))
        )}
      </Section>

      <Section title="5. Event log" c={c}>
        <View style={styles.buttons}>
          <Button label="Clear log" onPress={act(() => geofenceStore.clearLog())} c={c} />
          <Button
            label="Reset everything"
            onPress={act(async () => {
              await stopFences();
              await geofenceStore.resetAll();
            })}
            c={c}
          />
        </View>
        {log.length === 0 && <Text style={[styles.body, { color: c.muted }]}>Empty.</Text>}
        {log.map((e, i) => (
          <Text key={`${e.at}-${i}`} style={[styles.log, { color: logColor(e.kind, c) }]}>
            {time(e.at)} {e.kind.padEnd(9)} {e.message}
          </Text>
        ))}
      </Section>
    </ScrollView>
  );
}

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour12: false });

type Colors = typeof lightColors;
const lightColors = {
  card: '#ffffff',
  text: '#111418',
  muted: '#5b6573',
  border: '#e3e6ea',
  primary: '#2563eb',
  onPrimary: '#ffffff',
  good: '#15803d',
  warn: '#b45309',
  bad: '#b91c1c',
};
const darkColors: Colors = {
  card: '#171a1f',
  text: '#f2f4f7',
  muted: '#9aa4b2',
  border: '#2a2f36',
  primary: '#60a5fa',
  onPrimary: '#0b0d10',
  good: '#4ade80',
  warn: '#fbbf24',
  bad: '#f87171',
};

const logColor = (kind: LogEntry['kind'], c: Colors) =>
  kind === 'alert' ? c.good : kind === 'error' ? c.bad : kind === 'suppressed' ? c.warn : c.text;

function Section({ title, children, c }: { title: string; children: React.ReactNode; c: Colors }) {
  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function Row({ label, value, c }: { label: string; value?: string; c: Colors }) {
  const color = value === 'granted' || value === 'running' ? c.good : value === 'denied' ? c.bad : c.text;
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${value ?? 'unknown'}`}>
      <Text style={[styles.body, { color: c.muted, flexShrink: 1 }]}>{label}</Text>
      <Text style={[styles.body, { color, fontWeight: '600' }]}>{value ?? '…'}</Text>
    </View>
  );
}

function ToggleRow(props: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  c: Colors;
}) {
  const { label, hint, value, onChange, c } = props;
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.body, { color: c.text }]}>{label}</Text>
        {hint && <Text style={[styles.small, { color: c.muted }]}>{hint}</Text>}
      </View>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} accessibilityHint={hint} />
    </View>
  );
}

function Button(props: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
  c: Colors;
}) {
  const { label, onPress, disabled, primary, c } = props;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: primary ? c.primary : 'transparent',
          borderColor: primary ? c.primary : c.border,
          opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
        },
      ]}
    >
      <Text style={[styles.buttonText, { color: primary ? c.onPrimary : c.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 48 },
  card: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 8 },
  title: { fontSize: 17, fontWeight: '700', marginBottom: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, minHeight: 32 },
  body: { fontSize: 15 },
  small: { fontSize: 12, marginTop: 2 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  button: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 14, minHeight: 44, justifyContent: 'center' },
  buttonText: { fontSize: 15, fontWeight: '600' },
  log: { fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontSize: 11 },
});
