import { z } from 'zod';

export const systemStatusVersion = 'moneyprint.tablet.system-status/v1';
export const systemStatusPath = '/api/tablet/system-status';
export const systemStatusMaxBytes = 192 * 1024;
export const scenarios = ['mixed', 'ready', 'blocked', 'uncertain', 'reconciliation', 'workload', 'stale', 'idle', 'data', 'ai', 'empty', 'unavailable', 'limited'] as const;
export const statusQuery = z.strictObject({ scenario: z.enum(scenarios).default('mixed') });
export const components = ['trader', 'coordinator', 'scan', 'gateway', 'risk', 'broker', 'data', 'director', 'storage', 'ai'] as const;
export const backends = ['cubefarm', 'codex', 'claude'] as const;
export const taskKinds = ['collect', 'review', 'decide'] as const;
export const taskStates = ['waiting', 'claimed', 'deferred', 'completed', 'failed', 'cancelled'] as const;
export const historyWindows = ['24h', '7d', '30d'] as const;
export const eventKinds = ['alarm', 'cleared', 'reconciled', 'reconcile-failed', 'state-change', 'entry-blocked', 'safety', 'task-failed', 'invocation-failed', 'data-stale'] as const;
const time = z.iso.datetime({ precision: 0 });
const count = z.number().int().min(0).max(100_000);
const duration = z.number().int().min(1).max(2_592_000);
const checkId = z.enum(['trader-heartbeat', 'coordinator-heartbeat', 'analyst-scan', 'broker-reconciliation', 'research-timer',
  'disk-free-bytes', 'disk-free-share', 'pending-order-age', 'deploy-heartbeat', 'broker-match']);
