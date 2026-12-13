import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, it } from 'vitest';
import { portfolioQuery, portfolioSchema, type Portfolio } from '../shared/tabletPortfolio.ts';
import { tabletPortfolio } from './tabletPortfolio.ts';

const observation = '2025-01-02T03:04:00Z';
const fixture: Portfolio = {
  schema: 'moneyprint.tablet.portfolio/v1',
  mode: 'fixture',
  availability: 'partial',
  generatedAt: observation,
  observedAt: observation,
  currency: 'USD',
  period: { range: '30d', from: null, through: null, day: '2025-01-02' },
  summary: {
    equity: 25, cash: 0, buyingPower: null, dailyPnl: null, totalPnl: null,
    realizedPnl: null, unrealizedPnl: null, drawdown: null, grossExposure: null, netExposure: null,
    positionCount: 0,
  },
  equity: [], positions: [], strategies: [], notes: [],
  history: { page: 1, pageSize: 12, total: 0, items: [] },
};

it('distinguishes missing data, zero, stale and empty snapshots and rejects invalid filters', () => {
  expect(portfolioSchema.parse(fixture).summary).toMatchObject({ cash: 0, buyingPower: null });
  expect(portfolioSchema.safeParse({ ...fixture, availability: 'stale' }).success).toBe(true);
  expect(portfolioSchema.safeParse({ ...fixture, availability: 'empty', observedAt: null }).success).toBe(true);
  expect(portfolioSchema.safeParse({ ...fixture, schema: 'moneyprint.tablet.portfolio/v2' }).success).toBe(false);
  expect(portfolioQuery.safeParse({ page: ['1', '2'] }).success).toBe(false);
  expect(portfolioQuery.parse({ range: '1d' }).range).toBe('1d');
  expect(portfolioSchema.parse({ ...fixture, period: { ...fixture.period, range: '1d' } }).period.range).toBe('1d');
  expect(portfolioQuery.safeParse({ url: 'http://127.0.0.1:8123/' }).success).toBe(false);
});

it('preserves independent reconciliation states and does not infer a result for older providers', () => {
  expect(portfolioSchema.parse(fixture).reconciliation).toBeUndefined();
  for (const status of ['reconciled', 'incomplete', 'discrepancy'] as const) {
    const reconciliation = {
      status,
      omittedChecks: 0,
      checks: [{
        label: 'Synthetic account check', status, detail: 'Independently authored test evidence',
        difference: status === 'incomplete' ? null : status === 'reconciled' ? 0 : 7,
        unit: 'USD',
      }],
    };
    expect(portfolioSchema.parse({ ...fixture, reconciliation }).reconciliation).toEqual(reconciliation);
  }
  expect(portfolioSchema.safeParse({
    ...fixture, reconciliation: { status: 'assumed', checks: [], omittedChecks: 0 },
  }).success).toBe(false);
});

it('preserves observed equity movement separately from verified cash flow', () => {
  const daily = { from: observation, equityChange: -8, netCashFlow: null };
  expect(portfolioSchema.parse({ ...fixture, daily }).daily).toEqual(daily);
  expect(portfolioSchema.parse({ ...fixture, daily: { ...daily, netCashFlow: 0 } }).daily?.netCashFlow).toBe(0);
});

it('preserves read-only composition and signed exposure ratios', () => {
  const composition = {
    status: 'short-or-leveraged', investedRatio: null, grossRatio: 1.2, netRatio: -1.2, items: [],
  };
  expect(portfolioSchema.parse({ ...fixture, composition }).composition).toEqual(composition);
  expect(portfolioSchema.safeParse({ ...fixture, composition: { ...composition, items: [{ symbol: 'TEST', value: -1, ratio: -0.5 }] } }).success).toBe(false);
});

