import { useTabletLocale } from '../tabletLocale';
// Native tablet portfolio with a separate, optional technical dashboard.
import { useEffect, useId, useState, type ReactNode } from 'react';
import { portfolioQuery, portfolioStatuses, type Portfolio, type PortfolioQuery, type PortfolioReply } from '../../../../shared/tabletPortfolio';
import { TabletDashboard } from '../TabletDashboard';
import { PortfolioEquity, valueTone } from './PortfolioEquity';
import { PortfolioComposition } from './PortfolioComposition';
import { SystemStatus } from './status/SystemStatus';
import { tabletSystemText } from '../tabletMessages';
import './trading-theme.css';
import './portfolio.css';

function useFinanceFormat() {
  const { locale, t, timestamp } = useTabletLocale();
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' });
  return {
    t, money, systemText: (value: string) => tabletSystemText(value, t, locale),
    format: (value: number | null, formatter = money) => value === null ? '—' : formatter.format(value),
    stamp: (value: string | null) => value ? timestamp.format(new Date(value)) : t('Not recorded'),
    number: new Intl.NumberFormat(locale, { maximumFractionDigits: 6 }),
    compactNumber: new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }),
    percent: new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }),
    day: new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC' }),
  };
}
const statusNames: Record<(typeof portfolioStatuses)[number], string> = {
  submitted: 'Submitted', rejected: 'Rejected', partial: 'Partial fill', filled: 'Filled',
  closed: 'Closed trade', canceled: 'Canceled', unknown: 'Unknown',
};
const ranges = [['1d', '1 day'], ['7d', '7 days'], ['30d', '30 days'], ['90d', '90 days'], ['all', 'All time']] as const;
type Metric = keyof Portfolio['summary'];
const headline: [Metric, string][] = [
  ['equity', 'Portfolio equity'], ['totalPnl', 'Total P&L'], ['dailyPnl', 'Daily P&L'], ['cash', 'Available cash'],
];
const secondary: [Metric, string][] = [
  ['buyingPower', 'Buying power'], ['realizedPnl', 'Realized P&L'], ['unrealizedPnl', 'Unrealized P&L'],
  ['drawdown', 'Period drawdown'], ['grossExposure', 'Gross exposure'], ['netExposure', 'Net exposure'], ['positionCount', 'Open positions'],
];

function MetricCards({ metrics, portfolio, primary = false }: { metrics: [Metric, string][]; portfolio: Portfolio; primary?: boolean }) {
  const { t, format, money, number, percent } = useFinanceFormat();
  const [showTotal, setShowTotal] = useState(false);
  const totalDetailsId = useId();
  return (
    <>
      <div className={primary ? 'portfolio-kpis portfolio-kpis-primary' : 'portfolio-kpis portfolio-kpis-secondary'}>
        {metrics.map(([key, label]) => {
          const value = key === 'dailyPnl' && portfolio.daily?.netCashFlow == null ? null : portfolio.summary[key];
          const isReturn = key === 'totalPnl' || key === 'dailyPnl';
          const portfolioReturn = (key === 'totalPnl' ? portfolio.returns?.total : portfolio.returns?.daily) ?? null;
          const isExposure = key === 'grossExposure' || key === 'netExposure';
          const ratio = key === 'grossExposure' ? portfolio.composition?.grossRatio : portfolio.composition?.netRatio;
          return (
            <div className="portfolio-card" key={key}>
              <div className="portfolio-kpi-label">
                <span title={t(label) !== label ? label : undefined}>{t(label)}</span>
                {key === 'totalPnl' && <button type="button" className="portfolio-info"
                  aria-label={t('Explain Total P&L')} aria-expanded={showTotal} aria-controls={totalDetailsId}
                  onClick={() => setShowTotal(!showTotal)}>
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true" focusable="false">
                    <circle cx="10" cy="10" r="8" /><path d="M10 9v5M10 6v1" />
                  </svg>
                </button>}
              </div>
              <strong data-tone={key.endsWith('Pnl') ? valueTone(value) : undefined}>
                {format(value, key === 'drawdown' ? percent : key === 'positionCount' ? number : money)}
              </strong>
              {isReturn && <small className="portfolio-return" data-tone={valueTone(portfolioReturn)}
                title={t('Modified Dietz return. See Data definitions and coverage.')}>
                {portfolioReturn === null ? t('Return unavailable') : format(portfolioReturn, percent)}
              </small>}
              {isExposure && <small className="portfolio-exposure-ratio" title={ratio == null
                ? t('Exposure percentages require positive equity and comparable exposure.') : t('Percentage of portfolio equity')}>
                {ratio == null ? t('Percentage unavailable') : format(ratio, percent)}
              </small>}
            </div>
          );
        })}
      </div>
      {primary && <div id={totalDetailsId} className="portfolio-card portfolio-total-details" hidden={!showTotal}
        role="region" aria-label={t('Total P&L breakdown')}>
        <TotalPnlBreakdown bridge={portfolio.reconciliation?.totalPnlBridge} compact />
      </div>}
    </>
  );
}