const taskId = z.string().regex(/^task:T-[0-9]{2,3}$/);
const eventId = z.string().regex(/^event:E-[0-9]{2,3}$/);
const outcome = z.enum(['passed', 'failed', 'warning', 'unknown', 'unavailable', 'not-applicable']);
const availability = z.enum(['complete', 'partial', 'unavailable']);
const component = z.enum(components);
const backend = z.enum(backends);
const reason = z.enum(['none', 'kill-switch', 'risk-pause', 'comparison-mismatch', 'retrieval-failed', 'attempt-failed', 'local-budget', 'stale-source', 'insufficient-evidence', 'signal-expired', 'buying-power']);
const controlState = z.enum(['active', 'inactive', 'unknown', 'not-applicable']);
const model = z.enum(['gpt-5.4', 'claude-sonnet-4-6']);
const freshness = z.strictObject({ at: time.nullable(), maxAgeSeconds: duration, state: z.enum(['recent', 'stale', 'unknown', 'unavailable']) });
const check = z.strictObject({
  id: checkId, component, scope: z.enum(['periodic-operations', 'health-audit', 'analyst-observation']), result: outcome,
  at: time, threshold: z.number().positive().nullable(), unit: z.enum(['seconds', 'GiB', 'percent']).nullable(),
  reason, freshness,
});
const trading = z.strictObject({
  configuredMode: z.literal('signals-only'), observedMode: z.literal('signals-only').nullable(),
  configuredProfile: z.literal('PAPER_LAB'), effectiveProfile: z.literal('PAPER_LAB').nullable(),
  state: z.enum(['ready', 'blocked', 'paused', 'unknown']), stateAt: time.nullable(), stateFreshness: freshness, since: time.nullable(),
  entry: z.enum(['allowed', 'blocked', 'paused', 'unknown']), reason, heartbeat: freshness,
  startup: z.strictObject({ result: outcome, at: time, scope: z.literal('startup-guard') }).nullable(),
  controls: z.array(z.strictObject({
    id: z.enum(['kill-switch', 'risk-pause', 'autotrade-pause', 'experimental-stop']),
    stored: controlState, observation: freshness, runtime: controlState, runtimeAt: time.nullable(),
    enforcement: z.strictObject({ at: time, result: z.enum(['entry-blocked', 'entry-allowed']), reason }).nullable(),
  })).length(4),
  rules: z.array(z.strictObject({
    id: z.enum(['position-size', 'gross-exposure', 'daily-loss', 'drawdown', 'daily-entry', 'buying-power', 'account-permissions', 'signal-validity', 'experimental-limit']),
    applicability: z.enum(['applicable', 'not-applied', 'not-applicable', 'unknown']),
    configured: count.nullable(), effective: count.nullable(), unit: z.enum(['percent', 'orders', 'seconds']).nullable(),
    decision: outcome, reason, at: time.nullable(),
  })).max(12),
  reconciliation: z.strictObject({
    broker: z.literal('alpaca-paper'), scope: z.literal('local-broker-comparison'), coverage: availability, freshness,
    reachability: z.literal('unknown'), authentication: z.literal('unknown'), permissions: z.literal('unknown'),
    records: z.array(z.strictObject({
      id: z.string().regex(/^reconciliation:R-[0-9]{2}$/), at: time, result: z.enum(['passed', 'failed']), reason,
    })).max(12),
  }),
  orders: z.strictObject({
    coverage: availability, at: time.nullable(), count: count.nullable(), oldestAgeSeconds: count.nullable(), thresholdSeconds: duration,
    records: z.array(z.strictObject({
      id: z.string().regex(/^local-order:O-[0-9]{2}$/), createdAt: time, observedAt: time,
      phase: z.enum(['pre-submission', 'submission-uncertain', 'partial-fill']),
    })).max(20),
  }),
});
const tasks = z.strictObject({
  heartbeat: freshness, scan: freshness, configuredBackend: backend, preferredBackend: backend,
  queue: z.strictObject({ at: time.nullable(), coverage: availability, waiting: count.nullable(), claimed: count.nullable(), deferred: count.nullable() }),
  records: z.array(z.strictObject({
    id: taskId, kind: z.enum(taskKinds), state: z.enum(taskStates), priority: z.enum(['low', 'normal', 'high']),
    configuredBackend: backend, backend: backend.nullable(), model: model.nullable(), attempts: count,
    createdAt: time, eligibleAt: time, startedAt: time.nullable(), terminalAt: time.nullable(),
    durationSeconds: count.nullable(), parent: taskId.nullable(), reason,
  })).max(60),
});
const data = z.array(z.strictObject({
  id: z.enum(['alpaca-equity', 'alpaca-crypto', 'alpaca-news', 'rss', 'disclosures', 'social', 'etoro']),
  type: z.enum(['market-stream', 'news', 'filings', 'social', 'observer']),
  configuration: z.enum(['configured', 'not-configured', 'invalid', 'unknown']),
  expectation: z.enum(['continuous', 'market-closed', 'publication-driven', 'scheduled', 'unknown']),
  status: z.enum(['recent', 'stale', 'expected-inactivity', 'no-publication', 'retrieval-failed', 'unknown', 'unavailable', 'not-applicable']),
  observedAt: time, eventAt: time.nullable(), receiptAt: time.nullable(), retrievalAt: time.nullable(),
  thresholdSeconds: duration.nullable(), errorAt: time.nullable(), coverage: availability,
})).max(8);
const ai = z.strictObject({
  backends: z.array(z.strictObject({
    id: backend, assignment: z.enum(['preferred', 'configured', 'capability']),
    configuredModel: model.nullable(), observedModel: model.nullable(),
    lastSuccessAt: time.nullable(), lastFailureAt: time.nullable(),
  })).max(3),
  budget: z.strictObject({
    backend,
    scope: z.enum(['local-rolling-hour', 'incomparable']), state: z.enum(['available', 'throttled', 'unknown', 'unlimited', 'not-applicable']),
    at: time.nullable(), windowSeconds: z.literal(3600), limit: count.nullable(), used: count.nullable(),
    remaining: count.nullable(), utilization: z.number().min(0).max(1).nullable(), reason,
  }),
});
const events = z.array(z.strictObject({
  id: eventId, component, kind: z.enum(eventKinds), severity: z.enum(['info', 'warning', 'error']),
  time, observedAt: time, reason, source: z.enum(['named-check', 'trader-record', 'reconciliation-record', 'task-record', 'invocation-record', 'data-observation']),
  related: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('task'), id: taskId }),
    z.strictObject({ type: z.literal('check'), id: checkId }),
  ]).nullable(),
})).max(100);
const history = z.strictObject({
  domain: z.enum(['tasks', 'invocations', 'diagnostics']), window: z.enum(historyWindows), backend: backend.nullable(),
  from: time, to: time, coveredFrom: time.nullable(), coverage: availability, truncated: z.boolean(),
  recordCount: count.nullable(),
  totals: z.array(count).length(3).nullable(), buckets: z.array(z.strictObject({
    from: time, to: time, counts: z.array(count).length(3).nullable(),
  })).min(1).max(12),
});

