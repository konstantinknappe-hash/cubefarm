import { z } from 'zod';
import { researchId } from './tabletResearch.ts';
import { strategyId } from './tabletStrategies.ts';
import { experimentId } from './tabletExperiments.ts';

export const insightCollections = ['reports', 'investigations', 'findings', 'lessons', 'hypotheses'] as const;
const kinds = ['director', 'theme-report', 'theme', 'investigation', 'finding', 'lesson', 'hypothesis'] as const;
export const taskStates = ['queued', 'running', 'completed', 'failed', 'cancelled'] as const;
export const taskKinds = ['research_news', 'research_disclosures', 'research_theme', 'research_crypto_news', 'research_earnings'] as const;
export const insightScopes = ['director', 'momentum', 'volatility', 'mean-reversion', 'news', 'disclosures', 'paper'] as const;
export const insightStatuses = [...taskStates, 'documented', 'pending', 'passed', 'rejected', 'hold', 'unavailable'] as const;
export const insightPageSizes = ['10', '25', '50'] as const;
export const defaultInsightPageSize = insightPageSizes[0];
export const legacyInsightPageSize = 3;
const period = z.enum(['all', '30d', '90d']).optional();
const collection = z.enum(insightCollections);
const stamp = z.iso.datetime({ offset: true });
const opaque = /^[a-f0-9]{32}$/;
const idFor = (kind: string) => z.string().regex(new RegExp(`^${kind}:[a-f0-9]{32}$`));
export const insightId = idFor(`(?:${kinds.join('|')})`);
const status = z.enum(insightStatuses);
const coverage = z.enum(['available', 'partial', 'unavailable', 'not-applicable']);
const priority = z.enum(['low', 'normal', 'high']);
const count = z.number().int().nonnegative().max(100_000);
const prose = z.strictObject({ en: z.string().min(1).max(700), de: z.string().min(1).max(700).optional() });
const label = z.string().regex(/^[A-Z]{1,3}-[0-9]{2}$/);
const scope = z.enum(insightScopes);
const optionalFilter = <T extends z.ZodType>(schema: T) => z.union([schema, z.literal('')]).optional();

export const insightOverviewQuery = z.strictObject({ period });
export const insightListQuery = z.strictObject({
  collection, period, search: z.string().trim().max(80).optional(),
  scope: optionalFilter(scope), status: optionalFilter(status),
  kind: optionalFilter(z.enum([...kinds, ...taskKinds])), priority: optionalFilter(priority),
  evidence: optionalFilter(z.enum(['available', 'partial', 'unavailable'])),
  sort: z.enum(['at', 'label', 'status', 'priority']).optional(),
  direction: z.enum(['asc', 'desc']).optional(), cursor: optionalFilter(z.string().regex(opaque)),
  pageSize: z.enum(insightPageSizes).optional(),
});
export const insightDetailQuery = z.strictObject({});

const reference = z.discriminatedUnion('target', [
  z.strictObject({ target: z.literal('decision'), id: researchId.nullable(), label: prose }),
  z.strictObject({ target: z.literal('strategy'), id: strategyId.nullable(), label: prose }),
  z.strictObject({ target: z.literal('experiment'), id: experimentId.nullable(), label: prose }),
  ...(['theme', 'theme-report', 'investigation', 'finding'] as const).map((target) =>
    z.strictObject({ target: z.literal(target), id: idFor(target).nullable(), label: prose })),
]);
const refs = z.array(reference).max(8);
const common = { title: prose, summary: prose, label, scope, status, coverage, at: stamp };
const task = { priority, taskKind: z.enum(taskKinds) };
const finding = { source: z.enum(['social', 'news', 'disclosure']), instrument: z.string().regex(/^DEMO-[A-Z0-9]{2,12}$/) };
const baseRow = <K extends typeof kinds[number]>(kind: K) => ({ ...common, kind: z.literal(kind), id: idFor(kind) });
const row = z.discriminatedUnion('kind', [
  z.strictObject(baseRow('director')), z.strictObject(baseRow('theme-report')), z.strictObject(baseRow('theme')),
  z.strictObject({ ...baseRow('investigation'), ...task }), z.strictObject({ ...baseRow('finding'), ...finding }),
  z.strictObject(baseRow('lesson')), z.strictObject(baseRow('hypothesis')),
]);
const proposal = z.strictObject({ label, family: scope, description: prose, disposition: z.enum(['proposed', 'rejected']),
  reason: prose.nullable(), refs });
const evaluation = z.strictObject({ candidateId: idFor('proposal'), start: stamp, end: stamp, trades: count,
  net: z.number().finite().nullable(), profitFactor: z.number().finite().nonnegative().nullable(),
  currency: z.literal('USD'), minTrades: count, minNetExclusive: z.number().finite(), minProfitFactorExclusive: z.number().finite() });
