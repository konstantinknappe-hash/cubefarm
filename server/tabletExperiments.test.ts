import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, it } from 'vitest';
import { tabletResearch } from './tabletResearch.ts';

it('allows only bounded fixture experiment results through the adapter', async () => {
  const baseline = {
    schema: 'moneyprint.tablet.experiments/v1', mode: 'fixture', resource: 'experiments',
    observedAt: '2026-12-01T12:00:00Z', window: { start: null, end: '2026-12-01T12:00:00Z' },
    coverage: 'unavailable', cycles: 0, counts: null, items: [], nextCursor: null,
  };
  let payload: object = baseline;
  const calls: string[] = [];
  const server = createServer((request, response) => {
    calls.push(request.method + ' ' + request.url);
    response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(payload));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const request = { resource: 'experiments', query: {} } as const;
  try {
    expect(await tabletResearch(origin, '6330', false, request)).toEqual({ status: 403 });
    expect(await tabletResearch(origin, '6330', true, { ...request, query: { state: ['done', 'failed'] } })).toEqual({ status: 400 });
    expect(await tabletResearch(origin, '6330', true, { ...request, query: { cursor: '../../private' } })).toEqual({ status: 400 });
    expect(await tabletResearch(origin, '6330', true, { resource: 'experimentJobs', id: 'experiment:' + 'a'.repeat(32), query: {} })).toEqual({ status: 400 });
    expect(calls).toHaveLength(0);
    expect(await tabletResearch(origin, '6330', true, request)).toEqual({ status: 200, body: baseline });
    expect(calls[0]).toMatch(/^GET \/v1\/tablet\/research\/experiments\?/);
    for (payload of [{ ...baseline, mode: 'recorded' }, { ...baseline, privateResearch: 'blocked' }, { ...baseline, schema: 'v0' }]) {
      expect(await tabletResearch(origin, '6330', true, request)).toEqual({ status: 503 });
    }
  } finally { await new Promise<void>((resolve) => server.close(() => resolve())); }
});
