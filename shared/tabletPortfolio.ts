// Public display contract for the optional, read-only portfolio provider.
import { z } from 'zod';

const n = z.number().finite().nullable();
const at = z.iso.datetime({ offset: true });
const label = z.string().max(120);
const quantity = z.number().int().nonnegative();
const reconciliationStatus = z.enum(['reconciled', 'incomplete', 'discrepancy']);
export const portfolioStatuses = ['submitted', 'rejected', 'partial', 'filled', 'closed', 'canceled', 'unknown'] as const;
const portfolioRange = z.enum(['1d', '7d', '30d', '90d', 'all']);
export const portfolioQuery = z.object({
  range: portfolioRange.default('30d'),
  page: z.union([z.string().regex(/^[1-9]\d{0,3}$/).transform(Number), z.number()]).pipe(z.number().int().min(1).max(1000)).default(1),
  view: z.enum(['orders', 'trades']).default('orders'),
  symbol: z.string().trim().max(32).default(''),
  strategy: label.trim().default(''),
  side: z.enum(['', 'buy', 'sell', 'short', 'cover', 'unknown']).default(''),
  status: z.enum(['', ...portfolioStatuses]).default(''),
}).strict();
export type PortfolioQuery = z.output<typeof portfolioQuery>;

export const portfolioSchema = z.object({
  schema: z.literal('moneyprint.tablet.portfolio/v1'),
  mode: z.enum(['fixture', 'paper']),
  availability: z.enum(['ready', 'partial', 'stale', 'empty']),
  generatedAt: at,
  observedAt: at.nullable(),
  currency: z.literal('USD'),
  period: z.object({ range: portfolioRange, from: at.nullable(), through: at.nullable(), day: z.iso.date().nullable() }),
  summary: z.object({
    equity: n, cash: n, buyingPower: n, dailyPnl: n, totalPnl: n, realizedPnl: n, unrealizedPnl: n,
    drawdown: n, grossExposure: n, netExposure: n, positionCount: quantity.nullable(),
  }),
  returns: z.object({ method: z.literal('modified-dietz'), total: n, daily: n, totalFrom: at.nullable() }).optional(),
  equity: z.array(z.object({ at, equity: z.number().finite() })).max(7200),
  positions: z.array(z.object({
    symbol: label, strategy: label.nullable(), quantity: n, entryPrice: n, marketPrice: n, pnl: n,
    direction: z.enum(['long', 'short']).nullable().optional(),
    marketValue: z.number().finite().nonnegative().nullable().optional(),
    grossUnrealizedReturn: n.optional(), exposureRatio: n.optional(),
  })).max(1000),
  history: z.object({
    page: quantity, pageSize: z.literal(12), total: quantity,
    items: z.array(z.object({
      id: label, at, symbol: label, strategy: label.nullable(), side: z.enum(['buy', 'sell', 'short', 'cover', 'unknown']),
      status: z.enum(portfolioStatuses), quantity: n, price: n, pnl: n,
    })).max(12),
  }),
  strategies: z.array(z.object({
    name: label, mode: label, realized: n, unrealized: n, trades: quantity.nullable(), winRate: n,
    profitFactor: n, drawdown: n, fees: n, slippageBps: n,
    comparison: z.object({ variantId: label, from: at, through: at, expectedReturn: z.number().finite(), paperReturn: z.number().finite() }).nullable(),
  })).max(1000),
  notes: z.array(z.string().max(500)).max(12),
  daily: z.object({ from: at.nullable(), equityChange: n, netCashFlow: n }).optional(),
  composition: z.object({
    status: z.enum(['ready', 'incomplete', 'non-positive-equity', 'short-or-leveraged', 'other-components']),
    investedRatio: n, grossRatio: n, netRatio: n,
    items: z.array(z.object({
      symbol: label.nullable(), value: z.number().finite().nonnegative(), ratio: z.number().finite().nonnegative(),
    })).max(1001),
  }).optional(),
  reconciliation: z.object({
    status: reconciliationStatus,
    checks: z.array(z.object({
      label: z.string().max(180), status: reconciliationStatus, detail: z.string().max(500),
      difference: n, unit: z.enum(['USD', 'USD/unit', 'quantity']),
    })).max(24),
    omittedChecks: quantity,
    totalPnlBridge: z.object({
      netRealized: z.number().finite(), grossUnrealized: z.number().finite(), openFees: z.number().finite(),
      otherAdjustments: z.number().finite(), total: z.number().finite(),
    }).nullish(),
  }).optional(),
});
export type Portfolio = z.infer<typeof portfolioSchema>;
export type PortfolioReply = { status: 'ready'; portfolio: Portfolio } | { status: 'not-configured' | 'invalid' | 'unavailable' };
