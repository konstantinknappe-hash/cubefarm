import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  researchActions, researchOutcomes, researchQuery, researchResponse, researchSources,
  type ResearchEntry, type ResearchQuery, type ResearchResponse,
} from '../../../../shared/tabletResearch';
import { useTabletLocale } from '../tabletLocale';
import './trading-theme.css';
import './research.css';
import { Action, actionText, useResearchFormat } from './researchPresentation';
import { ResearchTraceView } from './ResearchTrace';
import { StrategyCatalog } from './StrategyCatalog';
import { ExperimentCatalog } from './ExperimentCatalog';
import { ResearchInsights } from './ResearchInsights';

const sections = ['Decision Feed', 'Strategies', 'Experiments', 'Research'] as const;
type Feed = Extract<ResearchResponse, { resource: 'list' }>;
type TraceReply = Extract<ResearchResponse, { resource: 'detail' }>;
const base = '/api/tablet/research/decisions';

async function request(path: string, signal: AbortSignal) {
  const response = await fetch(path, { signal, cache: 'no-store' });
  if (!response.ok) throw new Error(String(response.status));
  const payload = researchResponse.parse(await response.json());
  if (payload.mode !== 'fixture') throw new Error('403');
  return payload;
}

const defaults = researchQuery.parse({});

function Filters({ submit }: { submit: (query: ResearchQuery) => void }) {
  const { t, label } = useResearchFormat();
  const [values, setValues] = useState(defaults);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const apply = (next: ResearchQuery) => {
    const checked = researchQuery.safeParse(next);
    if (checked.success) submit(checked.data);
  };
  const change = ({ currentTarget }: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const next = { ...values, [currentTarget.name]: currentTarget.value };
    setValues(next);
    if (timer.current) clearTimeout(timer.current);
    if (currentTarget.tagName === 'INPUT') timer.current = setTimeout(() => apply(next), 350);
    else apply(next);
  };
  const active = [
    values.source && `${t('Source type')}: ${label(values.source)}`,
    values.actor.trim() && `${t('Desk or producer')}: ${values.actor.trim()}`,
    values.outcome && `${t('Recorded outcome')}: ${label(values.outcome)}`,
    values.symbol.trim() && `${t('Exact symbol')}: ${values.symbol.trim()}`,
  ].filter(Boolean);
  return <form className="portfolio-filters research-filters" onSubmit={(event) => {
    event.preventDefault();
    if (timer.current) clearTimeout(timer.current);
    apply(values);
  }}>
    <label className="research-search"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor">
      <circle cx="10" cy="10" r="6" /><path d="m15 15 5 5" />
    </svg><input name="search" type="search" aria-label={t('Search symbols or titles')}
      placeholder={t('Search symbols or titles')} maxLength={80} value={values.search} onChange={change} /></label>
    <select name="range" aria-label={t('Recorded period')} value={values.range} onChange={change}>
      <option value="1d">{t('1 day')}</option><option value="7d">{t('7 days')}</option><option value="30d">{t('30 days')}</option>
    </select>
    <select name="action" aria-label={t('Decision action')} value={values.action} onChange={change}>
      <option value="">{t('All actions')}</option>
      {researchActions.map((key) => <option key={key} value={key}>{actionText(key)}</option>)}
    </select>
    <details className="research-advanced"><summary className="btn btn-small" title={active.join(' · ') || undefined}>
      {t('Advanced filters')}{active.length > 0 && ` (${active.length})`}</summary>
      <div className="research-advanced-fields">
        <label>{t('Source type')}<select name="source" value={values.source} onChange={change}><option value="">{t('All sources')}</option>
          {researchSources.map((key) => <option key={key} value={key}>{label(key)}</option>)}
        </select></label>
        <label>{t('Desk or producer')}<input name="actor" maxLength={80} value={values.actor} onChange={change} /></label>
        <label>{t('Recorded outcome')}<select name="outcome" value={values.outcome} onChange={change}><option value="">{t('All outcomes')}</option>
          {researchOutcomes.map((key) => <option key={key} value={key}>{label(key)}</option>)}
        </select></label>
        <label>{t('Exact symbol')}<input name="symbol" maxLength={80} value={values.symbol} onChange={change} /></label>
      </div>
    </details>
    <button className="btn btn-small" type="button" onClick={() => {
      if (timer.current) clearTimeout(timer.current);
      setValues(defaults);
      submit(defaults);
    }}>{t('Reset filters')}</button>
  </form>;
}

