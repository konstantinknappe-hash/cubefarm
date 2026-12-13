import { describe, expect, it } from 'vitest';
import type { StatusHistory } from '../../../../../shared/tabletSystemStatus';
import { activeInvocationBucket, budgetPresentation, compactReceiveSeconds, emphasizesReceiptAge, invocationSummary, suppliedChannels, type Budget, type Channel } from './dataAiModelsData';
import { elapsedSeconds } from './tradingSafetyData';

const start = '2026-12-06T19:00:00Z';
const middle = '2026-12-07T07:00:00Z';
const end = '2026-12-07T19:00:00Z';
const channel: Channel = {
  id: 'alpaca-crypto', type: 'market-stream', configuration: 'configured', expectation: 'continuous', status: 'stale',
  observedAt: end, eventAt: start, receiptAt: middle, retrievalAt: middle, thresholdSeconds: 300, errorAt: null, coverage: 'partial',
};
const history: StatusHistory = {
  domain: 'invocations', window: '24h', backend: null, from: start, to: end, coveredFrom: middle,
  coverage: 'partial', truncated: true, recordCount: 9, totals: null,
  buckets: [{ from: start, to: middle, counts: null }, { from: middle, to: end, counts: [3, 2, 1] }],
};
const budget: Budget = { backend: 'cubefarm', scope: 'local-rolling-hour', state: 'available', at: end, windowSeconds: 3600,
  used: 3, limit: 12, remaining: 9, utilization: .25, reason: 'none' };

describe('channel presentation evidence', () => {
  it('retains seconds below an hour, minutes below a day, and hours for longer ages', () => {
    expect([0, 28, 1_597, 64_816, 15_329, 187_978].map(compactReceiveSeconds))
      .toEqual([0, 28, 1_597, 64_800, 15_300, 187_200]);
    expect([null, -1, NaN, Infinity].map(compactReceiveSeconds)).toEqual([null, null, null, null]);
  });

  it('emphasizes only a valid receipt age supporting the reported stale classification', () => {
    expect(emphasizesReceiptAge(channel, 301)).toBe(true);
    for (const change of [{ status: 'recent' }, { status: 'retrieval-failed' }, { status: 'expected-inactivity' },
      { status: 'no-publication' }, { status: 'unknown' }, { status: 'unavailable' }, { expectation: 'market-closed' },
      { expectation: 'publication-driven' }, { expectation: 'scheduled' }, { thresholdSeconds: null }, { receiptAt: null }] as const) {
      expect(emphasizesReceiptAge({ ...channel, ...change }, 301)).toBe(false);
    }
    expect(emphasizesReceiptAge(channel, 300)).toBe(false);
    expect(emphasizesReceiptAge(channel, null)).toBe(false);
  });

  it('counts unique supplied identities by reported state, independently of retrieval timestamps', () => {
    const result = suppliedChannels([channel, channel, { ...channel, id: 'rss', status: 'retrieval-failed' },
      { ...channel, id: 'alpaca-news', status: 'no-publication' }, { ...channel, id: 'alpaca-equity', status: 'expected-inactivity' },
      { ...channel, id: 'social', status: 'unknown' }, { ...channel, id: 'etoro', status: 'unavailable' }]);
    expect(result).toMatchObject({ total: 6, counts: { stale: 1, 'retrieval-failed': 1, 'no-publication': 1,
      'expected-inactivity': 1, unknown: 1, unavailable: 1 } });
  });

  it('keeps an empty supplied selection distinct from identities with no observations', () => {
    expect(suppliedChannels([])).toMatchObject({ total: 0, counts: { stale: 0, unknown: 0 }, observationsUnavailable: false });
    expect(suppliedChannels([{ ...channel, status: 'unavailable' }])).toMatchObject({
      total: 1, counts: { stale: null, unknown: null, unavailable: 1 }, observationsUnavailable: true,
    });
  });

  it('keeps missing and invalid receipt ages unavailable', () => {
    expect(elapsedSeconds(channel.receiptAt, end)).toBe(43_200);
    expect(elapsedSeconds(end, end)).toBe(0);
    expect(elapsedSeconds(null, end)).toBeNull();
    expect(elapsedSeconds(end, middle)).toBeNull();
    expect(elapsedSeconds('invalid', end)).toBeNull();
  });
});

describe('invocation history presentation', () => {
  it('uses observed bucket sums for partial coverage and the tallest individual bar for the scale', () => {
    expect(invocationSummary(history)).toMatchObject({ recorded: 6, counts: [3, 2, 1], maximum: 3, ticks: [3, 2, 1, 0], unobserved: 1 });
    const complete: StatusHistory = { ...history, coverage: 'complete', coveredFrom: start, totals: [13, 1, 3],
      recordCount: 18, buckets: [{ from: start, to: end, counts: [13, 1, 3] }] };
    expect(invocationSummary(complete)).toMatchObject({ recorded: 18, counts: [13, 1, 3], maximum: 16, mismatch: true });
  });

  it('keeps verified zeros and unavailable observations separate', () => {
    const zero: StatusHistory = { ...history, buckets: [{ from: start, to: end, counts: [0, 0, 0] }] };
    expect(invocationSummary(zero)).toMatchObject({ recorded: 0, maximum: 1, ticks: [1, 0] });
    expect(invocationSummary({ ...history, buckets: [{ from: start, to: end, counts: null }] }))
      .toMatchObject({ recorded: null, counts: null, unobserved: 1 });
    expect(invocationSummary(undefined).counts).toBeNull();
  });

  it('selects by actual boundaries and respects an explicit observed or unobserved interval', () => {
    const [missing, positive] = history.buckets;
    const newerZero = { from: end, to: '2026-12-08T07:00:00Z', counts: [0, 0, 0] };
    expect(activeInvocationBucket([newerZero, positive, missing])).toBe(positive);
    expect(activeInvocationBucket([missing, newerZero])).toBe(newerZero);
    expect(activeInvocationBucket([positive, missing], { ...missing })).toBe(missing);
    expect(activeInvocationBucket([positive], missing)).toBe(positive);
    expect(activeInvocationBucket([missing])).toBeUndefined();
  });
});

describe('local budget presentation', () => {
  it('accepts verified zero, partial, fully used and over-limit values', () => {
    expect(budgetPresentation({ ...budget, used: 0, utilization: 0 }, end)).toEqual({ ratio: 0, meter: 0, excess: 0 });
    expect(budgetPresentation(budget, end)).toEqual({ ratio: .25, meter: .25, excess: 0 });
    expect(budgetPresentation({ ...budget, state: 'throttled', used: 12, utilization: 1 }, end)).toEqual({ ratio: 1, meter: 1, excess: 0 });
    expect(budgetPresentation({ ...budget, used: 15, remaining: 0, utilization: 1 }, end)).toEqual({ ratio: 1.25, meter: 1, excess: 3 });
  });

  it('omits the meter for missing, invalid, stale or incomparable observations', () => {
    for (const fields of [{ used: null }, { limit: null }, { limit: 0 }, { limit: -1 }, { at: null },
      { at: middle }, { utilization: null }, { utilization: .4 }, { scope: 'incomparable' }, { state: 'unknown' }] as const) {
      expect(budgetPresentation({ ...budget, ...fields }, end)).toBeNull();
    }
  });
});
