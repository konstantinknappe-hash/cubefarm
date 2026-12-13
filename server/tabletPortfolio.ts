// Fetch one allowlisted local JSON resource, with a deadline and a bounded response.
import { get } from 'node:http';
import { tabletDashboardUrl } from '../shared/tabletDashboard.ts';
import { portfolioSchema, type PortfolioQuery, type PortfolioReply } from '../shared/tabletPortfolio.ts';

const MAX_BYTES = 2 * 1024 * 1024;
const unavailable: PortfolioReply = { status: 'unavailable' };

export async function tabletPortfolio(value: string | undefined, officePort: string, query: PortfolioQuery, demo = false): Promise<PortfolioReply> {
  if (!value) return { status: 'not-configured' };
  const origin = tabletDashboardUrl(value, officePort);
  if (!origin) return { status: 'invalid' };
  const url = new URL('/v1/tablet/portfolio', origin);
  url.search = new URLSearchParams(Object.entries(query).map(([key, val]) => [key, String(val)])).toString();
  return new Promise((resolve) => {
    const request = get(url, { agent: false, signal: AbortSignal.timeout(3000), headers: { Accept: 'application/json' } }, (response) => {
      if (response.statusCode !== 200 || !/^application\/json(?:;|$)/i.test(response.headers['content-type'] ?? '')) {
        response.destroy();
        resolve(unavailable);
        return;
      }
      let size = 0;
      const chunks: Buffer[] = [];
      response.on('error', () => resolve(unavailable));
      response.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_BYTES) {
          response.destroy();
          resolve(unavailable);
        } else chunks.push(chunk);
      });
      response.on('end', () => {
        try {
          const checked = portfolioSchema.safeParse(JSON.parse(Buffer.concat(chunks).toString('utf8')));
          resolve(checked.success && (demo || checked.data.mode === 'paper') &&
            checked.data.period.range === query.range && checked.data.history.page === query.page &&
            checked.data.history.items.every((item) => (item.status === 'closed') === (query.view === 'trades'))
            ? { status: 'ready', portfolio: checked.data }
            : unavailable);
        } catch {
          resolve(unavailable);
        }
      });
    });
    request.on('error', () => resolve(unavailable));
  });
}
