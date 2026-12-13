// Presentation rules for supplied diagnostic records and historical buckets.
import type { StatusHistory, StatusSnapshot } from '../../../../../shared/tabletSystemStatus';
import type { StatusTarget } from './statusComponents';

export type Check = StatusSnapshot['checks'][number];
export type DiagnosticEvent = StatusSnapshot['events'][number];
export type WindowBounds = Pick<StatusHistory, 'from' | 'to'>;
export const checkResults = ['failed', 'warning', 'unavailable', 'unknown', 'passed', 'not-applicable'] as const satisfies readonly Check['result'][];
export const checkScopes = ['periodic-operations', 'health-audit', 'analyst-observation'] as const satisfies readonly Check['scope'][];
export type CheckFilter = Check['result'] | 'all' | 'flagged';
export const eventShortcuts = ['all', 'error', 'warning', 'info', 'cleared'] as const;
export type EventShortcut = typeof eventShortcuts[number];

export function matchesCheck(row: Check, filter: CheckFilter) {
  return filter === 'all' || (filter === 'flagged' ? row.result === 'warning' || row.result === 'failed' : row.result === filter);
}

export function matchesEvent(row: DiagnosticEvent, filter: EventShortcut) {
  return filter === 'all' || (filter === 'cleared' ? row.kind === 'cleared' : row.severity === filter);
}

export function eventsInWindow(events: DiagnosticEvent[], bounds?: WindowBounds) {
  if (!bounds) return [];
  return events.filter(({ time }) => time >= bounds.from && time < bounds.to);
}

export function diagnosticChart(series: StatusHistory) {
  const observed = series.buckets.flatMap((bucket) => bucket.counts === null ? [] : [bucket.counts]);
  const counts = series.totals ?? (observed.length ? [0, 1, 2].map((i) => observed.reduce((sum, bucket) => sum + bucket[i], 0)) : null);
  const peak = Math.max(0, ...observed.flat());
  const step = Math.max(1, Math.ceil(peak / 4));
  const maximum = Math.max(1, Math.ceil(peak / step)) * step;
  return { counts, maximum, ticks: Array.from({ length: maximum / step + 1 }, (_, i) => maximum - i * step),
    unobserved: series.buckets.length - observed.length };
}

export const componentSections: Partial<Record<DiagnosticEvent['component'], StatusTarget>> = {
  trader: { view: 'trading', section: 'trading-state' }, gateway: { view: 'trading', section: 'safety' },
  risk: { view: 'trading', section: 'safety' }, broker: { view: 'trading', section: 'broker' },
  coordinator: { view: 'agents', section: 'coordinator' }, scan: { view: 'agents', section: 'coordinator' },
  data: { view: 'data', section: 'sources' }, ai: { view: 'data', section: 'backends' },
};

export function diagnosticTone(value: string) {
  if (value === 'failed' || value === 'error') return 'status-tone-bad';
  if (value === 'warning' || value === 'stale') return 'status-tone-warn';
  if (value === 'passed') return 'status-tone-good';
  if (value === 'info' || value === 'cleared') return 'status-tone-blue';
  return 'status-tone-neutral';
}
