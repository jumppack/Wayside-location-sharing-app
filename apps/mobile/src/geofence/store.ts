import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AlertSettings, FenceState, WatchedPin } from '@wayside/shared';

/**
 * Storage on the phone for the geofencing pipeline. The background task reads
 * and writes this; it never touches the network (DESIGN.md §8.2).
 */

const KEYS = {
  watches: 'geofence:watches',
  states: 'geofence:states',
  settings: 'geofence:settings',
  log: 'geofence:log',
  monitored: 'geofence:monitored',
} as const;

const LOG_LIMIT = 1000;

export interface StoredAlertSettings extends AlertSettings {
  /** The spike can shorten the 30-minute cooldown so GPX tests run faster. */
  cooldownMinutes: number;
}

export interface LogEntry {
  at: number;
  kind: 'enter' | 'exit' | 'registered-inside' | 'alert' | 'suppressed' | 'refresh' | 'error' | 'info';
  pinId?: string;
  message: string;
}

export interface MonitoredInfo {
  at: number;
  pinIds: string[];
  refreshRadiusM?: number;
  center?: { latitude: number; longitude: number };
}

const DEFAULT_SETTINGS: StoredAlertSettings = {
  alertsEnabled: true,
  quietHours: null,
  cooldownMinutes: 30,
};

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const writeJson = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value));

export const geofenceStore = {
  getWatches: () => readJson<WatchedPin[]>(KEYS.watches, []),
  setWatches: (w: WatchedPin[]) => writeJson(KEYS.watches, w),

  getStates: () => readJson<Record<string, FenceState>>(KEYS.states, {}),
  setStates: (s: Record<string, FenceState>) => writeJson(KEYS.states, s),

  getSettings: async () => ({ ...DEFAULT_SETTINGS, ...(await readJson(KEYS.settings, {})) }),
  setSettings: (s: StoredAlertSettings) => writeJson(KEYS.settings, s),

  getMonitored: () => readJson<MonitoredInfo | null>(KEYS.monitored, null),
  setMonitored: (m: MonitoredInfo) => writeJson(KEYS.monitored, m),

  getLog: () => readJson<LogEntry[]>(KEYS.log, []),
  async log(entry: Omit<LogEntry, 'at'>) {
    const log = await readJson<LogEntry[]>(KEYS.log, []);
    log.unshift({ at: Date.now(), ...entry });
    await writeJson(KEYS.log, log.slice(0, LOG_LIMIT));
  },
  clearLog: () => AsyncStorage.removeItem(KEYS.log),

  async resetAll() {
    await AsyncStorage.multiRemove(Object.values(KEYS));
  },
};
