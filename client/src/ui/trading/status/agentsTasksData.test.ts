import { describe, expect, it } from 'vitest';
import type { StatusHistory } from '../../../../../shared/tabletSystemStatus';
import { inTaskWindow, retainedTaskOutcomeMismatch, selectTaskBucket, summarizeTaskBuckets, suppliedTaskCounts, taskTimestamp, type TaskRecord } from './agentsTasksData';

const from = '2026-10-24T23:00:00Z';
const to = '2026-10-25T23:00:00Z';
const middle = '2026-10-25T11:00:00Z';
const sample: TaskRecord = {
  id: 'task:T-01', kind: 'collect', state: 'completed', priority: 'normal', configuredBackend: 'cubefarm',
  backend: null, model: null, attempts: 0, createdAt: from, eligibleAt: from, startedAt: null, terminalAt: from,
  durationSeconds: null, parent: null, reason: 'none',
};
const partial: StatusHistory = {
  domain: 'tasks', window: '24h', backend: null, from, to, coveredFrom: middle,
  coverage: 'partial', truncated: true, recordCount: 6, totals: null,
  buckets: [{ from, to: middle, counts: null }, { from: middle, to, counts: [0, 0, 0] }],
};

describe('supplied task evidence', () => {
  it('qualifies excess retained outcomes only where a comparable observed bucket exists', () => {
    const observed = { ...sample, terminalAt: middle };
    expect(retainedTaskOutcomeMismatch([sample], partial)).toBe(false);
    expect(retainedTaskOutcomeMismatch([observed], partial)).toBe(true);
    const broader = { ...partial, buckets: [{ from, to: middle, counts: null }, { from: middle, to, counts: [3, 0, 0] }] };
    expect(retainedTaskOutcomeMismatch([observed], broader)).toBe(false);
  });
  it('uses the exact half-open terminal window across a local clock change', () => {
    expect(inTaskWindow(sample, partial)).toBe(true);
    expect(inTaskWindow({ ...sample, terminalAt: to }, partial)).toBe(false);
    expect(inTaskWindow({ ...sample, terminalAt: null }, partial)).toBe(false);
    expect(suppliedTaskCounts([sample, { ...sample, terminalAt: to }, { ...sample, state: 'deferred', terminalAt: null }], partial))
      .toMatchObject({ completed: 1, deferred: 1, waiting: 0 });
  });

  it('names the specific source field used by the representative time', () => {
    expect(taskTimestamp(sample)).toEqual({ at: from, kind: 'Retained end', shortKind: 'End' });
    expect(taskTimestamp({ ...sample, terminalAt: null, startedAt: middle })).toEqual({ at: middle, kind: 'Retained start', shortKind: 'Start' });
    expect(taskTimestamp({ ...sample, terminalAt: null })).toEqual({ at: from, kind: 'Created', shortKind: 'Created' });
    expect(taskTimestamp({ terminalAt: null, startedAt: null, createdAt: null })).toBeNull();
  });

  it('counts observed zero separately from missing buckets and retained records', () => {
    expect(summarizeTaskBuckets(partial)).toMatchObject({ counts: [0, 0, 0], total: 0, unobserved: 1, maximum: 1, ticks: [1, 0] });
    const unavailable = { ...partial, buckets: partial.buckets.map((bucket) => ({ ...bucket, counts: null })) };
    expect(summarizeTaskBuckets(unavailable)).toMatchObject({ counts: null, total: null, unobserved: 2 });
  });

  it('scales to individual bars rather than the sum of grouped outcomes', () => {
    for (const [groups, maximum, ticks] of [
      [[1, 1, 1], 1, [1, 0]], [[2, 1, 1], 2, [2, 1, 0]],
    ] as const) {
      const series = { ...partial, buckets: [{ from, to: middle, counts: null }, { from: middle, to, counts: [...groups] }] };
      expect(summarizeTaskBuckets(series)).toMatchObject({ maximum, ticks });
    }
  });

  it('picks the latest positive observed interval by its supplied time', () => {
    const early = { from, to: middle, counts: [9, 0, 0] };
    const latestPositive = { from: middle, to, counts: [0, 1, 0] };
    const lateZero = { from: to, to: '2026-10-26T11:00:00Z', counts: [0, 0, 0] };
    expect(selectTaskBucket([lateZero, latestPositive, early])).toBe(latestPositive);
    expect(selectTaskBucket([lateZero, { ...early, counts: [0, 0, 0] }])).toBe(lateZero);
    expect(selectTaskBucket([{ ...early, counts: null }])).toBeUndefined();
  });

  it('preserves explicit bounds across snapshots and falls back when either boundary changes', () => {
    const zero = { from, to: middle, counts: [0, 0, 0] };
    const positive = { from: middle, to, counts: [2, 1, 1] };
    const refreshedZero = { ...zero };
    expect(selectTaskBucket([refreshedZero, positive], zero)).toBe(refreshedZero);
    const unobserved = { ...zero, counts: null };
    expect(selectTaskBucket([unobserved, positive], zero)).toBe(unobserved);
    expect(selectTaskBucket([{ ...zero, to }, positive], zero)).toBe(positive);
  });

  it('keeps the zero baseline and integer ticks above the largest count', () => {
    const complete: StatusHistory = { ...partial, coverage: 'complete', totals: [13, 1, 3],
      buckets: [{ from, to, counts: [13, 1, 3] }] };
    expect(summarizeTaskBuckets(complete)).toMatchObject({ total: 17, maximum: 16, ticks: [16, 12, 8, 4, 0] });
  });
});
