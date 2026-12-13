// Presentation rules for supplied task records and historical buckets.
import { taskStates, type StatusHistory, type StatusSnapshot } from '../../../../../shared/tabletSystemStatus';

export type TaskRecord = StatusSnapshot['tasks']['records'][number];
export type TaskOutcome = 'completed' | 'failed' | 'cancelled';
export const outcomes = ['completed', 'failed', 'cancelled'] as const;
export const analyticalRoles = { collect: 'Collector', review: 'Reviewer', decide: 'Decider' } as const;
const tones: Partial<Record<TaskRecord['state'], string>> = { claimed: 'blue', deferred: 'warn', completed: 'good', failed: 'bad' };
export const taskTone = (state: TaskRecord['state']) => 'status-tone-' + (tones[state] ?? 'neutral');

export function inTaskWindow(task: TaskRecord, window: Pick<StatusHistory, 'from' | 'to'>) {
  if (!task.terminalAt) return false;
  const at = Date.parse(task.terminalAt);
  return at >= Date.parse(window.from) && at < Date.parse(window.to);
}

export function taskTimestamp(task: Pick<TaskRecord, 'terminalAt' | 'startedAt'> & { createdAt: string | null }) {
  if (task.terminalAt) return { at: task.terminalAt, kind: 'Retained end', shortKind: 'End' } as const;
  if (task.startedAt) return { at: task.startedAt, kind: 'Retained start', shortKind: 'Start' } as const;
  if (task.createdAt) return { at: task.createdAt, kind: 'Created', shortKind: 'Created' } as const;
  return null;
}

export function suppliedTaskCounts(records: TaskRecord[], daily?: StatusHistory) {
  return Object.fromEntries(taskStates.map((state) => [
    state, records.filter((row) => row.state === state &&
      (!daily || !outcomes.some((outcome) => outcome === state) || inTaskWindow(row, daily))).length,
  ])) as Record<TaskRecord['state'], number>;
}

type TaskBucket = StatusHistory['buckets'][number];
type BucketBounds = Pick<TaskBucket, 'from' | 'to'>;

export function selectTaskBucket(buckets: TaskBucket[], selected?: BucketBounds) {
  const explicit = selected && buckets.find((bucket) => bucket.from === selected.from && bucket.to === selected.to);
  if (explicit) return explicit;
  const newestFirst = buckets.filter((bucket) => bucket.counts !== null)
    .toSorted((a, b) => Date.parse(b.from) - Date.parse(a.from));
  return newestFirst.find((bucket) => bucket.counts?.some((value) => value > 0)) ?? newestFirst[0];
}

export function summarizeTaskBuckets(series: StatusHistory) {
  const observed = series.buckets.flatMap((bucket) => bucket.counts === null ? [] : [bucket.counts]);
  const counts = series.totals ?? (observed.length ? outcomes.map((_, i) =>
    observed.reduce((sum, bucket) => sum + bucket[i], 0)) : null);
  const peak = Math.max(0, ...observed.flat());
  const interval = Math.max(1, Math.ceil(peak / 4));
  const maximum = Math.max(1, Math.ceil(peak / interval)) * interval;
  const ticks = Array.from({ length: maximum / interval + 1 }, (_, i) => maximum - i * interval);
  return { counts, total: counts?.reduce((sum, value) => sum + value, 0) ?? null, maximum, ticks,
    unobserved: series.buckets.length - observed.length };
}

export function retainedTaskOutcomeMismatch(records: TaskRecord[], series: StatusHistory | undefined) {
  // Supplied task rows and bucket aggregates have independent retention. A bucket can
  // contain more outcomes than the retained selection. Flag only the opposite case.
  return series?.buckets.some((bucket) => bucket.counts?.some((count, i) => records.filter((row) =>
    row.state === outcomes[i] && inTaskWindow(row, bucket)).length > count)) ?? false;
}
