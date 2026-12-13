import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { backends, historyWindows, statusQuery, statusSnapshot, systemStatusMaxBytes, systemStatusVersion, type StatusHistory, type StatusSnapshot } from '../shared/tabletSystemStatus.ts';
import { tabletSystemStatus } from './tabletSystemStatus.ts';

async function upstream(handler: RequestListener, test: (origin: string) => Promise<void>) {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try { await test(`http://127.0.0.1:${(server.address() as AddressInfo).port}`); }
  finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

describe('System Status adapter', () => {
  it('rejects non-demo, unsafe origins, invalid filters, IDs and duplicate scenarios before fetching', async () => {
    let requests = 0;
    await upstream((_req, res) => { requests++; res.end(); }, async (origin) => {
      expect((await tabletSystemStatus(origin, '6330', false, {})).status).toBe(403);
      for (const candidate of ['https://127.0.0.1:8773', 'http://localhost:8773', 'http://127.0.0.1:4317',
        'http://127.0.0.1:5317', 'http://127.0.0.1:6330', `${origin}/private`]) {
        expect((await tabletSystemStatus(candidate, '6330', true, {})).body).toMatchObject({ error: 'not-configured', upstreamResponse: false });
      }
      for (const invalid of [{ scenario: 'live' }, { scenario: ['mixed', 'ready'] }, { id: 'task:T-05' }, { path: '/healthz' }]) {
        expect((await tabletSystemStatus(origin, '6330', true, invalid)).status).toBe(400);
      }
      expect(requests).toBe(0);
    });
  });

  it('uses the fixed read path and distinguishes versions, scope, invalid data and upstream denial', async () => {
    let body: unknown;
    let status = 200;
    await upstream((req, res) => {
      expect(req.method).toBe('GET');
      expect(req.url).toBe('/v1/tablet/system-status?scenario=ready');
      res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    }, async (origin) => {
      for (const [payload, error] of [
        [{ version: 'v8', mode: 'fixture' }, 'version'],
        [{ version: systemStatusVersion, mode: 'recorded' }, 'scope'],
        [{ version: systemStatusVersion, mode: 'production' }, 'scope'],
        [{ version: systemStatusVersion, mode: 'fixture', resource: 'snapshot', scenario: 'ready' }, 'invalid'],
      ]) {
        body = payload;
        expect((await tabletSystemStatus(origin, '6330', true, { scenario: 'ready' })).body).toEqual({ error, upstreamResponse: true });
      }
      status = 403;
      expect((await tabletSystemStatus(origin, '6330', true, { scenario: 'ready' })).body).toEqual({ error: 'scope', upstreamResponse: true });
    });
  });

  it('rejects redirects without following them', async () => {
    const paths: string[] = [];
    await upstream((req, res) => {
      paths.push(req.url ?? '');
      res.writeHead(302, { Location: '/private' }).end();
    }, async (origin) => {
      expect((await tabletSystemStatus(origin, '6330', true, {})).body).toEqual({ error: 'transport', upstreamResponse: true });
    });
    expect(paths).toEqual(['/v1/tablet/system-status?scenario=mixed']);
  });

  it('bounds streamed bytes and times out an unresponsive provider', async () => {
    await upstream((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.write('[' + ' '.repeat(systemStatusMaxBytes));
      res.end(']');
    }, async (origin) => {
      expect((await tabletSystemStatus(origin, '6330', true, {})).body).toEqual({ error: 'invalid', upstreamResponse: true });
    });
    await upstream(() => undefined, async (origin) => {
      expect((await tabletSystemStatus(origin, '6330', true, {})).body).toEqual({ error: 'transport', upstreamResponse: false });
    });
  }, 8000);

  it('requires all snapshot fields and finite typed observations', () => {
    expect(statusQuery.parse({})).toEqual({ scenario: 'mixed' });
    expect(statusSnapshot.safeParse({ version: systemStatusVersion, mode: 'fixture', resource: 'snapshot', asOf: 'today' }).success).toBe(false);
  });
});

const asOf = '2026-12-08T12:00:00Z';
const absent = { at: null, maxAgeSeconds: 300, state: 'unavailable' } as const;
function emptySnapshot(): StatusSnapshot {
  const histories = historyWindows.flatMap((window) => {
    const from = new Date(Date.parse(asOf) - { '24h': 1, '7d': 7, '30d': 30 }[window] * 86400000).toISOString().replace('.000Z', 'Z');
    const series = (domain: StatusHistory['domain'], backend: StatusHistory['backend'] = null): StatusHistory => ({
      domain, backend, window, from, to: asOf, coveredFrom: null, coverage: 'unavailable', truncated: false,
      recordCount: null, totals: null, buckets: [{ from, to: asOf, counts: null }],
    });
    return [series('tasks'), series('diagnostics'), series('invocations'), ...backends.map((backend) => series('invocations', backend))];
  });
  return {
    version: systemStatusVersion, resource: 'snapshot', mode: 'fixture', scenario: 'mixed', asOf, generatedAt: asOf,
    environment: 'paper', source: 'prepared-synthetic-observations',
    configuration: { source: 'checked-in-example', directorActivation: 'intended-disabled' },
    checklist: { id: 'periodic-operations', observation: absent, warnings: null, evaluated: null, excluded: null },
    checks: [], events: [], eventRetention: 100, data: [], histories,
    trading: {
      configuredMode: 'signals-only', observedMode: null, configuredProfile: 'PAPER_LAB', effectiveProfile: null,
      state: 'unknown', stateAt: null, stateFreshness: absent, since: null, entry: 'unknown', reason: 'insufficient-evidence',
      heartbeat: absent, startup: null, rules: [],
      controls: (['kill-switch', 'risk-pause', 'autotrade-pause', 'experimental-stop'] as const).map((id) =>
        ({ id, observation: absent, stored: 'unknown', runtime: 'unknown', runtimeAt: null, enforcement: null })),
      reconciliation: { broker: 'alpaca-paper', scope: 'local-broker-comparison', coverage: 'unavailable',
        freshness: absent, reachability: 'unknown', authentication: 'unknown', permissions: 'unknown', records: [] },
      orders: { coverage: 'unavailable', at: null, count: null, oldestAgeSeconds: null, thresholdSeconds: 1800, records: [] },
    },
    tasks: { heartbeat: absent, scan: absent, configuredBackend: 'cubefarm', preferredBackend: 'cubefarm', records: [],
      queue: { at: null, coverage: 'unavailable', waiting: null, claimed: null, deferred: null } },
    ai: { backends: [], budget: { backend: 'cubefarm', at: null, state: 'unknown', scope: 'incomparable',
      windowSeconds: 3600, limit: null, used: null, remaining: null, utilization: null, reason: 'none' } },
  };
}

describe('System Status semantic evidence', () => {
  it('accepts partial windows, unavailable series and extra diagnostics records outside plotted categories', () => {
    const snapshot = emptySnapshot();
    const [tasks, diagnostics] = snapshot.histories;
    const boundary = '2026-12-08T06:00:00Z';
    Object.assign(tasks, { coveredFrom: boundary, coverage: 'partial', recordCount: 6, buckets: [
      { from: tasks.from, to: boundary, counts: null }, { from: boundary, to: asOf, counts: [1, 0, 0] },
    ] });
    Object.assign(diagnostics, { coveredFrom: diagnostics.from, coverage: 'complete', recordCount: 4, totals: [1, 0, 0],
      buckets: [{ ...diagnostics.buckets[0], counts: [1, 0, 0] }] });
    expect(statusSnapshot.safeParse(snapshot).success).toBe(true);
    tasks.recordCount = 0;
    expect(statusSnapshot.safeParse(snapshot).success).toBe(false);
    tasks.recordCount = 6;
    diagnostics.recordCount = 0;
    expect(statusSnapshot.safeParse(snapshot).success).toBe(false);
  });

  it.each(['tasks', 'invocations'] as const)('checks complete %s totals through the adapter while allowing independent retention', async (domain) => {
    const snapshot = emptySnapshot();
    const series = snapshot.histories.find((row) => row.domain === domain)!;
    Object.assign(series, { coveredFrom: series.from, coverage: 'complete', recordCount: 2, totals: [1, 1, 0],
      buckets: [{ ...series.buckets[0], counts: [1, 1, 0] }] });
    await upstream((_req, res) => res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(snapshot)), async (origin) => {
      expect((await tabletSystemStatus(origin, '6330', true, {})).status).toBe(200);
      for (const inconsistent of [0, 3]) {
        series.recordCount = inconsistent;
        expect((await tabletSystemStatus(origin, '6330', true, {})).body).toEqual({ error: 'invalid', upstreamResponse: true });
      }
    });
  });

  it('anchors check, runtime and enforcement chronology to the source reference and allows different observation times', () => {
    const snapshot = emptySnapshot();
    const before = '2026-12-08T11:59:59Z';
    const future = '2026-12-08T12:00:01Z';
    const check = { id: 'broker-match', component: 'broker', scope: 'health-audit', result: 'unavailable',
      reason: 'insufficient-evidence', threshold: null, unit: null, freshness: absent, at: asOf } as const;
    snapshot.checks.push({ ...check });
    const control = snapshot.trading.controls[0];
    control.runtimeAt = before;
    control.enforcement = { at: asOf, reason: 'kill-switch', result: 'entry-blocked' };
    expect(statusSnapshot.safeParse(snapshot).success).toBe(true);
    snapshot.checks[0].at = future;
    expect(statusSnapshot.safeParse(snapshot).success).toBe(false);
    snapshot.checks[0].at = asOf;
    control.runtimeAt = future;
    expect(statusSnapshot.safeParse(snapshot).success).toBe(false);
    control.runtimeAt = before;
    control.enforcement.at = future;
    expect(statusSnapshot.safeParse(snapshot).success).toBe(false);
  });
});
