import { describe, expect, it } from 'vitest';
import { durationParts, elapsedSeconds, entryEvidenceWarning, localOrderEvidence } from './tradingSafetyData';
import type { StatusSnapshot } from '../../../../../shared/tabletSystemStatus';

const asOf = '2026-12-06T12:00:00Z';
const record = (id: string, createdAt: string) => ({
  id, createdAt, observedAt: asOf, phase: 'pre-submission' as const,
});
const orders: StatusSnapshot['trading']['orders'] = {
  at: asOf, count: 3, coverage: 'complete', oldestAgeSeconds: 2160, thresholdSeconds: 1800,
  records: [
    record('local-order:O-01', '2026-12-06T11:24:00Z'),
    record('local-order:O-02', '2026-12-06T11:30:00Z'),
    record('local-order:O-03', asOf),
  ],
};

describe('Trading & Safety presentation evidence', () => {
  it('only treats comparable restrictions as conflicts and preserves reported allowed or non-allowed states', () => {
    const storedAt = '2026-12-06T11:59:37Z';
    const control = { id: 'kill-switch', stored: 'inactive', runtime: 'unknown', runtimeAt: null, enforcement: null,
      observation: { state: 'recent', at: storedAt, maxAgeSeconds: 300 } } as const;
    const ready: Parameters<typeof entryEvidenceWarning>[0] = {
      entry: 'allowed', reason: 'none', state: 'ready', stateAt: asOf,
      stateFreshness: { state: 'recent', at: asOf, maxAgeSeconds: 300 }, controls: [control],
    };
    const blocked = { at: asOf, reason: 'kill-switch', result: 'entry-blocked' } as const;
    expect(entryEvidenceWarning(ready)).toBeNull();
    expect(entryEvidenceWarning({ ...ready, entry: 'blocked', state: 'blocked', reason: 'kill-switch' })).toBeNull();
    expect(entryEvidenceWarning({ ...ready, entry: 'unknown' })).toBeNull();
    expect(entryEvidenceWarning({ ...ready, reason: 'kill-switch' })).toBe('Conflicting evidence');
    expect(entryEvidenceWarning({ ...ready, controls: [{ ...control, enforcement: blocked }] })).toBe('Conflicting evidence');
    for (const controls of [
      [{ ...control, stored: 'active' as const }],
      [{ ...control, runtime: 'active' as const }],
      [{ ...control, enforcement: { ...blocked, at: storedAt } }],
      [{ ...control, stored: 'unknown' as const, observation: { ...control.observation, at: null, state: 'unavailable' as const } }],
    ]) expect(entryEvidenceWarning({ ...ready, controls })).toBe('Entry permission unconfirmed');
    expect(entryEvidenceWarning({ ...ready, stateFreshness: { ...ready.stateFreshness, state: 'stale' },
      controls: [{ ...control, enforcement: blocked }] })).toBe('Entry permission unconfirmed');
    expect(entryEvidenceWarning({ ...ready, controls: [control, { ...control, id: 'experimental-stop', stored: 'active', enforcement: blocked }] })).toBeNull();
    expect(elapsedSeconds(asOf, asOf)).toBe(0);
    expect(elapsedSeconds(asOf, storedAt)).toBeNull();
  });
  it('uses the exact boundary, a shared scale and genuine zero ages', () => {
    const result = localOrderEvidence(orders, asOf);
    expect(result.rows.map((row) => row.age)).toEqual([2160, 1800, 0]);
    expect(result.rows.map((row) => row.excess)).toEqual([360, 0, 0]);
    expect(result.exceeded).toBe(1);
    expect(result.oldestExceeded).toBe(true);
    expect(result.scale).toBe(2250);
  });

  it.each([[1799, false], [1800, false], [1801, true], [null, false], [NaN, false]] as const)(
    'highlights the oldest age of %s seconds only with supported excess',
    (age, highlighted) => {
      const created = new Date(Date.parse(asOf) - (age && Number.isFinite(age) ? age : 0) * 1000).toISOString();
      const snapshot = { ...orders, count: 1, oldestAgeSeconds: age, records: [record('local-order:O-01', created)] };
      expect(localOrderEvidence(snapshot, asOf).oldestExceeded).toBe(highlighted);
      expect(localOrderEvidence({ ...snapshot, coverage: 'partial' }, asOf).oldestExceeded).toBe(false);
      expect(localOrderEvidence({ ...snapshot, thresholdSeconds: 0 }, asOf).oldestExceeded).toBe(false);
    },
  );

  it('extends the scale to the oldest valid record without clipping', () => {
    const result = localOrderEvidence({ ...orders, records: [record('local-order:O-01', '2026-12-05T12:00:00Z')] }, asOf);
    expect(result.scale).toBe(86400);
    expect(result.rows[0].excess).toBe(84600);
    expect(result.exceeded).toBeNull();
  });

  it('distinguishes partial and unavailable coverage from a verified empty collection', () => {
    expect(localOrderEvidence({ ...orders, coverage: 'partial', count: null }, asOf).exceeded).toBeNull();
    expect(localOrderEvidence({ ...orders, records: [], coverage: 'unavailable', count: null }, asOf).exceeded).toBeNull();
    expect(localOrderEvidence({ ...orders, records: [], count: 0 }, asOf).exceeded).toBe(0);
  });

  it('rejects invalid ages, nonpositive thresholds and mismatched reference times', () => {
    expect(elapsedSeconds(null, asOf)).toBeNull();
    expect(elapsedSeconds('2026-12-06T12:00:01Z', asOf)).toBeNull();
    expect(elapsedSeconds(asOf, null)).toBeNull();
    expect(localOrderEvidence({ ...orders, thresholdSeconds: 0 }, asOf)).toMatchObject({ threshold: null, scale: null, exceeded: null });
    expect(localOrderEvidence({ ...orders, at: null }, asOf).exceeded).toBeNull();
    expect(localOrderEvidence({ ...orders, records: [record('local-order:O-01', '')], count: 1 }, asOf).rows[0].age).toBeNull();
  });

  it('keeps duration units and units at exact boundaries', () => {
    expect(durationParts(515)).toEqual([{ unit: 'minute', value: 8 }, { unit: 'second', value: 35 }]);
    expect(durationParts(1800)).toEqual([{ unit: 'minute', value: 30 }]);
    expect(durationParts(90001)).toEqual([{ unit: 'day', value: 1 }, { unit: 'hour', value: 1 }, { unit: 'second', value: 1 }]);
    expect(durationParts(0)).toEqual([{ unit: 'second', value: 0 }]);
  });
});
