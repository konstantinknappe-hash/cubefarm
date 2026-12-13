import type { StatusSnapshot } from '../../../../../shared/tabletSystemStatus';

export function elapsedSeconds(from: string | null, to: string | null): number | null {
  if (!from || !to) return null;
  const elapsed = (Date.parse(to) - Date.parse(from)) / 1000;
  return Number.isFinite(elapsed) && elapsed >= 0 ? Math.floor(elapsed) : null;
}

export function entryEvidenceWarning(trading: Pick<StatusSnapshot['trading'], 'entry' | 'reason' | 'state' | 'stateAt' | 'stateFreshness' | 'controls'>) {
  if (trading.entry !== 'allowed') return null;
  // The reason belongs to the reported permission. Other observations have their own clocks.
  if (trading.reason === 'kill-switch' || trading.reason === 'risk-pause') return 'Conflicting evidence';
  const recent = trading.stateFreshness.state === 'recent';
  const restrictedTrader = trading.state === 'blocked' || trading.state === 'paused';
  const kill = trading.controls.find((control) => control.id === 'kill-switch');
  const riskPause = trading.controls.find((control) => control.id === 'risk-pause');
  const blocked = kill?.enforcement?.result === 'entry-blocked' ? kill.enforcement : null;
  if (recent && blocked && blocked.at === trading.stateAt) return 'Conflicting evidence';
  // Stored or runtime activation and an earlier enforcement result warrant caution on their own.
  const incompleteKillEvidence = kill?.stored !== 'not-applicable' &&
    (kill?.stored !== 'inactive' || kill.observation.state !== 'recent');
  const riskRestriction = riskPause?.stored === 'active' || riskPause?.runtime === 'active' || riskPause?.enforcement?.result === 'entry-blocked';
  return !recent || restrictedTrader || trading.reason !== 'none' || blocked || kill?.runtime === 'active' || incompleteKillEvidence || riskRestriction
    ? 'Entry permission unconfirmed' : null;
}

export function durationParts(seconds: number) {
  let remainder = seconds;
  return ([['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]] as const).flatMap(([unit, size]) => {
    const value = Math.floor(remainder / size);
    remainder %= size;
    return value || (unit === 'second' && seconds === 0) ? [{ unit, value }] : [];
  });
}

export function localOrderEvidence(orders: StatusSnapshot['trading']['orders'], asOf: string) {
  const threshold = Number.isFinite(orders.thresholdSeconds) && orders.thresholdSeconds > 0 ? orders.thresholdSeconds : null;
  const rows = orders.records.map((order) => {
    const age = elapsedSeconds(order.createdAt, asOf);
    const excess = age === null || threshold === null ? null : Math.max(0, age - threshold);
    return { ...order, age, excess };
  });
  const comparable = orders.coverage === 'complete' && orders.at === asOf && orders.count === rows.length &&
    threshold !== null && rows.every((row) => row.age !== null);
  return {
    rows, threshold,
    oldestExceeded: comparable && orders.oldestAgeSeconds !== null && Number.isFinite(orders.oldestAgeSeconds) &&
      orders.oldestAgeSeconds > threshold,
    exceeded: comparable ? rows.filter((row) => (row.excess ?? 0) > 0).length : null,
    scale: threshold === null ? null : Math.max(threshold * 1.25, ...rows.map((row) => row.age ?? 0)),
  };
}
