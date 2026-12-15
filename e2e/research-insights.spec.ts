import { expect, test, type Locator, type Page } from '@playwright/test';
import { enterOffice, openTradingTablet } from './helpers';

test.use({ timezoneId: 'Europe/Berlin' });

const marker = 'Confirmation across two trading sessions';
const germanMarker = 'Bestätigung über zwei Handelssitzungen';

test.beforeEach(() => {
  test.skip(process.env.STRATEGIES_OFFLINE_DEMO !== '1', 'Requires the isolated fixture launcher.');
  test.setTimeout(360_000);
});

async function openResearch(page: Page) {
  const leaks: string[] = [];
  let frames = 0;
  await page.route((url) => url.origin !== 'http://127.0.0.1:6331', (route) => route.fulfill({ status: 200, body: '' }));
  page.on('response', (response) => {
    if (response.status() >= 400 && new URL(response.url()).pathname.startsWith('/api/tablet/research')) {
      console.warn('Fixture HTTP', response.status(), new URL(response.url()).pathname);
    }
  });
  page.on('websocket', (socket) => socket.on('framereceived', ({ payload }) => {
    frames++;
    if ([marker, germanMarker].some((value) => payload.toString().includes(value))) leaks.push('WebSocket');
  }));
  const save = async (name: string) => {
    if (process.env.RESEARCH_SCREENSHOTS) await page.locator('.phone-screen').screenshot({ path: `${process.env.RESEARCH_SCREENSHOTS}/${name}.png` });
  };
  await page.goto('/?pocket=0');
  await enterOffice(page, { loaded: true });
  await openTradingTablet(page);
  await page.getByRole('tab', { name: 'Strategien', exact: true }).click();
  await page.getByRole('button', { name: 'Research', exact: true }).click();
  const panel = page.locator('.insight-pane');
  const button = (name: string | RegExp) => panel.getByRole('button', { name, exact: typeof name === 'string' });
  const heading = (name: string) => panel.getByRole('heading', { name, exact: true });
  const back = () => button('Zurück zur Liste').click();
  const record = (id: string) => panel.getByRole('row').filter({ has: page.getByText(id, { exact: true }) }).getByRole('button');
  await expect(button('Überblick & Ausrichtung')).toHaveAttribute('aria-pressed', 'true');
  return { panel, button, heading, back, record, save, leaks, frames: () => frames };
}

async function expectBadge(scope: Locator, label: string, description: string) {
  const badge = scope.locator('.insight-reference-badge').filter({ hasText: new RegExp(`^${label}$`) });
  await expect(badge).toBeVisible();
  await expect(badge).toHaveAccessibleDescription(description);
  return badge;
}

