import { useState, type ReactNode } from 'react';
import { components, type StatusSnapshot } from '../../../../../shared/tabletSystemStatus';
import { Badge, Catalog, checklistWarningsTarget, Facts, Hint, Panel, Select, secondsBetween, type StatusTarget, type ViewProps } from './statusComponents';
import { statusInfo, useStatusLocale } from './statusLocale';
import { entryEvidenceWarning } from './tradingSafetyData';
import './status-overview.css';

type Observation = StatusSnapshot['trading']['heartbeat'];
type Component = typeof components[number];
type Row = {
  id: string; component: Component; property: string; state: string; at: string | null;
  destination?: StatusTarget; freshness?: string; title?: string; explanation?: string; check?: boolean; reported?: string;
};
const categories: Record<Component, string> = {
  trader: 'Trading', coordinator: 'Analysts', scan: 'Analysts', gateway: 'Safety', risk: 'Safety',
  broker: 'Broker', data: 'Data supply', director: 'Research', storage: 'System checks', ai: 'AI backends',
};
const stateTone: Record<string, string> = {
  'Conflicting evidence': 'warn', 'Entry permission unconfirmed': 'warn',
  passed: 'good', allowed: 'good', ready: 'good', recent: 'blue', warning: 'warn', stale: 'warn',
  paused: 'warn', failed: 'bad', blocked: 'bad', 'retrieval-failed': 'bad', 'expected-inactivity': 'blue',
};
const priority: Record<string, number> = { 'Conflicting evidence': 0, blocked: 0, paused: 1, failed: 2, 'retrieval-failed': 2,
  'Entry permission unconfirmed': 3, warning: 3, stale: 4, unavailable: 5 };
const abnormalDescription: Record<string, string> = {
  blocked: 'A restriction on new position entries was recorded.',
  paused: 'A pause for new position entries was recorded.',
  failed: 'The latest recorded outcome was unsuccessful.',
  'retrieval-failed': 'The source reports a retrieval failure.',
  warning: 'The source recorded a warning for this check.',
  stale: 'The observation is outside the source freshness window.',
  unavailable: 'No usable observation is available from this source.',
};

function useObservationTime() {
  const { t, stamp, label, compactAge } = useStatusLocale();
  return (at: string | null, reference: string, freshness?: string, kind = 'Age at snapshot') => <span className="overview-observation">
    {freshness === 'stale' && <strong className="status-tone-warn">{label(freshness)} · </strong>}
    {at ? <time dateTime={at} title={stamp(at)} aria-label={`${t(kind)} · ${compactAge(secondsBetween(at, reference))} · ${stamp(at)}`}>
      {compactAge(secondsBetween(at, reference))}</time>
      : t(freshness === 'not-applicable' ? 'Not applicable' : 'Unavailable')}
  </span>;
}

function OverviewCard({ title, value, state, info, open, children }: {
  title: string; value: string; state?: string; info: ReactNode; open: () => void; children: ReactNode;
}) {
  const { t } = useStatusLocale();
  return <article className="portfolio-card status-card overview-card">
    <div className="overview-card-title"><span>{t(title)}</span>{info}</div>
    <button className={`status-link status-value overview-card-value status-tone-${stateTone[state ?? ''] ?? 'neutral'}`}
      data-long={value.length >= 14} type="button" onClick={open} aria-label={t(title) + ': ' + value}>{value}</button>
    <span className="overview-card-arrow" aria-hidden="true">↗</span>
    <div className="status-meta overview-card-context">{children}</div>
  </article>;
}

