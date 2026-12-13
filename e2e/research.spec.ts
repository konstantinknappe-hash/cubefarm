import { enterOffice, expect, openTradingTablet, test } from './helpers';

test('Strategies shows a localized decision and keeps HOLD separate from failure', async ({ page }) => {
  const at = '2025-01-02T03:04:00Z';
  const entry = {
    id: 'run:00000000000000000000000000000001', kind: 'analyst', at, symbols: ['TEST'],
    desk: 'test', producer: null, title: 'Independent test evidence', action: 'hold',
    analysisStatus: 'completed', outcome: 'no_signal_expected', sourceTypes: [],
  };
  const sourceId = 'source:00000000000000000000000000000001';
  const queries: URLSearchParams[] = [];
  const base = {
    schema: 'moneyprint.tablet.research/v1', mode: 'fixture', observedAt: at, limited: true,
    stores: { analysts: 'available', signals: 'available', orders: 'available', sources: 'unavailable' },
  };
  await page.route('**/api/tablet/research/decisions**', (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path.endsWith('/decisions')) queries.push(url.searchParams);
    return route.fulfill({ json: path.endsWith('/decisions') ? {
      ...base, resource: 'list', from: at, items: [entry], nextCursor: null,
      metrics: { decisions: 1, holds: 1, signals: 0, ordersWithEvidence: 0 },
    } : {
      ...base, resource: 'detail', decision: {
        entry, sources: [{
          id: sourceId, type: 'news', provider: null, title: 'Linked example', summary: null,
          publishedAt: null, knownAt: at, symbols: ['TEST'], link: 'recorded',
        }], analyses: [{
          id: 'analysis:00000000000000000000000000000001', role: 'analyst', at, status: 'completed',
          summary: 'Finding supported by approved evidence.', assessment: null, hypothesis: null,
          risks: [], arguments: [], counterarguments: [], evidence: [sourceId],
        }], reviews: [], signals: [], orders: [], result: [],
        decision: { action: 'hold', confidence: 0.55, horizon: 0, rationale: 'Independent test rationale.' },
        links: { sources: 'recorded', analyses: 'recorded', reviews: 'not_recorded',
          decision: 'recorded', signals: 'expected_absence', orders: 'expected_absence', result: 'not_recorded' },
      },
    } });
  });
  await page.goto('/?pocket=0');
  await enterOffice(page, { loaded: true });
  await openTradingTablet(page);
  await page.getByRole('tab', { name: 'Strategien', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Strategien & Research' })).toBeVisible();
  await page.getByRole('button', { name: /Independent test evidence/ }).click();
  await expect(page.locator('.research-trace')).toContainText('Erwartungsgemäß ohne Folgeeintrag');
  await page.locator('select.tablet-language').selectOption('en');
  await expect(page.getByRole('heading', { name: 'Strategies & Research' })).toBeVisible();
  await page.getByText('Analyst findings', { exact: true }).click();
  await page.getByRole('button', { name: 'Source 1', exact: true }).click();
  await expect(page.locator('.research-record').filter({ hasText: 'Linked example' })).toBeFocused();
  await expect(page.getByText(sourceId, { exact: true })).toBeHidden();
  await page.getByLabel('Decision action').selectOption('hold');
  await expect.poll(() => queries.at(-1)?.get('action')).toBe('hold');
  await page.getByText('Advanced filters', { exact: true }).click();
  await page.getByLabel('Exact symbol').fill('TEST');
  await expect.poll(() => queries.at(-1)?.get('symbol')).toBe('TEST');
  await expect(page.getByText('Advanced filters (1)', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Reset filters', exact: true }).click();
  await expect.poll(() => queries.at(-1)?.get('symbol')).toBe('');
  await page.getByRole('button', { name: 'Experiments', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Research cycles', exact: true })).toBeVisible();
  await expect(page.locator('.experiment-panel').getByRole('table').getByRole('button', { name: 'R-01', exact: true })).toBeVisible();
});
