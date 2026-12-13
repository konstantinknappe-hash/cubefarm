// Retained event investigation, filters, and supported links.
import { components, eventKinds, historyWindows, type StatusHistory, type StatusSnapshot } from '../../../../../shared/tabletSystemStatus';
import { Detail, Facts, Hint, Panel, Select, history, shortId, type StatusNavigate } from './statusComponents';
import { DiagnosticsTable } from './DiagnosticsTable';
import { componentSections, diagnosticTone, eventShortcuts, eventsInWindow, matchesEvent, type DiagnosticEvent, type EventShortcut, type WindowBounds } from './diagnosticsHistoryData';
import { destinationLabels, eventMeanings, useDiagnosticsLocale } from './diagnosticsHistoryLocale';

export type EventFilters = {
  query: string; category: EventShortcut; kind: string; component: string;
  period: StatusHistory['window']; interval?: WindowBounds; excludeClearances?: boolean;
};
export const defaultEventFilters: EventFilters = { query: '', category: 'all', kind: 'all', component: 'all', period: '24h' };
const shortcutNames: Record<EventShortcut, string> = { all: 'All', error: 'Errors', warning: 'Warnings', info: 'Information', cleared: 'Warning clearances' };
const retentionInfo = 'This limit applies to check-warning transitions. The event table uses the supplied selection. Historical coverage describes the stated window separately.';

export function DiagnosticEvents({ data, filters, setFilters, selected, open, close, related, back, navigate }: {
  data: StatusSnapshot; filters: EventFilters; setFilters: (next: EventFilters) => void; selected?: string;
  open: (id: string) => void; close: () => void; related: (id: string) => void; back?: () => void; navigate: StatusNavigate;
}) {
  const { t, label, count, period, exact, compactTime, reason } = useDiagnosticsLocale();
  const series = history(data, 'diagnostics', filters.period);
  const scope = filters.interval ?? series;
  const retained = eventsInWindow(data.events, scope);
  const current = data.events.find((event) => event.id === selected);
  const hasEvidence = retained.length > 0 || (filters.interval ? true : series && series.coverage !== 'unavailable');
  const query = filters.query.trim().toLocaleLowerCase();
  const filtered = filters.category !== 'all' || filters.component !== 'all' || filters.kind !== 'all' || Boolean(query) || filters.interval || filters.excludeClearances;
  const rows = retained.filter((row) => matchesEvent(row, filters.category) &&
    (!filters.excludeClearances || row.kind !== 'cleared') && (filters.component === 'all' || row.component === filters.component) &&
    (filters.kind === 'all' || row.kind === filters.kind) &&
    [row.id, row.kind, label(row.kind), row.component, label(row.component), reason(row.reason), row.related?.id ?? '']
      .some((value) => value.toLocaleLowerCase().includes(query)));
  const update = (patch: Partial<EventFilters>) => setFilters({ ...filters, ...patch });
  const shortcut = (id: EventShortcut) => <button key={id} type="button" className="btn btn-small"
    aria-pressed={id === filters.category} onClick={() => update({ category: id, excludeClearances: undefined })}>
    {t(shortcutNames[id])} <strong>{hasEvidence ? count(retained.filter((row) => matchesEvent(row, id)).length) : '—'}</strong>
  </button>;
  return <Panel title="Diagnostic events" id="status-events"
    info={t('Counts use retained records in the table window before secondary filters. Warning clearances are classified by event type and may overlap with severity categories, so filter counts are not necessarily additive.')}>
    <div className="dh-buttons dh-event-shortcuts" role="group" aria-label={t('Event category')}>
      <div className="dh-buttons">{eventShortcuts.filter((id) => id !== 'cleared').map(shortcut)}</div>
      <div className="dh-clearance-shortcut">{shortcut('cleared')}</div>
    </div>
    <div className="status-filters">
      <label className="status-filter">{t('Search events')}<input type="search" maxLength={70} value={filters.query}
        placeholder={t('Search events')} onChange={(event) => update({ query: event.currentTarget.value })} /></label>
      <Select label="Component" value={filters.component} onChange={(component) => update({ component })}
        options={[[ 'all', t('All components')], ...components.map((id): [string, string] => [id, label(id)])]} />
      <Select label={t('Event type')} value={filters.kind} onChange={(kind) => update({ kind })}
        options={[[ 'all', t('All event types')], ...eventKinds.map((id): [string, string] => [id, label(id)])]} />
      <Select label={t('Table period')} value={filters.period} onChange={(next) => update({ period: (historyWindows.find((id) => id === next) ?? '24h'), interval: undefined })}
        options={historyWindows.map((id) => [id, period(id)])} />
      {(filtered || filters.period !== '24h') && <button className="btn btn-small" type="button"
        onClick={() => setFilters(defaultEventFilters)}>{t('Reset filters')}</button>}
    </div>
    {filters.excludeClearances && <p className="status-meta">{t('Exclude clearances from error severity')} ·{' '}
      <button type="button" className="status-link" onClick={() => update({ excludeClearances: undefined })}>{t('Remove exclusion')} ×</button></p>}
    {filters.interval ? <p className="status-meta">{t('Interval selected from the chart')}: {exact(filters.interval.from)} – {exact(filters.interval.to)} ·{' '}
      <button type="button" className="status-link" onClick={() => update({ interval: undefined })}>{t('Remove interval filter')}</button></p> :
      <p className="status-meta">{t('Selected window coverage')}: {label(series?.coverage ?? 'unavailable')}
        {series && <> · {exact(series.from)} – {exact(series.to)}</>}</p>}
    <p className="status-meta">{t('Check-warning transition retention limit')}: {t('Up to {count} records').replace('{count}', count(data.eventRetention))}{' '}
      <Hint title={t('Check-warning transition retention limit')} text={t(retentionInfo)} /></p>
    <DiagnosticsTable rows={rows} selected={selected} open={open} initialColumn={3} descending filters={filters}
      summary={rows.length ? t('{matching} of {total} recorded events').replace('{matching}', count(rows.length)).replace('{total}', count(retained.length)) : ''}
      empty={retained.length ? 'No matching events' : 'No retained events in this window'}
      unavailable={!hasEvidence} columns={[
        { name: 'Event', value: (row) => label(row.kind) },
        { name: 'Component', value: (row) => label(row.component) },
        { name: 'Severity', value: (row) => label(row.severity),
          render: (row) => <span className={diagnosticTone(row.severity)}>{label(row.severity)}</span> },
        { name: 'Event time', value: (row) => Date.parse(row.time),
          render: (row) => <time dateTime={row.time}>{compactTime(row.time)}</time> },
        { name: 'Reason', value: (row) => reason(row.reason) },
      ]} />
    {current ? <EventDetails event={current} data={data} close={close} related={related} back={back} navigate={navigate} /> :
      selected && <Detail title={t('Related record unavailable')} reference={selected} close={close}><p>{t('No diagnostic evidence supplied')}</p></Detail>}
  </Panel>;
}

