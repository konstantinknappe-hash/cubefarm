import { describe, expect, it } from 'vitest';
import type { StatusHistory } from '../../../../../shared/tabletSystemStatus';
import { diagnosticChart, eventsInWindow, matchesCheck, matchesEvent, type Check, type DiagnosticEvent } from './diagnosticsHistoryData';
import { selectTaskBucket } from './agentsTasksData';

const start = '2026-12-07T00:00:00Z';
const middle = '2026-12-07T12:00:00Z';
const end = '2026-12-08T00:00:00Z';
const cleared: DiagnosticEvent = {
  id: 'event:E-04', kind: 'cleared', severity: 'info', time: middle, observedAt: middle,
  component: 'scan', source: 'named-check', reason: 'none', related: { type: 'check', id: 'analyst-scan' },
};
const check: Check = {
  id: 'pending-order-age', scope: 'periodic-operations', result: 'warning', component: 'gateway', reason: 'none',
  at: end, threshold: 1_800, unit: 'seconds', freshness: { at: end, maxAgeSeconds: 600, state: 'recent' },
};
const partial: StatusHistory = {
  domain: 'diagnostics', window: '24h', backend: null, from: start, to: end, coveredFrom: middle,
  coverage: 'partial', truncated: true, recordCount: 15, totals: null,
  buckets: [{ from: start, to: middle, counts: null }, { from: middle, to: end, counts: [3, 2, 1] }],
};

describe('supplied diagnostic records', () => {
  it('distinguishes checklist warning-or-failed results from the literal warning filter', () => {
    expect(matchesCheck(check, 'flagged')).toBe(true);
    expect(matchesCheck({ ...check, result: 'failed' }, 'flagged')).toBe(true);
    expect(matchesCheck({ ...check, result: 'failed' }, 'warning')).toBe(false);
    expect(matchesCheck({ ...check, result: 'unavailable' }, 'flagged')).toBe(false);
  });

  it('keeps warning clearance type and severity independent', () => {
    expect(matchesEvent(cleared, 'info')).toBe(true);
    expect(matchesEvent(cleared, 'cleared')).toBe(true);
    expect(matchesEvent({ ...cleared, severity: 'error' }, 'cleared')).toBe(true);
    expect(matchesEvent({ ...cleared, kind: 'alarm' }, 'cleared')).toBe(false);
  });

  it('filters by half-open event occurrence boundaries, independently of observation time', () => {
    expect(eventsInWindow([{ ...cleared, time: start, observedAt: end }, cleared, { ...cleared, time: end }], { from: start, to: end })
      .map((event) => event.time)).toEqual([start, middle]);
    expect(eventsInWindow([cleared], { from: start, to: middle })).toEqual([]);
  });
});

describe('diagnostic chart presentation', () => {
  it('summarizes observed buckets and scales to an individual bar without reconstructing the all-event total', () => {
    expect(diagnosticChart(partial)).toMatchObject({ counts: [3, 2, 1], maximum: 3, ticks: [3, 2, 1, 0], unobserved: 1 });
    const large = { ...partial, buckets: [{ from: start, to: end, counts: [7, 5, 2] }] };
    expect(diagnosticChart(large)).toMatchObject({ maximum: 8, ticks: [8, 6, 4, 2, 0] });
  });

  it('distinguishes zero from missing data and prefers the latest usable bucket', () => {
    const [missing, positive] = partial.buckets;
    const zero = { ...positive, counts: [0, 0, 0] };
    expect(diagnosticChart({ ...partial, buckets: [zero] })).toMatchObject({ counts: [0, 0, 0], ticks: [1, 0] });
    expect(diagnosticChart({ ...partial, buckets: [missing] })).toMatchObject({ counts: null, unobserved: 1 });
    expect(selectTaskBucket([positive, missing])).toBe(positive);
    expect(selectTaskBucket([zero, missing])).toBe(zero);
    expect(selectTaskBucket([missing])).toBeUndefined();
    expect(selectTaskBucket([missing, positive], missing)).toBe(missing);
  });
});