const detail = z.discriminatedUnion('kind', [
  z.strictObject({ ...baseRow('director'), refs, objective: prose.nullable(), observation: prose.nullable(),
    hypotheses: z.array(prose).max(8), proposals: z.array(proposal).max(8), changes: z.array(prose).max(8), downstream: prose.nullable() }),
  z.strictObject({ ...baseRow('theme-report'), refs }), z.strictObject({ ...baseRow('theme'), refs }),
  z.strictObject({ ...baseRow('investigation'), ...task, refs, outcome: z.enum(['hold', 'unavailable', 'failed', 'no-findings']),
    finishedAt: stamp.nullable(), deferred: z.boolean().optional(), parent: idFor('investigation').optional() }),
  z.strictObject({ ...baseRow('finding'), ...finding, refs, observation: prose.optional(), limitations: prose.optional() }),
  z.strictObject({ ...baseRow('lesson'), refs, observation: prose, assessment: prose }),
  z.strictObject({ ...baseRow('hypothesis'), refs, sourceEnd: stamp, observation: prose, candidateId: idFor('proposal'),
    candidate: prose, evidence: evaluation.nullable(), pool: z.literal(true).nullable(), assessed: z.boolean(), verdict: prose.nullable().optional() }),
]);
const base = { schema: z.literal('moneyprint.tablet.insights/v1'), mode: z.literal('fixture'), observedAt: stamp,
  coverage: z.strictObject({ reports: coverage, investigations: coverage, findings: coverage, lessons: coverage, hypotheses: coverage, themes: coverage }) };
const window = z.strictObject({ start: stamp.nullable(), end: stamp });
const listKinds: Record<typeof insightCollections[number], readonly string[]> = {
  reports: ['director', 'theme-report'], investigations: ['investigation'], findings: ['finding'], lessons: ['lesson'], hypotheses: ['hypothesis'],
};
export const insightsResponse = z.discriminatedUnion('resource', [
  z.strictObject({ ...base, resource: z.literal('overview'), window,
    kpis: z.strictObject({ reports: count.nullable(), openTasks: count.nullable(), lessons: count.nullable(), evaluated: count.nullable() }),
    distribution: z.record(z.enum(taskStates), count).nullable(), taskTotal: count.nullable(),
    taskShares: z.record(z.enum(taskStates), z.number().min(0).max(1)).nullable().optional(),
    hypothesisCounts: z.strictObject({ total: count, pending: count, passed: count, rejected: count, other: count }).nullable().optional(),
    latest: row.nullable(), themes: z.array(row).max(8) }),
  z.strictObject({ ...base, resource: z.literal('list'), window, collection, total: count,
    items: z.array(row).max(Number(insightPageSizes.at(-1))), nextCursor: z.string().regex(opaque).nullable() }),
  z.strictObject({ ...base, resource: z.literal('detail'), item: detail }),
]).refine((value) => {
  if (value.resource === 'list') return value.items.every((item) => listKinds[value.collection].includes(item.kind)) &&
    new Set(value.items.map((item) => item.id)).size === value.items.length && value.total >= value.items.length;
  if (value.resource === 'overview') return (value.latest === null || value.latest.kind === 'director') &&
    value.themes.every((theme) => theme.kind === 'theme') &&
    (!value.hypothesisCounts || (value.kpis.evaluated ?? 0) <= value.hypothesisCounts.total &&
      value.hypothesisCounts.total === value.hypothesisCounts.pending + value.hypothesisCounts.passed +
        value.hypothesisCounts.rejected + value.hypothesisCounts.other) &&
    (!value.taskShares || !!value.taskTotal && !!value.distribution && taskStates.every((state) =>
      Math.abs(value.taskShares![state] - value.distribution![state] / value.taskTotal!) < 1e-10)) &&
    (!value.distribution || Object.values(value.distribution).reduce((a, b) => a + b, 0) === value.taskTotal &&
      value.distribution.queued + value.distribution.running === value.kpis.openTasks);
  if (value.item.kind !== 'hypothesis') return true;
  const { assessed, candidateId, evidence, sourceEnd } = value.item;
  return evidence === null ? !assessed : assessed && evidence.candidateId === candidateId &&
    Date.parse(sourceEnd) < Date.parse(evidence.start) && Date.parse(evidence.start) <= Date.parse(evidence.end) &&
    Date.parse(evidence.end) <= Date.parse(value.observedAt) && evidence.trades > 0;
}, 'Inconsistent research evidence');

export type InsightsResponse = z.output<typeof insightsResponse>;
export type InsightReference = z.output<typeof reference>;
export type InsightRow = z.output<typeof row>;
export type InsightDetail = z.output<typeof detail>;
export type InsightListQuery = z.input<typeof insightListQuery>;
