import { get } from 'node:http';
import { tabletDashboardUrl } from '../shared/tabletDashboard.ts';
import {
  statusQuery, statusSnapshot, systemStatusMaxBytes, systemStatusVersion,
  type StatusSnapshot, type statusErrors,
} from '../shared/tabletSystemStatus.ts';
import type { z } from 'zod';

type ErrorCode = z.infer<typeof statusErrors>;
type Result = { status: 200; body: StatusSnapshot } |
  { status: number; body: { error: ErrorCode; upstreamResponse: boolean } };

export async function tabletSystemStatus(origin: string | undefined, officePort: string, demo: boolean, value: unknown): Promise<Result> {
  if (!demo) return { status: 403, body: { error: 'denied', upstreamResponse: false } };
  const query = statusQuery.safeParse(value);
  if (!query.success) return { status: 400, body: { error: 'query', upstreamResponse: false } };
  const configured = origin && tabletDashboardUrl(origin, officePort);
  if (!configured) return { status: 503, body: { error: 'not-configured', upstreamResponse: false } };
  const url = new URL('/v1/tablet/system-status', configured);
  url.searchParams.set('scenario', query.data.scenario);
  return new Promise((resolve) => {
    let upstreamResponse = false;
    const fail = (error: ErrorCode, status = 503) => resolve({ status, body: { error, upstreamResponse } });
    const request = get(url, { agent: false, signal: AbortSignal.timeout(2500), headers: { Accept: 'application/json' } }, (response) => {
      upstreamResponse = true;
      if (response.statusCode !== 200 || !/^application\/json(?:;|$)/i.test(response.headers['content-type'] ?? '')) {
        response.destroy();
        fail(response.statusCode === 403 ? 'scope' : 'transport');
        return;
      }
      if (Number(response.headers['content-length']) > systemStatusMaxBytes) {
        response.destroy();
        fail('invalid');
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      response.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > systemStatusMaxBytes) {
          fail('invalid');
          response.destroy();
        } else chunks.push(chunk);
      });
      response.on('error', () => fail('transport'));
      response.on('end', () => {
        try {
          const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (value && typeof value === 'object') {
            if ('version' in value && value.version !== systemStatusVersion) return fail('version');
            if ('mode' in value && value.mode !== 'fixture') return fail('scope');
          }
          const parsed = statusSnapshot.safeParse(value);
          if (!parsed.success || parsed.data.scenario !== query.data.scenario) return fail('invalid');
          resolve({ status: 200, body: parsed.data });
        } catch { fail('invalid'); }
      });
    });
    request.on('error', () => fail('transport'));
  });
}
