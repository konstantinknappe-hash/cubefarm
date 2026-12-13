import { createContext, useCallback, useContext, useId, useState, type ReactNode } from 'react';
import { historyWindows, type StatusHistory, type StatusSnapshot } from '../../../../../shared/tabletSystemStatus';
import { AnchoredStrategyInfo, InfoButton } from '../StrategyCatalog';
import { useStatusLocale } from './statusLocale';
import { elapsedSeconds } from './tradingSafetyData';

export type StatusView = 'overview' | 'trading' | 'agents' | 'data' | 'diagnostics';
export type StatusTarget = { view: StatusView; section?: string; record?: string; investigation?: 'checklist-warnings' };
export const checklistWarningsTarget: StatusTarget = { view: 'diagnostics', section: 'checks', investigation: 'checklist-warnings' };
export type StatusNavigate = (target: StatusTarget) => void;
export type ViewProps = { data: StatusSnapshot; target: StatusTarget; navigate: StatusNavigate };

type Popover = { id: string; label: string; content: string; button: HTMLButtonElement; active?: string };
const InfoContext = createContext<{ open: Popover | null; toggle: (next: Popover) => void }>({ open: null, toggle: () => undefined });

export function StatusInfoProvider({ children, active }: { children: ReactNode; active: string }) {
  const [open, setOpen] = useState<Popover | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const toggle = useCallback((next: Popover) => setOpen((old) => old?.id === next.id && old.active === active ? null : { ...next, active }), [active]);
  const selected = open?.active === active ? open : null;
  return <InfoContext.Provider value={{ open: selected, toggle }}>
    {children}
    {selected && <AnchoredStrategyInfo button={selected.button} close={close} id={selected.id} label={selected.label}>{selected.content}</AnchoredStrategyInfo>}
  </InfoContext.Provider>;
}

export function Hint({ title, text }: { title: string; text: string }) {
  const { t } = useStatusLocale();
  const id = useId();
  const { open, toggle } = useContext(InfoContext);
  return <InfoButton label={`${t('Information')}: ${t(title)}`} open={open?.id === id} controls={id}
    toggle={(button) => toggle({ id, label: t(title), content: t(text), button })} />;
}

const tone: Record<string, string> = {
  'Conflicting evidence': 'warn', 'Entry permission unconfirmed': 'warn',
  passed: 'good', allowed: 'good', ready: 'good', recent: 'blue', claimed: 'blue', info: 'blue',
  'expected-inactivity': 'blue', stale: 'warn', warning: 'warn', deferred: 'warn', paused: 'warn', throttled: 'warn',
  failed: 'bad', error: 'bad', blocked: 'bad', 'retrieval-failed': 'bad', 'entry-blocked': 'bad',
};

export function Badge({ value }: { value: string }) {
  const { label } = useStatusLocale();
  return <span className={`status-badge status-tone-${tone[value] ?? 'neutral'}`}>{label(value)}</span>;
}

export function Card({ title, value, caption, info, onOpen, state }: {
  title: string; value: ReactNode; caption?: ReactNode; info: string; onOpen?: () => void; state?: string;
}) {
  const { t } = useStatusLocale();
  return <article className="portfolio-card status-card">
    <div className="status-card-label">{t(title)} <Hint title={title} text={info} /></div>
    <div className={`status-value ${state ? `status-tone-${tone[state] ?? 'neutral'}` : ''}`}>
      {onOpen ? <button className="status-link" type="button" aria-label={t(title) + ': ' + value} onClick={onOpen}>{value}<span aria-hidden="true"> ↗</span></button> : value}
    </div>
    {caption && <div className="status-meta">{caption}</div>}
  </article>;
}

export function Panel({ title, children, info, id, action }: { title: string; children: ReactNode; info?: string; id?: string; action?: ReactNode }) {
  const { t } = useStatusLocale();
  return <section className="status-panel" id={id} tabIndex={id ? -1 : undefined}>
    <header className="status-panel-head"><h3>{t(title)} {info && <Hint title={title} text={info} />}</h3>{action}</header>
    {children}
  </section>;
}

export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  const { t } = useStatusLocale();
  return <dl className="status-facts">{rows.map(([key, value]) => <div key={key}><dt>{t(key)}</dt><dd>{value ?? t('Unavailable')}</dd></div>)}</dl>;
}