function Entry({ item, selected, select }: { item: ResearchEntry; selected: boolean; select: () => void }) {
  const { t, stamp, label, deskLabel } = useResearchFormat();
  const { locale } = useTabletLocale();
  const at = new Date(item.at);
  const title = item.title ?? label(item.kind);
  return <button type="button" className="research-entry" aria-pressed={selected} onClick={select}>
    <span className="research-entry-line"><strong>{item.symbols.join(', ') || t('Symbol unavailable')}</strong>
      {item.action && <Action action={item.action} />}
      <time dateTime={item.at} title={stamp(item.at)}>{new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(at)}</time>
    </span>
    <span className="research-entry-title" title={title}>{title}</span>
    <small>{[...item.sourceTypes.map(label), deskLabel(item.desk) ?? item.producer].filter(Boolean).join(' · ') || t('Not recorded')}</small>
    <span className="research-entry-line">
      <span className="research-outcome" data-status={item.outcome}>{label(item.outcome)}
        {item.kind !== 'analyst' && ` · ${label(item.kind)}`}
      </span>
      <time dateTime={item.at}>{new Intl.DateTimeFormat(locale, { dateStyle: 'short' }).format(at)}</time>
    </span>
  </button>;
}

function DecisionFeed({ initialDecision = null }: { initialDecision?: string | null }) {
  const { t, stamp, number, label } = useResearchFormat();
  const [query, setQuery] = useState(() => researchQuery.parse({}));
  const [feed, setFeed] = useState<Feed | null>(null);
  const [items, setItems] = useState<ResearchEntry[]>([]);
  const [selected, setSelected] = useState<string | null>(initialDecision);
  const [detail, setDetail] = useState<TraceReply | null>(null);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [loading, setLoading] = useState(true);
  const detailPane = useRef<HTMLDivElement>(null);
  const listRequest = useRef<AbortController | null>(null);
  const detailRequest = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    listRequest.current = controller;
    request(`${base}?${new URLSearchParams(query)}`, controller.signal).then((value) => {
      if (value.resource !== 'list') throw new Error();
      if (controller.signal.aborted) return;
      setFeed(value);
      setItems((previous) => query.cursor ? [...previous, ...value.items] : value.items);
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message === '403' ? 'Research access unavailable' : 'Decision feed unavailable');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query]);
  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    detailRequest.current = controller;
    request(`${base}/${selected}`, controller.signal).then((value) => {
      if (value.resource !== 'detail') throw new Error();
      if (!controller.signal.aborted) setDetail(value);
    }).catch(() => { if (!controller.signal.aborted) setDetailError('Decision details unavailable'); });
    return () => controller.abort();
  }, [selected]);
  useEffect(() => {
    const pane = detailPane.current;
    if (detail && pane && getComputedStyle(pane).overflowY !== 'auto') {
      pane.scrollIntoView({ block: 'start' });
    }
  }, [detail]);
  const change = (next: ResearchQuery) => {
    if (!error && new URLSearchParams(next).toString() === new URLSearchParams(query).toString()) return;
    listRequest.current?.abort();
    setError(''); setLoading(true); setQuery(next);
    if (!next.cursor) {
      detailRequest.current?.abort();
      setFeed(null); setItems([]); setSelected(null); setDetail(null); setDetailError('');
    }
  };
  const select = (id: string) => {
    if (id === selected) return;
    detailRequest.current?.abort();
    if (detailPane.current) detailPane.current.scrollTop = 0;
    setDetail(null); setDetailError(''); setSelected(id);
  };
  const metrics = [['decisions', 'Recorded decisions'], ['signals', 'Generated signals'],
    ['ordersWithEvidence', 'Orders with execution evidence'], ['holds', 'HOLD decisions']] as const;
  return <>
    {feed && <>
      <details className="research-coverage"><summary>{t(feed.limited ? 'Limited coverage' : 'Data coverage')}</summary><p>{t('Counts for the filtered recorded period')} · {stamp(feed.from)} – {stamp(feed.observedAt)}</p>
      {feed.limited && <p className="research-coverage">{t('Limited coverage. Counts reflect the available records.')}{' '}
        {Object.entries(feed.stores).filter(([, state]) => state !== 'available').map(([store, state]) =>
          <span key={store}>{t(({ analysts: 'Analysts', signals: 'Signals', orders: 'Orders', sources: 'Information sources' } as const)[store as keyof Feed['stores']])}
            {' · '}{state === 'unavailable' ? label('unavailable_store') : t('Limited coverage')}</span>)}
      </p>}</details>
      <div className="portfolio-kpis research-metrics">{metrics.map(([key, title]) =>
        <div className="portfolio-card" key={key}><span title={key === 'ordersWithEvidence' ? t('Includes orders with partial or complete recorded execution.') : undefined}>{t(title)}</span><strong>{number(feed.metrics[key])}</strong></div>)}</div>
    </>}
    <Filters submit={change} />
    {loading && <p role="status">{t('Loading decision feed…')}</p>}
    {error && <p role="alert">{t(error)} <button className="btn btn-small" type="button" onClick={() => change({ ...query })}>{t('Retry')}</button></p>}
    {!loading && !error && !items.length && <p role="status">{t('No matching decisions or signals.')}</p>}
    {!!items.length && <div className="research-split">
      <div className="research-list" aria-label={t('Recorded decisions')}>
        {items.map((item) => <Entry key={item.id} item={item} selected={selected === item.id} select={() => select(item.id)} />)}
        {feed?.nextCursor && <button className="btn btn-small" disabled={loading} type="button"
          onClick={() => change({ ...query, cursor: feed.nextCursor ?? '' })}>{t('Load more')}</button>}
      </div>
      <div ref={detailPane} className="research-details" aria-label={t('Decision details')}>
        {detail ? <ResearchTraceView key={detail.decision.entry.id} trace={detail.decision} /> : <p role="status">
          {t(detailError || (selected ? 'Loading decision details…' : 'Select an entry to inspect the recorded trace.'))}
        </p>}
      </div>
    </div>}
  </>;
}

