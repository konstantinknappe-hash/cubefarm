import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, it } from 'vitest';
import { tabletResearch } from './tabletResearch.ts';

const root = {
  schema: 'moneyprint.tablet.research/v1', mode: 'fixture', resource: 'root',
  observedAt: '2025-01-02T03:04:00Z', limited: false, resources: ['decisions'],
  stores: { analysts: 'available', signals: 'available', orders: 'available', sources: 'available' },
};

it('denies non-demo access before network I/O and rejects unvalidated or recorded responses', async () => {
  const calls: string[] = [];
  let payload: unknown = root;
  let redirect = false;
  const upstream = createServer((req, res) => {
    calls.push(req.url ?? '');
    if (redirect) { res.writeHead(302, { Location: '/unexpected' }).end(); return; }
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(payload));
  });
  await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  const endpoint = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}/`;
  const request = { resource: 'root', query: {} } as const;
  try {
    expect(await tabletResearch(endpoint, '6330', false, request)).toEqual({ status: 403 });
    expect(await tabletResearch(endpoint, '6330', true, { ...request, query: { url: '/private' } })).toEqual({ status: 400 });
    expect(await tabletResearch(endpoint, '6330', true, { resource: 'detail', id: '../../private', query: {} })).toEqual({ status: 400 });
    expect(await tabletResearch('http://localhost:8765/', '6330', true, request)).toEqual({ status: 503 });
    expect(calls).toEqual([]);
    expect(await tabletResearch(endpoint, '6330', true, request)).toEqual({ status: 200, body: root });
    payload = { ...root, mode: 'recorded' };
    expect(await tabletResearch(endpoint, '6330', true, request)).toEqual({ status: 503 });
    payload = { ...root, prompt: 'UNAPPROVED TEST FIELD' };
    expect(await tabletResearch(endpoint, '6330', true, request)).toEqual({ status: 503 });
    payload = { ...root, resource: 'list' };
    expect(await tabletResearch(endpoint, '6330', true, request)).toEqual({ status: 503 });
    redirect = true;
    expect(await tabletResearch(endpoint, '6330', true, request)).toEqual({ status: 503 });
    expect(calls).toEqual(Array(5).fill('/v1/tablet/research'));
  } finally { await new Promise<void>((resolve) => upstream.close(() => resolve())); }
});
