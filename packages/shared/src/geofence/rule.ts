import { REALERT_COOLDOWN_MS } from '../constants';

/**
 * Per-pin state the phone keeps for each watched pin (DESIGN.md §8.4).
 * It's stored on the phone so the background task never needs the network.
 */
export interface FenceState {
  inside: boolean;
  /** Epoch ms of the most recent EXIT. Undefined until the user has left at least once. */
  lastExitAt?: number;
  /** Epoch ms of the most recent alert. Only used for display and debugging. */
  lastAlertAt?: number;
}

export interface QuietHours {
  /** "HH:mm" in the phone's local time. */
  start: string;
  end: string;
}

export interface AlertSettings {
  alertsEnabled: boolean;
  quietHours?: QuietHours | null;
}

/**
 * - `enter` / `exit`: the OS reported crossing a region boundary.
 * - `registered-inside`: monitoring started while the user was already inside.
 *   This is recorded without an alert (FR-ALR-3).
 */
export type FenceEvent = 'enter' | 'exit' | 'registered-inside';

export interface FenceDecision {
  state: FenceState;
  alert: boolean;
  /** Why no alert was sent. Useful for the debug log and for tests. */
  reason?: 'not-enter' | 'already-inside' | 'disabled' | 'quiet-hours' | 'cooldown';
}

const parseHHmm = (s: string): number => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(s);
  if (!match) throw new Error(`Invalid time "${s}", expected HH:mm`);
  return Number(match[1]) * 60 + Number(match[2]);
};

/** True if `now` falls in the quiet-hours window. Handles windows that cross midnight, e.g. 22:00–07:00. */
export function inQuietHours(now: Date, quiet?: QuietHours | null): boolean {
  if (!quiet) return false;
  const start = parseHHmm(quiet.start);
  const end = parseHHmm(quiet.end);
  if (start === end) return false;
  const minutes = now.getHours() * 60 + now.getMinutes();
  return start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end;
}

/**
 * The re-alert rule (Q6-B). This is a pure function: it takes the previous
 * state and returns the next state plus whether to alert.
 *
 * Entering a pin's radius alerts unless the user left it less than
 * `REALERT_COOLDOWN_MS` ago. There is no daily cap.
 */
export function reduceFenceEvent(
  prev: FenceState | undefined,
  event: FenceEvent,
  now: Date,
  settings: AlertSettings,
  cooldownMs: number = REALERT_COOLDOWN_MS,
): FenceDecision {
  const t = now.getTime();
  const state: FenceState = { inside: false, ...prev };

  if (event === 'exit') {
    // Only a real inside → outside transition counts as leaving. iOS reports
    // the initial state of every region when monitoring starts, as EXIT for
    // regions the user is outside of. Recording those as exits would start
    // the cooldown and suppress the user's first real entry (found in the M0
    // spike, DESIGN.md §8.6 S6).
    if (!state.inside) return { state, alert: false, reason: 'not-enter' };
    return { state: { ...state, inside: false, lastExitAt: t }, alert: false, reason: 'not-enter' };
  }
  if (event === 'registered-inside') {
    return { state: { ...state, inside: true }, alert: false, reason: 'not-enter' };
  }

  // event === 'enter'
  if (state.inside) {
    // Some OS versions report ENTER twice. A second one while already inside is ignored.
    return { state, alert: false, reason: 'already-inside' };
  }
  const entered: FenceState = { ...state, inside: true };
  if (!settings.alertsEnabled) return { state: entered, alert: false, reason: 'disabled' };
  if (inQuietHours(now, settings.quietHours)) {
    return { state: entered, alert: false, reason: 'quiet-hours' };
  }
  if (state.lastExitAt !== undefined && t - state.lastExitAt < cooldownMs) {
    return { state: entered, alert: false, reason: 'cooldown' };
  }
  return { state: { ...entered, lastAlertAt: t }, alert: true };
}
