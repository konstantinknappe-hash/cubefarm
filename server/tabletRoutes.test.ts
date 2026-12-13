import type { Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { tabletDashboardStatus } from './tabletDashboard.ts';
import { tabletPortfolio } from './tabletPortfolio.ts';
import { tabletResearch } from './tabletResearch.ts';
import { tabletRoutes } from './tabletRoutes.ts';
import { tabletSystemStatus } from './tabletSystemStatus.ts';

vi.mock('./tabletDashboard.ts', () => ({ tabletDashboardStatus: vi.fn() }));
vi.mock('./tabletPortfolio.ts', () => ({ tabletPortfolio: vi.fn() }));
vi.mock('./tabletResearch.ts', () => ({ tabletResearch: vi.fn() }));
vi.mock('./tabletSystemStatus.ts', () => ({ tabletSystemStatus: vi.fn() }));

const origin = 'http://127.0.0.1:18773/';
const officePort = 16331;

/** Drive the actual Express route dispatcher without a server or socket. */
async function dispatch(url: string, method = 'GET', demo = true, query = {}) {
  const headers: Record<string, string> = {};
  const router = tabletRoutes(demo, origin);
  const req = { url, method, headers: {}, query, socket: { localPort: officePort } } as unknown as Request;
  return new Promise<{ status: number; body: unknown; headers: Record<string, string> }>((resolve, reject) => {
    let status = 200;
    const res = {
      status(code: number) { status = code; return this; },
      set(name: string, value: string) { headers[name] = value; return this; },
      json(body: unknown) { resolve({ status, body, headers }); return this; },
    } as unknown as Response;
    router(req, res, (error?: unknown) => {
      if (error) reject(error);
      else resolve({ status: 404, body: undefined, headers });
    });
  });
}

describe('isolated tablet route registration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(tabletDashboardStatus).mockResolvedValue({ status: 'unavailable' });
    vi.mocked(tabletPortfolio).mockResolvedValue({ status: 'unavailable' });
    vi.mocked(tabletResearch).mockResolvedValue({ status: 503 });
    vi.mocked(tabletSystemStatus).mockResolvedValue({ status: 503, body: { error: 'transport', upstreamResponse: false } });
  });

  it('leaves office, MCP, analyst and legacy consumer routes to the upstream app', async () => {
    for (const [path, method] of [
      ['/api/state', 'GET'], ['/api/mcp/token', 'POST'], ['/v1/analyst-runs', 'POST'],
      ['/api/briefing/inquiries', 'POST'], ['/wallboard.json', 'GET'], ['/briefing.json', 'GET'],
    ]) {
      expect(await dispatch(path, method)).toEqual({ status: 404, body: undefined, headers: {} });
    }
    expect(tabletResearch).not.toHaveBeenCalled();
  });

  it('rejects non-read methods before any tablet transport or configuration check', async () => {
    for (const path of [
      '/api/tablet/dashboard', '/api/tablet/portfolio', '/api/tablet/system-status',
      '/api/tablet/research/decisions/id', '/api/tablet/research/strategies',
      '/api/tablet/research/experiments/id/jobs', '/api/tablet/research/insights/detail/id',
    ]) {
      for (const method of ['POST', 'HEAD']) {
        expect(await dispatch(path, method)).toMatchObject({
          status: 405, headers: { Allow: 'GET', 'Cache-Control': 'no-store' },
        });
      }
    }
    for (const adapter of [tabletDashboardStatus, tabletPortfolio, tabletResearch, tabletSystemStatus]) {
      expect(adapter).not.toHaveBeenCalled();
    }
  });

  it('exposes technical frame readiness only in demo mode and validates portfolio queries', async () => {
    expect(await dispatch('/api/tablet/dashboard', 'GET', false)).toMatchObject({
      status: 200, body: { status: 'not-configured' }, headers: { 'Cache-Control': 'no-store' },
    });
    expect(tabletDashboardStatus).not.toHaveBeenCalled();
    await dispatch('/api/tablet/dashboard');
    expect(tabletDashboardStatus).toHaveBeenCalledWith(origin, String(officePort));
    expect(await dispatch('/api/tablet/portfolio', 'GET', true, { range: 'invalid' })).toMatchObject({
      status: 400, headers: { 'Cache-Control': 'no-store' },
    });
    expect(tabletPortfolio).not.toHaveBeenCalled();
    await dispatch('/api/tablet/portfolio', 'GET', false);
    expect(tabletPortfolio).toHaveBeenCalledWith(origin, String(officePort), expect.objectContaining({ range: '30d' }), false);
  });

  it('dispatches native sections to their exact adapter resources with the source gate', async () => {
    for (const [path, resource, id] of [
      ['/decisions', 'list'], ['/decisions/id', 'detail', 'id'], ['/strategies', 'strategies'],
      ['/experiments/id/jobs', 'experimentJobs', 'id'], ['/insights/detail/id', 'insightDetail', 'id'],
    ]) {
      expect(await dispatch('/api/tablet/research' + path, 'GET', false)).toMatchObject({
        status: 503, body: { error: 'Research unavailable' }, headers: { 'Cache-Control': 'no-store' },
      });
      expect(tabletResearch).toHaveBeenLastCalledWith(origin, String(officePort), false, { resource, id, query: {} });
    }
    await dispatch('/api/tablet/system-status', 'GET', true, { scenario: 'stale' });
    expect(tabletSystemStatus).toHaveBeenCalledWith(origin, String(officePort), true, { scenario: 'stale' });
  });
});