const sideNames = { buy: 'Buy', sell: 'Sell', short: 'Short', cover: 'Cover', unknown: 'Unknown' };
const obsoleteDailyNote = 'Daily P&L is the equity change from the last observation before the UTC reporting day.';

function OrderSide({ side }: { side: keyof typeof sideNames }) {
  const { t } = useTabletLocale();
  const rising = side === 'buy' || side === 'cover';
  return <span className="portfolio-side" data-side={side}>
    {side !== 'unknown' && <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d={rising ? 'M8 13V3M4 7l4-4 4 4' : 'M8 3v10M4 9l4 4 4-4'} />
    </svg>}
    {t(sideNames[side])}
  </span>;
}

function HistoryRow({ row }: { row: Portfolio['history']['items'][number] }) {
  const { t, stamp, format, number } = useFinanceFormat();
  return (
    <tr>
      <td>{stamp(row.at)}</td><th scope="row">{row.symbol}</th><td>{row.strategy ?? t("Unattributed")}</td>
      <td><OrderSide side={row.side} /></td>
      <td><span className="portfolio-status" data-status={row.status}>{t(statusNames[row.status])}</span></td>
      <td>{format(row.quantity, number)}</td><td>{format(row.price)}</td>
      <td data-tone={valueTone(row.pnl)}>{format(row.pnl)}</td>
    </tr>
  );
}

