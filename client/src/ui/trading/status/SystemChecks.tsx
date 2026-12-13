// Check results, their evaluation scope, and record-level details.
import { Detail, Facts, Panel, Select, shortId, type StatusNavigate } from './statusComponents';
import { elapsedSeconds } from './tradingSafetyData';
import { checkResults, checkScopes, componentSections, diagnosticTone, matchesCheck, type Check, type CheckFilter, type DiagnosticEvent } from './diagnosticsHistoryData';
import { checkPurposes, destinationLabels, useDiagnosticsLocale } from './diagnosticsHistoryLocale';
import { DiagnosticsTable } from './DiagnosticsTable';

export type CheckFilters = { result: CheckFilter; scope: string; query: string };
export const defaultCheckFilters: CheckFilters = { result: 'all', scope: 'all', query: '' };

export function SystemChecks({ checks, events, asOf, checklist, filters, setFilters, selected, open, close, related, back, navigate }: {
  checks: Check[]; events: DiagnosticEvent[]; asOf: string; checklist: Check['scope'];
  filters: CheckFilters; setFilters: (next: CheckFilters) => void; selected?: string;
  open: (id: string) => void; close: () => void; related: (id: string) => void; back?: () => void; navigate: StatusNavigate;
}) {
  const { t, label, checkName, count, receiveDuration } = useDiagnosticsLocale();
  const query = filters.query.trim().toLocaleLowerCase();
  const rows = checks.filter((row) => matchesCheck(row, filters.result) && (filters.scope === 'all' || filters.scope === row.scope) &&
    [row.id, checkName(row.id), label(row.scope), label(row.component)].some((value) => value.toLocaleLowerCase().includes(query)));
  const current = checks.find((row) => row.id === selected);
  const filtered = filters.result !== 'all' || filters.scope !== 'all' || Boolean(query);
  const update = (patch: Partial<CheckFilters>) => setFilters({ ...filters, ...patch });
  return <Panel title={t('System checks')} id="status-checks"
    info={t('Check counts describe the supplied selection. Observation age measures time from the recorded result to the snapshot reference time. A recent observation can report stale or unavailable underlying evidence. The freshness of the observation itself is reported separately.')}>
    <div className="dh-buttons" role="group" aria-label={t('Check result')}>
      {(['all', ...checkResults] as const).map((id) => <button key={id} type="button" className="btn btn-small"
        aria-pressed={id === filters.result} onClick={() => update({ result: id })}>
        {id === 'all' ? t('All') : label(id)} <strong>{checks.length ? count(checks.filter((row) => matchesCheck(row, id)).length) : '—'}</strong>
      </button>)}
      {filters.result === 'flagged' && <button type="button" className="btn btn-small" aria-pressed="true" onClick={() => update({ result: 'all' })}>
        {t('Checklist warnings or failures')} ×
      </button>}
    </div>
    <div className="status-filters">
      <label className="status-filter">{t('Search system checks')}<input type="search" maxLength={70} value={filters.query}
        placeholder={t('Search system checks')} onChange={(event) => update({ query: event.currentTarget.value })} /></label>
      <Select label={t('Check source')} value={filters.scope} onChange={(scope) => update({ scope })}
        options={[[ 'all', t('All check sources')], ...checkScopes.map((scope): [string, string] => [scope, label(scope)])]} />
      {filtered && <button type="button" className="btn btn-small" onClick={() => setFilters(defaultCheckFilters)}>{t('Reset filters')}</button>}
    </div>
    <DiagnosticsTable rows={rows} initialColumn={2} filters={filters} selected={selected} open={open}
      summary={t('{matching} of {total} recorded system checks').replace('{matching}', count(rows.length)).replace('{total}', count(checks.length))}
      empty="No matching supplied records" unavailable={checks.length === 0} columns={[
        { name: 'System check', value: (row) => checkName(row.id) },
        { name: 'Check source', value: (row) => label(row.scope) },
        { name: 'Check result', value: (row) => checkResults.indexOf(row.result),
          render: (row) => <span className={diagnosticTone(row.result)}>{label(row.result)}</span> },
        { name: 'Observation age', value: (row) => elapsedSeconds(row.at, asOf),
          render: (row) => <span className={row.freshness.state === 'stale' ? 'status-tone-warn' : undefined}>
            {receiveDuration(elapsedSeconds(row.at, asOf))}</span> },
      ]} />
    {current ? <CheckDetails check={current} events={events} asOf={asOf} onChecklist={current.scope === checklist}
      close={close} related={related} back={back} navigate={navigate} /> :
      selected && <Detail title={t('Related record unavailable')} reference={selected} close={close}><p>{t('No diagnostic evidence supplied')}</p></Detail>}
  </Panel>;
}

