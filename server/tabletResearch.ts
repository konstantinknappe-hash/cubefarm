import { get } from 'node:http';
import { tabletDashboardUrl } from '../shared/tabletDashboard.ts';
import { researchId, researchQuery, researchResponse } from '../shared/tabletResearch.ts';
import { strategyDetailQuery, strategyId, strategyQuery, strategyResponse } from '../shared/tabletStrategies.ts';
import { experimentDetailQuery, experimentId, experimentJobsQuery, experimentQuery, experimentResponse } from '../shared/tabletExperiments.ts';
import { insightDetailQuery, insightId, insightListQuery, insightOverviewQuery, insightsResponse, legacyInsightPageSize } from '../shared/tabletInsights.ts';

type Request = { resource: 'root' | 'list' | 'detail' | 'strategies' | 'strategy' | 'experiments' | 'experiment' | 'experimentJobs' |
  'insightOverview' | 'insightList' | 'insightDetail'; id?: unknown; query: unknown };

/** No authenticated tablet user context exists. This adapter can serve explicit synthetic mode only. */
export async function tabletResearch(origin: string | undefined, officePort: string, demo: boolean, request: Request) {
  if (!demo) return { status: 403 };
  const strategies = request.resource === 'strategies' || request.resource === 'strategy';
  const experiments = request.resource === 'experiments' || request.resource === 'experiment' || request.resource === 'experimentJobs';
  const insights = request.resource === 'insightOverview' || request.resource === 'insightList' || request.resource === 'insightDetail';
  const query = (request.resource === 'insightOverview' ? insightOverviewQuery : request.resource === 'insightList' ? insightListQuery :
    request.resource === 'insightDetail' ? insightDetailQuery : request.resource === 'experiments' ? experimentQuery : request.resource === 'experiment' ? experimentDetailQuery :
    request.resource === 'experimentJobs' ? experimentJobsQuery : request.resource === 'strategies' ? strategyQuery :
    request.resource === 'strategy' ? strategyDetailQuery : researchQuery).safeParse(request.query);
  const id = (insights ? insightId : experiments ? experimentId : strategies ? strategyId : researchId).safeParse(request.id);
  if (!query.success || (!insights && !experiments && !strategies && request.resource !== 'list' && Object.keys(request.query as object).length) ||
      (request.resource === 'insightDetail' && !id.success) ||
      (request.resource === 'experiment' && !id.success) ||
      (request.resource === 'experimentJobs' && (!id.success || !id.data.startsWith('cycle:'))) ||
      ((request.resource === 'detail' || request.resource === 'strategy') && !id.success)) return { status: 400 };
  const configured = origin && tabletDashboardUrl(origin, officePort);
  if (!configured) return { status: 503 };
  const { collection, ...params } = query.data as Record<string, string>;
  const suffix = insights ? (request.resource === 'insightOverview' ? '/insights' : request.resource === 'insightList' ?
    `/insights/${collection}` : `/insights/detail/${id.data}`) : experiments ? (request.resource === 'experiments' ? '/experiments' :
    `/experiments/${id.data}${request.resource === 'experimentJobs' ? '/jobs' : ''}`) :
    request.resource === 'root' ? '' : request.resource === 'list' ? '/decisions' :
    request.resource === 'strategies' ? '/strategies' : request.resource === 'strategy' ? `/strategies/${id.data}` : `/decisions/${id.data}`;
  const url = new URL(`/v1/tablet/research${suffix}`, configured);
  if (insights || experiments || strategies || request.resource === 'list') url.search = new URLSearchParams(params).toString();
  return new Promise<{ status: number; body?: unknown }>((resolve) => {
    const fail = () => resolve({ status: 503 });
    const pending = get(url, { agent: false, signal: AbortSignal.timeout(2500), headers: { Accept: 'application/json' } }, (response) => {
      if (response.statusCode !== 200 || !/^application\/json(?:;|$)/i.test(response.headers['content-type'] ?? '')) {
        response.destroy();
        resolve({ status: response.statusCode === 400 || response.statusCode === 404 ? response.statusCode : 503 });
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      response.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > 256 * 1024) { response.destroy(); fail(); }
        else chunks.push(chunk);
      });
      response.on('error', fail);
      response.on('end', () => {
        try {
          const payload: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (insights) {
            const parsed = insightsResponse.safeParse(payload);
            const target = request.resource === 'insightOverview' ? 'overview' : request.resource === 'insightList' ? 'list' : 'detail';
            if (!parsed.success || parsed.data.resource !== target ||
                (parsed.data.resource === 'list' && (parsed.data.collection !== collection ||
                  parsed.data.items.length > (params.pageSize ? Number(params.pageSize) : legacyInsightPageSize))) ||
                (parsed.data.resource === 'detail' && parsed.data.item.id !== id.data)) fail();
            else resolve({ status: 200, body: parsed.data });
            return;
          }
          if (experiments) {
            const parsed = experimentResponse.safeParse(payload);
            if (!parsed.success || parsed.data.resource !== request.resource ||
                (parsed.data.resource !== 'experiments' && parsed.data.id !== id.data)) fail();
            else resolve({ status: 200, body: parsed.data });
            return;
          }
          if (strategies) {
            const parsed = strategyResponse.safeParse(payload);
            const selected = strategyDetailQuery.parse(query.data && {
              mode: 'mode' in query.data ? query.data.mode : undefined,
              period: 'period' in query.data ? query.data.period : undefined,
            });
            if (!parsed.success || parsed.data.resource !== request.resource ||
                parsed.data.resultMode !== selected.mode || parsed.data.period !== selected.period ||
                (parsed.data.resource === 'strategy' && parsed.data.strategy.entry.id !== id.data)) fail();
            else resolve({ status: 200, body: parsed.data });
            return;
          }
          const parsed = researchResponse.safeParse(payload);
          if (!parsed.success || parsed.data.mode !== 'fixture' || parsed.data.resource !== request.resource ||
              (parsed.data.resource === 'detail' && parsed.data.decision.entry.id !== id.data)) fail();
          else resolve({ status: 200, body: parsed.data });
        } catch { fail(); }
      });
    });
    pending.on('error', fail);
  });
}