function Rows({ headings, children, label, positions = false }: {
  headings: string[]; children: ReactNode; label: string; positions?: boolean;
}) {
  return (
    <div className={positions ? 'portfolio-table portfolio-positions' : 'portfolio-table'} tabIndex={0} role="region" aria-label={label}>
      <table>
        <thead><tr>{headings.map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

const consistencyLabels = {
  reconciled: 'Reconciled', incomplete: 'Incomplete or non-comparable data', discrepancy: 'Confirmed discrepancy',
};

function TotalPnlBreakdown({ bridge, compact = false }: {
  bridge: NonNullable<Portfolio['reconciliation']>['totalPnlBridge']; compact?: boolean;
}) {
  const { t, format } = useFinanceFormat();
  if (!bridge) return <p>{t('A comparable Total P&L breakdown is unavailable.')}</p>;
  const entries: [string, number][] = [
    ['Net realized P&L', bridge.netRealized], ['Gross unrealized P&L', bridge.grossUnrealized],
    [compact ? 'Open-position fees' : 'Fees allocated to open positions (deduction)', 0 - bridge.openFees],
  ];
  if (bridge.otherAdjustments !== 0) entries.push(['Other recorded P&L adjustments', bridge.otherAdjustments]);
  entries.push(['Reconciled Total P&L', bridge.total]);
  return <>
    {!compact && <p>{t('Realized P&L is net of fees allocated to closed trades. Unrealized P&L is gross, before fees allocated to open positions.')}</p>}
    <p>{t(compact ? 'Open-position fees have already been incurred.'
      : 'Open-position fees have already been incurred. They do not include estimated future costs.')}</p>
    <dl className="portfolio-pnl-bridge">
      {entries.map(([label, value]) => <div key={label}>
        <dt>{t(label)}</dt><dd data-tone={valueTone(value)}>{format(value)}</dd>
      </div>)}
    </dl>
  </>;
}

function Consistency({ data }: { data: Portfolio['reconciliation'] }) {
  const { t, format, money, number, systemText } = useFinanceFormat();
  const status = data?.status ?? 'incomplete';
  return (
    <details className="portfolio-consistency" data-status={status}>
      <summary>{t("Data consistency")}{" "}<strong>{t(consistencyLabels[status])}</strong></summary>
      {status === 'discrepancy' && <p role="status">{t("Some recorded values differ from their reconciliation checks.")}</p>}
      {data ? (
        <ul>
          {data.checks.map((check, index) => (
            <li key={index}>
              <strong>{systemText(check.label)}</strong> · {t(consistencyLabels[check.status])}.
              {' '}<span title={systemText(check.detail) !== check.detail ? check.detail : undefined}>{systemText(check.detail)}</span>
              {check.status === 'discrepancy' && check.difference !== null && (
                <>{" "}{t("Difference:")}{" "}{format(check.difference, check.unit === 'USD' ? money : number)}{check.unit === 'USD/unit' ? t(" USD/unit") : ''}.</>
              )}
            </li>
          ))}
          {data.omittedChecks > 0 && <li>{data.omittedChecks}{" "}{t("additional checks included in the assessment.")}</li>}
        </ul>
      ) : <p>{t("The provider did not supply a reconciliation assessment.")}</p>}
      <h4>{t('Total P&L breakdown')}</h4>
      <TotalPnlBreakdown bridge={data?.totalPnlBridge} />
    </details>
  );
}

export function TradingPortfolio() {
  const { t, stamp, format, number, compactNumber, percent, day } = useFinanceFormat();
  const [query, setQuery] = useState<PortfolioQuery>(() => portfolioQuery.parse({}));
  const [result, setResult] = useState<{ query: PortfolioQuery; reply: PortfolioReply } | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const search = new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]));
    void fetch(`/api/tablet/portfolio?${search}`, { signal: controller.signal, cache: 'no-store' }).then(async (response) => {
      if (!response.ok) throw new Error();
      const reply: PortfolioReply = await response.json();
      if (!controller.signal.aborted) setResult({ query, reply });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ query, reply: { status: 'unavailable' } });
    });
    return () => controller.abort();
  }, [query, retry]);
  const reply = result?.reply;
  const portfolio = reply?.status === 'ready' ? reply.portfolio : null;
  const loading = result?.query !== query;
  const change = (patch: Partial<PortfolioQuery>) => setQuery((current) => ({ ...current, page: 1, ...patch }));
  const refresh = () => { setResult(null); setRetry((value) => value + 1); };
  const fallback = reply?.status === 'not-configured' ? t("Configure the local portfolio provider to use this tab.")
    : reply?.status === 'invalid' ? t("The configured provider URL is invalid.")
      : t("The local portfolio provider is unavailable.");

  return (
    <div className="phone-scroll trading-theme trading-portfolio">
      <header className="portfolio-header">
        <div>
          <h2>{t("Portfolio dashboard")}</h2>
          {portfolio && <p className="muted">{portfolio.mode === 'fixture' ? t('Synthetic demo') : t('Recorded paper export')} · USD · {stamp(portfolio.observedAt)}</p>}
        </div>
        <button type="button" className="btn btn-small" onClick={refresh} disabled={loading}>{t("Refresh")}</button>
      </header>
      {loading && <p role="status">{portfolio ? t("Updating portfolio…") : t("Loading portfolio…")}</p>}
      {!loading && !portfolio && <p role="status">{fallback}</p>}
      {portfolio && (
        <>
          {portfolio.availability !== 'ready' && (
            <p className="portfolio-notice" role="status">
              {{ empty: t("No portfolio observations recorded."), partial: t("Some portfolio data is unavailable."), stale: t("This snapshot is stale.") }[portfolio.availability]}
            </p>
          )}
          <Consistency data={portfolio.reconciliation} />
          <section className="portfolio-overview" aria-label={t("Portfolio overview")}>
            <MetricCards metrics={headline} portfolio={portfolio} primary />
            <MetricCards metrics={secondary} portfolio={portfolio} />
          </section>
          <div className="portfolio-visualizations">
            <section className="portfolio-section portfolio-visualization" aria-label={t("Portfolio performance")}>
              <div className="portfolio-header">
                <h3>{t("Equity history")}</h3>
                <div className="portfolio-ranges" role="group" aria-label={t("Chart range")}>
                  {ranges.map(([key, label]) => <button key={key} type="button" className="btn btn-small"
                    aria-pressed={query.range === key} onClick={() => change({ range: key })}>{t(label)}</button>)}
                </div>
              </div>
              <PortfolioEquity key={portfolio.period.range} portfolio={portfolio} currency={(value) => format(value)} stamp={stamp} />
            </section>
            <section className="portfolio-section portfolio-visualization" aria-label={t('Portfolio composition')}>
              <h3>{t('Portfolio composition')}</h3>
              <PortfolioComposition data={portfolio.composition} money={format} percent={(value) => format(value, percent)} />
            </section>
          </div>
          <section className="portfolio-section">
            <h3>{t("Open positions")}</h3>
            {portfolio.positions.length ? <Rows positions label={t("Open positions")} headings={[
              'Symbol', 'Strategy', 'Direction', 'Quantity', 'Entry', 'Recorded price', 'Position market value',
              'Unrealized P&L', 'Gross unrealized return', 'Signed exposure',
            ].map((label) => t(label))}>
              {portfolio.positions.map((row, i) => <tr key={i}>
                <th scope="row">{row.symbol}</th><td>{row.strategy ?? t("Unattributed")}</td>
                <td>{row.direction ? t(row.direction === 'long' ? 'Long' : 'Short') : format(null)}</td>
                <td>{format(row.quantity, number)}</td><td>{format(row.entryPrice)}</td><td>{format(row.marketPrice)}</td>
                <td>{format(row.marketValue ?? null)}</td><td data-tone={valueTone(row.pnl)}>{format(row.pnl)}</td>
                <td data-tone={valueTone(row.grossUnrealizedReturn ?? null)}>{format(row.grossUnrealizedReturn ?? null, percent)}</td>
                <td>{format(row.exposureRatio ?? null, percent)}</td>
              </tr>)}
            </Rows> : <p className="muted">{portfolio.summary.positionCount === 0 ? t("No open positions.") : t("No positions recorded in this snapshot.")}</p>}
          </section>
          <section className="portfolio-section" aria-busy={loading}>
            <h3>{t("Order and trade history")}</h3>
            <form className="portfolio-filters" key={query.view} onSubmit={(event) => {
              event.preventDefault();
              const fields = Object.fromEntries(new FormData(event.currentTarget));
              const parsed = portfolioQuery.safeParse({ ...query, ...fields, page: 1 });
              if (parsed.success) setQuery(parsed.data);
            }}>
              <label>{t("History")}{" "}<select value={query.view} onChange={(e) => change({ view: e.target.value as PortfolioQuery['view'], side: '', status: '' })}>
                <option value="orders">{t("Orders")}</option><option value="trades">{t("Closed trades")}</option>
              </select></label>
              <label>{t("Symbol")}{" "}<input name="symbol" defaultValue={query.symbol} maxLength={32} /></label>
              <label>{t("Strategy")}{" "}<input name="strategy" defaultValue={query.strategy} maxLength={120} /></label>
              {query.view === 'orders' && <>
                <label>{t("Side")}{" "}<select name="side" defaultValue={query.side}><option value="">{t("All sides")}</option>
                  {Object.entries(sideNames).map(([side, label]) => <option key={side} value={side}>{t(label)}</option>)}
                </select></label>
                <label>{t("Status")}{" "}<select name="status" defaultValue={query.status}><option value="">{t("All statuses")}</option>
                  {portfolioStatuses.filter((status) => status !== 'closed').map((status) => <option key={status} value={status}>{t(statusNames[status])}</option>)}
                </select></label>
              </>}
              <button type="submit" className="btn btn-small">{t("Apply filters")}</button>
            </form>
            {loading ? <p className="muted">{t("Loading history…")}</p> : portfolio.history.items.length ? (
              <Rows label={t("Order and trade history")} headings={[t("Time"), t("Symbol"), t("Strategy"), t("Side"), t("Status"), t("Quantity"), t("Recorded price"), t("Realized P&L")]}>
                {portfolio.history.items.map((row) => <HistoryRow key={row.id} row={row} />)}
              </Rows>
            ) : <p className="muted">{t("No matching records available.")}</p>}
            <div className="portfolio-pages">
              <button type="button" className="btn btn-small" disabled={loading || query.page <= 1} onClick={() => change({ page: query.page - 1 })}>{t("Previous")}</button>
              <span>{t("Page {{0}} · {{1}} records", query.page, portfolio.history.total)}</span>
              <button type="button" className="btn btn-small" disabled={loading || query.page * portfolio.history.pageSize >= portfolio.history.total} onClick={() => change({ page: query.page + 1 })}>{t("Next")}</button>
            </div>
          </section>
          <section className="portfolio-section">
            <h3>{t("Strategy performance")}</h3>
            {portfolio.strategies.length ? <div className="portfolio-strategies">
              {portfolio.strategies.map((row, i) => <article key={i} className="portfolio-card">
                <h4>{row.name} <span className="muted">· {t(row.mode)}</span></h4>
                <div className="portfolio-strategy-pnl">
                  <div><span>{t("Realized P&L")}</span><strong data-tone={valueTone(row.realized)}>{format(row.realized)}</strong></div>
                  <div><span>{t("Unrealized P&L")}</span><strong data-tone={valueTone(row.unrealized)}>{format(row.unrealized)}</strong></div>
                </div>
                <div className="portfolio-win-rate">
                  <span>{t("Win rate")}</span>
                  {row.winRate !== null && <meter aria-label={t("Win rate")} min={0} max={1} value={row.winRate} />}
                  <strong>{format(row.winRate, percent)}</strong>
                </div>
                <dl>
                  {[
                    [t("Closed trades"), format(row.trades, number)],
                    [t("Profit factor"), format(row.profitFactor, compactNumber)], [t("Drawdown"), format(row.drawdown, percent)],
                    [t("Fees"), format(row.fees)], [t("Slippage"), row.slippageBps === null ? '—' : t("{{0}} bps", format(row.slippageBps, compactNumber))],
                  ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                </dl>
                <p className="muted">{row.comparison
                  ? t("Variant {{0}} · Backtest {{1}} · Paper {{2}} · {{3}} – {{4}}", row.comparison.variantId, format(row.comparison.expectedReturn, percent), format(row.comparison.paperReturn, percent), stamp(row.comparison.from), stamp(row.comparison.through))
                  : t("No comparable backtest and paper results recorded.")}</p>
              </article>)}
            </div> : <p className="muted">{t("No strategy performance recorded.")}</p>}
          </section>
          <details className="portfolio-section"><summary>{t("Data definitions and coverage")}</summary>
            <p>{t('Modified Dietz divides cash-flow-adjusted equity change by opening capital plus external transfers weighted by their remaining time in the period.')}</p>
            <p>{t('Total return runs from verified account opening to the latest observation. Daily return uses the same prior UTC-day observation and endpoint as Daily P&L. Chart range does not affect either return.')}</p>
            <p>{t('Returns require recorded equity, complete timestamped cash flows and positive opening and weighted capital.')}</p>
            {portfolio.returns?.totalFrom && <p>{t('Total return observation interval: {{0}} to {{1}}.', stamp(portfolio.returns.totalFrom), stamp(portfolio.observedAt))}</p>}
            <p>{t('Position value is absolute marked value. Signed exposure divides signed marked value by positive portfolio equity. Gross unrealized return uses recorded gross P&L divided by position cost basis, not posted margin.')}</p>
            <p>{t("— means unavailable. Reporting day:")}{" "}{portfolio.period.day ? day.format(new Date(portfolio.period.day)) : t("not recorded")}{" "}{t("(UTC). History and strategy totals use the available export.")}</p>
            <p>{t("Daily equity change:")}{" "}{format(portfolio.daily?.equityChange ?? null)}. {t("Daily net external cash flow:")} {format(portfolio.daily?.netCashFlow ?? null)}.</p>
            {portfolio.daily?.from && <p>{t("Daily observation interval:")}{" "}{stamp(portfolio.daily.from)}{" "}{t("to")}{" "}{stamp(portfolio.observedAt)}.</p>}
            <p>{t("Daily P&L equals the change in equity minus verified net external cash flows. It is unavailable when cash-flow coverage is incomplete.")}</p>
            {portfolio.notes.filter((note) => note !== obsoleteDailyNote).map((note) => <p key={note} title={t(note) !== note ? note : undefined}>{t(note)}</p>)}
          </details>
        </>
      )}
    </div>
  );
}

export function TradingMonitoring({ allowFrame = false }: { allowFrame?: boolean }) {
  const { t } = useTabletLocale();
  const [open, setOpen] = useState(false);
  return (
    <>
      <div hidden={open} className="status-host"><SystemStatus technical={allowFrame ?
        <button type="button" className="btn btn-small" aria-expanded={false} onClick={() => setOpen(true)}>{t("Open technical dashboard")}</button>
      : undefined} /></div>
      {open && <>
        <div className="trading-theme trading-portfolio portfolio-monitor-bar"><h2>{t('Monitoring')} · {t('Synthetic demo')}</h2>
          <button type="button" className="btn btn-small" aria-expanded={true} onClick={() => setOpen(false)}>{t("Close technical dashboard")}</button>
        </div><TabletDashboard />
      </>}
    </>
  );
}
