import { z } from 'zod';

export const researchActions = ['buy', 'sell', 'short', 'cover', 'close', 'close_all', 'reduce', 'hold', 'none'] as const;
export const researchSources = ['news', 'bluesky', 'disclosure', 'etoro', 'market', 'other'] as const;
export const researchOutcomes = ['pending', 'failed', 'no_signal_expected', 'generated', 'deferred', 'rejected_before_order',
  'submitted', 'order_rejected', 'canceled', 'partial', 'filled', 'mixed', 'unknown'] as const;
export const traceStages = ['sources', 'analyses', 'reviews', 'decision', 'signals', 'orders', 'result'] as const;
const link = z.enum(['recorded', 'expected_absence', 'not_recorded', 'unresolved_id', 'unavailable_store', 'outside_coverage', 'redacted', 'unknown']);
const availability = z.enum(['available', 'limited', 'unavailable']);
export const researchId = z.string().regex(/^(run|signal):[0-9a-f]{32}$/);
const recordId = z.string().regex(/^(analysis|source|signal|order):[0-9a-f]{32}$/);
const at = z.iso.datetime({ offset: true });
const symbols = z.array(z.string().regex(/^[A-Z0-9][A-Z0-9./:-]{0,23}$/)).max(24);
const note = z.string().max(600);
const number = z.number().finite().nullable();
const action = z.enum(researchActions);
const source = z.enum(researchSources);
const outcome = z.enum(researchOutcomes);
const analysisStatus = z.enum(['completed', 'pending', 'failed', 'unknown']);
const cursor = z.string().max(220).regex(/^[A-Za-z0-9_-]*$/);

export const researchQuery = z.strictObject({
  range: z.enum(['1d', '7d', '30d']).default('7d'),
  symbol: z.string().trim().max(80).default(''),
  source: z.union([source, z.literal('')]).default(''),
  actor: z.string().trim().max(80).default(''),
  action: z.union([action, z.literal('')]).default(''),
  outcome: z.union([outcome, z.literal('')]).default(''),
  search: z.string().trim().max(80).default(''),
  cursor: cursor.default(''),
});
export type ResearchQuery = z.output<typeof researchQuery>;

const entry = z.strictObject({
  id: researchId, kind: z.enum(['analyst', 'external', 'unlinked']), at, symbols,
  desk: note.nullable(), producer: note.nullable(), title: note.nullable(),
  action: action.nullable(), analysisStatus, outcome, sourceTypes: z.array(source).max(6),
});
const step = z.strictObject({
  id: recordId, role: z.string().max(40), at: at.nullable(), status: analysisStatus,
  summary: note.nullable(), assessment: note.nullable(), hypothesis: note.nullable(),
  risks: z.array(note).max(20), arguments: z.array(note).max(20),
  counterarguments: z.array(note).max(20), evidence: z.array(recordId).max(40),
});
const trace = z.strictObject({
  entry,
  links: z.record(z.enum(traceStages), link),
  sources: z.array(z.strictObject({
    id: recordId, type: source, provider: note.nullable(), title: note.nullable(), summary: note.nullable(),
    publishedAt: at.nullable(), knownAt: at.nullable(), symbols, link: link.optional(),
  })).max(40),
  analyses: z.array(step).max(200), reviews: z.array(step).max(200),
  decision: z.strictObject({
    action, rationale: note.nullable(), confidence: z.number().min(0).max(1).nullable(),
    horizon: z.number().int().nonnegative().nullable(),
  }).nullable(),
  signals: z.array(z.strictObject({
    id: recordId, at: at.nullable(), status: outcome, reason: note.nullable(),
    orderIds: z.array(recordId).max(40), action: action.optional(),
  })).max(200),
  orders: z.array(z.strictObject({
    id: recordId, at: at.nullable(), status: outcome, requested: number, filled: number, price: number,
    reason: note.nullable(), evidence: z.literal('cumulative').nullable(),
    priceKind: z.literal('average').optional(),
    updates: z.array(z.strictObject({ at, filled: z.number().finite().nonnegative() })).max(40).optional(),
  })).max(200),
  result: z.array(z.strictObject({
    signalId: recordId, kind: z.literal('realized'), amount: z.number().finite(), currency: z.literal('USD'),
  })).max(200),
});
const envelope = {
  schema: z.literal('moneyprint.tablet.research/v1'), mode: z.enum(['fixture', 'recorded']),
  observedAt: at, limited: z.boolean(),
  stores: z.strictObject({ analysts: availability, signals: availability, orders: availability, sources: availability }),
};
export const researchResponse = z.discriminatedUnion('resource', [
  z.strictObject({ ...envelope, resource: z.literal('root'), resources: z.union([
    z.tuple([z.literal('decisions')]), z.tuple([z.literal('decisions'), z.literal('strategies')]),
    z.tuple([z.literal('decisions'), z.literal('strategies'), z.literal('experiments')]),
    z.tuple([z.literal('decisions'), z.literal('strategies'), z.literal('experiments'), z.literal('insights')]),
  ]) }),
  z.strictObject({ ...envelope, resource: z.literal('list'), from: at,
    metrics: z.strictObject({ decisions: z.number().int().nonnegative(), holds: z.number().int().nonnegative(),
      signals: z.number().int().nonnegative(), ordersWithEvidence: z.number().int().nonnegative() }),
    items: z.array(entry).max(12), nextCursor: cursor.nullable() }),
  z.strictObject({ ...envelope, resource: z.literal('detail'), decision: trace }),
]);
export type ResearchResponse = z.output<typeof researchResponse>;
export type ResearchEntry = z.output<typeof entry>;
export type ResearchTrace = z.output<typeof trace>;
