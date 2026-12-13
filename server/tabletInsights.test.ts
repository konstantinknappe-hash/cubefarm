import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, it } from 'vitest';
import { tabletResearch } from './tabletResearch.ts';
import { insightsResponse } from '../shared/tabletInsights.ts';

const at = '2026-12-01T12:00:00Z';
const envelope = { schema: 'moneyprint.tablet.insights/v1', mode: 'fixture', observedAt: at,
  coverage: { reports: 'available', investigations: 'partial', findings: 'partial', lessons: 'partial', hypotheses: 'partial', themes: 'partial' } };
const overview = { ...envelope, resource: 'overview', window: { start: null, end: at },
  kpis: { reports: 0, openTasks: 2, lessons: 0, evaluated: 0 },
  distribution: { queued: 1, running: 1, completed: 1, failed: 0, cancelled: 0 }, taskTotal: 3, latest: null, themes: [] };

it('allows only strict fixture Research resources through the existing adapter', async () => {
  let payload: unknown = overview;
  let seen = '';
  const server = createServer((req, res) => {
    seen = req.url ?? '';
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(payload));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  try {
    const request = { resource: 'insightOverview', query: {} } as const;
    expect(await tabletResearch(origin, '0', false, request)).toEqual({ status: 403 });
    expect(await tabletResearch(origin, '0', true, request)).toEqual({ status: 200, body: overview });
    expect(seen).toBe('/v1/tablet/research/insights');
    expect(await tabletResearch(origin, '0', true, { ...request, query: { extra: 'x' } })).toEqual({ status: 400 });
    const list = { resource: 'insightList', query: { collection: 'findings', search: 'x'.repeat(81) } } as const;
    expect(await tabletResearch(origin, '0', true, list)).toEqual({ status: 400 });
    for (const invalid of ['3', '51', '-10', '10.0', '010', '', ['10', '25'], 10]) {
      expect(await tabletResearch(origin, '0', true, { ...list, query: { collection: 'reports', pageSize: invalid } })).toEqual({ status: 400 });
    }
    expect(await tabletResearch(origin, '0', true, { resource: 'insightDetail', id: `variant:${'0'.repeat(32)}`, query: {} })).toEqual({ status: 400 });
    payload = { ...envelope, resource: 'list', window: overview.window, collection: 'reports', items: [], total: 0, nextCursor: null };
    expect(await tabletResearch(origin, '0', true, { ...list, query: { collection: 'findings' } })).toEqual({ status: 503 });
    expect(seen).toBe('/v1/tablet/research/insights/findings');
    const items = Array.from({ length: 11 }, (_, i) => ({
      kind: 'director', id: `director:${i.toString(16).padStart(32, '0')}`, label: `DR-${String(i).padStart(2, '0')}`,
      title: { en: 'Direction' }, summary: { en: 'Report' }, scope: 'director', at, status: 'documented', coverage: 'available',
    }));
    payload = { ...envelope, resource: 'list', window: overview.window, collection: 'reports', items, total: 11, nextCursor: null };
    for (const pageSize of ['25', '50']) {
      expect((await tabletResearch(origin, '0', true, { ...list, query: { collection: 'reports', pageSize } })).status).toBe(200);
      expect(seen).toBe('/v1/tablet/research/insights/reports?pageSize=' + pageSize);
    }
    for (const pageSize of ['10', undefined]) {
      expect((await tabletResearch(origin, '0', true, { ...list, query: { collection: 'reports', pageSize } })).status).toBe(503);
    }
    for (const body of [{ ...overview, mode: 'recorded' }, { ...overview, prompt: 'blocked' },
      { ...overview, resource: 'detail' }, { ...overview, taskTotal: 0 }, { ...overview, extra: 'x'.repeat(270 * 1024) }]) {
      payload = body;
      expect(await tabletResearch(origin, '0', true, request)).toEqual({ status: 503 });
    }
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

it('validates server-supplied status counts and task population shares', () => {
  const hypothesisCounts = { total: 4, pending: 1, passed: 1, rejected: 2, other: 0 };
  const taskShares = { queued: 1 / 3, running: 1 / 3, completed: 1 / 3, failed: 0, cancelled: 0 };
  expect(insightsResponse.safeParse({ ...overview, hypothesisCounts, taskShares }).success).toBe(true);
  expect(insightsResponse.safeParse({ ...overview, hypothesisCounts: { ...hypothesisCounts, total: 3 } }).success).toBe(false);
  expect(insightsResponse.safeParse({ ...overview, taskShares: { ...taskShares, completed: .5 } }).success).toBe(false);
});

it('keeps bounded collections and rejects unrelated evidence and target namespaces', () => {
  const row = { kind: 'hypothesis', id: `hypothesis:${'0'.repeat(32)}`, label: 'H-01',
    title: { en: 'Research hypothesis' }, summary: { en: 'Evidence window' }, scope: 'paper',
    at, status: 'pending', coverage: 'partial', sourceEnd: at, observation: { en: 'Evidence window' },
    candidateId: `proposal:${'0'.repeat(32)}`, candidate: { en: 'Candidate' }, evidence: null, pool: null, assessed: false, refs: [] };
  expect(insightsResponse.safeParse({ ...envelope, resource: 'detail', item: row }).success).toBe(true);
  expect(insightsResponse.safeParse({ ...envelope, resource: 'detail', item: { ...row, assessed: true } }).success).toBe(false);
  const refs = [{ target: 'strategy', id: `run:${'0'.repeat(32)}`, label: { en: 'Wrong namespace' } }];
  expect(insightsResponse.safeParse({ ...envelope, resource: 'detail', item: { ...row, refs } }).success).toBe(false);
});
