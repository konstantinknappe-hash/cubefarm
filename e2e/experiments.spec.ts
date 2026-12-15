import { expect, test } from '@playwright/test';
import { enterOffice, openTradingTablet } from './helpers';

test.use({ timezoneId: 'Europe/Berlin' });

test('fixture experiments in the isolated in-world tablet', async ({ page }) => {
  test.skip(process.env.STRATEGIES_OFFLINE_DEMO !== '1', 'Requires the isolated fixture launcher.');
  test.setTimeout(300_000);
  const marker = 'DEMO-RESEARCH';
  const leaks: string[] = [];
  const errors: string[] = [];
  let frames = 0;
  await page.route((url) => url.origin !== 'http://127.0.0.1:6331', (route) => route.fulfill({ status: 200, body: '' }));
  page.on('websocket', (socket) => socket.on('framereceived', ({ payload }) => {
    frames++;
    if (payload.toString().includes(marker)) leaks.push('WebSocket');
  }));
  page.on('response', (response) => {
    if (response.url().includes('/api/tablet/research/') && response.status() >= 400) {
      errors.push(`${response.status()} ${new URL(response.url()).pathname}`);
    }
  });
  const save = async (name: string) => {
    if (process.env.EXPERIMENT_SCREENSHOTS) await page.locator('.phone-screen').screenshot({ path: `${process.env.EXPERIMENT_SCREENSHOTS}/${name}.png` });
  };
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.goto('/?pocket=0');
  await enterOffice(page, { loaded: true });
  await openTradingTablet(page);
  await page.getByRole('tab', { name: 'Strategien', exact: true }).click();
  await button('Experimente').click();
  const panel = page.locator('.experiment-panel');
  const assertIcons = async () => {
    const sizes = await panel.locator('.experiment-info:visible').evaluateAll((buttons) => buttons.map((button) => {
      const { width, height } = button.getBoundingClientRect();
      const svg = button.querySelector('svg')?.getBoundingClientRect();
      return [width, height, svg?.width, svg?.height];
    }));
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.every((size) => size.join() === '24,24,16,16')).toBe(true);
  };
  await expect(panel.locator('[data-kpi="cycles"] strong')).toHaveText('7');
  await expect(panel.locator('[data-kpi]')).toHaveCount(6);
  for (const [key, count] of [['queued', 2], ['running', 2], ['done', 9], ['pruned', 4], ['failed', 1]]) {
    await expect(panel.locator(`[data-kpi="${key}"] strong`)).toHaveText(String(count));
  }
  await expect(panel.locator('.experiment-distribution-total')).toContainText('18');
  await assertIcons();
  await expect(panel.locator('time[datetime="2026-12-01T12:00:00Z"]')).toHaveText(/13:00\s+MEZ/);
  await expect(panel.locator('time[datetime="2026-10-10T09:00:00Z"]')).toHaveText(/11:00\s+MESZ/);
  for (const info of await panel.locator('.experiment-info').all()) {
    await info.scrollIntoViewIfNeeded();
    const before = await panel.locator('.experiment-table').evaluate((node) => node.getBoundingClientRect().top);
    await info.click();
    await expect(panel.locator(':popover-open')).toHaveCount(1);
    const popup = await panel.locator(':popover-open').boundingBox();
    const tablet = await page.locator('.phone-screen').boundingBox();
    expect(popup && tablet && popup.x >= tablet.x && popup.y >= tablet.y &&
      popup.x + popup.width <= tablet.x + tablet.width && popup.y + popup.height <= tablet.y + tablet.height).toBe(true);
    if (await info.getAttribute('aria-label') === 'Forschungszyklen') await save('01b-popover');
    expect(await panel.locator('.experiment-table').evaluate((node) => node.getBoundingClientRect().top)).toBeCloseTo(before);
    await page.keyboard.press('Escape');
    await expect(panel.locator(':popover-open')).toHaveCount(0);
  }
  await expect(panel.getByRole('region', { name: 'Verteilung der Auftragsstatus' })).toBeVisible();
  const info = panel.locator('.experiment-info').first();
  await info.focus();
  await page.keyboard.press('Enter');
  await expect(info).toHaveAttribute('aria-expanded', 'true');
  await panel.getByRole('searchbox').click();
  await expect(info).toHaveAttribute('aria-expanded', 'false');
  expect((await (await page.request.get('/api/state')).text()).includes(marker)).toBe(false);
  expect(await page.evaluate((token) => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]).includes(token), marker)).toBe(false);
  await save('01-catalog');
  await button('Nächste Seite').click();
  await expect(button('R-07')).toBeVisible();
  await button('R-06').click();
  await expect(panel.getByRole('heading', { name: 'Forschungszyklus R-06' })).toBeVisible();
  await expect(panel.getByText('Forschungsbericht · Nicht verfügbar')).toBeVisible();
  await save('10-missing');
  await button('Zurück zu den Zyklen').click();
  await expect(button('R-07')).toBeVisible();
  await button('Zurücksetzen').click();
  await panel.getByRole('button', { name: 'Forschungszyklus', exact: true }).click();
  await expect(panel.locator('th[aria-sort="ascending"]')).toContainText('Forschungszyklus');
  await button('Weitere Filter').click();
  await panel.getByLabel('Pausenstatus').selectOption('yes');
  await expect(button('R-02')).toBeVisible();
  await expect(button('R-01')).toHaveCount(0);
  await button('Zurücksetzen').click();
  await panel.getByRole('searchbox').fill('R-01');
  await expect(button('R-02')).toHaveCount(0);
  const cell = panel.locator('tr').filter({ has: button('R-01') }).locator('.experiment-catalog-progress');
  await expect(cell).toContainText(/8 \/ 8.*100/);
  await expect(cell).toContainText('5 Abgeschlossen');
  await expect(cell).toContainText('2 Aussortiert');
  await expect(cell).toContainText('1 Ausführungsfehler');
  expect(await cell.locator('.experiment-distribution').evaluate((node) => node.clientWidth / node.parentElement!.clientWidth)).toBeGreaterThan(.95);
  await cell.scrollIntoViewIfNeeded();
  await save('01c-catalog-progress');
  await button('R-01').click();
  await expect(panel.getByRole('heading', { name: 'Forschungszyklus R-01' })).toBeVisible();
  await save('02-cycle');
  await button('Backtests').click();
  await button('B-01').click();
  await expect(panel.locator('.experiment-job-details')).toBeVisible();
  expect(await panel.locator('.experiment-job-details').evaluate((node) =>
    node.getBoundingClientRect().width / node.closest('table')!.getBoundingClientRect().width)).toBeGreaterThan(.9);
  await save('03-backtests');
  await button('Nächste Seite').click();
  await expect(button('B-08')).toBeVisible();
  await button('Kandidaten & Ergebnisse').click();
  await expect(panel.locator('.experiment-scatter circle')).toHaveCount(5);
  await expect(panel.locator('.experiment-scatter circle[data-sign="-1"]')).toHaveCount(2);
  await expect(panel.locator('.experiment-scatter circle[data-sign="0"]')).toHaveCount(1);
  const scatter = panel.locator('.experiment-scatter');
  const assertPlot = async () => {
    await expect.poll(() => scatter.evaluate((svg: SVGSVGElement) => {
      const bounds = svg.getBoundingClientRect();
      const zero = svg.querySelector('g.experiment-axis-zero path')!.getBoundingClientRect();
      return zero.width / bounds.width > .85 && [...svg.querySelectorAll('circle,text')].every((mark) => {
        const box = mark.getBoundingClientRect();
        return box.left >= bounds.left - 1 && box.right <= bounds.right + 1 && box.top >= bounds.top && box.bottom <= bounds.bottom;
      });
    })).toBe(true);
  };
  await assertPlot();
  await scatter.scrollIntoViewIfNeeded();
  await save('04-candidates');
  await panel.locator('.experiment-scatter circle[aria-label^="K-05"]').focus();
  await page.keyboard.press('Enter');
  await expect(panel.locator('tr[data-selected=true]')).toContainText('K-05');
  await button('K-01').click();
  await expect(panel.locator('.experiment-scatter circle[data-selected=true]')).toHaveAttribute('aria-label', /^K-01,/);
  await expect(panel.locator('.experiment-scatter circle[data-selected=true] title')).toContainText(/Momentum.*Nettorendite 4,1.*Max\. Drawdown 6,3.*Simulierte Ausführungen 43/);
  await panel.getByRole('heading', { name: 'Kandidatenreferenz K-01' }).scrollIntoViewIfNeeded();
  await save('04b-selection');
  await button('Validierung').click();
  await assertIcons();
  await expect(panel.getByRole('heading', { name: 'Walk-Forward-Zeitfenster' })).toBeVisible();
  await expect(panel.getByRole('heading', { name: 'Abschließender Testzeitraum' })).toBeVisible();
  await expect(panel.locator('.experiment-fold-track')).toHaveCount(3);
  const missingFold = panel.locator('.experiment-bars strong[aria-label="Nicht verfügbar"]');
  await expect(missingFold).toHaveCount(1);
  await expect(missingFold).toHaveText('—');
  await save('05-validation');
  await panel.getByRole('heading', { name: 'Abschließender Testzeitraum' }).scrollIntoViewIfNeeded();
  await save('05b-holdout');
  const executions = panel.getByRole('row').filter({ hasText: 'Mindestens erforderliche Ausführungen' });
  await expect(executions).toContainText('34');
  await expect(executions).toContainText('2×');
  await executions.scrollIntoViewIfNeeded();
  await save('05c-criteria');
  await button('Robustheit').click();
  await assertIcons();
  await expect(panel.getByRole('heading', { name: 'Kostenstresstest' })).toBeVisible();
  await save('06-robustness');
  const cards = panel.locator('.experiment-robustness > section');
  await expect(cards).toHaveCount(5);
  const cardGeometry = () => cards.evaluateAll((nodes) => nodes.map((node) => {
    const { top, width } = node.getBoundingClientRect();
    return { top, width, overflow: node.scrollWidth - node.clientWidth };
  }));
  await page.setViewportSize({ width: 1100, height: 760 });
  const [stability, phases, instruments, dsr, pbo] = await cardGeometry();
  expect(stability.top).toBeCloseTo(phases.top);
  expect(dsr.top).toBeCloseTo(pbo.top);
  expect(instruments.width).toBeGreaterThan(stability.width * 1.9);
  await cards.first().scrollIntoViewIfNeeded();
  await save('06b-robustness-cards');
  await page.setViewportSize({ width: 820, height: 560 });
  await expect.poll(async () => (await cardGeometry()).every((card, index, list) =>
    card.overflow <= 1 && (index === 0 || card.top > list[index - 1].top && Math.abs(card.width - list[0].width) < 1))).toBe(true);
  await cards.first().scrollIntoViewIfNeeded();
  await expect(cards.first().getByRole('heading')).toBeInViewport();
  await save('06c-robustness-reduced');
  await page.setViewportSize({ width: 1100, height: 760 });
  await button('Entwicklung & Verknüpfungen').click();
  await expect(panel.getByRole('heading', { name: 'Dokumentierte Meilensteine' })).toBeVisible();
  const assertTimeline = async () => {
    const size = await panel.locator('.experiment-event-content').first().evaluate((node) => {
      const paragraph = node.querySelector('p')!;
      const range = document.createRange();
      range.selectNodeContents(paragraph);
      return { width: node.getBoundingClientRect().width, row: node.closest('li')!.getBoundingClientRect().width,
        lines: range.getClientRects().length, scrolls: paragraph.scrollWidth > paragraph.clientWidth + 1 };
    });
    expect(size.width).toBeGreaterThan(240);
    expect(size.width / size.row).toBeGreaterThan(.8);
    expect(size.lines).toBeLessThan(6);
    expect(size.scrolls).toBe(false);
  };
  await assertTimeline();
  await save('07-development');
  await page.setViewportSize({ width: 820, height: 560 });
  await assertTimeline();
  await save('07b-reduced');
  await page.setViewportSize({ width: 1100, height: 760 });
  await button('Demo Momentum A').click();
  await expect(page.getByRole('heading', { name: 'Demo Momentum A' })).toBeVisible();
  await save('07c-linked-strategy');
  await button('Entwicklung').click();
  await button('Experiment 1').click();
  await expect(panel.locator('tr[data-selected=true]')).toContainText('K-01');
  await save('08-cross-link');
  await page.locator('select.tablet-language').selectOption('en');
  await expect(panel.locator('time[datetime="2026-11-10T09:00:00Z"]').first()).toHaveText(/10:00.*(?:GMT\+1|CET)/i);
  await expect(panel.getByText('Second-session confirmation.', { exact: false })).toBeVisible();
  await save('09-english');
  await page.setViewportSize({ width: 820, height: 560 });
  await assertPlot();
  await expect.poll(() => panel.locator('.experiment-body:visible').evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  expect((await (await page.request.get('/api/state')).text()).includes(marker)).toBe(false);
  expect(await page.evaluate((token) => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]).includes(token), marker)).toBe(false);
  expect(frames).toBeGreaterThan(0);
  expect(leaks).toEqual([]);
  expect(errors).toEqual([]);
  await button('Return to strategy').click();
  await expect(page.getByRole('heading', { name: 'Demo Momentum A' })).toBeVisible();
  await expect(button('Experiment 1')).toBeVisible();
});
