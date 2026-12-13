import { z } from 'zod';
import { strategyId } from './tabletStrategies.ts';

export const jobStates = ['queued', 'running', 'done', 'pruned', 'failed'] as const;
export const experimentFamilies = ['momentum', 'range', 'volatility'] as const;
export const cycleSort = ['created', 'label', 'total', 'processed'] as const;
const choices = <T extends readonly [string, ...string[]]>(values: T) => z.enum(['', ...values]).default('');
const cursor = z.string().regex(/^[a-f0-9]{32}$/);
const paging = { cursor: z.union([z.literal(''), cursor]).default('') };
export const experimentQuery = z.strictObject({
  ...paging, period: z.enum(['all', '30d', '90d']).default('all'),
  family: choices(experimentFamilies), state: choices(jobStates), pause: choices(['yes', 'no']),
  report: choices(['partial', 'unavailable']), validation: choices(['partial', 'unavailable']),
  search: z.string().trim().max(80).default(''), sort: z.enum(cycleSort).default('created'),
  direction: z.enum(['asc', 'desc']).default('desc'),
});
export const experimentDetailQuery = z.strictObject({});
export const experimentJobsQuery = z.strictObject({ ...paging, state: choices(jobStates) });
export const experimentId = z.string().regex(/^(cycle|experiment):[a-f0-9]{32}$/);
const cycleId = z.string().regex(/^cycle:[a-f0-9]{32}$/);
const candidateId = z.string().regex(/^candidate:[a-f0-9]{32}$/);
const ref = z.string().regex(/^experiment:[a-f0-9]{32}$/);
const label = z.string().min(1).max(64);
const words = z.strictObject({ en: z.string().min(1).max(420), de: z.string().min(1).max(420).optional() });
const availability = z.enum(['available', 'partial', 'unavailable', 'not_applicable']);
const finite = z.number().finite();
const count = z.number().int().min(0).max(1_000_000);
const ratio = finite.min(0).max(1);
const outcome = z.boolean().nullable();
const date = z.iso.date();
const stamp = z.iso.datetime({ offset: true });
const cost = z.union([z.literal(1), z.literal(2), z.literal(3)]);
const family = z.enum(experimentFamilies);
const counts = z.strictObject({ queued: count, running: count, done: count, pruned: count, failed: count });
const context = z.strictObject({
  sample: z.enum(['training', 'holdout', 'strategy_summary']), start: date, end: date, cost,
  universe: label, capital: finite.positive(), currency: z.enum(['USD', 'EUR']),
  timeframe: z.enum(['1Day', '1Hour', '15Min']), methodology: z.literal('marked_equity'),
  category: z.literal('backtest'), dataset: label,
}).refine((value) => value.start <= value.end);
const metrics = z.strictObject({ net: finite.nullable(), drawdown: finite.nonnegative().nullable(), executions: count.nullable() });
const check = z.strictObject({ result: finite.nullable(), threshold: finite.nullable(), passed: outcome });
const validation = z.strictObject({
  route: z.enum(['regular_cycle', 'technical_screen']), outcome, screening: outcome, publication: outcome,
  coverage: availability, technical: outcome,
  folds: z.array(z.strictObject({
    label, trainStart: date, trainEnd: date, testStart: date, testEnd: date, net: finite.nullable(), cost,
  }).refine((fold) => fold.trainStart <= fold.trainEnd && fold.trainEnd < fold.testStart && fold.testStart <= fold.testEnd)).max(24),
  holdout: z.strictObject({ context, metrics }).refine((row) => row.context.sample === 'holdout').nullable(),
  stress: z.array(z.strictObject({ cost, net: finite, executions: count.optional() })).max(3),
  checks: z.array(check.extend({
    key: z.enum(['oos', 'dsr', 'pbo', 'executions', 'reproduction']),
    cost: cost.optional(), operator: z.enum(['gt', 'gte', 'lte']).optional(),
  })).max(16),
  neighbor: check.nullable(),
  phases: z.array(z.strictObject({ key: z.enum(['bull', 'bear', 'sideways', 'high_vol']), samples: count, net: finite.nullable() })).max(8),
  other: z.array(z.strictObject({ symbol: label, net: finite, cost, context: context.optional() })
    .refine((row) => !row.context || (row.context.cost === row.cost && row.context.universe === row.symbol))).max(12),
}).refine((row) => (!row.stress.length || !!row.holdout) && (row.route !== 'technical_screen' ||
  (row.outcome === null && !row.holdout && !row.folds.length && !row.checks.length)) &&
  new Set(row.stress.map((item) => item.cost)).size === row.stress.length &&
  row.stress.every((item) => item.cost !== row.holdout?.context.cost ||
    (item.net === row.holdout.metrics.net && (item.executions === undefined || item.executions === row.holdout.metrics.executions))) &&
  row.checks.every((item) => item.key !== 'executions' || item.cost === undefined ||
    row.stress.some((scenario) => scenario.cost === item.cost && scenario.executions === item.result)));
