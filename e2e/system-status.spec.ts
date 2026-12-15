import { expect, test, type Page } from '@playwright/test';
import { statusSnapshot, type StatusSnapshot } from '../shared/tabletSystemStatus';
import { enterOffice, openTradingTablet } from './helpers';

const endpoint = '/api/tablet/system-status';
const marker = 'prepared-synthetic-observations';
test.use({ timezoneId: 'Europe/Berlin' });

test.beforeEach(() => {
  test.skip(process.env.SYSTEM_STATUS_OFFLINE_DEMO !== '1', 'Requires the isolated fixture launcher.');
  test.setTimeout(360_000);
});

async function openStatus(page: Page) {
  const leaks: string[] = [];
  let frames = 0;
  await page.route((url) => url.origin !== 'http://127.0.0.1:6331', (route) => route.abort());
  page.on('websocket', (socket) => socket.on('framereceived', ({ payload }) => {
    frames++;
    if (payload.toString().includes(marker)) leaks.push('WebSocket');
  }));
  await page.goto('/?pocket=0');
  await enterOffice(page, { loaded: true });
  await openTradingTablet(page);
  await page.getByRole('tab', { name: 'Systemstatus', exact: true }).click();
  const panel = page.locator('.status-shell');
  await expect(panel.getByRole('heading', { name: 'Systemstatus', exact: true })).toBeVisible();
  await expect(panel.getByText('Testdaten erfolgreich validiert', { exact: true })).toBeVisible();
  const nav = panel.getByRole('navigation', { name: /Systemstatus|System Status/ });
  return { panel, nav, leaks, frames: () => frames };
}

async function save(page: Page, name: string) {
  if (process.env.SYSTEM_STATUS_SCREENSHOTS) await page.locator('.phone-screen').screenshot({ path: `${process.env.SYSTEM_STATUS_SCREENSHOTS}/${name}.png` });
}

test('native System Status views, popovers, filters, histories and local isolation', async ({ page }) => {
  const { panel, nav, leaks, frames } = await openStatus(page);
  const shown = () => panel.locator('.status-view:not([hidden])');
  await expect(nav.getByRole('button', { name: 'Übersicht' })).toHaveAttribute('aria-current', 'page');
  await expect(shown().locator('.status-card')).toHaveCount(4);
  const transport = panel.locator('.overview-transport');
  await expect(transport.locator('details')).toHaveJSProperty('open', false);
  await expect(transport.locator('summary')).toContainText('Alter des Datenstands bei Validierung');
  await expect(transport.locator('summary')).toContainText('Teilweise veraltete Beobachtungen');
  await transport.getByRole('button', { name: 'Information: API-Verbindung' }).click();
  await expect(panel.locator(':popover-open')).toBeVisible();
  await expect(transport.locator('details')).toHaveJSProperty('open', false);
  await page.keyboard.press('Escape');
  await transport.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(transport.getByText('Letzter Abrufversuch')).toBeVisible();
  await expect(transport.getByText('Zeitpunkt des Datenstands', { exact: true })).toBeVisible();
  await transport.locator('summary').click();
  await expect(transport.locator('details')).toHaveJSProperty('open', false);
  await expect(shown().locator('.overview-safety > section')).toHaveCount(3);
  for (const name of ['Trader-Heartbeat', 'Freigabe für Positionseröffnungen', 'Gespeicherter Zustand', 'Erfasste Auffälligkeiten', 'Komponentenbeobachtungen']) {
    await shown().getByRole('button', { name: `Information: ${name}`, exact: true }).click();
    await expect(panel.locator(':popover-open')).toBeVisible();
    await page.keyboard.press('Escape');
  }
  const search = shown().getByRole('searchbox', { name: 'Komponente suchen' });
  const table = shown().getByRole('table');
  const observations = await table.getByRole('row').count();
  await shown().getByRole('combobox', { name: 'Kategorie' }).selectOption('Broker');
  await shown().getByRole('combobox', { name: 'Zustand' }).selectOption('failed');
  await search.fill('broker');
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(shown().getByText(`1 von ${observations - 1} erfassten Beobachtungen`)).toBeVisible();
  await expect(shown().getByText(/^Anzahl 1$/)).toHaveCount(0);
  await search.fill('kein Treffer');
  await expect(shown().getByText('Keine passenden Datensätze')).toBeVisible();
  await shown().getByRole('button', { name: 'Zurücksetzen' }).click();
  await expect(table.getByRole('row')).toHaveCount(observations);
  await table.getByRole('button', { name: 'Alter zum Datenstand' }).click();
  await expect(table.getByRole('columnheader', { name: 'Alter zum Datenstand' })).toHaveAttribute('aria-sort', 'ascending');
  const issues = shown().locator('.overview-issues');
  await expect(issues.getByRole('button', { name: 'Broker-Abgleich fehlgeschlagen', exact: true })).toBeVisible();
  await expect(issues.getByRole('button', { name: 'Systemprüfung des Broker-Abgleichs fehlgeschlagen', exact: true })).toBeVisible();
  const abnormalityCount = await issues.locator('li').count();
  await expect(shown().getByText(`${abnormalityCount} erfasste Auffälligkeiten · Teilweise Datenabdeckung`)).toBeVisible();
  await issues.getByRole('button', { name: 'Systemprüfung des Broker-Abgleichs fehlgeschlagen', exact: true }).click();
  await expect(shown().locator('#status-checks .status-detail')).toBeVisible();
  await nav.getByRole('button', { name: 'Übersicht' }).click();
  await save(page, '11-component-observations');
  const eventTimes = await shown().locator('.overview-timeline time').evaluateAll((nodes) => nodes.map((node) => (node as HTMLTimeElement).dateTime));
  expect(eventTimes).toHaveLength(5);
  expect(eventTimes).toEqual([...eventTimes].sort().reverse());
  await shown().locator('.overview-timeline').scrollIntoViewIfNeeded();
  await save(page, '12-recent-events');
  await shown().locator('.overview-timeline button').first().click();
  await expect(shown().locator('#status-events .status-detail')).toBeVisible();
  await nav.getByRole('button', { name: 'Übersicht' }).click();
  await panel.locator('.status-scroll').evaluate((node) => { node.scrollTop = 0; });
  const kpiFont = await shown().locator('.overview-card-value').first().evaluate((node) => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    return {
      actual: parseFloat(getComputedStyle(node).fontSize),
      expected: Math.min(1.51 * rem, Math.max(1.31 * rem, innerWidth * .025)),
    };
  });
  expect(kpiFont.actual).toBeCloseTo(kpiFont.expected);
  expect(await shown().locator('.overview-card-value[data-long="true"]').first().evaluate((node) => node.getBoundingClientRect().height)).toBeLessThan(30);
  await save(page, '01-overview-de');
  for (const [index, icon] of (await shown().locator('.status-card .strategy-info').all()).entries()) {
    await icon.scrollIntoViewIfNeeded();
    await icon.focus();
    const position = await icon.boundingBox();
    await page.keyboard.press('Enter');
    const popup = panel.locator(':popover-open');
    await expect(popup).toBeVisible();
    const [bounds, tablet] = await Promise.all([popup.boundingBox(), page.locator('.phone-screen').boundingBox()]);
    expect(bounds && tablet && bounds.x >= tablet.x && bounds.y >= tablet.y &&
      bounds.x + bounds.width <= tablet.x + tablet.width && bounds.y + bounds.height <= tablet.y + tablet.height).toBe(true);
    expect((await icon.boundingBox())?.y).toBeCloseTo(position!.y);
    if (index === 0) await save(page, '02-overview-popover');
    await page.keyboard.press('Escape');
    await expect(popup).toHaveCount(0);
    await expect(icon).toBeFocused();
    await expect(nav.getByRole('button', { name: 'Übersicht' })).toHaveAttribute('aria-current', 'page');
  }
  await shown().locator('.status-card').filter({ hasText: 'Broker-Abgleich' }).getByRole('button', { name: /Fehlgeschlagen/ }).click();
  await expect(nav.getByRole('button', { name: 'Handel & Sicherheit' })).toHaveAttribute('aria-current', 'page');
  await expect(shown().getByText('Letzter erfolgreicher Vergleich', { exact: true })).toBeVisible();
  const broker = shown().locator('#status-broker');
  await expect(broker.locator('.ts-broker-result')).toContainText('Fehlgeschlagen');
  await expect(broker.locator('.ts-broker-result')).toContainText('Abdeckung der bereitgestellten Abgleichdaten: Teilweise');
  await expect(broker.getByText('3 erfasste Abgleichvorgänge', { exact: true })).toBeVisible();
  await expect(broker.getByText('Teilweise', { exact: false })).toHaveCount(1);
  await expect(broker.getByText('Unbekannt', { exact: true })).toHaveCount(3);
  await expect(broker.getByRole('row').nth(1)).toContainText('R-01');
  await save(page, '17-broker');
  const safety = shown().locator('#status-safety');
  await expect(shown().locator('.ts-operation .ts-group')).toHaveCount(4);
  const operation = shown().locator('#status-trading-state');
  await expect(operation.getByText('Konfigurierter Handelsmodus', { exact: true })).toBeVisible();
  await expect(operation.getByText('Beobachteter Handelsmodus', { exact: true })).toBeVisible();
  await expect(operation.getByText('Kein separater Beobachtungszeitpunkt', { exact: true })).toBeVisible();
  await operation.getByRole('button', { name: 'Information: Handelsfreigabe', exact: true }).click();
  await expect(panel.locator(':popover-open')).toContainText('keinen Beobachtungszeitpunkt');
  await page.keyboard.press('Escape');
  await expect(shown().locator('.ts-kpis .status-card')).toHaveCount(4);
  await expect(shown().locator('.ts-kpis')).toContainText('Signalbasiert');
  await expect(shown().locator('.ts-kpis')).toContainText('Lebenszeichen aktuell');
  await shown().locator('.ts-kpis').scrollIntoViewIfNeeded();
  await save(page, '18-trading-operation');
  const tradingTip = shown().locator('.ts-kpis').getByRole('button', { name: /Information.*Trader-Heartbeat/ });
  await tradingTip.scrollIntoViewIfNeeded();
  await tradingTip.focus();
  await page.keyboard.press('Enter');
  await expect(panel.locator(':popover-open')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tradingTip).toBeFocused();
  await expect(safety.locator('.ts-kill')).toContainText('Gespeicherter Zustand');
  await expect(safety.locator('.ts-kill')).toContainText('Aktiv');
  await expect(safety.getByRole('table').getByRole('row')).toHaveCount(4);
  await safety.getByRole('button', { name: 'Kill Switch', exact: true }).click();
  await expect(safety.locator('.status-detail').getByRole('heading', { name: 'Kill Switch', exact: true })).toBeVisible();
  await expect(safety.locator('.status-detail').getByText('Aktiv', { exact: true })).toHaveCount(2);
  await save(page, '03-safety');
  const rules = shown().locator('#status-rules');
  await expect(rules.getByRole('combobox')).toHaveCount(0);
  const applicable = rules.getByRole('button', { name: 'Anwendbar 3', exact: true });
  await applicable.focus();
  await page.keyboard.press('Enter');
  await expect(applicable).toHaveAttribute('aria-pressed', 'true');
  await expect(rules.getByRole('table').getByRole('row')).toHaveCount(4);
  await rules.getByRole('searchbox', { name: 'Risikoregel suchen' }).fill('signal-validity');
  await expect(rules.getByRole('row')).toHaveCount(2);
  await rules.getByRole('button', { name: 'Zurücksetzen' }).click();
  await expect(rules.getByRole('row')).toHaveCount(10);
  await rules.getByRole('button', { name: 'Nicht angewendet 5', exact: true }).click();
  await expect(rules.getByRole('row')).toHaveCount(6);
  await rules.getByRole('button', { name: 'Tagesverlust', exact: true }).click();
  await expect(rules.locator('.status-detail').getByText('PAPER_LAB', { exact: false }).first()).toBeVisible();
  await expect(rules.locator('.status-detail').getByText('Konfigurierter Grenzwert', { exact: true })).toBeVisible();
  await save(page, '13-risk-rules');
  const orders = shown().locator('#status-orders');
  await expect(orders.locator('.ts-age-bar')).toHaveCount(3);
  await expect(orders.locator('.ts-age-legend')).toContainText('Innerhalb der Altersgrenze');
  await expect(orders.locator('.ts-age-legend')).toContainText('Altersgrenze überschritten');
  await expect(orders.locator('.ts-age-legend')).toContainText('Altersgrenze: 30 Min.');
  await expect(orders.locator('.ts-order-summary .ts-result').last()).toHaveClass(/status-tone-warn/);
  await expect(orders.locator('.ts-order-age[data-exceeded="true"]')).toHaveCount(1);
  await expect(orders.locator('.ts-order-age[data-exceeded="true"]')).toContainText('36 Min.');
  await orders.getByRole('columnheader', { name: 'Alter zum Datenstand' }).getByRole('button').click();
  await expect(orders.getByRole('row').nth(1)).toContainText('O-03');
  await orders.getByRole('heading', { name: /Ausstehende lokale Orders/ }).first().scrollIntoViewIfNeeded();
  await save(page, '14-local-orders');
  await broker.getByRole('button', { name: /eToro/ }).click();
  await expect(shown().locator('#status-sources .status-detail')).toContainText('eToro');
  await nav.getByRole('button', { name: 'Agenten & Aufgaben' }).click();
  const tasks = shown().locator('#status-tasks');
  await expect(tasks.locator('tbody tr')).toHaveCount(10);
  const completed = shown().locator('.status-card').filter({ hasText: 'Abgeschlossen · 24 h' });
  await completed.getByRole('button', { name: /Aufgaben anzeigen/ }).click();
  await expect(tasks.locator('tbody tr')).toHaveCount(2);
  await expect(tasks.getByText(/Endzeitpunkt · 24 h/)).toBeVisible();
  await tasks.getByRole('button', { name: 'Aufgabenfilter zurücksetzen' }).click();
  const failed = tasks.getByRole('button', { name: 'Fehlgeschlagen 2', exact: true });
  await failed.focus();
  await page.keyboard.press('Enter');
  await expect(failed).toHaveAttribute('aria-pressed', 'true');
  await tasks.getByLabel('Typ', { exact: true }).selectOption('review');
  await tasks.getByLabel('Backend').selectOption('claude');
  await tasks.getByRole('button', { name: 'T-05', exact: true }).click();
  await expect(tasks.getByRole('heading', { name: 'Aufgabendetails' })).toBeVisible();
  await tasks.locator('.status-detail').getByRole('button', { name: /T-04/ }).click();
  await expect(tasks.locator('.status-detail').getByText('T-04', { exact: true })).toBeVisible();
  await tasks.getByRole('button', { name: /Zur vorherigen Aufgabe/ }).click();
  await expect(tasks.locator('.status-detail').getByText('T-05', { exact: true })).toBeVisible();
  await save(page, 'agents-task-detail');
  await tasks.getByRole('searchbox').fill('does-not-exist');
  await expect(tasks.getByText('Keine passenden Datensätze')).toBeVisible();
  await tasks.getByRole('searchbox').clear();
  const taskChart = shown().locator('section').filter({ has: page.getByRole('heading', { name: 'Aufgabenergebnisse' }) });
  await taskChart.getByRole('button', { name: '30 T.', exact: true }).click();
  await expect(taskChart.locator('.status-bars-missing').first()).toBeVisible();
  const missing = taskChart.locator('.status-bars-missing').first();
  const observed = taskChart.locator('.agents-bars:not(.status-bars-missing)').last();
  await missing.focus();
  await expect(missing).toBeFocused();
  await observed.hover();
  await expect(missing).toHaveAttribute('aria-pressed', 'true');
  await expect(taskChart.getByRole('status')).toContainText('Unbeobachtetes Zeitintervall');
  await observed.click();
  await expect(observed).toHaveAttribute('aria-pressed', 'true');
  await missing.focus();
  await expect(taskChart.getByRole('status')).toContainText('Unbeobachtetes Zeitintervall');
  await expect(completed.locator('.agents-value')).toHaveText('2');
  await expect(tasks.getByRole('combobox', { name: 'Typ' })).toHaveValue('review');
  await save(page, '04-task-history');
  await nav.getByRole('button', { name: 'Daten & KI-Modelle' }).click();
  await shown().getByRole('button', { name: 'Alpaca Aktien', exact: true }).click();
  await expect(shown().locator('.status-detail').getByText('Erwartete Inaktivität', { exact: true })).toBeVisible();
  const invocation = shown().locator('section').filter({ has: page.getByRole('heading', { name: 'Historie der Backend-Aufrufe' }) });
  await invocation.getByRole('button', { name: '7 T.', exact: true }).click();
  await invocation.getByRole('button', { name: 'Codex CLI', exact: true }).click();
  await expect(invocation.locator('.status-bars')).toHaveCount(7);
  await expect(shown().getByText('Verbleibendes externes Kontingent', { exact: true })).toBeVisible();
  await save(page, '05-models');
  await nav.getByRole('button', { name: 'Diagnose & Historie' }).click();
  const events = shown().locator('#status-events');
  await events.getByRole('combobox', { name: 'Komponente', exact: true }).selectOption('coordinator');
  await events.getByLabel('Ereignistyp', { exact: true }).selectOption('task-failed');
  await events.getByRole('button', { name: /^Fehler \d+$/ }).click();
  await events.getByRole('combobox', { name: 'Tabellenzeitraum', exact: true }).selectOption('7d');
  await events.getByRole('button', { name: /^Ereigniszeit/ }).click();
  await expect(events.getByRole('columnheader', { name: /Ereigniszeit/ })).toHaveAttribute('aria-sort', 'ascending');
  await events.getByRole('button', { name: 'Analyseaufgabe fehlgeschlagen', exact: true }).first().click();
  await expect(events.getByRole('heading', { name: 'Analyseaufgabe fehlgeschlagen', exact: true })).toBeVisible();
  await save(page, '06-diagnostics');
  await events.locator('.status-detail').getByRole('button', { name: /T-09/ }).click();
  await expect(shown().locator('.status-detail').getByText('T-09', { exact: true })).toBeVisible();
  const endpointReply = await page.request.get(endpoint);
  expect(endpointReply.status()).toBe(200);
  expect(endpointReply.headers()['cache-control']).toBe('no-store');
  expect((await page.request.post(endpoint)).status()).toBe(405);
  expect((await page.request.get(`${endpoint}?path=/healthz`)).status()).toBe(400);
  expect(await (await page.request.get('/api/state')).text()).not.toContain(marker);
  const storage = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
  expect(storage).not.toContain(marker);
  expect(frames()).toBeGreaterThan(0);
  expect(leaks).toEqual([]);
});