export const statusSnapshot = z.strictObject({
  version: z.literal(systemStatusVersion), resource: z.literal('snapshot'), mode: z.literal('fixture'),
  scenario: z.enum(scenarios), asOf: time, generatedAt: time,
  environment: z.literal('paper'), source: z.literal('prepared-synthetic-observations'),
  configuration: z.strictObject({ source: z.literal('checked-in-example'), directorActivation: z.literal('intended-disabled') }),
  checklist: z.strictObject({
    id: z.literal('periodic-operations'), observation: freshness,
    warnings: count.nullable(), evaluated: count.nullable(), excluded: count.nullable(),
  }),
  checks: z.array(check).max(16), trading, tasks, data, ai, events,
  eventRetention: z.literal(100), histories: z.array(history).length(18),
}).superRefine((item, ctx) => {
  const issue = (name: string) => ctx.addIssue({ code: 'custom', message: name });
  const distinct = (ids: string[]) => ids.length === new Set(ids).size;
  const validateFreshness = (observation: z.infer<typeof freshness>) => {
    if (observation.at === null) return observation.state === 'unknown' || observation.state === 'unavailable';
    const age = (Date.parse(item.asOf) - Date.parse(observation.at)) / 1000;
    return age >= 0 && observation.state === (age > observation.maxAgeSeconds ? 'stale' : 'recent');
  };
  if (item.generatedAt < item.asOf || ![
    item.checklist.observation, item.trading.heartbeat, item.trading.stateFreshness, item.trading.reconciliation.freshness,
    item.tasks.heartbeat, item.tasks.scan, ...item.checks.map((row) => row.freshness),
    ...item.trading.controls.map((row) => row.observation),
  ].every(validateFreshness)) issue('observation chronology');
  if (item.trading.stateAt !== item.trading.stateFreshness.at || (item.trading.since && (!item.trading.stateAt || item.trading.since > item.trading.stateAt)) ||
    (item.trading.stateAt === null && (item.trading.state !== 'unknown' || item.trading.entry !== 'unknown'))) issue('trading state evidence');
  if (item.checks.some((row) => row.at > item.asOf) || item.trading.controls.some((row) =>
    (row.runtimeAt !== null && row.runtimeAt > item.asOf) || (row.enforcement && row.enforcement.at > item.asOf))) issue('check and control chronology');
  for (const rows of [item.checks, item.trading.controls, item.trading.rules, item.trading.reconciliation.records, item.trading.orders.records,
    item.tasks.records, item.data, item.ai.backends, item.events]) {
    if (!distinct(rows.map((row) => row.id))) issue('duplicate identity');
  }
  const tasksById = new Map(item.tasks.records.map((row) => [row.id, row]));
  if (item.tasks.records.some((row) => (row.parent && (!tasksById.has(row.parent) || row.parent === row.id)) ||
    row.createdAt > row.eligibleAt || row.createdAt > item.asOf || (row.startedAt && row.startedAt > item.asOf) ||
    (row.terminalAt && (row.terminalAt > item.asOf || row.terminalAt < (row.startedAt ?? row.createdAt))) ||
    (['completed', 'failed', 'cancelled'].includes(row.state) !== Boolean(row.terminalAt)) ||
    (row.state === 'waiting' && row.eligibleAt > item.asOf) || (row.state === 'deferred' && row.eligibleAt <= item.asOf) ||
    (row.durationSeconds !== null && (!row.startedAt || !row.terminalAt || row.durationSeconds !== (Date.parse(row.terminalAt) - Date.parse(row.startedAt)) / 1000)) ||
    (row.model !== null && row.backend === null))) issue('task evidence');
  if (item.events.some((row, i) => row.time > row.observedAt || row.observedAt > item.asOf ||
    (i > 0 && item.events[i - 1].time < row.time) ||
    (row.related?.type === 'task' && !tasksById.has(row.related.id)) ||
    (row.related?.type === 'check' && !item.checks.some((check) => check.id === row.related?.id)))) issue('event evidence');
  const latest = item.trading.reconciliation.records[0];
  if ((latest?.at ?? null) !== item.trading.reconciliation.freshness.at ||
    item.trading.reconciliation.records.some((row, i, records) => row.at > item.asOf || (i > 0 && records[i - 1].at < row.at))) issue('reconciliation ordering');
  const checklist = item.checks.filter((row) => row.scope === item.checklist.id);
  const evaluated = checklist.filter((row) => ['passed', 'failed', 'warning'].includes(row.result));
  if (item.checklist.observation.at === null ? [item.checklist.warnings, item.checklist.evaluated, item.checklist.excluded].some((n) => n !== null) :
    item.checklist.warnings !== evaluated.filter((row) => row.result !== 'passed').length || item.checklist.evaluated !== evaluated.length ||
    item.checklist.excluded !== checklist.length - evaluated.length || checklist.some((row) => row.at !== item.checklist.observation.at)) issue('checklist counts');
  const queue = item.tasks.queue;
  if (queue.coverage === 'complete' ? queue.at !== item.asOf || (['waiting', 'claimed', 'deferred'] as const).some((state) =>
    queue[state] !== item.tasks.records.filter((row) => row.state === state).length) :
    [queue.waiting, queue.claimed, queue.deferred].some((n) => n !== null)) issue('queue counts');
  const orders = item.trading.orders;
  if (orders.records.some((row) => row.createdAt > row.observedAt || row.observedAt > item.asOf) ||
    (orders.coverage === 'complete' ? orders.at !== item.asOf || orders.count !== orders.records.length ||
      orders.oldestAgeSeconds !== (orders.records.length ? (Date.parse(item.asOf) - Math.min(...orders.records.map((row) => Date.parse(row.createdAt)))) / 1000 : null) :
      orders.count !== null || orders.oldestAgeSeconds !== null)) issue('order evidence');
  const { budget } = item.ai;
  const comparable = budget.scope === 'local-rolling-hour' && ['available', 'throttled'].includes(budget.state) &&
    budget.at === item.asOf && budget.limit !== null && budget.limit > 0 && budget.used !== null;
  if (comparable ? budget.remaining !== Math.max(0, budget.limit! - budget.used!) ||
    budget.utilization !== Math.min(1, budget.used! / budget.limit!) :
    budget.remaining !== null || budget.utilization !== null) issue('budget scope');
  if (item.data.some((row) => row.observedAt > item.asOf || [row.eventAt, row.receiptAt, row.retrievalAt, row.errorAt].some((at) => at && at > row.observedAt) ||
    (row.eventAt && row.receiptAt && row.eventAt > row.receiptAt) ||
    (row.status === 'stale' && (row.expectation !== 'continuous' || !row.receiptAt || !row.thresholdSeconds ||
      (Date.parse(item.asOf) - Date.parse(row.receiptAt)) / 1000 <= row.thresholdSeconds)) ||
    (row.status === 'expected-inactivity' && row.expectation !== 'market-closed') ||
    (row.status === 'retrieval-failed' && !row.errorAt))) issue('data observation');
  if (!distinct(item.histories.map((h) => [h.domain, h.window, h.backend].join('/')))) issue('duplicate series');
  for (const h of item.histories) {
    const days = { '24h': 1, '7d': 7, '30d': 30 }[h.window];
    const observedCount = h.buckets.reduce((sum, bucket) =>
      sum + (bucket.counts?.reduce((total, value) => total + value, 0) ?? 0), 0);
    // The source counts all window samples, including unplotted diagnostic information
    // and samples outside observed buckets in a partially covered window.
    if (h.coverage === 'unavailable' ? h.recordCount !== null :
      h.recordCount === null || h.recordCount < observedCount ||
      (h.coverage === 'complete' && h.domain !== 'diagnostics' && h.recordCount !== observedCount)) issue('history record count');
    if (h.to !== item.asOf || Date.parse(h.to) - Date.parse(h.from) !== days * 86_400_000 ||
      (h.backend && h.domain !== 'invocations') || h.buckets[0].from !== h.from || h.buckets.at(-1)?.to !== h.to ||
      (h.coverage === 'unavailable') !== (h.coveredFrom === null) ||
      (h.coverage === 'complete') !== (h.coveredFrom !== null && h.coveredFrom <= h.from) ||
      h.buckets.some((b, i) => b.from >= b.to || (i > 0 && h.buckets[i - 1].to !== b.from) ||
        (b.counts !== null) !== (h.coveredFrom !== null && h.coveredFrom <= b.from)) ||
      (h.coverage === 'complete' ? !h.totals || h.totals.some((n, i) => n !== h.buckets.reduce((sum, b) => sum + (b.counts?.[i] ?? 0), 0)) :
        h.totals !== null)) issue('history scope');
  }
});

export type StatusSnapshot = z.infer<typeof statusSnapshot>;
export type StatusScenario = typeof scenarios[number];
export type StatusHistory = StatusSnapshot['histories'][number];
export const statusErrors = z.enum(['denied', 'query', 'not-configured', 'transport', 'invalid', 'version', 'scope', 'method']);