test('Research direction, reports and linked Strategy and Experiment in the actual tablet', async ({ page }) => {
  const { panel, button, heading, back, record, save } = await openResearch(page);
  for (const [key, count] of [['reports', 5], ['openTasks', 2], ['lessons', 2], ['evaluated', 2]]) {
    await expect(panel.locator(`[data-kpi="${key}"] strong`)).toHaveText(String(count));
  }
  await expect(panel.locator('.insight-scope')).toContainText('13:00 MEZ');
  await save('01-overview');
  const icons = panel.locator('.insight-info');
  await expect(icons).toHaveCount(4);
  for (const [index, icon] of (await icons.all()).entries()) {
    await icon.scrollIntoViewIfNeeded();
    const position = await icon.boundingBox();
    expect(position?.width).toBe(24);
    expect(position?.height).toBe(24);
    const svg = await icon.locator('svg').boundingBox();
    expect(svg?.width).toBe(16);
    expect(svg?.height).toBe(16);
    await icon.focus();
    await page.keyboard.press('Enter');
    const popup = panel.locator(':popover-open');
    await expect(popup).toBeVisible();
    const bounds = await popup.boundingBox();
    const tablet = await page.locator('.phone-screen').boundingBox();
    expect(bounds && tablet && bounds.x >= tablet.x && bounds.y >= tablet.y &&
      bounds.x + bounds.width <= tablet.x + tablet.width && bounds.y + bounds.height <= tablet.y + tablet.height).toBe(true);
    expect((await icon.boundingBox())?.y).toBeCloseTo(position!.y);
    if (index === 0) await save('02-kpi-popover');
    await page.keyboard.press('Escape');
    await expect(popup).toHaveCount(0);
    await expect(icon).toBeFocused();
    await expect(panel).toBeVisible();
  }
  await heading('Aktuelle dokumentierte Forschungsausrichtung').scrollIntoViewIfNeeded();
  await save('03-director-overview');
  await button('Vollständigen Bericht öffnen').click();
  await expect(heading(germanMarker)).toBeVisible();
  await expectBadge(panel.locator('.insight-detail-head'), 'DR-01', 'DR — Bericht des Forschungsdirektors');
  await expectBadge(panel.locator('.insight-detail-row').first(), 'P-01', 'P — Kandidatenvorschlag');
  await expect(panel.getByText('Bei Prüfung abgelehnt', { exact: true })).toBeVisible();
  await save('04-director-report');
  await button(/Experiment Momentum A/).first().click();
  await expect(page.locator('.experiment-panel tr[data-selected=true]')).toContainText('K-01');
  await save('16-experiment-link');
  await page.getByRole('button', { name: 'Zurück zu Research' }).click();
  await expect(heading(germanMarker)).toBeVisible();
  await save('17-return-context');
  await button(/Strategie Demo Momentum A/).first().click();
  await expect(page.getByRole('heading', { name: 'Demo Momentum A' })).toBeVisible();
  await page.getByRole('button', { name: 'Zurück zu Research' }).click();
  await expect(heading(germanMarker)).toBeVisible();
  await back();
  await button('Momentum').click();
  await expect(heading('Momentum')).toBeVisible();
  await expect(button(/Themenbericht Momentum/)).toBeVisible();
  await save('05-theme-detail');
  await back();
  const history = panel.getByRole('table');
  await history.scrollIntoViewIfNeeded();
  const size = panel.getByRole('combobox', { name: 'Einträge pro Seite' });
  await expect(size).toHaveValue('10');
  for (const pageSize of ['25', '50']) {
    const response = page.waitForResponse((response) =>
      new URL(response.url()).searchParams.get('pageSize') === pageSize && response.url().includes('collection=reports'));
    await size.selectOption(pageSize);
    expect((await response).ok()).toBe(true);
    await expect(history.getByRole('row')).toHaveCount(6);
  }
  await expect(button('Nächste Seite')).toHaveCount(0);
  await save('06-report-history');
  await expect(record('DR-01')).toHaveAccessibleName(germanMarker);
  const reportRow = history.getByRole('row').filter({ has: page.getByText('DR-01', { exact: true }) });
  const directorBadge = await expectBadge(reportRow, 'DR-01', 'DR — Bericht des Forschungsdirektors');
  await directorBadge.hover();
  const tooltip = panel.getByRole('tooltip');
  await expect(tooltip).toHaveText('DR — Bericht des Forschungsdirektors');
  await save('06b-reference-hover');
  await record('DR-01').hover();
  await expect(tooltip).toHaveCount(0);
  await record('DR-01').focus();
  await page.keyboard.press('Tab');
  await expect(directorBadge).toBeFocused();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tooltip).toHaveCount(0);
  await expect(directorBadge).toBeFocused();
  await expect(panel).toBeVisible();
  const themeRow = history.getByRole('row').filter({ has: page.getByText('TR-01', { exact: true }) });
  await expectBadge(themeRow, 'TR-01', 'TR — Forschungsthemenbericht');
  await record('TR-01').click();
  await expectBadge(panel.locator('.insight-detail-head'), 'TR-01', 'TR — Forschungsthemenbericht');
  await back();
  await button(/^Eintrag/).click();
  await expect(history.locator('th[aria-sort="ascending"]')).toContainText('Eintrag');
  await panel.getByRole('combobox', { name: 'Art', exact: true }).selectOption('director');
  await expect(history.getByRole('row')).toHaveCount(3);
  await panel.getByRole('searchbox').fill('Bestätigung');
  await expect(history.getByRole('row')).toHaveCount(2);
  await panel.getByRole('searchbox').fill('DR-02');
  await expect(record('DR-02')).toHaveAccessibleName('Vergleichbare Nachweise priorisieren');
  await expect(record('DR-01')).toHaveCount(0);
  await page.locator('select.tablet-language').selectOption('en');
  await page.setViewportSize({ width: 820, height: 560 });
  await expect(record('DR-02')).toHaveAccessibleName('Prioritise comparable evidence');
  const englishBadge = await expectBadge(history, 'DR-02', 'DR — Director Report');
  await englishBadge.scrollIntoViewIfNeeded();
  await englishBadge.focus();
  await expect(tooltip).toHaveText('DR — Director Report');
  const tabletBox = await page.locator('.phone-screen').boundingBox();
  const tooltipBox = await tooltip.boundingBox();
  expect(tabletBox && tooltipBox && tooltipBox.x >= tabletBox.x && tooltipBox.y >= tabletBox.y &&
    tooltipBox.x + tooltipBox.width <= tabletBox.x + tabletBox.width &&
    tooltipBox.y + tooltipBox.height <= tabletBox.y + tabletBox.height).toBe(true);
  await expect.poll(() => panel.locator('.insight-scroll').evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  await save('06c-reference-english-reduced');
  await page.keyboard.press('Escape');
  await record('DR-02').click();
  await expect(heading('Prioritise comparable evidence')).toBeVisible();
  await expectBadge(panel.locator('.insight-detail-head'), 'DR-02', 'DR — Director Report');
});