test('fixture scenarios, transport failures, English and reduced tablet', async ({ page }) => {
  const { panel, nav } = await openStatus(page);
  const visible = () => panel.locator('.status-view:not([hidden])');
  const scenario = panel.getByLabel('Demo-Szenario');
  async function choose(value: string) {
    const response = page.waitForResponse((response) => response.url().endsWith(`${endpoint}?scenario=${value}`));
    await scenario.selectOption(value);
    expect((await response).status()).toBe(200);
    await expect(visible()).toBeVisible();
  }
  async function inspectTrading(check: () => Promise<void>) {
    await nav.getByRole('button', { name: 'Handel & Sicherheit' }).click();
    await check();
    await nav.getByRole('button', { name: 'Übersicht' }).click();
  }
  await choose('ready');
  await expect(visible().locator('.status-card').first()).toContainText('Bereit gemeldet');
  await inspectTrading(async () => {
    await expect(visible().locator('.ts-kpis')).toContainText('Freigegeben');
    await expect(visible().locator('.ts-kill')).toContainText('Inaktiv');
    await expect(visible().locator('.ts-order-summary .ts-result').last()).not.toHaveClass(/status-tone-warn/);
  });
  await choose('blocked');
  await expect(visible().locator('.status-card').first()).toContainText('Gesperrt');
  await inspectTrading(async () => {
    await expect(visible().locator('.ts-kpis')).toContainText('Lebenszeichen aktuell');
    await expect(visible().locator('.ts-kpis')).toContainText('Gesperrt');
  });
  await choose('uncertain');
  await expect(visible().locator('.overview-safety').getByText('Gespeicherte und beobachtete Zustände weichen voneinander ab')).toBeVisible();
  await nav.getByRole('button', { name: 'Handel & Sicherheit' }).click();
  await visible().locator('#status-safety').getByRole('button', { name: 'Kill Switch', exact: true }).click();
  await expect(visible().locator('#status-safety .status-detail').getByText('Gespeicherte und beobachtete Zustände weichen voneinander ab')).toBeVisible();
  await expect(visible().locator('.ts-kill')).toContainText('Veraltet');
  await nav.getByRole('button', { name: 'Übersicht' }).click();
  await choose('stale');
  await expect(panel.locator('.overview-transport summary')).toContainText('Teilweise veraltete Beobachtungen');
  await expect(visible().locator('.status-card').first()).toContainText('Veraltet');
  await save(page, '07-stale');
  await inspectTrading(async () => {
    await expect(visible().locator('.ts-kpis')).toContainText('Veraltet');
    await expect(visible().locator('#status-broker .ts-broker-result')).toContainText('Veraltet');
  });
  await choose('empty');
  await expect(visible().locator('.status-card').filter({ hasText: 'Wartende Aufgaben' }).locator('.status-value')).toHaveText('0');
  await inspectTrading(async () => {
    await expect(visible().locator('#status-orders .ts-result').first()).toHaveText('0');
    await expect(visible().locator('#status-orders .ts-age-bar')).toHaveCount(0);
    await expect(visible().locator('.ts-age-legend')).toHaveCount(0);
  });
  await choose('unavailable');
  await expect(visible().getByText('Monitoring-Daten nicht verfügbar', { exact: true })).toBeVisible();
  await expect(visible().locator('.status-card').filter({ hasText: 'Wartende Aufgaben' }).locator('.status-value')).toContainText('Nicht verfügbar');
  await save(page, '08-unavailable');
  await inspectTrading(async () => {
    await expect(visible().locator('.ts-kill')).toContainText('Unbekannt');
    await expect(visible().locator('#status-orders .ts-result').first()).toHaveText('Nicht verfügbar');
    await expect(visible().locator('#status-orders .ts-age-bar')).toHaveCount(0);
    await expect(visible().locator('.ts-age-legend')).toHaveCount(0);
    await expect(visible().locator('#status-broker .ts-broker-result')).toContainText('Abdeckung der bereitgestellten Abgleichdaten: Nicht verfügbar');
  });
  await expect(visible().locator('.overview-timeline')).toHaveCount(0);
  await choose('reconciliation');
  await expect(visible().locator('.overview-card').filter({ hasText: 'Broker-Abgleich' }).locator('.status-value')).toHaveText('Fehlgeschlagen');
  await inspectTrading(async () => {
    await expect(visible().locator('.ts-broker-result')).toContainText('Fehlgeschlagen');
    await expect(visible().locator('#status-broker').getByText('Unbekannt', { exact: true })).toHaveCount(3);
  });
  await choose('idle');
  await choose('limited');
  await expect(visible().locator('.overview-card').filter({ hasText: 'Wartende Aufgaben' })).toContainText('Teilweise');
  await inspectTrading(async () => {
    await expect(visible().locator('#status-broker')).toContainText('Teilweise');
  });
  await choose('mixed');
  for (const [body, text] of [
    [{ error: 'version', upstreamResponse: true }, 'Nicht unterstützte API-Version'],
    [{ error: 'scope', upstreamResponse: true }, 'Datenbereich abgelehnt'],
    [{ error: 'invalid', upstreamResponse: true }, 'Ungültige Antwort des Datenanbieters'],
    [{ error: 'transport', upstreamResponse: false }, 'Datenanbieter nicht erreichbar'],
  ] as const) {
    await page.route(`**${endpoint}?scenario=mixed`, (route) => route.fulfill({ status: 503, json: body }), { times: 1 });
    await panel.getByRole('button', { name: 'Aktualisieren', exact: true }).click();
    await expect(panel.getByRole('alert')).toContainText(text);
    await expect(panel.getByRole('alert')).toContainText('historischer Stand');
  }
  await panel.getByRole('button', { name: 'Aktualisieren', exact: true }).click();
  await expect(panel.getByRole('alert')).toHaveCount(0);
  await page.locator('.tablet-language').selectOption('en');
  await expect(nav.getByRole('button', { name: 'Overview' })).toBeVisible();
  for (const [width, height] of [[1100, 760], [820, 560], [620, 550], [1360, 880]]) {
    await page.setViewportSize({ width, height });
    await expect(visible().getByRole('searchbox', { name: 'Search components' })).toBeVisible();
    expect(await panel.locator('.status-scroll').evaluate((element) => element.scrollWidth <= element.clientWidth + 2)).toBe(true);
    await save(page, `overview-${width}`);
  }
  await page.setViewportSize({ width: 820, height: 560 });
  await nav.getByRole('button', { name: 'Trading & Safety' }).click();
  await expect(visible().getByRole('heading', { name: 'Trading operation' })).toBeVisible();
  await expect(visible().locator('.ts-operation').getByText('Configured trading mode', { exact: true })).toBeVisible();
  await expect(visible().locator('.ts-operation').getByText('No separate observation timestamp', { exact: true })).toBeVisible();
  await expect(visible().locator('.ts-age-legend')).toContainText('Within the age threshold');
  await expect(visible().locator('.ts-kill')).toContainText('Recorded enforcement');
  await save(page, '15-trading-safety-en');
  for (const [width, height] of [[620, 550], [1360, 880]]) {
    await page.setViewportSize({ width, height });
    expect(await panel.locator('.status-scroll').evaluate((element) => element.scrollWidth <= element.clientWidth + 2)).toBe(true);
    await save(page, `16-trading-safety-${width}`);
  }
  await page.setViewportSize({ width: 820, height: 560 });
  await nav.getByRole('button', { name: 'Data & AI Models' }).click();
  await visible().getByRole('button', { name: 'Alpaca crypto', exact: true }).click();
  await expect(visible().locator('.status-detail').getByText('Stale', { exact: true })).toBeVisible();
  const sourcePanel = visible().locator('#status-sources');
  await sourcePanel.locator('.status-panel-head .strategy-info').click();
  await expect(panel.locator(':popover-open')).toContainText('A period without news publications', { ignoreCase: true });
  await page.keyboard.press('Escape');
  await save(page, '09-english-reduced');
  for (const width of [620, 1360]) {
    await page.setViewportSize({ width, height: width === 620 ? 550 : 880 });
    expect(await panel.locator('.status-scroll').evaluate((element) => element.scrollWidth <= element.clientWidth + 2)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('Trading & Safety preserves zero risk limits and unknown applicability', async ({ page }) => {
  const { panel, nav } = await openStatus(page);
  const response = await page.request.get(`${endpoint}?scenario=mixed`);
  expect(response.status()).toBe(200);
  const fixture = await response.json();
  const positionSize = fixture.trading.rules.find((rule: { id: string }) => rule.id === 'position-size');
  Object.assign(positionSize, { applicability: 'unknown', configured: 0, effective: 0, unit: 'percent' });
  await page.route(`**${endpoint}?scenario=mixed`, (route) => route.fulfill({ json: fixture }), { times: 1 });
  await panel.getByRole('button', { name: 'Aktualisieren', exact: true }).click();
  await nav.getByRole('button', { name: 'Handel & Sicherheit' }).click();
  const rules = panel.locator('#status-rules');
  const unknown = rules.getByRole('button', { name: 'Anwendbarkeit unbekannt 1', exact: true });
  await unknown.click();
  await expect(unknown).toHaveAttribute('aria-pressed', 'true');
  await expect(rules.getByRole('row')).toHaveCount(2);
  await rules.getByRole('button', { name: 'Positionsgröße', exact: true }).click();
  await expect(rules.locator('.status-detail').getByText('0 Prozent', { exact: true })).toHaveCount(2);
  await rules.getByRole('button', { name: 'Zurücksetzen' }).click();
  const ruleHeader = rules.getByRole('columnheader', { name: 'Risikoregel' });
  await ruleHeader.getByRole('button').click();
  await expect(ruleHeader).toHaveAttribute('aria-sort', 'ascending');
  await ruleHeader.getByRole('button').click();
  await expect(ruleHeader).toHaveAttribute('aria-sort', 'descending');
});


test('Agents & Tasks drill-down, snapshot evidence, coverage and layout', async ({ page }) => {
  const { panel, nav } = await openStatus(page);
  await nav.getByRole('button', { name: 'Agenten & Aufgaben' }).click();
  const view = panel.locator('.agents-status:visible');
  const tasks = view.locator('#status-tasks');
  const chart = view.locator('.agents-chart');
  const choose = (scenario: string) => panel.getByLabel('Demo-Szenario').selectOption(scenario);
  await expect(view.locator('.agents-kpis .agents-value')).toHaveText(['1', '1', '1', '2']);
  const hint = view.getByRole('button', { name: /Information.*Übernommene Aufgaben/ });
  await hint.focus();
  await page.keyboard.press('Enter');
  await expect(panel.locator(':popover-open')).toContainText('Live-Aktivität eines Agenten oder Modells');
  await page.keyboard.press('Escape');
  await expect(panel.locator(':popover-open')).toHaveCount(0);
  await expect(tasks.getByRole('button', { name: 'Alle 10' })).toHaveAttribute('aria-pressed', 'true');
  await view.getByRole('button', { name: /Aufgaben anzeigen.*Wartende Aufgaben/ }).click();
  await expect(tasks.locator('tbody tr')).toHaveCount(1);
  await expect(tasks.locator('tbody tr')).toContainText('T-01');
  await tasks.getByRole('button', { name: 'Aufgabenfilter zurücksetzen' }).click();
  await view.getByRole('button', { name: /Aufgaben dieser Rolle anzeigen.*Collector/ }).click();
  await expect(tasks.getByRole('combobox', { name: 'Typ' })).toHaveValue('collect');
  await expect(tasks.locator('tbody tr')).toHaveCount(4);
  await tasks.getByRole('button', { name: 'Aufgabenfilter zurücksetzen' }).click();

  const roles = view.locator('.agents-roles');
  await expect(roles.locator('svg[aria-hidden="true"]')).toHaveCount(3);
  const roleValues = roles.locator('dd');
  const roleColors = await roleValues.evaluateAll((elements) => elements.map((element) => ({
    value: element.textContent, color: getComputedStyle(element).color,
  })));
  expect(roleColors.filter(({ value }) => value === '0').map(({ color }) => color)).toEqual(Array(9).fill('rgb(182, 195, 210)'));
  expect(new Set(roleColors.filter(({ value }) => value === '1').map(({ color }) => color)).size).toBe(5);
  await page.setViewportSize({ width: 1360, height: 880 });
  await roles.evaluate((node) => node.scrollIntoView({ block: 'center' }));
  await save(page, 'polish-roles');

  await expect(chart.locator('.agents-outcome-summary dd')).toHaveText(['4', '2', '1', '1']);
  await expect(chart.locator('.agents-ticks span')).toHaveText(['2', '1', '0']);
  await expect(chart.locator('.agents-x-label')).toHaveText('Intervallbeginn · Ortszeit');
  await expect(chart.locator('.agents-bars').last()).toHaveAttribute('aria-pressed', 'true');
  await expect(chart.getByRole('status')).toContainText('Abgeschlossen: 2');
  await chart.evaluate((node) => node.scrollIntoView({ block: 'center' }));
  await save(page, 'polish-outcomes-24h');
  const zero = chart.locator('.status-bar[data-zero="true"]').first();
  expect(await zero.evaluate((bar) => bar.getBoundingClientRect().height)).toBe(0);
  await chart.locator('.agents-bars').last().click();
  await expect(chart.getByRole('status')).toContainText('Abgeschlossen: 2');
  await view.getByRole('button', { name: '7 T.', exact: true }).click();
  await expect(chart.locator('.status-bars-missing')).toHaveCount(2);
  await expect(chart.locator('.agents-x-label')).toHaveText('Intervallbeginn · lokales Datum');
  await chart.evaluate((node) => node.scrollIntoView({ block: 'center' }));
  await save(page, 'polish-outcomes-7d');
  await view.getByRole('button', { name: '30 T.', exact: true }).click();
  await chart.locator('.status-bars-missing').first().focus();
  await expect(chart.getByRole('status')).toContainText('Unbeobachtetes Zeitintervall');
  await chart.evaluate((node) => node.scrollIntoView({ block: 'center' }));
  await save(page, 'polish-outcomes-30d');
  await view.getByRole('button', { name: '24 h', exact: true }).click();
  const firstInterval = chart.locator('.agents-bars').first();
  await firstInterval.focus();
  await expect(chart.getByRole('status')).toContainText('Abgeschlossen: 0');

  const reply = await page.request.get(endpoint + '?scenario=mixed');
  expect(reply.ok()).toBe(true);
  const extended = await reply.json();
  extended.tasks.records.push({ ...extended.tasks.records.at(-1), id: 'task:T-11' });
  await page.route('**' + endpoint + '?scenario=mixed', (route) => route.fulfill({ json: extended }), { times: 1 });
  await panel.getByRole('button', { name: 'Aktualisieren', exact: true }).click();
  await tasks.getByRole('button', { name: 'Nächste Seite' }).click();
  await expect(firstInterval).toHaveAttribute('aria-pressed', 'true');
  await expect(tasks.locator('tbody tr')).toHaveCount(1);
  await expect(tasks.getByRole('button', { name: 'Vorherige Seite' })).toBeEnabled();
  await tasks.getByRole('button', { name: 'Vorherige Seite' }).click();
  await tasks.getByRole('columnheader', { name: /Versuche/ }).getByRole('button').click();
  await expect(tasks.locator('tbody tr').first().getByRole('cell').nth(5)).toHaveText('0');
  await expect(tasks.getByRole('columnheader', { name: /Versuche/ })).toHaveAttribute('aria-sort', 'ascending');
  const timestampHeader = tasks.getByRole('columnheader', { name: /Erfasster Aufgabenzeitpunkt/ });
  await timestampHeader.getByRole('button').click();
  await expect(tasks.locator('tbody tr').first()).toContainText('T-10');
  await timestampHeader.getByRole('button').click();
  await expect(tasks.locator('tbody tr').first()).toContainText('T-01');
  const row = (id: string) => tasks.getByRole('row').filter({ has: page.getByRole('button', { name: id, exact: true }) });
  await expect(row('T-01').locator('.agents-timestamp-kind')).toHaveText('· Erstellt');
  await expect(row('T-02').locator('.agents-timestamp-kind')).toHaveText('· Start');
  await expect(row('T-05').locator('.agents-timestamp-kind')).toHaveText('· Ende');
  const created = row('T-01').locator('details');
  await created.locator('summary').click();
  await expect(created.locator('time')).toBeVisible();
  await expect(created.locator('time')).toContainText(/\d{2}:\d{2}:\d{2}/);
  await tasks.locator('.status-table').evaluate((node) => node.scrollIntoView({ block: 'start' }));
  await save(page, 'polish-task-timestamps');
  await view.getByRole('button', { name: '7 T.', exact: true }).click();
  await expect(chart.getByText(/mehr aufbewahrte Aufgabenergebnisse vor als in der Historie gezählt/)).toBeVisible();

  for (const [scenario, evidence] of [['workload', 'Zur Bearbeitung übernommen'], ['stale', 'Veraltet'],
    ['ai', 'CubeFarm'], ['empty', 'Lebenszeichen aktuell'], ['limited', 'Lebenszeichen aktuell']] as const) {
    await choose(scenario);
    await expect(view).toContainText(evidence);
    if (scenario === 'empty') {
      await expect(view.locator('.agents-kpis .agents-value')).toHaveText(['0', '0', '0', '2']);
      await expect(tasks.locator('tbody tr')).toHaveCount(7);
    }
    if (scenario === 'stale') await expect(view.locator('#status-coordinator').getByText('Veraltet', { exact: true })).toHaveCount(2);
    if (scenario === 'limited') {
      await view.getByRole('button', { name: '30 T.', exact: true }).click();
      await expect(chart.getByText('Abdeckung des gewählten Zeitraums: Teilweise', { exact: false })).toBeVisible();
    }
  }
  await choose('unavailable');
  await expect(view.locator('.agents-kpis .agents-value')).toHaveText(Array(4).fill('Nicht verfügbar'));
  await expect(tasks.getByText('Sammlung nicht verfügbar', { exact: true })).toBeVisible();
  await expect(chart.locator('.status-bar')).toHaveCount(0);
  await expect(chart.getByRole('status')).toHaveText('Aufgabenergebnisse nicht verfügbar');

  await choose('mixed');
  await expect(view.locator('.agents-kpis .agents-value').first()).toHaveText('1');
  for (const [width, height] of [[1100, 760], [820, 560], [620, 550], [1360, 880]]) {
    await page.setViewportSize({ width, height });
    const checkWidth = () => panel.locator('.status-scroll').evaluate((node) => node.scrollWidth <= node.clientWidth + 2);
    await expect.poll(checkWidth).toBe(true);
    await view.locator('.agents-kpis').evaluate((node) => node.scrollIntoView({ block: 'start' }));
    await save(page, 'agents-' + width);
    await chart.evaluate((node) => node.scrollIntoView({ block: 'start' }));
    await chart.locator('.agents-bars').last().focus();
    await expect(chart.getByRole('status')).toContainText('Abgeschlossen:');
    await save(page, 'agents-chart-' + width);
  }
  await page.locator('.tablet-language').selectOption('en');
  await expect(view.getByRole('heading', { name: 'Analytical workflow' })).toBeVisible();
  await expect(tasks.getByRole('searchbox', { name: 'Search tasks' })).toBeVisible();
  await expect(view.getByRole('button', { name: '30 d', exact: true })).toBeVisible();
  await expect(chart.locator('.agents-x-label')).toHaveText('Interval start · local time');
  await expect(row('T-01').locator('.agents-timestamp-kind')).toHaveText('· Created');
  await expect(row('T-05').locator('.agents-timestamp-kind')).toHaveText('· End');
  await view.locator('#status-coordinator').getByRole('button', { name: /Information.*Latest task scan/ }).click();
  await expect(panel.locator(':popover-open')).toContainText('Queue backpressure');
  await page.keyboard.press('Escape');
  await save(page, 'agents-coordinator-en');
  await view.getByRole('button', { name: /View AI backends and model assignments/ }).click();
  await expect(panel.locator('#status-backends')).toBeVisible();
});


test('Data & AI Models preserves channel, invocation and local admission evidence', async ({ page }) => {
  test.setTimeout(420_000);
  const { panel, nav } = await openStatus(page);
  await nav.getByRole('button', { name: 'Daten & KI-Modelle' }).click();
  const view = panel.locator('.data-ai-status:visible');
  const channels = view.locator('#status-sources');
  const supply = view.locator('.da-channel-kpis');
  const kpis = view.locator('.da-invocation-kpis .status-value');
  const backends = view.locator('#status-backends');
  const invocations = view.locator('#status-invocations');
  const budget = view.locator('#status-budget');
  const choose = (scenario: string) => panel.getByLabel('Demo-Szenario').selectOption(scenario);
  const capture = async (target: ReturnType<Page['locator']>, name: string) => {
    const output = process.env.SYSTEM_STATUS_V141_SCREENSHOTS || process.env.SYSTEM_STATUS_SCREENSHOTS;
    if (!output) return;
    await page.mouse.move(2, 2);
    await target.evaluate(async (node) => {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      node.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
    await page.locator('.phone-screen').screenshot({ path: output + '/v141-' + name + '.png' });
  };
  await expect(supply.locator('.status-value')).toHaveText([/^7/, /^1/, /^1/, /^2/]);
  await page.setViewportSize({ width: 1360, height: 880 });
  await capture(supply, 'channel-overview');
  const unknownCard = supply.locator('article').filter({ hasText: 'Kanäle mit unbekanntem Status' });
  await unknownCard.getByRole('button', { name: /Information/ }).press('Enter');
  await expect(panel.locator(':popover-open')).toContainText('ausdrücklich unbekannten Status');
  await expect(channels.getByRole('button', { name: 'Alle 7', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await unknownCard.locator('.status-value button').click();
  await expect(channels.getByRole('button', { name: 'Unbekannt 2', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(channels.locator('tbody tr')).toHaveCount(2);
  await channels.getByRole('button', { name: 'Filter zurücksetzen' }).click();
  const staleCard = supply.locator('article').filter({ hasText: 'Veraltete Datenkanäle' });
  await staleCard.getByRole('button', { name: /Information/ }).focus();
  await page.keyboard.press('Enter');
  await expect(panel.locator(':popover-open')).toContainText('bereitgestellter Status veraltet');
  await expect(channels.getByRole('button', { name: 'Alle 7', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await staleCard.locator('.status-value button').click();
  await expect(channels.getByRole('button', { name: 'Veraltet 1', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await channels.getByRole('combobox', { name: 'Kanaltyp' }).selectOption('market-stream');
  await channels.getByRole('searchbox').fill('Krypto');
  await expect(channels.locator('tbody tr')).toHaveCount(1);
  await expect(channels.getByText('Passende Kanäle: 1 / 7', { exact: true })).toBeVisible();
  await capture(channels, 'channel-filters');
  await channels.getByRole('searchbox').fill('RSS');
  await expect(channels.getByText('Keine passenden Datenkanäle')).toBeVisible();
  await expect(channels.getByRole('button', { name: 'Veraltet 1', exact: true })).toBeVisible();
  await channels.getByRole('button', { name: 'Filter zurücksetzen' }).click();
  const ageCell = (name: string) => channels.locator('tbody tr')
    .filter({ has: page.getByRole('button', { name, exact: true }) }).locator('td').nth(3);
  await expect(ageCell('Alpaca Krypto').locator('.status-tone-warn')).toHaveText('26 Min. 37 Sek.');
  await expect(ageCell('Alpaca Aktien')).toHaveText('18 Std.');
  await expect(ageCell('Alpaca Nachrichten')).toHaveText('4 Std. 15 Min.');
  await expect(ageCell('eToro')).toHaveText('Nicht verfügbar');
  await expect(channels.locator('tbody td:nth-child(4) .status-tone-warn')).toHaveCount(1);
  const ageSort = channels.getByRole('columnheader', { name: /Empfangsalter/ });
  await ageSort.getByRole('button').click();
  await expect(channels.locator('tbody tr').first()).toContainText('Alpaca Krypto');
  await ageSort.getByRole('button').click();
  await expect(channels.locator('tbody tr').first()).toContainText('Alpaca Aktien');
  const retrievalSort = channels.getByRole('columnheader', { name: /Letzter erfolgreicher Abruf/ });
  await retrievalSort.getByRole('button').click();
  await expect(channels.locator('tbody tr').first()).toContainText('RSS');

  for (const [channel, state, shot] of [
    ['Alpaca Krypto', 'Veraltet', 'stale-detail'], ['Alpaca Aktien', 'Erwartete Inaktivität', 'inactive-detail'],
    ['Alpaca Nachrichten', 'Keine neue Veröffentlichung', ''], ['RSS', 'Abruf fehlgeschlagen', ''],
    ['Unternehmensmeldungen', 'Keine neue Veröffentlichung', ''], ['eToro', 'Reine Beobachtungsquelle', 'observer-detail'],
  ] as const) {
    await channels.getByRole('button', { name: channel, exact: true }).click();
    const detail = channels.locator('.status-detail');
    await expect(detail.locator('.da-group')).toHaveCount(4);
    await expect(detail.getByText(state, { exact: true })).toBeVisible();
    if (channel === 'Alpaca Krypto') {
      await expect(detail).toContainText('26 Min. 37 Sek.');
      const time = (title: string) => detail.locator('dl > div').filter({ has: page.getByText(title, { exact: true }) }).locator('dd').textContent();
      expect(await time('Ereigniszeit')).not.toBe(await time('Empfangszeit'));
      expect(await time('Empfangszeit')).toMatch(/\d{2}:\d{2}:\d{2}/);
    }
    if (shot) await capture(detail, shot);
    await detail.getByRole('button', { name: 'Details schließen' }).click();
  }

  await expect(kpis).toHaveText(['8', '4', '2', '2']);
  await expect(view.getByRole('heading', { name: 'KI-Aufrufe · 24 Stunden' })).toBeVisible();
  await expect(view.locator('.da-invocation-kpis .status-meta')).toHaveCount(0);
  await expect(view.locator('.da-ai-head > p')).toContainText('Abdeckung des festen Zeitraums');
  await expect(backends.locator('.da-backend')).toHaveCount(3);
  await expect(backends.locator('.da-backend-name svg[aria-hidden="true"]')).toHaveCount(3);
  await expect(backends.locator('.da-backend code')).toHaveText(['gpt-5.4', 'claude-sonnet-4-6']);
  await capture(backends, 'backend-overview');
  const backendInfo = backends.locator('.status-panel-head .strategy-info');
  await backendInfo.press('Enter');
  await expect(panel.locator(':popover-open')).toContainText('wann die erfassten Aufrufe gestartet wurden');
  await expect(panel.locator(':popover-open')).toContainText('Abschlusszeitpunkte');
  if (process.env.SYSTEM_STATUS_V141_SCREENSHOTS) await page.locator('.phone-screen').screenshot({
    path: process.env.SYSTEM_STATUS_V141_SCREENSHOTS + '/v141-backend-timestamp-explanation.png',
  });
  await page.keyboard.press('Escape');
  const codex = backends.locator('.da-backend').filter({ has: page.getByRole('button', { name: 'Codex CLI', exact: true }) });
  await codex.getByRole('button', { name: 'Codex CLI', exact: true }).click();
  const backendDetail = backends.locator('.status-detail');
  await expect(backendDetail.getByText('gpt-5.4', { exact: true })).toHaveCount(2);
  await capture(backendDetail, 'backend-detail');
  const plot = invocations.locator('.da-history');
  await expect(plot.locator('.da-bars').last()).toHaveAttribute('aria-pressed', 'true');
  await expect(plot.locator('.da-outcome-summary dd')).toHaveText(['8', '4', '2', '2']);
  await expect(plot.locator('.da-ticks span').last()).toHaveText('0');
  await expect(plot.locator('.da-x-label')).toHaveText('Intervallbeginn · Ortszeit');
  await capture(plot, 'history-24h');
  const seed = await page.request.get(endpoint + '?scenario=mixed');
  expect(seed.ok()).toBe(true);
  const snapshot = await seed.json() as StatusSnapshot;
  await page.mouse.move(2, 2);
  for (const [window, period] of [['24h', '24 h'], ['7d', '7 T.'], ['30d', '30 T.']] as const) {
    await invocations.getByRole('button', { name: period, exact: true }).press('Enter');
    for (const [id, name] of [[null, 'Alle Backends'], ['cubefarm', 'CubeFarm delegation'],
      ['codex', 'Codex CLI'], ['claude', 'Claude CLI']] as const) {
      await invocations.getByRole('button', { name, exact: true }).press('Enter');
      const series = snapshot.histories.find((entry) => entry.domain === 'invocations' && entry.window === window && entry.backend === id)!;
      const index = series.buckets.findLastIndex((bucket) => bucket.counts?.some((value) => value > 0));
      expect(index).toBeGreaterThanOrEqual(0);
      await expect(plot.locator('.da-bars').nth(index)).toHaveAttribute('aria-pressed', 'true');
    }
  }
  await invocations.getByRole('button', { name: '24 h', exact: true }).press('Enter');
  await invocations.getByRole('button', { name: 'Alle Backends', exact: true }).press('Enter');
  const early = plot.locator('.da-bars').first();
  await early.hover();
  await expect(early).toHaveAttribute('aria-pressed', 'true');
  await expect(plot.getByRole('status')).toContainText('Erfolgreich: 0');
  await early.click();
  await expect(early).toHaveAttribute('aria-pressed', 'true');
  const scopeButtons = invocations.getByRole('group', { name: 'Historische Bereiche' }).getByRole('button');
  const scopeOrder = await scopeButtons.allTextContents();
  await backendDetail.getByRole('button', { name: /Aufrufhistorie ansehen/ }).click();
  await expect(invocations.getByRole('button', { name: 'Codex CLI', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(scopeButtons).toHaveText(scopeOrder);
  await expect(plot.locator('.da-outcome-summary dd')).toHaveText(['2', '2', '0', '0']);
  await invocations.getByRole('button', { name: '7 T.', exact: true }).click();
  await expect(plot.locator('.status-bars-missing')).toHaveCount(2);
  await capture(plot, 'history-7d-codex');
  await invocations.getByRole('button', { name: 'Claude CLI', exact: true }).click();
  await expect(plot.locator('figcaption')).toContainText('Claude CLI');
  await invocations.getByRole('button', { name: /CubeFarm delegation/ }).click();
  await expect(plot.locator('figcaption')).toContainText('CubeFarm delegation');
  await invocations.getByRole('button', { name: '30 T.', exact: true }).click();
  await plot.locator('.status-bars-missing').first().focus();
  await expect(plot.getByRole('status')).toContainText('Unbeobachtetes Zeitintervall');
  await capture(plot, 'history-30d');
  await expect(kpis).toHaveText(['8', '4', '2', '2']);
  const refresh = panel.getByRole('button', { name: 'Aktualisieren', exact: true });
  await refresh.click();
  await expect(refresh).toBeEnabled();
  await expect(plot.locator('.status-bars-missing').first()).toHaveAttribute('aria-pressed', 'true');

  await expect(budget.locator('.da-budget-main')).toHaveText(/3 \/ 12.*25/);
  await expect(budget.locator('meter')).toHaveJSProperty('value', .25);
  await expect(budget.locator('meter')).toHaveCSS('height', '16px');
  await expect(budget.locator('meter')).toHaveCSS('background-size', '25% 100%');
  await expect(budget.getByText('Lokale Aufrufzulassung', { exact: true })).toBeVisible();
  await expect(budget.locator('meter')).toHaveAttribute('data-tone', 'blue');
  await capture(budget, 'local-budget');
  await expect(view.locator('.da-external strong')).toHaveText(['Nicht verfügbar', 'Unbekannt', 'Nicht verfügbar']);
  await capture(view.locator('.da-external'), 'external-usage');

  const response = await page.request.get(endpoint + '?scenario=mixed');
  expect(response.ok()).toBe(true);
  const edge = await response.json();
  Object.assign(edge.ai.budget, { used: 15, remaining: 0, utilization: 1 });
  const zero = edge.histories.find((series: { domain: string; backend: string; window: string }) =>
    series.domain === 'invocations' && series.backend === 'codex' && series.window === '24h');
  Object.assign(zero, { recordCount: 0, totals: [0, 0, 0] });
  zero.buckets.forEach((bucket: { counts: number[] }) => { bucket.counts = [0, 0, 0]; });
  await page.route('**' + endpoint + '?scenario=mixed', (route) => route.fulfill({ json: edge }), { times: 1 });
  await refresh.click();
  await expect(budget.locator('.da-budget-main')).toHaveText(/15 \/ 12.*125/);
  await expect(budget.locator('meter')).toHaveJSProperty('value', 1);
  await expect(budget.locator('meter')).toHaveAttribute('data-tone', 'bad');
  await expect(budget.locator('meter')).toHaveCSS('background-size', '100% 100%');
  await expect(budget.getByText('Aufrufe über dem wirksamen Limit: 3')).toBeVisible();
  await invocations.getByRole('button', { name: '24 h', exact: true }).click();
  await invocations.getByRole('button', { name: 'Codex CLI', exact: true }).click();
  await expect(plot.locator('.da-outcome-summary dd')).toHaveText(['0', '0', '0', '0']);
  await expect(plot.locator('.da-bars').last()).toHaveAttribute('aria-pressed', 'true');
  expect(await plot.locator('.status-bar').first().evaluate((bar) => bar.getBoundingClientRect().height)).toBe(0);

  Object.assign(edge.ai.budget, { used: 0, remaining: 12, utilization: 0 });
  await page.route('**' + endpoint + '?scenario=mixed', (route) => route.fulfill({ json: edge }), { times: 1 });
  await refresh.click();
  await expect(budget.locator('.da-budget-main')).toHaveText(/0 \/ 12.*0/);
  await expect(budget.locator('meter')).toHaveJSProperty('value', 0);
  await expect(budget.locator('meter')).toHaveCSS('background-size', '0% 100%');

  await choose('ai');
  await expect(budget).toContainText('Gedrosselt');
  await expect(budget.locator('meter')).toHaveJSProperty('value', 1);
  await expect(budget.locator('meter')).toHaveAttribute('data-tone', 'warn');
  await capture(budget, 'budget-throttled');
  await choose('stale');
  await expect(budget.getByText('Budgetauslastung nicht verfügbar')).toBeVisible();
  await expect(budget.locator('meter')).toHaveCount(0);
  await choose('unavailable');
  await expect(kpis).toHaveText(Array(4).fill('Nicht verfügbar'));
  await expect(supply.locator('.status-value').nth(1)).toHaveText('Nicht verfügbar');
  await expect(supply.locator('.status-value').nth(3)).toHaveText('Nicht verfügbar');
  await expect(channels.getByRole('button', { name: 'Nicht verfügbar 7', exact: true })).toBeVisible();
  await expect(plot.locator('.status-bar')).toHaveCount(0);
  await expect(plot.getByRole('status')).toHaveText('Die gewählte Aufrufhistorie ist nicht verfügbar');

  await choose('mixed');
  await expect(kpis).toHaveText(['8', '4', '2', '2']);
  for (const [width, height] of [[1100, 760], [820, 560], [620, 550], [1360, 880]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => panel.locator('.status-scroll').evaluate((node) => node.scrollWidth <= node.clientWidth + 2)).toBe(true);
    if (width === 620) await capture(supply, 'narrow');
  }
  await page.locator('.tablet-language').selectOption('en');
  await expect(channels.getByRole('searchbox', { name: 'Search channels' })).toBeVisible();
  await expect(supply.getByText('Channels with unknown status', { exact: true })).toBeVisible();
  await expect(view.getByRole('heading', { name: 'AI invocations · 24 hours' })).toBeVisible();
  await expect(ageCell('Alpaca equities')).toHaveText('18 h');
  await expect(budget.getByText('Local invocation admission', { exact: true })).toBeVisible();
  await expect(plot.locator('.da-x-label')).toHaveText('Interval start · local time');
  await expect(view.locator('.da-external strong')).toHaveText(['Unavailable', 'Unknown', 'Unavailable']);
  await capture(budget, 'english');
});


test('Diagnostics & History separates checklist, chart, and retained event evidence', async ({ page }) => {
  const { panel, nav } = await openStatus(page);
  await nav.getByRole('button', { name: 'Diagnose & Historie' }).click();
  const view = panel.locator('.diagnostics-history:visible');
  const checks = view.locator('#status-checks');
  const events = view.locator('#status-events');
  const chart = view.locator('#status-diagnostic-history');
  const values = view.locator('.dh-kpi-value');
  const choose = (scenario: string) => panel.getByLabel('Demo-Szenario').selectOption(scenario);
  const capture = async (target: ReturnType<Page['locator']>, name: string) => {
    const output = process.env.SYSTEM_STATUS_V151_SCREENSHOTS || process.env.SYSTEM_STATUS_SCREENSHOTS;
    if (!output) return;
    await page.mouse.move(2, 2);
    await target.evaluate(async (node) => {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      node.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
    await page.locator('.phone-screen').screenshot({ path: output + '/v151-' + name + '.png' });
  };
  const automated = (name: string) => view.getByRole('button', { name: new RegExp('^Passende Datensätze öffnen · ' + name + ': \\d+$') });
  const result = (name: string) => checks.getByRole('button', { name, exact: true });
  const eventCategory = (name: string | RegExp) => events.getByRole('group', { name: 'Ereigniskategorie' }).getByRole('button', { name });
  await expect(values).toHaveText(['1', '3', '1', '10']);
  await expect(view.locator('.dh-kpi-scope')).toHaveText('Regelmäßige Betriebsprüfliste');
  await page.setViewportSize({ width: 1360, height: 880 });
  await capture(view.locator('.dh-kpis'), 'diagnostics-overview');
  await view.getByRole('button', { name: /Information.*Aktive Prüfwarnungen/ }).press('Enter');
  await expect(panel.locator(':popover-open')).toContainText('Warnung oder fehlgeschlagenem Ergebnis');
  await expect(panel.locator(':popover-open')).toContainText('Ausgeschlossene Prüfungen und Prüfungen aus anderen Quellen');
  await expect(result('Alle 10')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(checks.getByText('10 von 10 erfassten Systemprüfungen', { exact: true })).toBeVisible();
  await checks.getByRole('button', { name: /Information.*Systemprüfungen/ }).press('Enter');
  await expect(panel.locator(':popover-open')).toContainText('vom erfassten Prüfergebnis bis zum Datenstand');
  await expect(panel.locator(':popover-open')).toContainText('veraltete oder nicht verfügbare Prüfdaten');
  const screenshotDirectory = process.env.SYSTEM_STATUS_V151_SCREENSHOTS;
  if (screenshotDirectory) await page.locator('.phone-screen').screenshot({ path: screenshotDirectory + '/v151-check-information.png' });
  await page.keyboard.press('Escape');
  await expect(checks.locator('tbody tr').first()).toContainText('Übereinstimmung beim Broker-Abgleich');
  await automated('Aktive Prüfwarnungen').click();
  await expect(checks.getByRole('combobox', { name: 'Prüfquelle' })).toHaveValue('periodic-operations');
  await expect(checks.locator('tbody tr')).toHaveCount(1);
  await expect(checks.getByText('1 von 10 erfassten Systemprüfungen', { exact: true })).toBeVisible();
  await expect(checks.locator('tbody')).toContainText('Altersprüfung lokaler Orders');
  await capture(checks, 'check-filters');
  await checks.getByRole('button', { name: 'Filter zurücksetzen' }).click();
  await result('Warnung 2').click();
  await checks.getByRole('combobox', { name: 'Prüfquelle' }).selectOption('health-audit');
  await expect(checks.locator('tbody tr')).toHaveCount(1);
  await checks.getByRole('searchbox').fill('broker-match');
  await expect(checks.getByText('Keine passenden bereitgestellten Datensätze')).toBeVisible();
  await expect(checks.getByText('0 von 10 erfassten Systemprüfungen', { exact: true })).toBeVisible();
  await expect(result('Warnung 2')).toHaveAttribute('aria-pressed', 'true');
  await checks.getByRole('button', { name: 'Filter zurücksetzen' }).click();
  const ageSort = checks.getByRole('columnheader', { name: /Beobachtungsalter/ });
  await ageSort.getByRole('button').click();
  await expect(ageSort).toHaveAttribute('aria-sort', 'ascending');

  for (const [name, evidence, screenshot] of [
    ['Übereinstimmung beim Broker-Abgleich', 'als übereinstimmend gekennzeichnet', 'check-detail'],
    ['Alter des letzten Broker-Abgleichs', 'gültigen Zeitstempel', ''],
    ['Heartbeat-Prüfung der Bereitstellung', '20 Sek.', 'check-unavailable'],
  ] as const) {
    await result(name).click();
    const detail = checks.locator('.status-detail');
    await expect(detail.locator('.dh-group')).toHaveCount(4);
    await expect(detail).toContainText(evidence);
    if (screenshot) await capture(detail, screenshot);
    if (name === 'Übereinstimmung beim Broker-Abgleich') {
      await expect(detail.locator('.dh-detail-state strong')).toHaveText('Fehlgeschlagen');
      await detail.getByRole('button', { name: /Broker-Abgleich ansehen/ }).click();
      await expect(panel.locator('.status-view:not([hidden]) #status-broker')).toBeVisible();
      await nav.getByRole('button', { name: 'Diagnose & Historie' }).click();
      await result(name).click();
    }
    await detail.getByRole('button', { name: 'Details schließen' }).click();
  }

  await page.mouse.move(2, 2);
  const bars = chart.locator('.dh-bars');
  await expect(bars.last()).toHaveAttribute('aria-pressed', 'true');
  await expect(chart.locator('.dh-outcome-summary dd')).toHaveText(['10', '3', '3', '1']);
  await expect(chart.getByText(/Informationsereignisse außerhalb der dargestellten Kategorien/)).toBeVisible();
  await expect(chart.locator('.dh-ticks span')).toHaveText(['3', '2', '1', '0']);
  await expect(chart.locator('.dh-x-label')).toHaveText('Intervallbeginn · Ortszeit');
  expect(await chart.locator('.status-bar[data-zero="true"]').first().evaluate((bar) => bar.getBoundingClientRect().height)).toBe(0);
  await capture(chart, 'history-24h');
  await chart.getByRole('button', { name: '7 T.', exact: true }).press('Enter');
  await expect(bars.last()).toHaveAttribute('aria-pressed', 'true');
  await expect(chart.locator('.status-bars-missing')).toHaveCount(2);
  await capture(chart, 'history-7d');
  await chart.getByRole('button', { name: '30 T.', exact: true }).press('Enter');
  await expect(bars.last()).toHaveAttribute('aria-pressed', 'true');
  await chart.locator('.status-bars-missing').first().focus();
  await expect(chart.getByRole('status')).toContainText('keine nutzbare Beobachtung');
  await expect(chart.getByRole('button', { name: /Ereignisse dieses Intervalls anzeigen/ })).toHaveCount(0);
  await capture(chart, 'history-30d-partial');
  const refresh = panel.getByRole('button', { name: 'Aktualisieren', exact: true });
  await refresh.click();
  await expect(refresh).toBeEnabled();
  await expect(bars.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(events.getByRole('combobox', { name: 'Tabellenzeitraum' })).toHaveValue('24h');
  await expect(values).toHaveText(['1', '3', '1', '10']);

  await chart.getByRole('button', { name: '24 h', exact: true }).press('Enter');
  await bars.first().click();
  await chart.getByRole('button', { name: /Ereignisse dieses Intervalls anzeigen/ }).click();
  await expect(events.getByText(/Aus dem Diagramm gewähltes Intervall/)).toBeVisible();
  await expect(events.getByText('Keine aufbewahrten Ereignisse in diesem Zeitraum')).toBeVisible();
  await events.getByRole('button', { name: 'Intervallfilter entfernen' }).click();
  await expect(events.locator('tbody tr')).toHaveCount(10);

  await automated('Erfasste Fehler · 24 h').click();
  await expect(eventCategory(/^Fehler 3$/)).toHaveAttribute('aria-pressed', 'true');
  await expect(events.locator('tbody tr')).toHaveCount(3);
  await automated('Warnungsaufhebungen · 24 h').click();
  await expect(events.locator('tbody tr')).toHaveCount(1);
  await expect(events.locator('tbody tr')).toContainText('Information');
  await expect(events.getByText('1 von 10 erfassten Ereignissen', { exact: true })).toBeVisible();
  await expect(eventCategory(/^Warnungsaufhebungen 1$/)).toHaveAttribute('aria-pressed', 'true');
  await expect(events.locator('.dh-clearance-shortcut')).toContainText('Warnungsaufhebungen 1');
  await expect(eventCategory(/^Information 4$/)).toBeVisible();
  await expect(events.getByRole('searchbox', { name: 'Ereignis suchen' })).toHaveAttribute('placeholder', 'Ereignis suchen');
  await capture(events, 'event-filters');
  await events.getByRole('button', { name: 'Warnung aufgehoben', exact: true }).click();
  const clearance = events.locator('.status-detail');
  await expect(clearance.locator('.dh-detail-state strong')).toContainText('Information');
  await expect(clearance).toContainText('Für die Behebung eines Vorfalls sind weitere Nachweise nötig');
  await capture(clearance, 'event-detail');
  await clearance.getByRole('button', { name: /Verknüpften Datensatz öffnen/ }).click();
  await expect(checks.locator('.status-detail').getByRole('heading', { name: 'Prüfung des Aufgabenscans' })).toBeVisible();
  await capture(checks.locator('.status-detail'), 'related-record-navigation');
  await checks.getByRole('button', { name: /Zum verknüpften Datensatz zurück/ }).click();
  await expect(clearance.getByRole('heading', { name: 'Warnung aufgehoben' })).toBeVisible();
  await clearance.getByRole('button', { name: /Analysten-Koordinator ansehen/ }).click();
  await expect(panel.locator('.status-view:not([hidden]) #status-coordinator')).toBeVisible();
  await nav.getByRole('button', { name: 'Diagnose & Historie' }).click();

  await automated('Erfasste Ereignisse · 24 h').click();
  await expect(events.locator('tbody tr')).toHaveCount(10);
  await expect(events.getByText('10 von 10 erfassten Ereignissen', { exact: true })).toBeVisible();
  await expect(eventCategory(/^Alle 10$/)).toHaveAttribute('aria-pressed', 'true');
  const firstTimes = await events.locator('tbody time').evaluateAll((times) =>
    times.slice(0, 2).map((time) => (time as HTMLTimeElement).dateTime));
  expect(firstTimes[0]).toBe(firstTimes[1]);
  await expect(events.locator('tbody tr').first()).toContainText('Änderung des Handelszustands');
  await events.getByRole('combobox', { name: 'Tabellenzeitraum' }).selectOption('30d');
  await events.getByRole('button', { name: 'Nächste Seite' }).click();
  await expect(events.locator('tbody tr')).toHaveCount(2);
  await expect(events.getByRole('button', { name: 'Vorherige Seite' })).toBeEnabled();
  await expect(events).toContainText('Seite 2 / 2');
  await expect(events.getByText(/12 von 12 erfassten Ereignissen.*11–12 \/ 12/)).toBeVisible();
  await events.getByRole('searchbox').fill('E-02');
  await expect(events.locator('tbody tr')).toHaveCount(1);
  await expect(events.getByRole('button', { name: 'Nächste Seite' })).toHaveCount(0);
  await events.getByRole('button', { name: 'Filter zurücksetzen' }).click();
  await capture(events, 'event-table');
  await expect(events).toContainText('Aufbewahrungsgrenze für Prüfwarnungsübergänge: Bis zu 100 Einträge');

  const response = await page.request.get(endpoint + '?scenario=mixed');
  expect(response.ok()).toBe(true);
  const mock = await response.json() as StatusSnapshot;
  const clearanceRecord = mock.events.find((event) => event.kind === 'cleared')!;
  clearanceRecord.severity = 'error';
  await page.route('**' + endpoint + '?scenario=mixed', (route) => route.fulfill({ json: mock }), { times: 1 });
  await refresh.click();
  await expect(refresh).toBeEnabled();
  await automated('Erfasste Fehler · 24 h').click();
  await expect(eventCategory(/^Fehler 4$/)).toHaveAttribute('aria-pressed', 'true');
  await expect(events.locator('tbody tr')).toHaveCount(3);
  await automated('Warnungsaufhebungen · 24 h').click();
  await expect(events.locator('tbody tr')).toHaveCount(1);
  await expect(events.locator('tbody tr')).toContainText('Fehler');
  mock.events = [];
  for (const series of mock.histories.filter((entry) => entry.domain === 'diagnostics')) {
    series.recordCount = 0;
    if (series.totals) series.totals = [0, 0, 0];
    for (const bucket of series.buckets) if (bucket.counts) bucket.counts = [0, 0, 0];
  }
  await page.route('**' + endpoint + '?scenario=mixed', (route) => route.fulfill({ json: mock }), { times: 1 });
  await refresh.click();
  await expect(values).toHaveText(['1', '0', '0', '0']);
  await page.mouse.move(2, 2);
  await chart.getByRole('button', { name: '7 T.', exact: true }).press('Enter');
  await chart.getByRole('button', { name: '24 h', exact: true }).press('Enter');
  await expect(bars.last()).toHaveAttribute('aria-pressed', 'true');
  await expect(chart.locator('.dh-ticks span')).toHaveText(['1', '0']);

  await choose('ready');
  await expect(values.first()).toHaveText('0');
  await choose('stale');
  await expect(checks.locator('tbody td:nth-child(4) .status-tone-warn')).toHaveCount(10);
  await choose('limited');
  await expect(chart).toContainText('Abdeckung des gewählten Zeitraums: Teilweise');
  await expect(chart.locator('.status-bars-missing')).not.toHaveCount(0);
  await choose('unavailable');
  await expect(values).toHaveText(Array(4).fill('Nicht verfügbar'));
  await expect(chart.getByRole('status')).toHaveText('Diagnosehistorie nicht verfügbar');
  await expect(events.getByText('Keine Diagnosenachweise bereitgestellt', { exact: true })).toBeVisible();
  await capture(chart, 'unavailable-observations');

  await choose('mixed');
  await expect(values).toHaveText(['1', '3', '1', '10']);
  for (const [width, height] of [[1100, 760], [820, 560], [620, 550], [1360, 880]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => panel.locator('.status-scroll').evaluate((node) => node.scrollWidth <= node.clientWidth + 2)).toBe(true);
    const shortcuts = events.locator('.dh-event-shortcuts');
    await expect.poll(() => shortcuts.evaluate((node) => node.scrollWidth <= node.clientWidth + 2)).toBe(true);
    if (width === 620) await capture(shortcuts, 'narrow');
  }
  await page.locator('.tablet-language').selectOption('en');
  await expect(checks.getByRole('heading', { name: 'System checks' })).toBeVisible();
  await expect(chart.locator('.dh-x-label')).toHaveText('Interval start · local time');
  await expect(checks.getByText('10 of 10 recorded system checks', { exact: true })).toBeVisible();
  await expect(view.locator('.dh-kpi-scope')).toHaveText('Regular operational checklist');
  await expect(events.getByRole('searchbox', { name: 'Search events' })).toHaveAttribute('placeholder', 'Search events');
  await capture(chart, 'english');
});

test('V1.6 qualifies entry evidence and scopes monitoring investigations', async ({ page }) => {
  const { panel, nav } = await openStatus(page);
  const view = panel.locator('.status-view:not([hidden])');
  const refresh = panel.getByRole('button', { name: 'Aktualisieren', exact: true });
  const scenario = panel.getByLabel('Demo-Szenario');
  const choose = async (id: string) => {
    const response = page.waitForResponse((response) => response.url().endsWith(endpoint + '?scenario=' + id));
    await scenario.selectOption(id);
    expect((await response).ok()).toBe(true);
    await expect(view).toBeVisible();
  };
  const capture = async (target: ReturnType<Page['locator']>, name: string) => {
    const output = process.env.SYSTEM_STATUS_V16_SCREENSHOTS;
    if (!output) return;
    await target.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const clip = await page.locator('.phone-screen').boundingBox();
    if (!clip) throw new Error('The tablet is unavailable for evidence capture');
    await page.screenshot({ path: output + '/v16-' + name + '.png', clip });
  };
  const data = await page.request.get(endpoint + '?scenario=mixed');
  const mixed = statusSnapshot.parse(await data.json());
  const serve = async (snapshot: StatusSnapshot, valid = true) => {
    expect(statusSnapshot.safeParse(snapshot).success).toBe(valid);
    await page.route('**' + endpoint + '?scenario=mixed', (route) => route.fulfill({ json: snapshot }), { times: 1 });
    await refresh.click();
    await expect(refresh).toBeEnabled();
  };
  await expect(view.getByRole('button', { name: 'Prüfwarnungen: 1', exact: true })).toBeVisible();
  await expect(view.getByRole('button', { name: 'Wartende Aufgaben: 1', exact: true })).toBeVisible();
  const hint = view.getByRole('button', { name: 'Information: Prüfwarnungen', exact: true });
  await hint.press('Enter');
  await expect(panel.locator(':popover-open')).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Übersicht' })).toHaveAttribute('aria-current', 'page');
  await page.keyboard.press('Escape');
  await expect(hint).toBeFocused();
  await capture(view.locator('.overview-kpis'), 'blocked');

  await choose('ready');
  await expect(view.locator('.overview-kpis')).toContainText('Freigegeben');
  await capture(view.locator('.overview-kpis'), 'ready');
  await view.getByRole('button', { name: 'Prüfwarnungen: 0', exact: true }).press('Enter');
  const checks = view.locator('#status-checks');
  await expect(checks.getByRole('combobox', { name: 'Prüfquelle' })).toHaveValue('periodic-operations');
  await expect(checks.locator('tbody tr')).toHaveCount(0);
  await choose('mixed');
  await checks.getByRole('combobox', { name: 'Prüfquelle' }).selectOption('health-audit');
  await checks.getByRole('searchbox').fill('broker-match');
  await nav.getByRole('button', { name: 'Übersicht' }).click();
  await view.getByRole('button', { name: 'Prüfwarnungen: 1', exact: true }).click();
  await expect(checks.getByRole('searchbox')).toHaveValue('');
  await expect(checks.getByRole('combobox', { name: 'Prüfquelle' })).toHaveValue('periodic-operations');
  await expect(checks.locator('tbody tr')).toHaveCount(1);
  await capture(checks, 'checklist');
  await checks.getByRole('button', { name: 'Altersprüfung lokaler Orders', exact: true }).click();
  await checks.getByRole('button', { name: /Ausstehende lokale Orders ansehen/ }).click();
  const orders = view.locator('#status-orders');
  await expect(orders.getByRole('heading', { name: 'Ausstehende lokale Orders', exact: true }).first()).toBeInViewport();
  await capture(orders, 'pending-orders');

  await nav.getByRole('button', { name: 'Übersicht' }).click();
  const conflict = structuredClone(mixed);
  conflict.trading.entry = 'allowed';
  const periodic = conflict.checks.filter((check) => check.scope === 'periodic-operations');
  periodic.find((check) => check.result === 'passed')!.result = 'failed';
  conflict.checklist.warnings = 2;
  for (const observation of [conflict.tasks.heartbeat, conflict.tasks.scan]) observation.at = conflict.asOf;
  const crypto = conflict.data.find((channel) => channel.id === 'alpaca-crypto')!;
  crypto.eventAt = crypto.receiptAt = new Date(Date.parse(conflict.asOf) - 7200000).toISOString().replace('.000Z', 'Z');
  await serve(conflict);
  await expect(view.locator('.overview-kpis .overview-card-value').first()).toHaveText('Widersprüchlich');
  await expect(view.locator('.overview-kpis')).toContainText('Gemeldete Freigabe: Freigegeben');
  await capture(view.locator('.overview-kpis'), 'conflict-overview');
  const components = view.locator('.status-panel').filter({ has: page.getByRole('heading', { name: 'Komponentenbeobachtungen' }) });
  const gateway = components.getByRole('row').filter({ hasText: 'OrderGateway' });
  await expect(gateway).toContainText('Widersprüchlich');
  await expect(gateway.getByRole('cell').last()).toHaveText('Nicht verfügbar');
  await expect(gateway.locator('time')).toHaveCount(0);
  const age = components.getByRole('columnheader', { name: 'Alter zum Datenstand' });
  const ages = () => components.locator('tbody tr').evaluateAll((rows, asOf) => rows.map((row) => {
    const time = row.querySelector('time');
    return time ? (Date.parse(asOf) - Date.parse(time.dateTime)) / 1000 : null;
  }), mixed.asOf);
  for (const direction of ['ascending', 'descending'] as const) {
    await age.getByRole('button').click();
    await expect(age).toHaveAttribute('aria-sort', direction);
    const values = await ages();
    const numbers = values.filter((value) => value !== null);
    expect(numbers.filter((value) => value === 0)).toHaveLength(2);
    expect(values).toEqual([...numbers.toSorted((a, b) => direction === 'ascending' ? a - b : b - a),
      ...values.filter((value) => value === null)]);
    await capture(components, 'ages-' + direction);
  }
  await components.getByRole('combobox', { name: 'Kategorie' }).selectOption('Broker');
  await expect(components.locator('tbody tr')).toHaveCount(1);
  await expect(age).toHaveAttribute('aria-sort', 'descending');

  await view.getByRole('button', { name: 'Prüfwarnungen: 2', exact: true }).click();
  await expect(checks.locator('tbody tr')).toHaveCount(2);
  await expect(checks.locator('tbody')).toContainText('Fehlgeschlagen');
  await expect(checks.locator('tbody')).toContainText('Warnung');
  await nav.getByRole('button', { name: 'Handel & Sicherheit' }).click();
  await expect(view.locator('.ts-kpis')).toContainText('Widersprüchlich');
  await expect(view.locator('.ts-kpis')).toContainText('Gemeldete Freigabe: Freigegeben');
  await expect(view.locator('.ts-kill')).toContainText('Aktiv');
  const scroller = panel.locator('.status-scroll');
  const compact = view.locator('.ts-kpis');
  await expect.poll(() => scroller.evaluate((node) =>
    node.scrollHeight > node.clientHeight && node.scrollWidth <= node.clientWidth + 2)).toBe(true);
  for (const card of await compact.locator('.status-card').all()) {
    const value = card.locator('.status-value');
    await value.scrollIntoViewIfNeeded();
    await expect(value).toBeInViewport({ ratio: 1 });
  }
  const kill = view.locator('.ts-kill').getByText('Aktiv', { exact: true }).first();
  await kill.scrollIntoViewIfNeeded();
  await expect(kill).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 1100, height: 760 });
  await expect.poll(async () => {
    await panel.locator('.status-scroll').evaluate((node) => { node.scrollTop = 0; });
    return view.locator('.ts-kpis').evaluate((grid) => {
      const scroller = grid.closest('.status-scroll')!.getBoundingClientRect();
      const bounds = grid.getBoundingClientRect();
      return bounds.top >= scroller.top && bounds.bottom <= scroller.bottom;
    });
  }).toBe(true);
  await capture(view.locator('.ts-kpis'), 'conflict-trading');
  await page.setViewportSize({ width: 620, height: 550 });
  await expect.poll(() => panel.locator('.status-scroll').evaluate((node) => node.scrollWidth <= node.clientWidth + 2)).toBe(true);
  await capture(view.locator('.ts-kpis .status-card').nth(2), 'conflict-narrow');
  await page.setViewportSize({ width: 1100, height: 760 });

  const invalid = structuredClone(conflict);
  invalid.histories.find((series) => series.domain === 'diagnostics' && series.window === '24h')!.recordCount = 0;
  await serve(invalid, false);
  await expect(panel.getByRole('alert')).toContainText('Ungültige Antwort des Datenanbieters');
  await expect(view.locator('.ts-kpis')).toContainText('Widersprüchlich');
  await capture(panel.getByRole('alert'), 'invalid-history');

  await page.clock.setFixedTime(new Date(Date.parse(mixed.asOf) - 1000));
  await serve(mixed);
  await nav.getByRole('button', { name: 'Übersicht' }).click();
  await expect(panel.locator('.overview-transport summary')).toContainText('Die Browserzeit bei der Validierung liegt vor dem Datenstand');
  await expect(panel.locator('.overview-transport summary')).toContainText('Testdaten erfolgreich validiert');
  await page.locator('.tablet-language').selectOption('en');
  await expect(view.getByRole('button', { name: 'Check warnings: 1', exact: true })).toBeVisible();
  await view.getByRole('button', { name: 'Check warnings: 1', exact: true }).press('Enter');
  await expect(view.locator('#status-checks').getByRole('combobox', { name: 'Check source' })).toHaveValue('periodic-operations');
  await expect(view.locator('#status-events').getByText('10 of 10 recorded events', { exact: true })).toBeVisible();
  await capture(view.locator('#status-events'), 'english-events');
  const officeUrl = page.url();
  const modelsTab = nav.getByRole('button', { name: 'Data & AI Models' });
  // This button changes the tablet view in place. Wait for the selected view and its controls.
  await modelsTab.click({ noWaitAfter: true });
  await expect(modelsTab).toHaveAttribute('aria-current', 'page');
  await expect(page).toHaveURL(officeUrl);
  await expect(view.getByRole('button', { name: 'Stale data channels: 1', exact: true })).toBeVisible();
  await expect(view.getByRole('button', { name: 'Channels with retrieval failures: 1', exact: true })).toBeVisible();
  for (const [width, height] of [[1100, 760], [820, 560], [620, 550], [1360, 880]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => panel.locator('.status-scroll').evaluate((node) => node.scrollWidth <= node.clientWidth + 2)).toBe(true);
  }
});

test('Overview and Trading & Safety keep localized KPI values inside their cards', async ({ page }) => {
  const { panel, nav } = await openStatus(page);
  const visible = panel.locator('.status-view:not([hidden])');
  const language = page.locator('.tablet-language');
  const [mixed, ready] = await Promise.all(['mixed', 'ready'].map(async (scenario) => {
    const response = await page.request.get(endpoint + '?scenario=' + scenario);
    expect(response.ok()).toBe(true);
    return statusSnapshot.parse(await response.json());
  }));
  const conflict = structuredClone(mixed);
  conflict.trading.entry = 'allowed';
  const unconfirmed: StatusSnapshot = { ...structuredClone(ready), scenario: 'mixed' };
  unconfirmed.trading.controls.find(({ id }) => id === 'kill-switch')!.stored = 'active';
  const states = [
    { data: conflict, de: ['Widersprüchlich', 'Widersprüchlich'], en: ['Conflicting evidence', 'Conflicting evidence'] },
    { data: unconfirmed, de: ['Freigabe nicht bestätigt', 'Freigabe nicht bestätigt'], en: ['Entry permission unconfirmed', 'Entry permission unconfirmed'] },
    { data: { ...ready, scenario: 'mixed' as const }, de: ['Bereit gemeldet', 'Freigegeben'], en: ['Ready', 'Allowed'] },
    { data: mixed, de: ['Gesperrt', 'Gesperrt'], en: ['Blocked', 'Blocked'] },
  ];

  for (const { data, de, en } of states) {
    await language.selectOption('de-DE');
    await page.route('**' + endpoint + '?scenario=mixed', (route) => route.fulfill({ json: statusSnapshot.parse(data) }), { times: 1 });
    const refresh = panel.getByRole('button', { name: 'Aktualisieren', exact: true });
    await refresh.press('Enter');
    await expect(refresh).toBeEnabled();

    for (const locale of ['de-DE', 'en'] as const) {
      await language.selectOption(locale);
      for (const [index, selector] of ['.overview-kpis', '.ts-kpis'].entries()) {
        await nav.getByRole('button', { name: (locale === 'de-DE' ? ['Übersicht', 'Handel & Sicherheit'] : ['Overview', 'Trading & Safety'])[index], exact: true }).press('Enter');
        const grid = visible.locator(selector);
        const values = grid.locator('.status-value');
        const text = (locale === 'de-DE' ? de : en)[index];
        await expect(values.nth(index === 0 ? 0 : 2)).toHaveText(text);
        for (const [width, height] of [[1100, 760], [820, 560], [620, 550], [1360, 880]]) {
          await page.setViewportSize({ width, height });
          const issues = await values.evaluateAll((elements, isOverview) => elements.flatMap((value) => {
            const card = value.closest('.status-card')!;
            const bounds = card.getBoundingClientRect();
            const style = getComputedStyle(card);
            const left = bounds.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
            const right = bounds.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight);
            const range = document.createRange();
            range.selectNodeContents(value);
            const label = value.textContent ?? '';
            const issues: string[] = [];
            if ([...range.getClientRects()].some((line) => line.left < left - 1 || line.right > right + 1 ||
              line.top < bounds.top - 1 || line.bottom > bounds.bottom + 1)) issues.push(label + ' exceeds its card');
            const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
            const expected = Math.min(1.51 * rem, Math.max((isOverview ? 1.31 : 1.25) * rem, innerWidth * .025));
            if (/^(\d+|Gesperrt|Freigegeben|Ready|Allowed|Blocked)$/.test(label) &&
              Math.abs(parseFloat(getComputedStyle(value).fontSize) - expected) > .05) issues.push(label + ' uses a different font size');
            return issues;
          }), index === 0);
          expect(issues, `${locale} ${selector} ${text} at ${width} × ${height}`).toEqual([]);
        }
      }
    }
  }
});
