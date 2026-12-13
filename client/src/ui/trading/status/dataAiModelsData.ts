// Presentation calculations over validated data and AI observations.
import type { StatusHistory, StatusSnapshot } from '../../../../../shared/tabletSystemStatus';

export type Channel = StatusSnapshot['data'][number];
export type Backend = StatusSnapshot['ai']['backends'][number];
export type Budget = StatusSnapshot['ai']['budget'];
export type Bucket = StatusHistory['buckets'][number];

export const channelStates = ['recent', 'stale', 'retrieval-failed', 'unknown', 'unavailable', 'expected-inactivity', 'no-publication', 'not-applicable'] as const satisfies readonly Channel['status'][];
export const channelTypes = ['market-stream', 'news', 'filings', 'social', 'observer'] as const satisfies readonly Channel['type'][];
export const invocationOutcomes = ['Successful', 'Failed', 'Other'] as const;

export function compactReceiveSeconds(seconds: number | null) {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return null;
  const precision = seconds >= 86_400 ? 3_600 : seconds >= 3_600 ? 60 : 1;
  return Math.floor(seconds / precision) * precision;
}

export function emphasizesReceiptAge(channel: Channel, seconds: number | null) {
  // The validated stale state currently requires a continuous source and a receipt beyond its supplied threshold.
  return channel.status === 'stale' && channel.expectation === 'continuous' &&
    channel.receiptAt !== null && channel.thresholdSeconds !== null && channel.thresholdSeconds > 0 &&
    seconds !== null && Number.isFinite(seconds) && seconds > channel.thresholdSeconds;
}

export function suppliedChannels(rows: Channel[]) {
  const identities = [...new Map(rows.map((row) => [row.id, row])).values()];
  const observationsUnavailable = identities.length > 0 && identities.every((row) => row.status === 'unavailable');
  const counts = Object.fromEntries(channelStates.map((state) => [
    state, observationsUnavailable && state !== 'unavailable' ? null : identities.filter((row) => row.status === state).length,
  ])) as Record<Channel['status'], number | null>;
  return { total: identities.length, counts, observationsUnavailable };
}

export function invocationSummary(series?: StatusHistory) {
  const observed = series?.buckets.flatMap((bucket) => bucket.counts === null ? [] : [bucket.counts]) ?? [];
  const counts = series?.totals ?? (observed.length ? invocationOutcomes.map((_, i) =>
    observed.reduce((sum, bucket) => sum + bucket[i], 0)) : null);
  const summed = counts?.reduce((sum, value) => sum + value, 0) ?? null;
  const complete = series?.coverage === 'complete';
  const recorded = complete ? series.recordCount : summed;
  const peak = Math.max(0, ...observed.flat());
  const step = Math.max(1, Math.ceil(peak / 4));
  const maximum = Math.max(1, Math.ceil(peak / step)) * step;
  return { recorded, counts, maximum, ticks: Array.from({ length: maximum / step + 1 }, (_, i) => maximum - i * step),
    unobserved: (series?.buckets.length ?? 0) - observed.length,
    mismatch: complete && recorded !== null && summed !== null && recorded !== summed };
}

export function activeInvocationBucket(buckets: Bucket[], selected?: Pick<Bucket, 'from' | 'to'>) {
  const explicit = selected && buckets.find((bucket) => bucket.from === selected.from && bucket.to === selected.to);
  if (explicit) return explicit;
  const observed = buckets.filter((bucket) => bucket.counts !== null).toSorted((a, b) => Date.parse(b.from) - Date.parse(a.from));
  return observed.find((bucket) => bucket.counts?.some((n) => n > 0)) ?? observed[0];
}

export function budgetPresentation(budget: Budget, asOf: string) {
  const { used, limit, utilization } = budget;
  if (budget.scope !== 'local-rolling-hour' || budget.at !== asOf ||
      (budget.state !== 'available' && budget.state !== 'throttled') ||
      used === null || !Number.isInteger(used) || used < 0 ||
      limit === null || !Number.isInteger(limit) || limit <= 0 ||
      utilization === null || utilization !== Math.min(1, used / limit)) return null;
  // The contract caps its utilization field. Retain the compatible uncapped ratio for an over-limit display.
  return { ratio: used > limit ? used / limit : utilization, meter: utilization, excess: Math.max(0, used - limit) };
}