it('preserves nullable provider returns and uncapped signed position exposure', () => {
  const returns = { method: 'modified-dietz', total: 0, daily: -0.02, totalFrom: observation };
  const position = {
    symbol: 'TEST', strategy: null, quantity: -2, entryPrice: 12, marketPrice: 15, pnl: -6,
    direction: 'short', marketValue: 30, exposureRatio: -1.2, grossUnrealizedReturn: null,
  };
  const parsed = portfolioSchema.parse({ ...fixture, returns, positions: [position] });
  expect(parsed.returns).toEqual(returns);
  expect(parsed.positions).toEqual([position]);
  expect(portfolioSchema.parse(fixture).returns).toBeUndefined();
});

it('fetches only the configured local JSON route and handles rejected and unavailable responses', async () => {
  const methods: string[] = [];
  let redirect = false;
  let payload = fixture;
  const upstream = createServer((req, res) => {
    methods.push(`${req.method} ${req.url?.split('?')[0]}`);
    if (redirect) {
      res.writeHead(302, { Location: '/unexpected' }).end();
    } else {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ...payload, internal: 'must not be forwarded' }));
    }
  });
  await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  const port = (upstream.address() as AddressInfo).port;
  const url = `http://127.0.0.1:${port}/`;
  const query = portfolioQuery.parse({});
  try {
    expect(await tabletPortfolio(url, '6322', query, true)).toEqual({ status: 'ready', portfolio: fixture });
    expect(await tabletPortfolio(url, '6322', query)).toEqual({ status: 'unavailable' });
    payload = { ...fixture, mode: 'paper', equity: [
      { at: '2025-01-01T22:52:01.123456+00:00', equity: 74.125 },
      { at: observation, equity: 25 },
    ] };
    expect(await tabletPortfolio(url, '6322', query)).toEqual({ status: 'ready', portfolio: payload });
    payload = { ...payload, availability: 'empty', equity: [] };
    expect(await tabletPortfolio(url, '6322', query)).toEqual({ status: 'ready', portfolio: payload });
    expect(await tabletPortfolio(url, String(port), query)).toEqual({ status: 'invalid' });
    expect(await tabletPortfolio(undefined, '6322', query)).toEqual({ status: 'not-configured' });
    redirect = true;
    expect(await tabletPortfolio(url, '6322', query)).toEqual({ status: 'unavailable' });
    expect(methods).toEqual(Array(5).fill('GET /v1/tablet/portfolio'));
  } finally {
    await new Promise<void>((resolve) => upstream.close(() => resolve()));
  }
  expect(await tabletPortfolio(url, '6322', query)).toEqual({ status: 'unavailable' });
});

it('accepts only history rows belonging to the requested view, range and page', async () => {
  const order = {
    id: 'TEST', at: observation, symbol: 'TEST', strategy: null,
    side: 'unknown', status: 'filled', quantity: 1, price: null, pnl: null,
  } as const;
  const closed = { ...order, status: 'closed' } as const;
  const page = { ...fixture.history, page: 2, total: 13 };
  const orders = { ...page, items: [order] };
  const trades = { ...page, items: [closed] };
  const mixed = { ...page, total: 14, items: [order, closed] };
  let payload: Portfolio = fixture;
  const upstream = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(payload));
  });
  await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}/`;
  try {
    for (const [view, matching, mismatched] of [
      ['orders', orders, trades], ['trades', trades, orders],
    ] as const) {
      const query = portfolioQuery.parse({ view, page: 2 });
      for (const mode of ['fixture', 'paper'] as const) {
        const demo = mode === 'fixture';
        for (const history of [matching, { ...page, total: 0, items: [] }]) {
          payload = { ...fixture, mode, history };
          expect(await tabletPortfolio(url, '6322', query, demo)).toEqual({ status: 'ready', portfolio: payload });
        }
        for (const history of [mismatched, mixed, { ...matching, page: 1 }]) {
          payload = { ...fixture, mode, history };
          expect(await tabletPortfolio(url, '6322', query, demo)).toEqual({ status: 'unavailable' });
        }
        payload = { ...fixture, mode, history: matching, period: { ...fixture.period, range: '7d' } };
        expect(await tabletPortfolio(url, '6322', query, demo)).toEqual({ status: 'unavailable' });
      }
    }
  } finally {
    await new Promise<void>((resolve) => upstream.close(() => resolve()));
  }
});