export function Detail({ title, reference, children, close }: { title: string; reference?: string; children: ReactNode; close: () => void }) {
  const { t } = useStatusLocale();
  const heading = useId();
  return <aside className="status-detail" aria-labelledby={heading}>
    <header><div><h4 id={heading}>{t(title)}</h4>{reference && <span className="status-meta">{shortId(reference)}</span>}</div>
      <button type="button" className="btn btn-small" onClick={close}>{t('Close details')}</button></header>
    {children}
  </aside>;
}

export const shortId = (id: string) => id.split(':').at(-1) ?? id;
export const secondsBetween = elapsedSeconds;

export function Fresh({ observation, asOf }: {
  observation: StatusSnapshot['trading']['heartbeat']; asOf: string;
}) {
  const { age, stamp } = useStatusLocale();
  return <><Badge value={observation.state} /> {observation.at && <span className="status-meta">{stamp(observation.at)} · {age(secondsBetween(observation.at, asOf))}</span>}</>;
}

export function Select({ label, value, options, onChange }: {
  label: string; value: string; options: [string, string][]; onChange: (value: string) => void;
}) {
  const { t } = useStatusLocale();
  return <label className="status-filter">{t(label)}<select aria-label={t(label)} value={value} onChange={(event) => onChange(event.currentTarget.value)}>
    {options.map(([id, name]) => <option key={id} value={id}>{t(name)}</option>)}
  </select></label>;
}

type Cell<Row> = { name: string; value: (row: Row) => string | number | null; render?: (row: Row) => ReactNode };
export function Catalog<Row extends { id: string }>({ rows, columns, selected, select, filter, scope, summary, coverage, filtered = false, search = true, pageSize = 5, defaultSort = 0, descending = false }: {
  rows: Row[]; columns: Cell<Row>[]; selected?: string; select?: (id: string) => void;
  filter?: ReactNode; scope?: string; summary?: ReactNode; coverage?: string; filtered?: boolean; search?: boolean; pageSize?: number; defaultSort?: number | null; descending?: boolean;
}) {
  const { t, count } = useStatusLocale();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState({ column: defaultSort, descending });
  const source = sort.column === null ? undefined : columns[sort.column];
  const matching = rows.filter((row) => [row.id, ...columns.map((col) => col.value(row))].some((value) =>
    String(value).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())));
  const ordered = source ? matching.toSorted((a, b) => {
    const left = source.value(a), right = source.value(b);
    if (left === null || right === null) return Number(left === null) - Number(right === null) || a.id.localeCompare(b.id);
    const comparison = typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right));
    return (sort.descending ? -comparison : comparison) || a.id.localeCompare(b.id);
  }) : matching;
  // An upstream filter changes the row set. Keep the saved user's search and sort, and start the new set at its first page.
  const signature = JSON.stringify(rows.map((row) => row.id));
  const [previous, setPrevious] = useState(signature);
  if (signature !== previous) { setPrevious(signature); setPage(0); }
  const current = Math.min(page, Math.max(0, Math.ceil(ordered.length / pageSize) - 1));
  const from = current * pageSize;
  return <>
    {(filter || search) && <div className="status-filters">
      {search && <label className="status-filter">{t('Search')}<input type="search" maxLength={70} value={query} onChange={(event) => { setQuery(event.currentTarget.value); setPage(0); }} /></label>}
      {filter}
    </div>}
    <p className="status-meta">{summary ?? <>{scope && <>{t(scope)} · </>}{coverage === 'unavailable' ? t('Unavailable') : <>{t('Count')} {count(ordered.length)}</>}</>}
      {ordered.length > pageSize && <> · {count(from + 1)}–{count(Math.min(from + pageSize, ordered.length))}</>}</p>
    {ordered.length > 0 ? <div className="status-table-scroll"><table className="status-table">
      <thead><tr>{columns.map((column, i) => <th key={column.name} scope="col" aria-sort={sort.column === i ? sort.descending ? 'descending' : 'ascending' : 'none'}>
        <button type="button" onClick={() => { setSort({ column: i, descending: sort.column === i && !sort.descending }); setPage(0); }}>
          {t(column.name)} <span aria-hidden="true">{sort.column === i ? sort.descending ? '↓' : '↑' : '↕'}</span>
        </button>
      </th>)}</tr></thead>
      <tbody>{ordered.slice(from, from + pageSize).map((row) => <tr key={row.id} className={selected === row.id ? 'status-selected' : undefined}>
        {columns.map((column, i) => <td key={column.name} data-label={t(column.name)}>{i === 0 && select ?
          <button type="button" aria-pressed={selected === row.id} className="status-link" onClick={() => select(row.id)}>{column.render?.(row) ?? column.value(row)}</button> :
          column.render?.(row) ?? column.value(row)}</td>)}
      </tr>)}</tbody>
    </table></div> : <p className="status-empty">{t(coverage === 'unavailable' ? 'Collection unavailable' : rows.length || query || filtered ? 'No matching records' :
      coverage === 'complete' ? 'Verified empty collection' : 'No retained records')}</p>}
    {ordered.length > pageSize && <nav className="status-pagination" aria-label={t('Page size')}>
      <button className="btn btn-small" type="button" disabled={current === 0} onClick={() => setPage(current - 1)}>{t('Previous page')}</button>
      <button className="btn btn-small" type="button" disabled={from + pageSize >= ordered.length} onClick={() => setPage(current + 1)}>{t('Next page')}</button>
    </nav>}
  </>;
}

