// Check the configured presentation service without proxying dashboard data or starting a process.
import { get } from 'node:http';
import { tabletDashboardUrl, type TabletDashboardStatus } from '../shared/tabletDashboard.ts';

export async function tabletDashboardStatus(value: string | undefined, officePort: string): Promise<TabletDashboardStatus> {
  if (!value) return { status: 'not-configured' };
  const url = tabletDashboardUrl(value, officePort);
  if (!url) return { status: 'invalid' };
  return new Promise((resolve) => {
    const request = get(new URL('/healthz', url), { agent: false, signal: AbortSignal.timeout(1500) }, (response) => {
      const ready = response.statusCode === 200 && response.headers['x-tablet-dashboard'] === 'presentation-v1';
      response.on('error', () => resolve({ status: 'unavailable' }));
      response.on('end', () => resolve(ready ? { status: 'ready', url: url.href } : { status: 'unavailable' }));
      response.resume();
    });
    request.on('error', () => resolve({ status: 'unavailable' }));
  });
}