function ComponentCatalog({ rows, asOf, navigate, coverage }: { rows: Row[]; asOf: string; navigate: ViewProps['navigate']; coverage: string }) {
  const { t, label, count } = useStatusLocale();
  const time = useObservationTime();
  const [query, setQuery] = useState('');
  const [state, setState] = useState('all');
  const [category, setCategory] = useState('all');
  const filtered = Boolean(query.trim() || state !== 'all' || category !== 'all');
  const stateLabel = (row: Row) => row.state === 'recent' && ['trader', 'coordinator', 'scan'].includes(row.id)
    ? t(row.id === 'scan' ? 'Recent scan' : 'Recent heartbeat') : row.state === 'intended-disabled' ? t('Intended disabled') : label(row.state);
  const visible = rows.filter((row) => (state === 'all' || state === row.state) &&
    (category === 'all' || category === categories[row.component]) &&
    [row.id, row.component, label(row.id), t(row.property), stateLabel(row)].some((value) =>
      value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())));
  return <Panel title="Component observations" info={t('The count compares matching records with loaded records. These sources cover only part of the system. Check ages refer to the check result, even if its input is unavailable.') + ' ' + t('The API provides no timestamp that can be attributed independently to the entry-permission observation.')}>
    <div className="status-filters overview-filters" data-filtered={filtered}>
      <label className="status-filter">{t('Search components')}<input type="search" maxLength={70} value={query} placeholder={t('Search components')}
        onChange={(event) => setQuery(event.currentTarget.value)} /></label>
      <Select label="State" value={state} options={ [['all', 'All states'], ...Array.from(new Map(rows.map((row) => [
        row.state, row.state === 'intended-disabled' ? t('Intended disabled') : label(row.state),
      ])).entries())] } onChange={setState} />
      <Select label="Category" value={category} options={ [['all', 'All categories'], ...Array.from(new Set(rows.map((row) => categories[row.component] ?? 'System checks')),
        (name): [string, string] => [name, name])] } onChange={setCategory} />
      {filtered && <button className="btn btn-small" type="button" onClick={() => { setQuery(''); setState('all'); setCategory('all'); }}>{t('Reset')}</button>}
    </div>
    <Catalog rows={visible} pageSize={20} search={false} filtered={filtered} coverage={coverage}
      summary={coverage === 'unavailable' ? t('Monitoring data unavailable') :
        <>{t('{matching} of {loaded} loaded observations').replace('{matching}', count(visible.length)).replace('{loaded}', count(rows.length))}
          {' · '}{t('Partial data coverage')}</>} columns={[
      { name: 'Component', value: (row) => label(row.id), render: (row) => row.destination ?
        <button type="button" className="status-link" onClick={() => navigate(row.destination!)}>{label(row.id)}</button> : label(row.id) },
      { name: 'Observation', value: (row) => t(row.property) },
      { name: 'State', value: stateLabel, render: (row) => <><span className={`status-tone-${stateTone[row.state] ?? 'neutral'}`}>{stateLabel(row)}</span>
        {row.reported && <> · {t('Reported entry permission')}: {label(row.reported)}</>}</> },
      { name: 'Age at snapshot', value: (row) => secondsBetween(row.at, asOf),
        render: (row) => time(row.at, asOf, row.freshness ?? (row.state === 'intended-disabled' ? 'not-applicable' : undefined),
          row.check ? 'Check result age at snapshot' : undefined) },
    ]} />
  </Panel>;
}