const windowLabels = ['24 hours', '7 days', '30 days'] as const;
export function HistoryWindow({ value, change }: { value: StatusHistory['window']; change: (value: StatusHistory['window']) => void }) {
  return <Select label="Time window" value={value} options={historyWindows.map((id, i) => [id, windowLabels[i]])}
    onChange={(id) => change(historyWindows.find((window) => window === id) ?? '24h')} />;
}

export function history(data: StatusSnapshot, domain: StatusHistory['domain'], window: StatusHistory['window'], backend: StatusHistory['backend'] = null) {
  return data.histories.find((series) => series.domain === domain && series.window === window && series.backend === backend);
}

export function HistoryChart({ series, names }: { series: StatusHistory | undefined; names: [string, string, string] }) {
  const { t, stamp, short, count } = useStatusLocale();
  const [selected, setSelected] = useState<string>();
  const heading = useId();
  if (!series) return <p>{t('Unavailable')}</p>;
  const active = series.buckets.find((bucket) => bucket.from === selected);
  const max = Math.max(1, ...series.buckets.flatMap((bucket) => bucket.counts ?? []));
  const description = (bucket: StatusHistory['buckets'][number]) =>
    `${stamp(bucket.from)} – ${stamp(bucket.to)} · ${bucket.counts ? bucket.counts.map((n, i) => `${t(names[i])}: ${count(n)}`).join(' · ') : t('Unobserved bucket')}`;
  return <figure className="status-chart" data-domain={series.domain} aria-labelledby={heading}>
    <figcaption id={heading} className="status-meta">{stamp(series.from)} – {stamp(series.to)} · <Badge value={series.coverage} /> {series.truncated && t('History is bounded')}</figcaption>
    <div className="status-chart-body">
      <div className="status-chart-axis"><span>{t('Recorded count')}</span><span>{count(max)}</span><span>0</span></div>
      <div className="status-chart-buckets" style={{ gridTemplateColumns: `repeat(${series.buckets.length}, minmax(0, 1fr))` }}>
        {series.buckets.map((bucket) => <div className="status-chart-bucket" key={bucket.from}>
          <button type="button" className={bucket.counts ? 'status-bars' : 'status-bars status-bars-missing'}
            title={description(bucket)} aria-label={description(bucket)} aria-pressed={active?.from === bucket.from}
            onFocus={() => setSelected(bucket.from)} onMouseEnter={() => setSelected(bucket.from)} onClick={() => setSelected(bucket.from)}>
            {bucket.counts?.map((value, i) => <span aria-hidden="true" key={names[i]} className={`status-bar status-series-${i}`}
              style={{ height: `${value / max * 100}%` }} data-zero={value === 0} />)}
            {!bucket.counts && <span aria-hidden="true">—</span>}
          </button>
          <span>{short(bucket.from, series.window === '24h')}</span>
        </div>)}
      </div>
    </div>
    <ul className="status-legend">{names.map((name, i) => <li key={name}><span className={`status-series-${i}`} />{t(name)}</li>)}
      <li><span className="status-legend-missing" />{t('Unobserved bucket')}</li></ul>
    {active && <div role="status" className="status-chart-caption">{description(active)}</div>}
    <div className="status-meta">{t('Retained records in window')}: {count(series.recordCount)} · {t('Coverage starts')}: {stamp(series.coveredFrom)}</div>
  </figure>;
}
