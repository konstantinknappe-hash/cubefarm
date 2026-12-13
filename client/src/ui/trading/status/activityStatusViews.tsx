// Diagnostics & History composition and local drill-downs.
import { useState } from 'react';
import { checklistWarningsTarget, Hint, history, type StatusTarget, type ViewProps } from './statusComponents';
import { DiagnosticEvents, defaultEventFilters, type EventFilters } from './DiagnosticEvents';
import { DiagnosticHistory } from './DiagnosticHistory';
import { SystemChecks, defaultCheckFilters, type CheckFilters } from './SystemChecks';
import { diagnosticTone } from './diagnosticsHistoryData';
import { useDiagnosticsLocale } from './diagnosticsHistoryLocale';
import './diagnostics-history.css';

const fixedWindowInfo = 'These cards describe the fixed 24-hour window. The table drill-down shows matching retained records.';

export function DiagnosticsView({ data, target, navigate }: ViewProps) {
  const { t, label, count, exact } = useDiagnosticsLocale();
  const [checkFilters, setCheckFilters] = useState<CheckFilters>(defaultCheckFilters);
  const [eventFilters, setEventFilters] = useState<EventFilters>(defaultEventFilters);
  const [returnPath, setReturnPath] = useState<{ from: StatusTarget; to: string }>();
  const { checklist } = data;
  const [lastInvestigation, setLastInvestigation] = useState<StatusTarget>();
  if (target.investigation === 'checklist-warnings' && target !== lastInvestigation) {
    setLastInvestigation(target);
    setCheckFilters({ ...defaultCheckFilters, scope: checklist.id, result: 'flagged' });
    setReturnPath(undefined);
  }
  const daily = history(data, 'diagnostics', '24h');
  const go = (section: string, record?: string) => {
    setReturnPath(undefined);
    navigate({ view: 'diagnostics', section, record });
  };
  const follow = (section: string, id: string) => {
    setReturnPath({ from: target, to: id });
    navigate({ view: 'diagnostics', section, record: id });
  };
  const back = returnPath && returnPath.to === target.record ? () => {
    setReturnPath(undefined);
    navigate(returnPath.from);
  } : undefined;
  const drillEvents = (filters: Partial<EventFilters>) => {
    setEventFilters({ ...defaultEventFilters, ...filters });
    go('events');
  };
  const cards = [
    { title: 'Active check warnings', value: checklist.warnings, tone: 'warning', scope: 'Regular operational checklist',
      info: t('The latest regular operational checklist counts evaluated checks with a warning or failed result. Excluded checks and checks from other sources are outside this count. Unresolved historical incidents have a separate scope.'),
      open: () => navigate(checklistWarningsTarget) },
    { title: 'Recorded errors · 24 h', value: daily?.totals?.[0], tone: 'error',
      info: t(fixedWindowInfo) + ' ' + t('Error counts use recorded error severity except for clearance events, which the source counts separately.'),
      open: () => drillEvents({ category: 'error', excludeClearances: true }) },
    { title: 'Warning clearances · 24 h', value: daily?.totals?.[2], tone: 'cleared',
      info: t(fixedWindowInfo) + ' ' + t('Warning clearances are recorded transitions. They do not establish incident resolution.'),
      open: () => drillEvents({ category: 'cleared' }) },
    { title: 'Recorded events · 24 h', value: daily?.recordCount, tone: 'neutral',
      info: t(fixedWindowInfo), open: () => drillEvents({}) },
  ];

  return <div className="diagnostics-history">
    <div className="portfolio-metrics status-grid dh-kpis">
      {cards.map(({ title, value, tone, scope, info, open }) => <article className="portfolio-card status-card" key={title}>
        <div className="status-card-label"><strong>{t(title)}</strong><Hint title={t(title)} text={info} /></div>
        <div className={'dh-kpi-value ' + diagnosticTone(value ? tone : 'neutral')}>{count(value)}</div>
        {scope && <span className="dh-kpi-scope status-meta">{t(scope)}</span>}
        {value != null && <button type="button" className="status-link dh-kpi-open" onClick={open}
          aria-label={t('Open matching records') + ' · ' + t(title) + ': ' + count(value)}><span aria-hidden="true">↗</span></button>}
      </article>)}
    </div>
    <div className="dh-meta status-meta">
      <p>{t('Latest regular checklist')} · {exact(checklist.observation.at)} · {label(checklist.observation.state)}
        {' · '}{t('Evaluated checks')}: {count(checklist.evaluated)} · {t('Excluded checks')}: {count(checklist.excluded)}</p>
      <p>{t('Fixed 24-hour coverage')}: {label(daily?.coverage ?? 'unavailable')}
        {daily && <> · {exact(daily.from)} – {exact(daily.to)}</>}</p>
    </div>

    <SystemChecks checks={data.checks} events={data.events} asOf={data.asOf} checklist={checklist.id}
      filters={checkFilters} setFilters={setCheckFilters} selected={target.section === 'checks' ? target.record : undefined}
      open={(id) => go('checks', id)} close={() => go('checks')} related={(id) => follow('events', id)} back={back} navigate={navigate} />
    <DiagnosticHistory data={data} inspect={(interval, period) => drillEvents({ interval, period })} />
    <DiagnosticEvents data={data} filters={eventFilters} setFilters={setEventFilters}
      selected={target.section === 'events' ? target.record : undefined} open={(id) => go('events', id)}
      close={() => go('events')} related={(id) => follow('checks', id)} back={back} navigate={navigate} />
  </div>;
}