function EventDetails({ event, data, close, related, back, navigate }: {
  event: DiagnosticEvent; data: StatusSnapshot; close: () => void; related: (id: string) => void;
  back?: () => void; navigate: StatusNavigate;
}) {
  const { t, label, checkName, exact, reason } = useDiagnosticsLocale();
  const reference = event.related;
  const present = reference && (reference.type === 'check' ? data.checks.some((check) => check.id === reference.id) :
    data.tasks.records.some((task) => task.id === reference.id));
  const destination = componentSections[event.component];
  return <Detail title={label(event.kind)} reference={event.id} close={close}>
    <p className="dh-detail-state">
      <strong className={diagnosticTone(event.severity)}><span aria-hidden="true">● </span>{label(event.severity)}</strong>
      {' · '}{label(event.component)} · <time dateTime={event.time}>{exact(event.time)}</time>
      {back && <button type="button" className="status-link" onClick={back}>{t('Return to related record')} ↗</button>}
    </p>
    <div className="dh-detail-grid">
      <section className="dh-group"><h4>{t('Event information')}</h4>
        <Facts rows={[[t('Event type'), label(event.kind)], ['Component', label(event.component)],
          ['Event time', exact(event.time)], ['Observation time', exact(event.observedAt)]]} /></section>
      <section className="dh-group"><h4>{t('Technical meaning')}</h4><p>{t(eventMeanings[event.kind])}</p></section>
      <section className="dh-group"><h4>{t('Recorded reason')}</h4><p>{reason(event.reason)}</p>
        <Facts rows={[[ 'Source', label(event.source)]]} /></section>
      <section className="dh-group"><h4>{t('Related records')}</h4>
        {reference ? present ? <button type="button" className="status-link" onClick={() => reference.type === 'check' ? related(reference.id) :
          navigate({ view: 'agents', section: 'tasks', record: reference.id })}>
          {t('Open related record')}: {reference.type === 'check' ? checkName(reference.id) : shortId(reference.id)} ↗
        </button> : <p>{t('Related record unavailable')} · {shortId(reference.id)}</p> :
          <p className="status-meta">{t('No explicit retained relationships')}</p>}
        {destination && <p><button type="button" className="status-link" onClick={() => navigate(destination)}>
          {t(destinationLabels[destination.section ?? ''] ?? 'View related system area')} ↗
        </button></p>}
      </section>
    </div>
  </Detail>;
}