test('Research investigations, follow-ups and Decision Feed in the actual tablet', async ({ page }) => {
  const { panel, button, heading, back, record, save } = await openResearch(page);
  await button('Untersuchungen & Befunde').click();
  await expect(panel.getByText(/6 Erfasste Aufträge/)).toBeVisible();
  await expect(panel.locator('.insight-legend')).toContainText('Abgeschlossen 2');
  await expect(panel.locator('.insight-legend')).toContainText('33,3');
  await panel.getByRole('combobox', { name: 'Erfasster Status', exact: true }).selectOption('completed');
  await expect(panel.getByRole('table').getByRole('row')).toHaveCount(3);
  await button(/^Priorität/).click();
  await expect(panel.getByRole('table').locator('th[aria-sort="ascending"]')).toContainText('Priorität');
  await panel.getByRole('table').scrollIntoViewIfNeeded();
  await save('07-task-catalog');
  await record('T-01').click();
  await expect(heading('Widersprüchliche Lieferberichte prüfen')).toBeVisible();
  await expectBadge(panel.locator('.insight-detail-head'), 'T-01', 'T — Rechercheauftrag');
  await heading('Folgeuntersuchung').scrollIntoViewIfNeeded();
  await save('08-followup');
  await button(/Unabhängige Hinweise zur Verbreitung prüfen/).click();
  await expect(heading('Unabhängige Hinweise zur Verbreitung prüfen')).toBeVisible();
  await expect(panel.getByText('Wartend, zurückgestellt')).toBeVisible();
  await expect(heading('Nachweisübersicht')).toBeVisible();
  await save('08b-compact-evidence');
  await back();
  await back();
  await button('Befunde').click();
  await expect(heading('Erfasste Auftragsstatus')).toHaveCount(0);
  await save('09a-findings-catalog');
  await record('F-01').click();
  await expect(heading('Widersprüchliche Berichte zur Verbreitung')).toBeVisible();
  await expectBadge(panel.locator('.insight-detail-head'), 'F-01', 'F — Forschungsbefund');
  await save('09-finding');
  await button(/Quenfall-Entscheidung/).click();
  await expect(page.getByText('Quenfall Systems draws conflicting social signals', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Zurück zu Research' }).click();
  await expect(heading('Widersprüchliche Berichte zur Verbreitung')).toBeVisible();
});

test('Research learning, evidence, localization and isolation in the actual tablet', async ({ page }) => {
  const { panel, button, heading, back, record, save, leaks, frames } = await openResearch(page);
  await button('Lernen & Nachweise').click();
  await expect(button('Paper-Trading-Erkenntnisse')).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.locator('.insight-secondary')).toHaveCount(0);
  await save('10-lesson-catalog');
  await record('L-01').click();
  await expect(heading('Annahmen zum Einstieg prüfen')).toBeVisible();
  await expectBadge(panel.locator('.insight-detail-head'), 'L-01', 'L — Paper-Trading-Erkenntnis');
  await expect(panel.getByText(/Quellentscheidung · Verweis nicht auflösbar/)).toBeVisible();
  await expect(button(/Quellentscheidung/)).toHaveCount(0);
  await save('11-lesson');
  await button('Lernen & Nachweise').click();
  await button('Lernhypothesen').click();
  for (const [key, count] of [['total', 4], ['pending', 1], ['passed', 1], ['rejected', 2]]) {
    await expect(panel.locator(`[data-hypothesis="${key}"] strong`)).toHaveText(String(count));
  }
  await save('12-hypothesis-catalog');
  await record('H-02').click();
  await expectBadge(panel.locator('.insight-detail-head'), 'H-02', 'H — Lernhypothese');
  await expect(panel.locator('.insight-values dd').nth(1)).toContainText('60,00');
  await panel.locator('.insight-values').scrollIntoViewIfNeeded();
  await save('12b-passing-evaluation');
  await back();
  await panel.getByRole('combobox', { name: 'Erfasster Status', exact: true }).selectOption('pending');
  await expect(panel.getByRole('table').getByRole('row')).toHaveCount(2);
  await record('H-01').click();
  await expect(panel.getByText('Keine geeigneten späteren Nachweise dokumentiert')).toBeVisible();
  await save('13-pending');
  await back();
  await panel.getByRole('combobox', { name: 'Erfasster Status', exact: true }).selectOption('rejected');
  await record('H-03').click();
  await expect(panel.getByText('Bewertung anhand späterer Nachweise')).toBeVisible();
  await expect(panel.locator('.insight-values dd').nth(1)).toContainText('0,00');
  await panel.locator('.insight-values').scrollIntoViewIfNeeded();
  await save('14-quantitative-evaluation');
  await back();
  await record('H-04').click();
  await expect(panel.getByText('Keine dokumentierte quantitative Bewertung')).toBeVisible();
  await expect(panel.locator('.insight-values')).toHaveCount(0);
  await heading('Dokumentierte Bewertung').scrollIntoViewIfNeeded();
  await save('15-insufficient-evidence');
  await page.locator('select.tablet-language').selectOption('en');
  await expect(heading('Prior rejection with incomplete evidence')).toBeVisible();
  await expect(panel.getByText('No documented quantitative evaluation')).toBeVisible();
  await save('18-english');
  await page.setViewportSize({ width: 820, height: 560 });
  await expect.poll(() => panel.locator('.insight-scroll').evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  await heading('Recorded evaluation').scrollIntoViewIfNeeded();
  await expect(heading('Recorded evaluation')).toBeInViewport();
  await save('19-reduced');
  await save('20-partial-evidence');
  const shared = await (await page.request.get('/api/state')).text();
  expect(shared).not.toContain(marker);
  expect(shared).not.toContain(germanMarker);
  expect(await page.evaluate((needles) => {
    const stored = JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]);
    return needles.some((needle) => stored.includes(needle));
  }, [marker, germanMarker])).toBe(false);
  expect(frames()).toBeGreaterThan(0);
  expect(leaks).toEqual([]);
});