const candidate = z.strictObject({
  id: candidateId, label, family, description: words, context, metrics, validation: validation.nullable(),
  qualified: outcome, strategyId: strategyId.regex(/^variant:/).nullable(), experimentId: ref.nullable(),
  strategyName: label.nullable().optional(),
});
const summary = z.strictObject({
  id: cycleId, label, created: stamp, families: z.array(family).max(12), paused: z.boolean(),
  counts: counts.nullable(), total: count.nullable(), processed: count.nullable(), progress: ratio.nullable(),
  report: availability, validation: availability, coverage: availability,
  title: words.nullable().optional(),
});
const job = z.strictObject({
  id: z.string().regex(/^job:[a-f0-9]{32}$/), label, family, state: z.enum(jobStates), context,
  metrics: metrics.nullable(), duration: finite.nonnegative().nullable(),
  reason: z.enum(['execution', 'minimum', 'return']).nullable(),
  configuration: label, candidateId: candidateId.nullable(),
});
const base = { schema: z.literal('moneyprint.tablet.experiments/v1'), mode: z.literal('fixture'), observedAt: stamp };
export const experimentResponse = z.discriminatedUnion('resource', [
  z.strictObject({
    ...base, resource: z.literal('experiments'), window: z.strictObject({ start: stamp.nullable(), end: stamp }),
    coverage: availability, cycles: count, counts: counts.nullable(), items: z.array(summary).max(5), nextCursor: cursor.nullable(),
  }),
  z.strictObject({
    ...base, resource: z.literal('experimentJobs'), id: cycleId, coverage: availability,
    items: z.array(job).max(5), nextCursor: cursor.nullable(),
  }),
  z.strictObject({
    ...base, resource: z.literal('experiment'), id: experimentId, focus: candidateId.nullable(),
    cycle: summary.extend({
      description: words, hypothesis: words.nullable(), context: context.nullable(), budget: count.nullable(),
      candidates: z.array(candidate).max(24),
      shortlist: count.nullable().optional(),
      events: z.array(z.strictObject({ at: stamp.nullable(), kind: z.enum(['created', 'shortlisted']), note: words.nullable() })).max(24),
    }),
    comparison: z.strictObject({
      groups: z.array(z.strictObject({ context, ids: z.array(candidateId).min(2).max(24) })).max(12),
      missing: count, excluded: count,
    }),
  }),
]).superRefine((row, ctx) => {
  if (row.resource !== 'experiment') return;
  const candidates = new Map(row.cycle.candidates.map((item) => [item.id, item]));
  const focus = row.focus ? candidates.get(row.focus) : undefined;
  const groupIds = row.comparison.groups.flatMap((group) => group.ids);
  if ((row.id.startsWith('cycle:') ? row.id !== row.cycle.id || !!row.focus : focus?.experimentId !== row.id) ||
      candidates.size !== row.cycle.candidates.length || new Set(groupIds).size !== groupIds.length ||
      row.comparison.groups.some((group) => group.ids.some((id) => {
        const item = candidates.get(id);
        return !item || item.metrics.net === null || item.metrics.drawdown === null ||
          JSON.stringify(item.context) !== JSON.stringify(group.context);
      }))) ctx.addIssue({ code: 'custom', message: 'Inconsistent experiment identity or comparison context' });
});
export type ExperimentResponse = z.output<typeof experimentResponse>;
export type ExperimentQuery = z.output<typeof experimentQuery>;
