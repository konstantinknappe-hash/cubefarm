import { dashboardScrollOwner } from './dashboardScroll';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  activationStates, resultModes, strategyCategories, strategyMetrics, strategyPeriods,
  strategyQuery, strategyResponse, validationStates,
  type StrategyMetric, type StrategyQuery, type StrategyResponse, type StrategyResult, type StrategySummary,
} from '../../../../shared/tabletStrategies';
import { useTabletLocale } from '../tabletLocale';
import { experimentResponse } from '../../../../shared/tabletExperiments';
import { Action, Tag } from './researchPresentation';
import { strategyScale } from './strategyScale';
import './strategies.css';
import './strategy-details.css';

const base = '/api/tablet/research/strategies';
const defaults = strategyQuery.parse({ kind: 'variant' });
const modeLabels = { paper: 'Paper-Trading', backtest: 'Backtest' } as const;
const metricLabels = {
  pnl: 'Attributed P&L', return: 'Return', winRate: 'Win Rate', profitFactor: 'Profit Factor', drawdown: 'Max. Drawdown',
  trades: 'Closed Trades', realized: 'Realized P&L', unrealized: 'Unrealized P&L', fees: 'Fees', slippage: 'Slippage',
  averageWin: 'Average winning trade', averageLoss: 'Average losing trade', sharpe: 'Sharpe Ratio', sortino: 'Sortino Ratio',
  holdingMinutes: 'Average holding period',
} as const;
type Metric = keyof typeof metricLabels;
const labels: Record<string, string> = {
  family: 'Strategy family', variant: 'Strategy variant', runtime: 'Runtime registration', producer: 'Signal producer',
  rule_based: 'Rule-based', analyst: 'Analyst-based', experimental: 'Experimentally activated', registered: 'Registered',
  inactive: 'Inactive', enabled: 'Enabled producer', paused: 'Paused producer', unknown: 'Unknown', not_applicable: 'Not applicable',
  validated: 'Validated', failed: 'Validation failed', accepted: 'Accepted', rejected: 'Rejected',
  available: 'Available', unavailable: 'Unavailable', all: 'All periods', '30d': 'Last 30 days', '90d': 'Last 90 days',
  signals_only: 'Signals only', signal: 'Signal', order: 'Order', trade: 'Closed trade', partial: 'Partial coverage',
  allocated_capital: 'Net realized P&L divided by allocated capital', time_weighted: 'Time-weighted return',
  net_recorded_fees: 'Net of synthetic recorded fees', synthetic_cost_model: 'Synthetic cost model',
  out_of_sample: 'Out of sample', in_sample: 'In sample',
  hypothesis: 'Research hypothesis', variant_created: 'Variant created', experiment: 'Experiment reference',
  validation: 'Validation recorded', acceptance: 'Acceptance decision', activation: 'Experimental activation',
};
type Catalog = Extract<StrategyResponse, { resource: 'strategies' }>;
type Detail = Extract<StrategyResponse, { resource: 'strategy' }>['strategy'];
type Open = (id: string) => void;

function useFormat() {
  const { t, locale, language, timestamp } = useTabletLocale();
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 });
  const signedPercent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2, signDisplay: 'exceptZero' });
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
  const money = (value: number, currency: string, withSign = false) =>
    new Intl.NumberFormat(locale, { style: 'currency', currency, signDisplay: withSign ? 'exceptZero' : 'auto' }).format(value);
  return {
    prose: (original: string | null | undefined, german: string | null | undefined) =>
      language === 'de-DE' ? german ?? original : original,
    t, number, money, date: (value: string) => day.format(new Date(value)), label: (key: string) => t(labels[key] ?? key),
    stamp: (value: string | null) => value === null ? t('Unavailable') : timestamp.format(new Date(value)),
    metric: (key: Metric, value: number | null | undefined, currency = 'USD', withSign = false) => {
      if (value == null) return t('Unavailable');
      if (key === 'return' || key === 'winRate' || key === 'drawdown') return (key === 'return' && withSign ? signedPercent : percent).format(value);
      if (key === 'holdingMinutes') return t('{{0}} min', number.format(value));
      if (['pnl', 'realized', 'unrealized', 'fees', 'slippage', 'averageWin', 'averageLoss'].includes(key)) return money(value, currency, withSign && key === 'pnl');
      return number.format(value);
    },
  };
}

function signed(key: Metric, value: number | null | undefined) {
  return ['pnl', 'return', 'realized', 'unrealized'].includes(key) && value ? Math.sign(value) : 0;
}

function useStrategyRequest(url: string | null, retain = false) {
  const [state, setState] = useState<{ url: string; data?: StrategyResponse }>();
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    async function load(path: string) {
      try {
        const response = await fetch(path, { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) throw new Error();
        const data = strategyResponse.parse(await response.json());
        if (!controller.signal.aborted) setState({ url: path, data });
      } catch {
        if (!controller.signal.aborted) setState({ url: path });
      }
    }
    void load(url);
    return () => controller.abort();
  }, [url]);
  return retain || state?.url === url ? state : undefined;
}

