import { describe, expect, it } from 'vitest';
import {
  inQuietHours,
  reduceFenceEvent,
  REALERT_COOLDOWN_MS,
  type AlertSettings,
  type FenceState,
} from '../src';

const ON: AlertSettings = { alertsEnabled: true };
const at = (h: number, m = 0) => new Date(2026, 10, 30, h, m);
const MIN = 60_000;

describe('reduceFenceEvent: Q6-B re-alert rule', () => {
  it('alerts on the first entry after watching', () => {
    const d = reduceFenceEvent(undefined, 'enter', at(12), ON);
    expect(d.alert).toBe(true);
    expect(d.state).toMatchObject({ inside: true, lastAlertAt: at(12).getTime() });
  });

  it('does not alert when monitoring starts while already inside', () => {
    const d = reduceFenceEvent(undefined, 'registered-inside', at(12), ON);
    expect(d.alert).toBe(false);
    expect(d.state.inside).toBe(true);
  });

  it('after a silent start inside, the next entry alerts once the user has been gone 30 min', () => {
    let s = reduceFenceEvent(undefined, 'registered-inside', at(12), ON).state;
    s = reduceFenceEvent(s, 'exit', at(12, 5), ON).state;
    expect(reduceFenceEvent(s, 'enter', at(12, 20), ON).reason).toBe('cooldown');
    expect(reduceFenceEvent(s, 'enter', at(12, 35), ON).alert).toBe(true);
  });

  it('suppresses re-entry less than 30 minutes after leaving (GPS jitter / quick step out)', () => {
    let s: FenceState = reduceFenceEvent(undefined, 'enter', at(12), ON).state;
    s = reduceFenceEvent(s, 'exit', at(12, 10), ON).state;
    const d = reduceFenceEvent(s, 'enter', at(12, 39), ON);
    expect(d.alert).toBe(false);
    expect(d.reason).toBe('cooldown');
    expect(d.state.inside).toBe(true);
  });

  it('alerts again at exactly the cooldown boundary', () => {
    let s = reduceFenceEvent(undefined, 'enter', at(12), ON).state;
    s = reduceFenceEvent(s, 'exit', at(12, 10), ON).state;
    const t = new Date(s.lastExitAt! + REALERT_COOLDOWN_MS);
    expect(reduceFenceEvent(s, 'enter', t, ON).alert).toBe(true);
  });

  it('has no daily cap: three visits spread through a day alert three times', () => {
    let s: FenceState | undefined;
    let alerts = 0;
    for (const [enterH, exitH] of [[9, 10], [13, 14], [18, 19]] as const) {
      const d = reduceFenceEvent(s, 'enter', at(enterH), ON);
      if (d.alert) alerts++;
      s = reduceFenceEvent(d.state, 'exit', at(exitH), ON).state;
    }
    expect(alerts).toBe(3);
  });

  it("ignores an EXIT when the user wasn't inside (iOS initial-state report), so the first entry still alerts", () => {
    // Monitoring starts and iOS reports EXIT for a region the user is outside of.
    const s = reduceFenceEvent(undefined, 'exit', at(12), ON).state;
    expect(s.lastExitAt).toBeUndefined();
    // The user walks in 40 s later. This must alert even with the 30-min cooldown.
    expect(reduceFenceEvent(s, 'enter', new Date(at(12).getTime() + 40_000), ON).alert).toBe(true);
  });

  it('ignores a duplicate ENTER while already inside', () => {
    const s = reduceFenceEvent(undefined, 'enter', at(12), ON).state;
    const d = reduceFenceEvent(s, 'enter', at(12, 1), ON);
    expect(d).toMatchObject({ alert: false, reason: 'already-inside' });
  });

  it('respects the master switch but still tracks state', () => {
    const d = reduceFenceEvent(undefined, 'enter', at(12), { alertsEnabled: false });
    expect(d).toMatchObject({ alert: false, reason: 'disabled', state: { inside: true } });
  });

  it('drops alerts during quiet hours (FR-ALR-5) and does not save them for later', () => {
    const settings: AlertSettings = { alertsEnabled: true, quietHours: { start: '22:00', end: '07:00' } };
    const d = reduceFenceEvent(undefined, 'enter', at(23, 30), settings);
    expect(d).toMatchObject({ alert: false, reason: 'quiet-hours' });
    // Still inside when quiet hours end: nothing fires.
    expect(reduceFenceEvent(d.state, 'enter', at(7, 30), settings).alert).toBe(false);
  });

  it('accepts a custom cooldown', () => {
    let s = reduceFenceEvent(undefined, 'enter', at(12), ON).state;
    s = reduceFenceEvent(s, 'exit', at(12, 1), ON).state;
    expect(reduceFenceEvent(s, 'enter', new Date(s.lastExitAt! + 2 * MIN), ON, MIN).alert).toBe(true);
  });
});

describe('inQuietHours', () => {
  const overnight = { start: '22:00', end: '07:00' };
  it.each([
    [at(21, 59), false],
    [at(22, 0), true],
    [at(3, 0), true],
    [at(6, 59), true],
    [at(7, 0), false],
  ])('overnight window at %s → %s', (d, expected) => {
    expect(inQuietHours(d, overnight)).toBe(expected);
  });

  it('handles same-day windows', () => {
    const lunch = { start: '12:00', end: '13:00' };
    expect(inQuietHours(at(12, 30), lunch)).toBe(true);
    expect(inQuietHours(at(13, 0), lunch)).toBe(false);
  });

  it('treats a missing or empty window as off', () => {
    expect(inQuietHours(at(3), null)).toBe(false);
    expect(inQuietHours(at(3), { start: '05:00', end: '05:00' })).toBe(false);
  });

  it('rejects malformed times', () => {
    expect(() => inQuietHours(at(3), { start: '25:00', end: '07:00' })).toThrow();
  });
});