test('Research preserves localized calendar context and returns to a real cursor page', async ({ page }) => {
  const { panel, button, heading } = await openResearch(page);
  await page.route('**/api/tablet/research/insights/detail/**', async (route) => {
    const upstream = await route.fetch();
    const payload = await upstream.json();
    if (payload.item?.label === 'TH-03') delete payload.item.summary.de;
    await route.fulfill({ response: upstream, json: payload });
  });
  await button('Rückkehr zum Mittelwert').click();
  await expect(heading('Rückkehr zum Mittelwert')).toBeVisible();
  const unlistedBadge = panel.locator('.insight-detail-head .insight-reference-badge');
  await expect(unlistedBadge).toHaveText('TH-03');
  await expect(unlistedBadge).not.toHaveAttribute('aria-describedby');
  await expect(panel.getByText('Investigate reversals after unusually large price moves.')).toBeVisible();
  await expect(panel.getByText('Nicht verfügbar', { exact: true }).first()).toBeVisible();
  await button('Zurück zur Liste').click();
  // Exercise the actual MoneyPrint cursor with the legacy three-row response.
  // All catalogs in the normal fixture fit within the new visible default of ten.
  await page.route((url) => url.pathname === '/api/tablet/research/insights/list' &&
    url.searchParams.get('collection') === 'reports', (route) => {
    const request = new URL(route.request().url());
    request.searchParams.delete('pageSize');
    return route.continue({ url: request.href });
  });
  await panel.getByRole('combobox', { name: 'Einträge pro Seite' }).selectOption('25');
  await button('Nächste Seite').click();
  const olderReport = panel.getByRole('row').filter({ hasText: 'DR-02' });
  await expect(olderReport).toContainText('14:00 MESZ');
  await olderReport.getByRole('button').click();
  await expect(heading('Vergleichbare Nachweise priorisieren')).toBeVisible();
  await button('Zurück zur Liste').click();
  await expect(olderReport).toBeVisible();
  await expect(panel.getByRole('combobox', { name: 'Einträge pro Seite' })).toHaveValue('25');
  await expect(button('Vorherige Seite')).toBeEnabled();
});