function Select({ name, title, value, options, change }: {
  name: string; title: string; value: string; options: [string, string][]; change: (value: string) => void;
}) {
  return <label>{title}<select name={name} value={value} onChange={(event) => change(event.currentTarget.value)}>
    {options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
  </select></label>;
}

export function InfoButton({ label, open, controls, toggle, className }: {
  label: string; open: boolean; controls: string; toggle: (button: HTMLButtonElement) => void; className?: string;
}) {
  return <button type="button" className={`research-confidence-info strategy-info${className ? ` ${className}` : ''}`} aria-label={label}
    aria-expanded={open} aria-controls={controls} onClick={(event) => toggle(event.currentTarget)}>
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-8h.01" />
    </svg>
  </button>;
}

export function AnchoredStrategyInfo({ button, close, id, label, children, tooltip = false }: {
  button: HTMLElement | undefined; close: () => void; id: string; label?: string; children: ReactNode; tooltip?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const popup = panel.current;
    if (!button || !popup) return;
    const tablet = button.closest('.phone-screen');
    const scroller = dashboardScrollOwner(button.closest<HTMLElement>('.insight-scroll, .strategy-scroll, .experiment-body'));
    if (!tablet) return;
    if (scroller && !tooltip) {
      const visible = scroller.getBoundingClientRect();
      const anchor = button.getBoundingClientRect();
      if (anchor.top < visible.top || anchor.bottom > visible.bottom) {
        button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
    popup.showPopover();
    const place = () => {
      const bounds = tablet.getBoundingClientRect();
      const visible = scroller?.getBoundingClientRect() ?? bounds;
      const anchor = button.getBoundingClientRect();
      if (anchor.bottom < visible.top || anchor.top > visible.bottom) {
        close();
        return;
      }
      const left = Math.max(bounds.left, 0) + 8;
      const right = Math.min(bounds.right, window.innerWidth) - 8;
      const top = Math.max(bounds.top, 0) + 8;
      const bottom = Math.min(bounds.bottom, window.innerHeight) - 8;
      const gap = tooltip ? 0 : 5;
      const width = Math.min(tooltip ? 224 : 336, right - left);
      popup.style.width = `${width}px`;
      popup.style.maxHeight = `${bottom - top}px`;
      const height = popup.getBoundingClientRect().height;
      const below = bottom - anchor.bottom - gap;
      const above = anchor.top - top - gap;
      const down = height <= below || below > above;
      popup.style.maxHeight = `${Math.max(0, down ? below : above)}px`;
      popup.style.left = `${Math.min(Math.max(left, anchor.left), right - width)}px`;
      popup.style.top = `${down ? anchor.bottom + gap : anchor.top - gap - popup.getBoundingClientRect().height}px`;
    };
    const observer = new ResizeObserver(place);
    observer.observe(tablet);
    place();
    const outside = (event: PointerEvent) => {
      if (!event.composedPath().includes(button) && !event.composedPath().includes(popup)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      if (!tooltip) button.focus({ preventScroll: true });
      close();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      observer.disconnect();
      if (popup.matches(':popover-open')) popup.hidePopover();
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', escape, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [button, close, tooltip]);

  return <div ref={panel} id={id} popover="manual" className="strategy-kpi-popover" role={tooltip ? 'tooltip' : 'region'} aria-label={label}>{children}</div>;
}

function DetailHint({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  const [button, setButton] = useState<HTMLButtonElement>();
  const close = useCallback(() => setButton(undefined), []);
  return <>
    <InfoButton label={title} open={!!button} controls={id} toggle={(anchor) => setButton(button ? undefined : anchor)} />
    <AnchoredStrategyInfo button={button} close={close} id={id} label={title}><p>{children}</p></AnchoredStrategyInfo>
  </>;
}

const kpis = [
  ['families', 'Strategy Families', 'Number of distinct trading ideas in the strategy catalog. Each trading idea can have multiple strategy variants.'],
  ['variants', 'Strategy Variants', 'Number of all recorded variants across the strategy catalog, regardless of whether they have been tested, validated or used for trading.'],
  ['validatedVariants', 'Validated Variants', 'Number of strategy variants that have successfully passed the documented validation checks. They do not necessarily have to be in use for trading.'],
  ['variantsWithRecordedFills', 'Variants with Recorded Fills', 'Number of distinct strategy variants with at least one explicitly attributed full or partial order execution during the stated period. Each variant is counted only once.'],
] as const;

const coverageLabels = {
  complete: 'Complete coverage', partial: 'Partial data coverage', unavailable: 'Coverage unavailable', unknown: 'Coverage unknown',
} as const;

function StrategyKpis({ counts, evidence }: { counts: Catalog['counts']; evidence: Catalog['kpiEvidence'] }) {
  const { t, number, stamp } = useFormat();
  const id = useId();
  const close = useCallback(() => setSelected(undefined), []);
  const [selected, setSelected] = useState<{ item: (typeof kpis)[number]; button: HTMLButtonElement }>();
  const fills = evidence?.fills;
  const interval = fills?.window ? `${stamp(fills.window.from)} – ${stamp(fills.window.to)}` : t('Execution period unavailable');
  const executionScope = `${t('Synthetic Paper-Trading')} · ${t(coverageLabels[fills?.coverage ?? 'unavailable'])}`;

  return <section aria-label={t('Full catalog counts')}>
    <div className="strategy-kpis">{kpis.map((item) => {
      const [key, title] = item;
      const count = counts[key];
      return <article className="portfolio-card" data-kpi={key} key={key}>
        <strong>{count == null ? <Missing reason="Unavailable" /> : number.format(count)}</strong>
        <div><small>{t(title)}</small><InfoButton label={t('About {{0}}', t(title))} open={selected?.item === item} controls={id}
          toggle={(button) => setSelected((previous) => previous?.item === item ? undefined : { item, button })} /></div>
        {key === 'variantsWithRecordedFills' && <small className="strategy-fill-scope">{executionScope}</small>}
      </article>;
    })}</div>
    <p className="strategy-kpi-period muted">{t('Fill observation window')} · {interval}</p>
    <AnchoredStrategyInfo button={selected?.button} close={close} id={id}
      label={selected ? t(selected.item[1]) : undefined}>
      {selected && <p>{t(selected.item[2])}</p>}
      {selected?.item[0] === 'validatedVariants' && <p>{evidence?.validation.policy === 'fixture_regular_validation'
        ? t('Scope: synthetic regular-validation policy.') : t('Validation evidence unavailable.')}
        {' '}{t(coverageLabels[evidence?.validation.coverage ?? 'unavailable'])}</p>}
      {selected?.item[0] === 'variantsWithRecordedFills' && <>
        <p>{executionScope} · {interval}</p>
        <p>{t('An order fill can occur before a trade is closed.')}</p>
      </>}
    </AnchoredStrategyInfo>
  </section>;
}

function Status({ state }: { state: string }) {
  const { t, label } = useFormat();
  return <span className="strategy-status" data-state={state}
    title={state === 'unknown' ? t('The source does not establish this state.') : undefined}>{label(state)}</span>;
}

function Missing({ reason }: { reason: string }) {
  const { t } = useFormat();
  return <span className="strategy-missing" title={t(reason)}><span aria-hidden="true">—</span>
    <span className="sr-only">{t(reason)}</span></span>;
}

function MetricValue({ item, name }: { item: StrategySummary; name: Metric }) {
  const { metric } = useFormat();
  const value = item.result?.metrics[name];
  if (value != null) return <span data-sign={signed(name, value)}>{metric(name, value, item.result?.currency, true)}</span>;
  const reason = item.resultOutsidePeriod ? 'Outside the selected observation period' :
    item.kind === 'family' ? 'Not applicable' :
    name === 'return' && item.result && item.result.capital === null ? 'Strategy capital unavailable' :
    name === 'profitFactor' && item.undefinedProfitFactor ? 'Undefined because no losing trades were recorded' : 'Unavailable';
  return <Missing reason={reason} />;
}

const compactMetrics = { pnl: 'P&L', return: 'Return', winRate: 'Win Rate', profitFactor: 'PF', drawdown: 'Max. Drawdown', trades: 'Closed Trades' } as const;
const views = [
  ['variant', 'Variants'], ['family', 'Families'], ['producer', 'Signal Producers'], ['runtime', 'Runtime Strategies'],
] as const;
type Kind = (typeof views)[number][0];
type SortOrder = Pick<StrategyQuery, 'sort' | 'direction'>;

function SummaryTable({ items, open, kind = 'variant', order, sort, financial = kind === 'variant', selectedId, notes }: {
  items: StrategySummary[]; open: Open; kind?: Kind; order?: SortOrder; sort?: (key: StrategyQuery['sort']) => void; financial?: boolean;
  selectedId?: string; notes?: Detail['variantNotes'];
}) {
  const { t, label, prose } = useFormat();
  const differences = new Map(notes?.map((note) => [note.id, prose(note.difference, note.differenceDe)]));
  const title = kind === 'variant' ? 'Strategy variant' : 'Strategy name';
  function header(key: StrategyQuery['sort'], text: string, short = text) {
    const direction = order?.sort === key ? order.direction === 'asc' ? 'ascending' : 'descending' : undefined;
    return <th scope="col" key={key} className={key === 'name' ? 'strategy-name' : 'strategy-numeric'} data-metric={key}
      aria-sort={direction}>
      {sort ? <button type="button" className="strategy-sort-button" onClick={() => sort(key)} aria-label={t(text)} title={t(text)}>
        {t(short)}{direction && <span aria-hidden="true">{direction === 'ascending' ? ' ↑' : ' ↓'}</span>}
      </button> : <abbr title={t(text)}>{t(short)}</abbr>}
    </th>;
  }
  return <table className="strategy-catalog" data-kind={kind}>
    <thead><tr>{header('name', title)}<th scope="col">{t(kind === 'family' ? 'Strategy type' : 'Status')}</th>
      {kind === 'family' && <th scope="col">{t('Description')}</th>}
      {(kind === 'runtime' || kind === 'producer') && <th scope="col">{t('Execution mode')}</th>}
      {financial && strategyMetrics.map((key) => header(key, metricLabels[key], compactMetrics[key]))}
    </tr></thead>
    <tbody>{items.map((item) => <tr key={item.id} data-current-variant={item.id === selectedId || undefined}>
      <th scope="row">{item.id === selectedId ? <strong aria-current="true">{item.name}</strong> :
        <button type="button" className="strategy-row-button" onClick={() => open(item.id)}>{item.name}</button>}
        {(item.familyName || item.version) && <small>{[item.familyName, item.version].filter(Boolean).join(' · ')}</small>}
        {item.variantCount !== null && <small>{t(item.variantCount === 1 ? '{{0}} variant' : '{{0}} variants', item.variantCount)}</small>}
        {differences.get(item.id) && <small className="strategy-variant-note">{differences.get(item.id)}</small>}
      </th>
      <td>{kind === 'family' ? <>
        {label(item.category)}
        <small>{t(item.developmentCoverage === 'partial' ? 'Partial development history.' : 'Development history unavailable')}</small>
      </> : <div className="strategy-status-group">
        {kind === 'variant' ? <>
          <div><small>{t('Activation')}</small><Status state={item.activation} /></div>
          <div><small>{t('Validation')}</small><Status state={item.validation} /></div>
          {item.experimentalClassification === true && <small>{t('Experimental classification')}</small>}
        </> : <><Status state={item.activation} /><small>{label(item.category)}</small></>}
      </div>}</td>
      {kind === 'family' && <td>{prose(item.description, item.descriptionDe) ?? <Missing reason="Unavailable" />}</td>}
      {(kind === 'runtime' || kind === 'producer') && <td><Status state={item.execution ?? 'unknown'} /></td>}
      {financial && strategyMetrics.map((key) => <td className="strategy-numeric" data-metric={key} key={key}>
        <MetricValue item={item} name={key} />
      </td>)}
    </tr>)}</tbody>
  </table>;
}

function Comparison({ data, open }: { data: Catalog; open: Open }) {
  const { t, metric, date, label, money } = useFormat();
  const [chosen, setChosen] = useState<StrategyMetric>();
  const [descending, setDescending] = useState(true);
  const [coverage, setCoverage] = useState(false);
  const coverageId = useId();
  const series = data.comparisons.find((item) => item.metric === chosen) ??
    data.comparisons.find((item) => item.metric === 'return' && item.groups.length) ??
    data.comparisons.find((item) => item.groups.length) ?? data.comparisons[0];
  const count = series?.groups.reduce((total, group) => total + group.rows.length, 0) ?? 0;
  const diverging = series?.metric === 'pnl' || series?.metric === 'return';
  return <section className="strategy-panel strategy-compare">
    <div className="strategy-compare-heading"><h3>{t('Performance comparison')}</h3>
      <div className="strategy-controls">
        <Select name="comparison" title={t('Comparison metric')} value={series?.metric ?? 'return'}
          options={strategyMetrics.map((key) => [key, t(metricLabels[key])])} change={(key) => setChosen(key as StrategyMetric)} />
        <button type="button" className="btn btn-small" onClick={() => setDescending(!descending)}
          aria-label={t('Change comparison order')}>{t(descending ? 'Descending' : 'Ascending')}</button>
      </div>
    </div>
    <div className="strategy-compare-summary">
      <span>{t(modeLabels[data.resultMode])} · {t(count === 1 ? '{{0}} comparable record' : '{{0}} comparable records', count)}</span>
      <InfoButton label={t('About comparison coverage')} controls={coverageId} open={coverage} toggle={() => setCoverage(!coverage)} />
    </div>
    <div className="strategy-info-panel" id={coverageId} hidden={!coverage}>
      <ul>
        <li>{t('{{0}} records are missing this value.', series?.missing ?? 0)}</li>
        <li>{t('{{0}} records have no matching comparison context.', series?.incompatible ?? 0)}</li>
        {series?.ineligible !== undefined && <li>{t('{{0}} values lack the information required for comparison.', series.ineligible)}</li>}
        {data.filteredOut !== undefined && <li>{t('{{0}} records in this view were excluded by the current filters.', data.filteredOut)}</li>}
        {!!series?.truncated && <li>{t('{{0}} comparable records were omitted by the display limit.', series.truncated)}</li>}
        {data.coverage.catalog === 'truncated' && <li>{t('Catalog coverage is incomplete.')}</li>}
      </ul>
    </div>
    {!series?.groups.length && <p className="muted">{t('No compatible results are available for comparison.')}</p>}
    {series?.groups.map((group, index) => {
      const { ticks, position } = strategyScale(group.rows.map((row) => row.value), diverging);
      const baseline = position(0);
      const format = (value: number, withSign = false) => metric(series.metric, value, group.context.currency, withSign);
      const rows = [...group.rows].sort((a, b) => (descending ? b.value - a.value : a.value - b.value));
      return <div key={index} className="strategy-comparison" data-diverging={diverging}>
        <p>{date(group.context.from)} – {date(group.context.to)}
          {series.metric === 'pnl' && ` · ${group.context.currency}`}
          {(series.metric === 'return' || series.metric === 'winRate' || series.metric === 'drawdown') && ' · %'}</p>
        <div className="strategy-chart-axis" aria-label={t('Comparison scale')}><div>
          {ticks.map((tick) => <span key={tick} style={{ insetInlineStart: `${position(tick)}%` }}>{format(tick)}</span>)}
        </div></div>
        {rows.map((row) => {
          const point = position(row.value);
          return <button key={row.id} type="button" className="strategy-bar-row" onClick={() => open(row.id)}>
            <span>{row.name}</span><span className="strategy-bar" aria-hidden="true">
              {ticks.map((tick) => <b key={tick} data-zero={tick === 0} style={{ insetInlineStart: `${position(tick)}%` }} />)}
              <i data-sign={signed(series.metric, row.value)} data-zero={row.value === 0} style={{
                insetInlineStart: `${Math.min(point, baseline)}%`, width: `${Math.abs(point - baseline)}%`,
              }} />
            </span><strong>{format(row.value, true)}</strong>
          </button>;
        })}
        <details><summary>{t('Technical details')}</summary><p>
          {[group.context.dataset, label(group.context.sample), label(group.context.methodology),
            label(group.context.costs), label(group.context.attribution),
            group.context.capital === null ? null : money(group.context.capital, group.context.currency)].filter(Boolean).join(' · ')}
        </p></details>
      </div>;
    })}
  </section>;
}

function HistoryChart({ series, result }: { series: Detail['history']; result: StrategyResult | null }) {
  const { t, stamp, date, metric } = useFormat();
  const [selected, setSelected] = useState('');
  const [range, setRange] = useState('all');
  const current = series.find((item) => item.metric === selected) ?? series[0];
  if (!current || !result || current.points.every((point) => point.value === null)) return <section className="strategy-detail-card">
    <p>{t('No historical performance series is available for this strategy.')}</p></section>;
  const end = Date.parse(current.points.at(-1)!.at);
  const recent = current.points.filter((point) => Date.parse(point.at) >= end - 7 * 86400000);
  const supportsRange = recent.length < current.points.length && recent.filter((point) => point.value !== null).length >= 2;
  const points = range === '7d' && supportsRange ? recent : current.points;
  const start = Date.parse(points[0].at);
  const bound = Math.max(...points.map((point) => Math.abs(point.value ?? 0))) || 1;
  const x = (at: string) => 76 + 508 * (Date.parse(at) - start) / Math.max(1, end - start);
  const y = (value: number) => 98 - 76 * value / bound;
  return <section className="strategy-history strategy-detail-card">
    <h4>{t('Historical performance')}</h4>
    <div className="strategy-controls">
      {series.length > 1 && <Select name="history-metric" title={t('Historical metric')} value={current.metric}
        options={series.map((item) => [item.metric, t(metricLabels[item.metric])])} change={setSelected} />}
      {supportsRange &&
        <Select name="history-range" title={t('Chart range')} value={range}
          options={ [['all', t('All observations')], ['7d', t('Last 7 days')]] } change={setRange} />}
    </div>
    <p className="muted">{t(metricLabels[current.metric])} · {date(points[0].at)} – {date(points.at(-1)!.at)}</p>
    <svg viewBox="0 0 600 200" className="strategy-history-plot" role="img" aria-label={t('Historical performance')}>
      {[bound, bound / 2, 0, -bound / 2, -bound].map((tick) => <g key={tick}>
        <line x1="76" x2="584" y1={y(tick)} y2={y(tick)} data-zero={tick === 0} />
        {(tick === bound || tick === 0 || tick === -bound) &&
          <text x="70" y={y(tick)} dy=".35em" textAnchor="end">{metric(current.metric, tick, result.currency)}</text>}
      </g>)}
      {points.map((point, index) => {
        if (point.value === null) return <line key={point.at} className="strategy-gap"
          x1={x(point.at)} x2={x(point.at)} y1="22" y2="174"><title>{stamp(point.at)} · {t('Unavailable')}</title></line>;
        const previous = points[index - 1];
        return <g key={point.at} data-sign={signed(current.metric, point.value)}>
          {previous?.value != null && <line className="strategy-segment" x1={x(previous.at)} y1={y(previous.value)}
            x2={x(point.at)} y2={y(point.value)} />}
          <circle cx={x(point.at)} cy={y(point.value)} r="4"><title>{stamp(point.at)} · {metric(current.metric, point.value, result.currency)}</title></circle>
        </g>;
      })}
    </svg>
    <p className="strategy-axis muted"><span>{stamp(points[0].at)}</span><span>{stamp(points.at(-1)!.at)}</span></p>
    <details><summary>{t('Exact observations')}</summary><ul>{points.map((point) => <li key={point.at}>
      {stamp(point.at)} · {metric(current.metric, point.value, result.currency)}
    </li>)}</ul></details>
  </section>;
}

function Facts({ facts }: { facts: [string, ReactNode][] }) {
  return <dl className="strategy-facts">{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>;
}

const detailSections = ['Overview', 'Variants', 'Performance', 'Trading History', 'Development'] as const;
function ResultSwitch({ value, change }: { value: StrategyQuery['mode']; change: (mode: StrategyQuery['mode']) => void }) {
  const { t } = useFormat();
  return <nav className="research-nav" aria-label={t('Result category')}>
    {resultModes.map((mode) => <button className="btn btn-small" key={mode} type="button"
      aria-pressed={value === mode} onClick={() => change(mode)}>{t(modeLabels[mode])}</button>)}
  </nav>;
}

function DetailCard({ title, children }: { title: string; children: ReactNode }) {
  return <section className="strategy-detail-card"><h4>{title}</h4>{children}</section>;
}

function DetailPerformance({ data, mode }: { data: Detail; mode: StrategyQuery['mode'] }) {
  const { t, label, stamp, money, number } = useFormat();
  const { entry } = data;
  const result = entry.result;
  const metrics = (keys: Metric[]): [string, ReactNode][] => keys.map((key) => [
    t(metricLabels[key]), <MetricValue item={entry} name={key} />,
  ]);
  if (!result) return <>
    <p>{t('No result is available for this category and period.')}</p>
    <HistoryChart series={data.history} result={null} />
  </>;
  return <div className="strategy-detail-stack">
    <p className="strategy-detail-context muted">
      {t(modeLabels[mode])} · {stamp(result.from)} – {stamp(result.to)} · {t('Synthetic data · Read-only')} · {t('Limited coverage')} · {t('Financial attribution')} {label(result.attribution)}
    </p>
    <div className="strategy-detail-kpis">
      {(['pnl', 'return', 'winRate', 'profitFactor'] as const).map((key) => <article className="portfolio-card" key={key}>
        <small>{t(metricLabels[key])}</small><strong><MetricValue item={entry} name={key} /></strong>
      </article>)}
    </div>
    <div className="strategy-detail-note">
      <strong>{t('Closed Trades')} · {result.metrics.trades === null ? t('Unavailable') : number.format(result.metrics.trades)}</strong>
      <DetailHint title={t('Interpreting trade statistics')}>
        {t('Win rate is the share of winning closed trades. Profit Factor divides winning amounts by absolute losing amounts. Results based on few trades have limited interpretive value.')}
      </DetailHint>
    </div>
    <HistoryChart series={data.history} result={result} />
    <div className="strategy-detail-columns">
      <DetailCard title={t('Trading statistics')}>
        <Facts facts={metrics(['trades', 'winRate', 'averageWin', 'averageLoss', 'holdingMinutes'])} />
      </DetailCard>
      <DetailCard title={t('Risk and costs')}>
        <Facts facts={metrics(['drawdown', 'sharpe', 'sortino', 'fees', 'slippage'])} />
      </DetailCard>
      <DetailCard title={t('Financial breakdown')}>
        <Facts facts={[...metrics(['realized', 'unrealized', 'pnl']), [t('Fee treatment'), label(result.costs)]]} />
        {result.metrics.unrealized === null && <p className="muted">{t('Unrealized P&L is unavailable. The attributed result retains its recorded scope.')}</p>}
      </DetailCard>
      <DetailCard title={t('Evaluation basis')}>
        <Facts facts={[
          [t('Evaluation period'), `${stamp(result.from)} – ${stamp(result.to)}`],
          [t('Validation sample'), label(result.sample)], [t('Currency'), result.currency],
          [t('Strategy capital'), result.capital === null ? <Missing reason="Strategy capital unavailable" /> : money(result.capital, result.currency)],
          [t('Return methodology'), label(result.methodology)], [t('Financial attribution'), label(result.attribution)],
          [t('Cost assumptions'), label(result.costs)],
        ]} />
        <details><summary>{t('Technical details')}</summary><p>{t('Dataset or snapshot')} <code>{result.dataset ?? t('Unavailable')}</code></p></details>
      </DetailCard>
    </div>
  </div>;
}

function OrderProgress({ filled, requested }: { filled: number | null; requested: number | null }) {
  const { t, number } = useFormat();
  return <div className="strategy-execution">
    <span>{filled === null ? '—' : number.format(filled)} / {requested === null ? '—' : number.format(requested)}</span>
    {filled !== null && requested !== null && requested > 0 && filled >= 0 && filled <= requested &&
      <progress aria-label={t('Order execution progress')} value={filled} max={requested}
        title={t('{{0}}% executed', number.format(100 * filled / requested))} />}
  </div>;
}

function DetailTrading({ trading, onDecision }: { trading: Detail['trading']; onDecision: Open }) {
  const { t, stamp, money } = useFormat();
  const counts = [
    ['signals', 'Associated signals'], ['orders', 'Linked orders'],
    ['filledOrders', 'Orders with execution evidence'], ['closedTrades', 'Attributed closed trades'],
  ] as const;
  const groups = [['signal', 'Associated signals'], ['order', 'Linked orders'], ['trade', 'Attributed closed trades']] as const;
  return <div className="strategy-detail-stack">
    <p className="strategy-detail-context muted">
      {t('Paper-Trading activity')} · {t('Synthetic data · Read-only')} · {t(trading.coverage === 'partial' ?
        'Partial attribution. Only explicitly linked records are shown.' : trading.coverage === 'unavailable' ?
          'No explicitly attributed trading history is available.' : 'Explicitly linked trading records')}
    </p>
    {trading.counts && <div className="strategy-detail-kpis">{counts.map(([key, title]) =>
      <article className="portfolio-card" key={key}><small>{t(title)}</small><strong>{trading.counts![key]}</strong></article>)}</div>}
    {trading.aggregateHasClosures && !trading.records.some((row) => row.kind === 'trade') &&
      <p className="strategy-detail-context muted">{t('Paper performance includes closed trades. Individual closing records have no explicit attribution here.')}</p>}
    {groups.map(([kind, title]) => {
      const records = trading.records.filter((row) => row.kind === kind);
      if (!records.length) return null;
      return <DetailCard title={t(title)} key={kind}>
        <table className="strategy-activity-table">
          <thead><tr>{['Timestamp', 'Symbol', 'Action', 'Status',
            ...(kind === 'order' ? ['Filled / requested', 'Recorded execution price'] : []),
            ...(kind === 'trade' ? ['Realized P&L'] : []), 'Decision'].map((heading) => <th key={heading} scope="col">{t(heading)}</th>)}</tr></thead>
          <tbody>{records.map((row) => <tr key={row.id}>
            <td>{stamp(row.at)}</td><td><strong>{row.symbol}</strong></td><td><Action action={row.action} /></td>
            <td><Tag kind={row.status} /></td>
            {kind === 'order' && <><td><OrderProgress filled={row.filled} requested={row.requested} /></td>
              <td>{row.price !== null && row.currency ? money(row.price, row.currency) : <Missing reason="Unavailable" />}</td></>}
            {kind === 'trade' && <td>{row.realized !== null && row.currency ? money(row.realized, row.currency) : <Missing reason="Unavailable" />}</td>}
            <td>{row.decisionId ? <button className="research-reference" type="button" onClick={() => onDecision(row.decisionId!)}>
              {t('Open linked decision')}</button> : <Missing reason="Unavailable" />}</td>
          </tr>)}</tbody>
        </table>
      </DetailCard>;
    })}
    {trading.records.some((row) => row.kind === 'order') && <p className="muted">
      {t('Order progress shows cumulative executed quantity against the request. Partial execution does not establish a closed trade.')}
    </p>}
  </div>;
}

const eventIcons = { hypothesis: '?', variant_created: '+', experiment: '◇', validation: '✓', acceptance: '≡', activation: '↗' } as const;

function DetailDevelopment({ data, onExperiment }: { data: Detail; onExperiment?: Open }) {
  const { t, label, stamp, prose } = useFormat();
  const [verified, setVerified] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!onExperiment) return;
    const controller = new AbortController();
    const refs = data.development.flatMap((event) => event.reference?.startsWith('experiment:') ? [event.reference] : []);
    void Promise.all(refs.map(async (id) => {
      try {
        const response = await fetch(`/api/tablet/research/experiments/${id}`, { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) return null;
        const result = experimentResponse.parse(await response.json());
        return result.resource === 'experiment' && result.id === id &&
          result.cycle.candidates.some((candidate) => candidate.id === result.focus && candidate.strategyId === data.entry.id) ? id : null;
      } catch { return null; }
    })).then((rows) => { if (!controller.signal.aborted) setVerified(new Set(rows.filter((row): row is string => row !== null))); });
    return () => controller.abort();
  }, [data, onExperiment]);
  const references = [...new Set(data.development.flatMap((event) => event.reference?.startsWith('experiment:') ? [event.reference] : []))];
  const events = (items: Detail['development']) => <ol className="strategy-timeline">
    {items.map((event, index) => <li key={index}>
      <span className="strategy-event-icon" aria-hidden="true">{eventIcons[event.kind]}</span>
      <div>
        <div className="strategy-event-heading"><strong>{label(event.kind)}</strong>
          {event.at && <time dateTime={event.at}>{stamp(event.at)}</time>}</div>
        {prose(event.note, event.noteDe) && <p>{prose(event.note, event.noteDe)}</p>}
        {event.reference && <>
          {event.reference.startsWith('experiment:') && <p>{verified.has(event.reference) && onExperiment ?
            <button type="button" className="research-reference" onClick={() => onExperiment(event.reference!)}>{t('Experiment {{0}}', references.indexOf(event.reference) + 1)}</button> :
            t('Experiment {{0}}', references.indexOf(event.reference) + 1)}</p>}
          <details><summary>{t('Technical details')}</summary><code>{event.reference}</code></details>
        </>}
      </div>
    </li>)}
  </ol>;
  const dated = data.development.filter((event) => event.at !== null);
  const undated = data.development.filter((event) => event.at === null);
  return <>
    <p className="strategy-detail-context muted">{data.developmentCoverage === 'partial' ? t('Incomplete documented development history') :
      t('No documented development history is available.')}</p>
    {!!dated.length && events(dated)}
    {!!undated.length && <DetailCard title={t('Undated development records')}>{events(undated)}</DetailCard>}
  </>;
}

function StrategyDetails({ data, mode, changeMode, loading, open, onDecision, onExperiment }: {
  data: Detail; mode: StrategyQuery['mode']; changeMode: (mode: StrategyQuery['mode']) => void;
  loading: boolean; open: Open; onDecision: Open; onExperiment?: Open;
}) {
  const { t, label, stamp, prose } = useFormat();
  const [section, setSection] = useState<(typeof detailSections)[number]>('Overview');
  const { entry, family, profile, profileDe } = data;
  const relatedFamily = family && entry.familyId === family.id ? family : null;
  const showResults = (section === 'Performance' && (entry.hasPerformance ?? !!entry.result)) ||
    (section === 'Variants' && data.variants.some((variant) => variant.hasPerformance ?? !!variant.result));
  const familyName = relatedFamily ? <button type="button" className="research-reference" onClick={() => open(relatedFamily.id)}>
    {relatedFamily.name}</button> : entry.kind === 'family' ? entry.name : t('Unavailable');
  const changeSection = (next: (typeof detailSections)[number], button: HTMLButtonElement) => {
    setSection(next);
    button.closest('.strategy-detail-scroll')?.scrollTo({ top: 0 });
  };
  return <>
    <header className="strategy-detail-title">
      <div>
        <small>{label(entry.kind)} · {label(entry.category)}{entry.version && ` · ${t('Version')} ${entry.version}`}</small>
        <h3>{entry.name}</h3>
        {relatedFamily && <p>{t('Strategy family')} · {familyName}</p>}
      </div>
      <span className="research-badge">{t('Synthetic data · Read-only')}</span>
      <div className="strategy-detail-status">
        {entry.activation !== 'not_applicable' && <span>{t('Recorded activation')} <Status state={entry.activation} /></span>}
        {entry.validation !== 'not_applicable' && <span>{t('Validation status')} <Status state={entry.validation} /></span>}
        {entry.experimentalClassification === true && <span className="strategy-status">{t('Experimental classification')}</span>}
      </div>
    </header>
    <div className="strategy-detail-navigation">
      <nav className="research-nav" aria-label={t('Strategy detail sections')}>
        {detailSections.map((key) => <button key={key} type="button" className="btn btn-small"
          aria-pressed={section === key} onClick={(event) => changeSection(key, event.currentTarget)}>{t(key)}</button>)}
      </nav>
      {showResults && <ResultSwitch value={mode} change={changeMode} />}
    </div>
    {loading && section !== 'Trading History' ? <p role="status">{t('Loading strategy details…')}</p> : <section className="strategy-detail-stack">
      {section === 'Overview' && <>
        <DetailCard title={t('Trading idea and operating principle')}>
          <p>{prose(profile?.idea, profileDe?.idea) ?? prose(data.description, data.descriptionDe) ?? t('No approved strategy description is available.')}</p>
          {profile && <Facts facts={[
            [t('Intended horizon'), prose(profile.horizon, profileDe?.horizon)],
            [t('Strategy objective'), prose(profile.objective, profileDe?.objective)],
          ]} />}
        </DetailCard>
        <div className="strategy-detail-columns">
          <DetailCard title={t('Entry Principle')}><p>{prose(profile?.entryPrinciple, profileDe?.entryPrinciple) ?? t('Unavailable')}</p></DetailCard>
          <DetailCard title={t('Exit Principle')}><p>{prose(profile?.exitPrinciple, profileDe?.exitPrinciple) ?? t('Unavailable')}</p></DetailCard>
        </div>
        {entry.kind === 'variant' && <DetailCard title={t('Variant characteristics')}><p>{prose(profile?.difference, profileDe?.difference) ?? t('Unavailable')}</p></DetailCard>}
        <DetailCard title={t('Strategy metadata')}>
          <Facts facts={[
            [t('Strategy family'), familyName], [t('Record kind'), label(entry.kind)], [t('Strategy type'), label(entry.category)],
            [t('Version'), entry.version ?? t('Unavailable')], [t('Recorded activation'), <Status state={entry.activation} />],
            [t('Validation status'), <Status state={entry.validation} />], [t('Acceptance'), <Status state={entry.acceptance} />],
            [t('Execution mode'), label(data.execution)], [t('Status timestamp'), stamp(data.statusAt)],
            ...(entry.experimentalClassification === true ? [[t('Classification'), t('Experimental classification')] as [string, ReactNode]] : []),
          ]} />
          <div className="strategy-detail-note"><p className="muted">{t('Registry and producer states do not establish current execution.')}</p>
            <DetailHint title={t('About strategy statuses')}>
              {t('Experimental classification, validation, approval, runtime admission and recorded fills are separate. A fill does not change the experimental classification.')}
            </DetailHint>
          </div>
          <details><summary>{t('Technical details')}</summary><p>{t('Public identifier')} <code>{entry.id}</code></p></details>
        </DetailCard>
      </>}
      {section === 'Variants' && (data.variants.length ? <DetailCard title={t('Related variants')}>
        <p>{t('Strategy family')} · {familyName}</p>
        <p className="muted">{t('A shared family does not establish comparable results. Period, capital, currency, costs and evaluation scope can differ.')}</p>
        <SummaryTable items={data.variants} open={open} selectedId={entry.id} notes={data.variantNotes} />
      </DetailCard> : <p>{t('No explicitly related variants are available.')}</p>)}
      {section === 'Performance' && <DetailPerformance data={data} mode={mode} />}
      {section === 'Trading History' && <DetailTrading trading={data.trading} onDecision={onDecision} />}
      {section === 'Development' && <DetailDevelopment data={data} onExperiment={onExperiment} />}
    </section>}
  </>;
}

export function StrategyCatalog({ onDecision, onExperiment, target }: { onDecision: Open; onExperiment?: Open; target?: string }) {
  const { t, label, stamp } = useFormat();
  const [query, setQuery] = useState(defaults);
  const [search, setSearch] = useState(query.search);
  const [advanced, setAdvanced] = useState(false);
  const [selected, setSelected] = useState<string>();
  useEffect(() => { if (target) setSelected(target); }, [target]);
  const [detailMode, setDetailMode] = useState<StrategyQuery['mode']>('paper');
  const advancedId = useId();
  const overview = useRef<HTMLDivElement>(null);
  const detailHeader = useRef<HTMLButtonElement>(null);
  const scroll = useRef(0);
  const listState = useStrategyRequest(`${base}?${new URLSearchParams(query)}`);
  const detailUrl = selected ? `${base}/${selected}?${new URLSearchParams({ mode: detailMode, period: query.period })}` : null;
  const detailState = useStrategyRequest(detailUrl, true);
  const data = listState?.data?.resource === 'strategies' ? listState.data : undefined;
  const detail = detailState?.data?.resource === 'strategy' && detailState.data.strategy.entry.id === selected ?
    detailState.data.strategy : undefined;
  const kind = (query.kind || 'variant') as Kind;
  const financial = kind === 'variant' || (kind !== 'family' && (data?.hasPerformance ?? false));
  const appliedOrder: SortOrder = data?.sortRestricted ? { sort: 'name', direction: 'asc' } : query;
  const advancedCount = kind === 'family' ? 0 :
    Number(!!query.category) + Number(!!query.validation) + Number(!!query.availability) + Number(query.period !== 'all');

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery((value) => value.search === search ? value : { ...value, search, cursor: '' }), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  function update<K extends keyof StrategyQuery>(key: K, value: StrategyQuery[K]) {
    setQuery((previous) => ({ ...previous, search, cursor: '', [key]: value }));
  }
  function chooseKind(next: Kind) {
    if (kind === next) return;
    setAdvanced(false);
    setQuery({ ...defaults, mode: query.mode, search, kind: next });
  }
  function setSort(sort: StrategyQuery['sort']) {
    setQuery((previous) => ({ ...previous, search, cursor: '', sort,
      direction: appliedOrder.sort === sort ? appliedOrder.direction === 'asc' ? 'desc' : 'asc' :
        sort === 'name' ? 'asc' : 'desc',
    }));
  }
  function reset() {
    setSearch('');
    setQuery({ ...defaults, mode: query.mode, kind, sort: query.sort, direction: query.direction });
  }
  function open(id: string) {
    if (!selected) {
      scroll.current = dashboardScrollOwner(overview.current)?.scrollTop ?? 0;
      setDetailMode(query.mode);
    }
    setSelected(id);
    requestAnimationFrame(() => detailHeader.current?.focus());
  }
  function back() {
    setSelected(undefined);
    requestAnimationFrame(() => {
      dashboardScrollOwner(overview.current)?.scrollTo(0, scroll.current);
      overview.current?.focus({ preventScroll: true });
    });
  }
  function filter<K extends keyof StrategyQuery>(key: K, title: string, values: readonly StrategyQuery[K][], all = false) {
    const options: [string, string][] = values.map((value) => [value, label(value)]);
    if (all) options.unshift(['', t('All')]);
    return <Select name={key} title={t(title)} value={query[key]} options={options} change={(value) => update(key, value as StrategyQuery[K])} />;
  }

  return <div className="strategy-view">
    <div className="strategy-scroll" ref={overview} hidden={!!selected} tabIndex={-1}>
      {data && <StrategyKpis counts={data.counts} evidence={data.kpiEvidence} />}
      <div className="strategy-navigation">
        <nav className="research-nav" aria-label={t('Catalog views')}>
          {views.map(([key, caption]) => <button className="btn btn-small" key={key} type="button"
            aria-pressed={kind === key} onClick={() => chooseKind(key)}>{t(caption)}</button>)}
        </nav>
        {financial && <ResultSwitch value={query.mode} change={(mode) => update('mode', mode)} />}
      </div>
      <details className="strategy-coverage"><summary>{t('Data coverage')}{data && ` · ${stamp(data.observedAt)}`}</summary>
        <p>{t('Synthetic data · Read-only')}</p>
        <p>{t('Periods include complete evaluation windows. Paper and backtest results are separate. Historical returns do not predict future results.')}</p>
      </details>
      <div className="strategy-controls strategy-toolbar">
        <label className="research-search"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor">
          <circle cx="10" cy="10" r="6" /><path d="m15 15 5 5" />
        </svg><input aria-label={t('Search strategies')} placeholder={t('Search strategies')} type="search" maxLength={80} value={search}
          onChange={(event) => setSearch(event.currentTarget.value)} /></label>
        {kind === 'family' ? filter('category', 'Strategy type', strategyCategories, true) :
          filter('activation', kind === 'producer' ? 'Producer status' : kind === 'runtime' ? 'Registration status' : 'Recorded activation',
            kind === 'variant' ? ['experimental', 'inactive', 'unknown'] :
              activationStates.filter((state) => kind === 'producer' ? ['enabled', 'paused', 'unknown'].includes(state) :
                ['registered', 'inactive', 'unknown'].includes(state)), true)}
        {kind !== 'family' && <button className="btn btn-small" type="button" aria-expanded={advanced} aria-controls={advancedId}
          onClick={() => setAdvanced(!advanced)}>{t('Advanced filters')}{advancedCount > 0 && ` (${advancedCount})`}</button>}
        <button className="btn btn-small" type="button" onClick={reset}>{t('Reset filters')}</button>
      </div>
      <div id={advancedId} hidden={!advanced}>
        <div className="strategy-controls strategy-advanced">
          {kind !== 'family' && filter('category', 'Strategy type', strategyCategories, true)}
          {kind === 'variant' && filter('validation', 'Validation status', validationStates.filter((state) => state !== 'not_applicable'), true)}
          {kind !== 'family' && filter('availability', 'Performance availability', ['available', 'unavailable'], true)}
          {kind !== 'family' && filter('period', 'Recorded period', strategyPeriods)}
        </div>
      </div>
      {!listState && <p role="status">{t('Loading strategies…')}</p>}
      {listState && !data && <p role="alert">{t('Strategy catalog unavailable')}</p>}
      {data && <>
        <p className="muted">{t(data.total === 1 ? '{{0}} matching record' : '{{0}} matching records', data.total)}</p>
        {data.sortRestricted && <p role="status">{t('Results use different comparison contexts. Showing name order.')}</p>}
        {financial && <div className="strategy-compact-sort">
          <Select name="sort" title={t('Sort by')} value={appliedOrder.sort}
            options={ [['name', t('Strategy name')], ...strategyMetrics.map((key): [string, string] => [key, t(metricLabels[key])])] }
            change={(value) => setSort(value as StrategyQuery['sort'])} />
          <button type="button" className="btn btn-small" onClick={() => setSort(appliedOrder.sort)}>
            {t(appliedOrder.direction === 'asc' ? 'Ascending' : 'Descending')}
          </button>
          <small>{t('Open a strategy to see all metrics.')}</small>
        </div>}
        {data.items.length ? <SummaryTable items={data.items} open={open} kind={kind} financial={financial} order={appliedOrder} sort={setSort} /> :
          <p>{t('No matching strategies.')}</p>}
        <div className="strategy-controls">
          {query.cursor && <button type="button" className="btn btn-small" onClick={() => update('cursor', '')}>{t('First page')}</button>}
          {data.nextCursor && <button type="button" className="btn btn-small" onClick={() => update('cursor', data.nextCursor!)}>{t('Next page')}</button>}
        </div>
        {financial && <Comparison data={data} open={open} />}
      </>}
    </div>
    {selected && <div className="strategy-scroll strategy-detail-scroll" key={selected}>
      <button ref={detailHeader} type="button" className="btn btn-small" onClick={back}>{t('Back to Strategy Overview')}</button>
      {detail ? <StrategyDetails data={detail} mode={detailMode} changeMode={setDetailMode} loading={detailState?.url !== detailUrl} onExperiment={onExperiment}
        open={open} onDecision={onDecision} /> :
        detailState?.url === detailUrl ? <p role="alert">{t('Strategy details unavailable')}</p> :
          <p role="status">{t('Loading strategy details…')}</p>}
    </div>}
  </div>;
}