export function OverviewView({ data, navigate }: ViewProps) {
  const { t, label, count, stamp, short } = useStatusLocale();
  const time = useObservationTime();
  const { trading, tasks, checks, events, asOf, checklist } = data;
  const entryWarning = entryEvidenceWarning(trading);
  const reconciliation = trading.reconciliation.records[0];
  const go = (view: StatusTarget['view'], section: string, record?: string) => () => navigate({ view, section, record });
  const observed = (id: string, component: Component, property: string, observation: Observation, destination: StatusTarget): Row =>
    ({ id, component, property, state: observation.state, at: observation.at, destination });
  const rows: Row[] = [
    observed('trader', 'trader', 'Trader heartbeat', trading.heartbeat, { view: 'trading', section: 'trading-state' }),
    observed('coordinator', 'coordinator', 'Coordinator heartbeat', tasks.heartbeat, { view: 'agents', section: 'coordinator' }),
    observed('scan', 'scan', 'Last completed enqueue scan', tasks.scan, { view: 'agents', section: 'coordinator' }),
    { id: 'gateway', component: 'gateway', property: 'Entry permission', state: entryWarning ?? trading.entry, at: null,
      reported: entryWarning ? trading.entry : undefined,
      explanation: entryWarning ? 'Entry permission is not unambiguously confirmed' : undefined,
      destination: { view: 'trading', section: 'safety' }, title: entryWarning ?? (trading.entry === 'blocked' ? 'Entry blocked' : undefined) },
    { id: 'risk', component: 'risk', property: 'Applicability', state: 'configured', at: null, freshness: 'not-applicable', destination: { view: 'trading', section: 'rules' } },
    { id: 'broker', component: 'broker', property: 'Broker reconciliation', state: reconciliation?.result ?? 'unavailable', at: reconciliation?.at ?? null,
      freshness: trading.reconciliation.freshness.state, destination: { view: 'trading', section: 'broker' },
      title: reconciliation?.result === 'failed' ? 'Reconciliation run failed' : undefined,
      explanation: reconciliation?.result === 'failed' ? 'Direct result recorded for the latest reconciliation run.' : undefined },
    ...data.data.filter((row) => row.id === 'alpaca-crypto').map((row): Row =>
      ({ id: 'data', component: 'data', property: label(row.id), state: row.status, at: row.receiptAt,
        destination: { view: 'data', section: 'sources', record: row.id }, title: row.status === 'stale' ? 'Data freshness warning' : undefined })),
    { id: 'director', component: 'director', property: 'Configuration', state: 'intended-disabled', at: null,
      destination: { view: 'diagnostics', section: 'checks', record: checks.find((check) => check.id === 'research-timer')?.id } },
    ...checks.filter((check) => check.component === 'storage').map((check): Row =>
      ({ id: check.id, component: check.component, property: label(check.scope), state: check.result, at: check.at,
        freshness: check.freshness.state, check: true, destination: { view: 'diagnostics', section: 'checks', record: check.id } })),
  ];
  const coverage = rows.some((row) => row.at !== null) ? 'partial' : 'unavailable';
  const issues = [...rows, ...checks.filter((check) => check.component !== 'storage').map((check): Row => ({
    id: check.id, component: check.component, property: label(check.scope), state: check.result, at: check.at,
    freshness: check.freshness.state, check: true, destination: { view: 'diagnostics', section: 'checks', record: check.id },
    title: check.id === 'broker-match' && check.result === 'failed' ? 'Reconciliation system check failed' :
      check.id === 'broker-reconciliation' && check.result === 'warning' ? 'Reconciliation freshness check' : undefined,
    explanation: check.component === 'director' ? 'Recorded alarm preserved. Deployment intent is disabled and actual runtime activation is unknown.' :
      check.id === 'broker-match' ? 'A separate system check evaluated the reconciliation outcome.' :
        check.id === 'broker-reconciliation' ? 'The periodic checklist evaluated how recent the reconciliation was.' : undefined,
  }))].filter((row) => Object.hasOwn(priority, row.state) || row.freshness === 'stale')
    .map((row) => Object.hasOwn(priority, row.state) ? row : { ...row, state: 'stale', title: undefined })
    .sort((a, b) => priority[a.state] - priority[b.state] || (b.at ?? '').localeCompare(a.at ?? '') || a.id.localeCompare(b.id));
  const recent = events.toSorted((a, b) => b.time.localeCompare(a.time) || b.id.localeCompare(a.id)).slice(0, 5);
  const eventCoverage = data.histories.find((series) => series.domain === 'diagnostics' && series.window === '24h');
  const stateFreshness = trading.stateFreshness.state;
  return <div className="overview-content">
    <div className="status-grid overview-kpis">
      <OverviewCard title="Trading state" value={label(entryWarning ?? trading.state)} state={entryWarning ?? (stateFreshness === 'stale' ? 'stale' : trading.state)}
        info={<Hint title="Trading state" text={`${t(statusInfo.trading)} ${stamp(trading.stateAt)}`} />} open={go('trading', 'trading-state')}>
        <span>{t(entryWarning ? 'Reported entry permission' : 'New entries')}: {label(trading.entry)}{trading.reason !== 'none' && ` · ${label(trading.reason)}`}</span>
        {entryWarning && <span>{t('Trading state')}: {label(trading.state)}</span>}
        {time(trading.stateAt, asOf, stateFreshness)}
      </OverviewCard>
      <OverviewCard title="Check warnings" value={count(checklist.warnings)} state={checklist.observation.state === 'stale' ? 'stale' : checklist.warnings ? 'warning' : undefined}
        info={<Hint title="Check warnings" text={`${t(statusInfo.checks)} ${label(checklist.id)} · ${stamp(checklist.observation.at)}`} />} open={() => navigate(checklistWarningsTarget)}>
        <span>{checklist.evaluated === null ? t('Unavailable') : `${count(checklist.evaluated)} ${t('evaluated')}`}
          {Boolean(checklist.excluded) && ` · ${count(checklist.excluded)} ${t('excluded')}`}</span>
        {time(checklist.observation.at, asOf, checklist.observation.state)}
      </OverviewCard>
      <OverviewCard title="Broker reconciliation" value={label(reconciliation?.result ?? 'unavailable')} state={reconciliation?.result}
        info={<Hint title="Broker reconciliation" text={`${t(statusInfo.broker)} ${stamp(reconciliation?.at ?? null)}`} />} open={go('trading', 'broker')}>
        <span>Alpaca Paper</span>{time(reconciliation?.at ?? null, asOf, trading.reconciliation.freshness.state)}
      </OverviewCard>
      <OverviewCard title="Waiting tasks" value={count(tasks.queue.waiting)}
        info={<Hint title="Waiting tasks" text={`${t(statusInfo.waiting)} ${stamp(tasks.queue.at)}`} />} open={go('agents', 'tasks', 'waiting')}>
        {tasks.queue.claimed !== null && <span>{t('Claimed')}: {count(tasks.queue.claimed)} · {t('Deferred')}: {count(tasks.queue.deferred)}</span>}
        <span>{t('Coverage')}: {label(tasks.queue.coverage)}</span>
      </OverviewCard>
    </div>
    <p className="status-meta">{t('Observation ages are fixed at the snapshot reference time.')}</p>
    <Panel title="Trading readiness and safety" action={<button className="status-link" type="button" onClick={go('trading', 'trading-state')}>{t('Trading & Safety')} ↗</button>}>
      <div className="overview-safety">
        <section><h4>{t('Trader')} <Hint title="Trader heartbeat" text={statusInfo.heartbeat} /></h4><Facts rows={[
          ['Trader heartbeat', <><span className={`status-tone-${stateTone[trading.heartbeat.state] ?? 'neutral'}`}>{trading.heartbeat.state === 'recent' ? t('Recent heartbeat') : label(trading.heartbeat.state)}</span>{trading.heartbeat.at && <> · {time(trading.heartbeat.at, asOf)}</>}</>],
          ['Trading state', <><Badge value={trading.state} /> {stateFreshness === 'stale' && <Badge value="stale" />}</>],
          ['Configured trading mode', label(trading.configuredMode)],
        ]} /></section>
        <section><h4>{t('Trading permission')} <Hint title="Entry permission" text={t(statusInfo.trading) + ' ' + t('The API provides no timestamp that can be attributed independently to the entry-permission observation.')} /></h4><Facts rows={[
          ['Entry permission', entryWarning ? <Badge value={entryWarning} /> : <Badge value={trading.entry} />],
          ...(entryWarning ? [['Reported entry permission', label(trading.entry)] as [string, string]] : []),
          ['Reason', label(trading.reason)], ['Configured risk profile', trading.configuredProfile],
        ]} /></section>
        <section><h4>{t('Safety mechanisms')} <Hint title="Stored state" text={statusInfo.safety} /></h4>
          <p className="status-meta">{t('Stored state')}</p><Facts rows={
          trading.controls.filter((control) => control.id !== 'experimental-stop').map((control) => {
            const conflict = ['active', 'inactive'].includes(control.stored) && ['active', 'inactive'].includes(control.runtime) && control.stored !== control.runtime;
            return [label(control.id), <><span className={control.stored === 'active' ? 'status-tone-bad' : 'status-tone-neutral'}>{label(control.stored)}</span>
              {control.observation.state !== 'recent' && <> · <Badge value={control.observation.state} /></>}
              {conflict && <span className="overview-conflict status-tone-warn">{t('Stored and runtime observations disagree')}</span>}</>];
          })
        } /></section>
      </div>
    </Panel>
    <Panel title="Recorded abnormalities" info="This list combines selected monitoring sources. The warning KPI counts one checklist.">
      {coverage === 'unavailable' ? <p className="status-meta">{t('Unavailable observations')}</p> : <>
        <p className="status-meta">{t('{count} recorded abnormalities').replace('{count}', count(issues.length))} · {t('Partial data coverage')}</p>
        {issues.length ? <ul className="overview-issues">{issues.map((row) => <li key={row.id} data-tone={stateTone[row.state] ?? 'neutral'}>
          <div><button className="status-link" type="button" onClick={() => row.destination && navigate(row.destination)}>{t(row.title ?? label(row.id))}</button>
            <p className="status-meta">{t(row.property)} · {t(row.explanation ?? abnormalDescription[row.state])}
              {row.reported && <> · {t('Reported entry permission')}: {label(row.reported)}</>}</p></div>
          <div className="overview-issue-state"><Badge value={row.state} />{time(row.at, asOf, row.freshness, row.check ? 'Check result age at snapshot' : undefined)}</div>
        </li>)}</ul> : <p className="status-meta">{t('No abnormalities in the displayed evidence')}</p>}
      </>}
    </Panel>
    <ComponentCatalog rows={rows} asOf={asOf} navigate={navigate} coverage={coverage} />
    <Panel title="Recent events" action={<button className="status-link" type="button" onClick={go('diagnostics', 'events')}>{t('Diagnostics & History')} ↗</button>}>
      {eventCoverage?.truncated && <p className="status-meta">{t('History is bounded')}</p>}
      {recent.length ? <ol className="overview-timeline">{recent.map((event) => <li key={event.id} data-marker={event.kind === 'cleared' ? 'cleared' : event.severity}>
        <time title={stamp(event.time)} aria-label={stamp(event.time)} dateTime={event.time}>{short(event.time, false)} · {short(event.time, true)}</time>
        <div><button className="status-link" type="button" onClick={go('diagnostics', 'events', event.id)}>{label(event.kind)}</button>
          <p className="status-meta">{label(event.component)} · {label(event.severity)}</p></div>
      </li>)}</ol> : <p className="status-meta">{t(eventCoverage?.coverage === 'complete' ? 'Verified empty collection' :
        eventCoverage?.coverage === 'partial' ? 'No retained records' : 'Collection unavailable')}</p>}
    </Panel>
  </div>;
}
