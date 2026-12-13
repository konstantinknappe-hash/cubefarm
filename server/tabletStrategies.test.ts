import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, it } from 'vitest';
import { tabletResearch } from './tabletResearch.ts';

it('allows only bounded synthetic strategy responses for the requested resource and category', async () => {
  const calls: string[] = [];
  const base = {
    schema: 'moneyprint.tablet.strategies/v1', mode: 'fixture', resource: 'strategies', period: 'all',
    resultMode: 'paper', observedAt: '2026-01-02T03:04:00Z', total: 0, items: [],
    coverage: { catalog: 'available', performance: 'limited' }, comparisons: [], nextCursor: null, sortRestricted: false,
    counts: { families: 0, variants: 0, activatedVariants: null, experimentalVariants: 0 },
  };
  let payload: object = base;
  const upstream = createServer((req, res) => {
    calls.push(req.url ?? '');
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(payload));
  });
  await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}/`;
  const request = { resource: 'strategies', query: {} } as const;
  try {
    expect(await tabletResearch(origin, '6330', false, request)).toEqual({ status: 403 });
    expect(await tabletResearch(origin, '6330', true, { ...request, query: { search: ['a', 'b'] } })).toEqual({ status: 400 });
    expect(await tabletResearch(origin, '6330', true, { ...request, query: { origin: 'https://example.invalid' } })).toEqual({ status: 400 });
    expect(await tabletResearch(origin, '6330', true, { resource: 'strategy', id: '../decisions', query: {} })).toEqual({ status: 400 });
    expect(calls).toEqual([]);
    expect(await tabletResearch(origin, '6330', true, request)).toEqual({ status: 200, body: base });
    expect(calls[0]).toMatch(/^\/v1\/tablet\/research\/strategies\?mode=paper&/);
    const kpiEvidence = {
      validation: { policy: 'fixture_regular_validation', coverage: 'complete' },
      fills: { category: 'paper', coverage: 'partial', window: { from: '2026-01-02T00:00:00Z', to: base.observedAt } },
    };
    const withKpis = { ...base, counts: { ...base.counts, validatedVariants: 4, variantsWithRecordedFills: 1 }, kpiEvidence };
    payload = withKpis;
    expect(await tabletResearch(origin, '6330', true, request)).toEqual({ status: 200, body: withKpis });
    payload = { ...withKpis, counts: { ...withKpis.counts, variantsWithRecordedFills: null },
      kpiEvidence: { ...kpiEvidence, fills: { ...kpiEvidence.fills, coverage: 'unavailable', window: null } } };
    expect(await tabletResearch(origin, '6330', true, request)).toEqual({ status: 200, body: payload });
    for (payload of [
      { ...base, mode: 'recorded' }, { ...base, privateParameters: 'synthetic marker' },
      { ...base, resultMode: 'backtest' }, { ...base, period: '30d' }, { ...base, padding: 'x'.repeat(270 * 1024) },
      { ...withKpis, counts: { ...withKpis.counts, variantsWithRecordedFills: 0 } },
      { ...withKpis, kpiEvidence: { ...kpiEvidence, fills: { ...kpiEvidence.fills, category: 'backtest' } } },
      { ...withKpis, kpiEvidence: { ...kpiEvidence, fills: { ...kpiEvidence.fills, window: null } } },
    ]) expect(await tabletResearch(origin, '6330', true, request)).toEqual({ status: 503 });
    const id = 'variant:00000000000000000000000000000001';
    const entry = {
      id, name: 'Synthetic strategy', kind: 'variant', category: 'rule_based', familyId: null, version: null,
      variantCount: null, activation: 'unknown', validation: 'unknown', acceptance: 'unknown', result: null,
    };
    payload = {
      schema: base.schema, mode: base.mode, resultMode: base.resultMode, period: base.period, observedAt: base.observedAt,
      coverage: base.coverage, resource: 'strategy', strategy: {
        entry, description: null, family: null, execution: 'unknown', statusAt: null, variants: [], history: [],
        development: [], developmentCoverage: 'unavailable', trading: { coverage: 'unavailable', records: [] },
      },
    };
    const detailRequest = { resource: 'strategy', id, query: {} } as const;
    expect(await tabletResearch(origin, '6330', true, detailRequest)).toEqual({ status: 200, body: payload });
    const detail = payload as { strategy: object };
    payload = { ...detail, strategy: { ...detail.strategy, profileDe: { idea: 'Fiktive Handelsidee.' } } };
    expect(await tabletResearch(origin, '6330', true, detailRequest)).toEqual({ status: 200, body: payload });
    for (const profileDe of [{ idea: ' ' }, { idea: 'x'.repeat(421) }, { privateParameters: 'hidden' }]) {
      payload = { ...detail, strategy: { ...detail.strategy, profileDe } };
      expect(await tabletResearch(origin, '6330', true, detailRequest)).toEqual({ status: 503 });
    }
    payload = detail;
    expect(await tabletResearch(origin, '6330', true, { resource: 'strategy', id: id.slice(0, -1) + '2', query: {} }))
      .toEqual({ status: 503 });
  } finally { await new Promise<void>((resolve) => upstream.close(() => resolve())); }
});