export function TradingStrategies() {
  const { t, language } = useTabletLocale();
  const [section, setSection] = useState<(typeof sections)[number]>('Decision Feed');
  const [linkedDecision, setLinkedDecision] = useState<string | null>(null);
  const [visited, setVisited] = useState({ Strategies: false, Experiments: false });
  const [experimentTarget, setExperimentTarget] = useState<string>();
  const [strategyTarget, setStrategyTarget] = useState<string>();
  const [researchVisited, setResearchVisited] = useState(false);
  const [fromResearch, setFromResearch] = useState(false);
  const openExperiment = useCallback((id: string) => {
    setExperimentTarget(id);
    setVisited((value) => ({ ...value, Experiments: true }));
    setSection('Experiments');
  }, []);
  const openStrategy = (id: string) => {
    setStrategyTarget(id);
    setVisited((value) => ({ ...value, Strategies: true }));
    setSection('Strategies');
  };
  const returnToResearch = () => {
    setFromResearch(false);
    setLinkedDecision(null);
    setStrategyTarget(undefined);
    setExperimentTarget(undefined);
    setSection('Research');
  };
  return <div className={`phone-scroll trading-theme trading-portfolio research-page${section !== 'Decision Feed' ? ' strategy-page' : ''}`}>
    <header className="portfolio-header">
      <div><h2>{t('Strategies & Research')}</h2><p className="muted">{section === 'Research'
        ? language === 'de-DE' ? 'Forschungsrichtungen, Untersuchungen und Erkenntnisse im Überblick.'
          : 'Research directions, investigations and documented insights at a glance.'
        : section === 'Experiments'
        ? language === 'de-DE'
          ? 'Forschungszyklen, Backtests und die Validierung neuer Handelsstrategien im Überblick.'
          : 'Research cycles, backtests and the validation of new trading strategies at a glance.'
        : t(section === 'Strategies'
        ? 'An overview of trading strategies, variants and their performance.'
        : 'Review recorded decisions and the evidence linked to them.')}</p></div>
      <span className="research-badge">{t('Offline fixture access only')}</span>
    </header>
    <nav className="research-nav" aria-label={t('Research sections')}>{sections.map((key) =>
      <button key={key} type="button" className="btn btn-small" aria-pressed={section === key}
        onClick={() => {
          if (key !== section) setLinkedDecision(null);
          if (key === 'Research') setResearchVisited(true);
          if (key === 'Research' && fromResearch) { returnToResearch(); return; }
          setVisited((value) => ({
            ...value,
            Strategies: key === 'Strategies' || (value.Strategies && !!(experimentTarget || strategyTarget)),
            Experiments: value.Experiments || key === 'Experiments',
          }));
          setSection(key);
        }}>{t(key)}</button>)}</nav>
    {fromResearch && section !== 'Research' && <div><button className="btn btn-small" onClick={returnToResearch}>
      {language === 'de-DE' ? 'Zurück zu Research' : 'Back to Research'}
    </button></div>}
    {section === 'Decision Feed' && <DecisionFeed initialDecision={linkedDecision} />}
    {visited.Strategies && <div style={{ display: section === 'Strategies' ? 'contents' : 'none' }}>
      {section === 'Strategies' && strategyTarget && !fromResearch && <button className="btn btn-small" onClick={() => {
        setStrategyTarget(undefined);
        setSection('Experiments');
      }}>{t('Experiments')} ←</button>}
      <StrategyCatalog target={strategyTarget} onExperiment={openExperiment} onDecision={(id) => {
        setLinkedDecision(id);
        setStrategyTarget(undefined);
        setVisited((value) => ({ ...value, Strategies: false }));
        setSection('Decision Feed');
      }} />
    </div>}
    {visited.Experiments && <div style={{ display: section === 'Experiments' ? 'contents' : 'none' }}>
      <ExperimentCatalog target={experimentTarget} onStrategy={openStrategy} onReturn={() => {
        setExperimentTarget(undefined);
        setSection('Strategies');
      }} />
    </div>}
    {researchVisited && <div style={{ display: section === 'Research' ? 'contents' : 'none' }}>
      <ResearchInsights active={section === 'Research'} openTarget={({ target, id }) => {
        setFromResearch(true);
        if (target === 'strategy') openStrategy(id);
        else if (target === 'experiment') openExperiment(id);
        else { setLinkedDecision(id); setSection('Decision Feed'); }
      }} />
    </div>}
  </div>;
}
