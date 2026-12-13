import { Router, type Request, type Response } from 'express';
import { portfolioQuery } from '../shared/tabletPortfolio.ts';
import { systemStatusPath } from '../shared/tabletSystemStatus.ts';
import { tabletDashboardStatus } from './tabletDashboard.ts';
import { tabletPortfolio } from './tabletPortfolio.ts';
import { tabletResearch } from './tabletResearch.ts';
import { tabletSystemStatus } from './tabletSystemStatus.ts';

/** Separate tablet reads from legacy office, briefing, MCP and analyst routes. */
export function tabletRoutes(demo: boolean, configuredOrigin: string | undefined) {
  const router = Router();
  const get = (
    path: string, methodError: object, read: (req: Request, res: Response) => Promise<object> | object,
  ) => router.all(path, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (req.method !== 'GET') {
      res.set('Allow', 'GET').status(405).json(methodError);
      return;
    }
    res.json(await read(req, res));
  });
  const officePort = (req: Request) => String(req.socket.localPort);
  const unavailable = { error: 'Research unavailable' };

  get('/api/tablet/dashboard', { error: 'Dashboard unavailable' }, (req) => demo
    ? tabletDashboardStatus(configuredOrigin, officePort(req))
    : { status: 'not-configured' });
  get('/api/tablet/portfolio', { error: 'Portfolio unavailable' }, (req, res) => {
    const query = portfolioQuery.safeParse(req.query);
    if (!query.success) {
      res.status(400);
      return { error: 'Invalid portfolio filters' };
    }
    return tabletPortfolio(configuredOrigin, officePort(req), query.data, demo);
  });
  get(systemStatusPath, { error: 'method', upstreamResponse: false }, async (req, res) => {
    const result = await tabletSystemStatus(configuredOrigin, officePort(req), demo, req.query);
    res.status(result.status);
    return result.body;
  });
  for (const [path, resource] of [
    ['/api/tablet/research', 'root'], ['/api/tablet/research/decisions', 'list'], ['/api/tablet/research/decisions/:id', 'detail'],
    ['/api/tablet/research/strategies', 'strategies'], ['/api/tablet/research/strategies/:id', 'strategy'],
    ['/api/tablet/research/experiments', 'experiments'], ['/api/tablet/research/experiments/:id', 'experiment'],
    ['/api/tablet/research/experiments/:id/jobs', 'experimentJobs'],
    ['/api/tablet/research/insights', 'insightOverview'], ['/api/tablet/research/insights/list', 'insightList'],
    ['/api/tablet/research/insights/detail/:id', 'insightDetail'],
  ] as const) {
    get(path, unavailable, async (req, res) => {
      const result = await tabletResearch(configuredOrigin, officePort(req), demo,
        { resource, id: req.params.id, query: req.query });
      res.status(result.status);
      return result.body ?? unavailable;
    });
  }
  return router;
}
