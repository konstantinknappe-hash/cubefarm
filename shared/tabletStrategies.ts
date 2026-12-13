import { z } from 'zod';
import { researchActions, researchId, researchOutcomes } from './tabletResearch.ts';

export const strategyKinds = ['family', 'variant', 'runtime', 'producer'] as const;
export const resultModes = ['paper', 'backtest'] as const;
export const strategyMetrics = ['pnl', 'return', 'winRate', 'profitFactor', 'drawdown', 'trades'] as const;
export const activationStates = ['experimental', 'registered', 'inactive', 'enabled', 'paused', 'unknown', 'not_applicable'] as const;
export const validationStates = ['validated', 'failed', 'unknown', 'not_applicable'] as const;
export const strategyCategories = ['rule_based', 'analyst'] as const;
export const strategyPeriods = ['all', '30d', '90d'] as const;
const optional = <T extends readonly [string, ...string[]]>(values: T) => z.union([z.enum(values), z.literal('')]).default('');
export const strategyQuery = z.strictObject({
  mode: z.enum(resultModes).default('paper'), search: z.string().trim().max(80).default(''),
  kind: optional(strategyKinds), category: optional(strategyCategories), activation: optional(activationStates),
  validation: optional(validationStates), availability: optional(['available', 'unavailable']),
  period: z.enum(strategyPeriods).default('all'),
  sort: z.enum(['name', ...strategyMetrics]).default('name'), direction: z.enum(['asc', 'desc']).default('asc'),
  cursor: z.string().max(90).regex(/^[A-Za-z0-9_-]*$/).default(''),
});
export const strategyDetailQuery = strategyQuery.pick({ mode: true, period: true });
export const strategyId = z.string().regex(/^(family|variant|runtime|producer):[0-9a-f]{32}$/);
const text = z.string().max(420);
const translatedText = z.string().trim().min(1).max(420);
const stamp = z.iso.datetime({ offset: true });
const value = z.number().finite().nullable();
const count = z.number().int().nonnegative();
const metrics = z.strictObject({
  pnl: value, return: value, winRate: value, profitFactor: value, drawdown: value, trades: count.nullable(),
  realized: value, unrealized: value, fees: value, slippage: value, averageWin: value, averageLoss: value,
  sharpe: value, sortino: value, holdingMinutes: value,
});
const result = z.strictObject({
  from: stamp, to: stamp, currency: z.enum(['USD', 'EUR']),
  attribution: z.enum(['variant', 'runtime', 'producer', 'signal']),
  capital: value, methodology: z.enum(['allocated_capital', 'time_weighted', 'unavailable']),
  costs: z.enum(['net_recorded_fees', 'synthetic_cost_model', 'unavailable']),
  dataset: text.nullable(), sample: z.enum(['out_of_sample', 'in_sample', 'not_applicable', 'unknown']),
  metrics,
});
const summary = z.strictObject({
  id: strategyId, name: text, kind: z.enum(strategyKinds), category: z.enum(strategyCategories),
  familyId: strategyId.nullable(), version: text.nullable(), variantCount: count.nullable(),
  activation: z.enum(activationStates), validation: z.enum(validationStates),
  acceptance: z.enum(['accepted', 'rejected', 'unknown', 'not_applicable']), result: result.nullable(),
  familyName: text.nullable().optional(), description: text.nullable().optional(),
  descriptionDe: translatedText.nullable().optional(),
  execution: z.enum(['signals_only', 'unknown']).optional(),
  developmentCoverage: z.enum(['partial', 'unavailable']).optional(),
  resultOutsidePeriod: z.boolean().optional(), undefinedProfitFactor: z.boolean().optional(),
  experimentalClassification: z.boolean().nullable().optional(), hasPerformance: z.boolean().optional(),
});
const comparison = z.strictObject({
  metric: z.enum(strategyMetrics), groups: z.array(z.strictObject({
    context: result.omit({ metrics: true }), rows: z.array(z.strictObject({ id: strategyId, name: text, value: z.number().finite() })).min(2).max(16),
  })).max(8), missing: count, incompatible: count, ineligible: count.optional(), truncated: count.optional(),
});
const profile = z.strictObject({
  idea: text, entryPrinciple: text, exitPrinciple: text, horizon: text, objective: text,
  difference: text.nullable(),
});
const detail = z.strictObject({
  entry: summary, description: text.nullable(), family: summary.nullable(),
  descriptionDe: translatedText.nullable().optional(),
  execution: z.enum(['signals_only', 'unknown']), statusAt: stamp.nullable(),
  variants: z.array(summary).max(32),
  profile: profile.nullable().optional(),
  profileDe: z.strictObject({
    idea: translatedText.optional(), entryPrinciple: translatedText.optional(), exitPrinciple: translatedText.optional(),
    horizon: translatedText.optional(), objective: translatedText.optional(), difference: translatedText.nullable().optional(),
  }).nullable().optional(),
  variantNotes: z.array(z.strictObject({
    id: strategyId, difference: text, differenceDe: translatedText.nullable().optional(),
  })).max(32).optional(),
  history: z.array(z.strictObject({
    metric: z.enum(['realized', 'pnl', 'return', 'drawdown']),
    points: z.array(z.strictObject({ at: stamp, value })).min(2).max(90),
  })).max(4),
  trading: z.strictObject({
    category: z.literal('paper').optional(),
    counts: z.strictObject({ signals: count, orders: count, filledOrders: count, closedTrades: count }).nullable().optional(),
    aggregateHasClosures: z.boolean().optional(),
    coverage: z.enum(['complete', 'partial', 'unavailable']),
    records: z.array(z.strictObject({
      id: z.string().regex(/^(signal|order|trade):[0-9a-f]{32}$/), kind: z.enum(['signal', 'order', 'trade']),
      at: stamp, symbol: z.string().regex(/^[A-Z0-9][A-Z0-9./:-]{0,23}$/), action: z.enum(researchActions),
      status: z.enum(researchOutcomes), requested: value, filled: value, price: value, realized: value,
      currency: z.enum(['USD', 'EUR']).nullable(), decisionId: researchId.nullable(),
    })).max(40),
  }),
  development: z.array(z.strictObject({
    at: stamp.nullable(), kind: z.enum(['hypothesis', 'variant_created', 'experiment', 'validation', 'acceptance', 'activation']),
    note: text.nullable(), noteDe: translatedText.optional(), reference: z.string().regex(/^[a-z]+:[0-9a-f]{32}$/).nullable(),
  })).max(32),
  developmentCoverage: z.enum(['partial', 'unavailable']),
});
const envelope = {
  schema: z.literal('moneyprint.tablet.strategies/v1'), mode: z.literal('fixture'),
  resultMode: z.enum(resultModes), period: z.enum(strategyPeriods), observedAt: stamp,
  coverage: z.strictObject({
    catalog: z.enum(['available', 'unavailable', 'truncated']), performance: z.enum(['limited', 'unavailable']),
  }),
};
const kpiCoverage = z.enum(['complete', 'partial', 'unavailable', 'unknown']);
const kpiEvidence = z.strictObject({
  validation: z.strictObject({ policy: z.literal('fixture_regular_validation'), coverage: kpiCoverage }),
  fills: z.strictObject({
    category: z.literal('paper'), coverage: kpiCoverage,
    window: z.strictObject({ from: stamp, to: stamp }).refine(({ from, to }) => Date.parse(from) <= Date.parse(to)).nullable(),
  }),
});
export const strategyResponse = z.discriminatedUnion('resource', [
  z.strictObject({ ...envelope, resource: z.literal('strategies'), items: z.array(summary).max(10), total: count,
    nextCursor: z.string().max(90).nullable(), comparisons: z.array(comparison).max(6), filteredOut: count.optional(),
    hasPerformance: z.boolean().optional(), kpiEvidence: kpiEvidence.optional(),
    sortRestricted: z.boolean(), counts: z.strictObject({
      families: count.nullable(), variants: count.nullable(), activatedVariants: count.nullable(), experimentalVariants: count.nullable(),
      validatedVariants: count.nullable().optional(), variantsWithRecordedFills: count.nullable().optional(),
    }),
  }),
  z.strictObject({ ...envelope, resource: z.literal('strategy'), strategy: detail }),
]).refine((response) => {
  if (response.resource !== 'strategies') return true;
  const { validatedVariants, variantsWithRecordedFills } = response.counts;
  const evidence = response.kpiEvidence;
  const available = (coverage: string) => coverage === 'complete' || coverage === 'partial';
  return (validatedVariants == null || !!evidence && available(evidence.validation.coverage) &&
      (validatedVariants > 0 || evidence.validation.coverage === 'complete')) &&
    (variantsWithRecordedFills == null || !!evidence?.fills.window && available(evidence.fills.coverage) &&
      (variantsWithRecordedFills > 0 || evidence.fills.coverage === 'complete'));
});
export type StrategyQuery = z.output<typeof strategyQuery>;
export type StrategyResponse = z.output<typeof strategyResponse>;
export type StrategySummary = z.output<typeof summary>;
export type StrategyResult = z.output<typeof result>;
export type StrategyMetric = (typeof strategyMetrics)[number];