function CheckDetails({ check, events, asOf, onChecklist, close, related, back, navigate }: {
  check: Check; events: DiagnosticEvent[]; asOf: string; onChecklist: boolean; close: () => void;
  related: (id: string) => void; back?: () => void; navigate: StatusNavigate;
}) {
  const { t, label, checkName, exact, duration, count, reason } = useDiagnosticsLocale();
  const linked = events.filter((event) => event.related?.type === 'check' && event.related.id === check.id);
  const general = check.id === 'pending-order-age' ? { view: 'trading', section: 'orders' } as const : componentSections[check.component];
  return <Detail title={checkName(check.id)} reference={check.id} close={close}>
    <p className="dh-detail-state">
      <strong className={diagnosticTone(check.result)}>{label(check.result)}</strong> · {label(check.component)}
      {back && <button type="button" className="status-link" onClick={back}>{t('Return to related record')} ↗</button>}
    </p>
    <div className="dh-detail-grid">
      <section className="dh-group"><h4>{t('Check purpose')}</h4>
        <p>{t(checkPurposes[check.id])}</p>
        <Facts rows={[[ 'Component', label(check.component)], [t('Check source'), label(check.scope)]]} />
        {check.id === 'research-timer' && <p className="status-meta">
          {t('Recorded alarm preserved. Deployment intent is disabled and actual runtime activation is unknown.')}
        </p>}
      </section>
      <section className="dh-group"><h4>{t('Recorded check result')}</h4>
        <Facts rows={[
          [t('Check result'), <span className={diagnosticTone(check.result)}>{label(check.result)}</span>],
          [t('Recorded reason'), reason(check.reason)],
          ...(check.threshold !== null && check.unit !== null ? [['Threshold', count(check.threshold) + ' ' + label(check.unit)] as [string, string]] : []),
          ...(onChecklist ? [['Applicability', t(matchesCheck(check, 'flagged') || check.result === 'passed' ?
            'Included in checklist evaluation' : 'Excluded from checklist evaluation')] as [string, string]] : []),
        ]} />
      </section>
      <section className="dh-group"><h4>{t('Observation time and data coverage')}</h4>
        <Facts rows={[[ 'Observation time', exact(check.at)], [t('Observation age'), duration(elapsedSeconds(check.at, asOf))],
          [t('Observation freshness'), <span className={diagnosticTone(check.freshness.state)}>{label(check.freshness.state)}</span>],
          ...(check.freshness.at !== check.at ? [[t('Freshness timestamp'), exact(check.freshness.at)] as [string, string]] : []),
          [t('Check observation freshness limit'), duration(check.freshness.maxAgeSeconds)]]} />
        <p className="status-meta">{t('Check coverage is not supplied per record.')}</p>
      </section>
      <section className="dh-group"><h4>{t('Related system information')}</h4>
        {linked.length ? <ul className="dh-related">{linked.map((event) => <li key={event.id}>
          <button type="button" className="status-link" onClick={() => related(event.id)}>{label(event.kind)} · {shortId(event.id)} ↗</button>
        </li>)}</ul> : <p className="status-meta">{t('No explicit retained relationships')}</p>}
        {general && <button type="button" className="status-link" onClick={() => navigate(general)}>{t(destinationLabels[general.section ?? ''] ?? 'View related system area')} ↗</button>}
      </section>
    </div>
  </Detail>;
}
