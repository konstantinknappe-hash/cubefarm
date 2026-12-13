// Agents & Tasks monitoring over the validated synthetic snapshot.
import { useState } from 'react';
import { type StatusSnapshot, taskKinds } from '../../../../../shared/tabletSystemStatus';
import { Detail, Facts, Hint, Panel, history, shortId, type ViewProps } from './statusComponents';
import { statusInfo } from './statusLocale';
import { elapsedSeconds } from './tradingSafetyData';
import { analyticalRoles, suppliedTaskCounts, taskTone, type TaskRecord } from './agentsTasksData';
import { useAgentsLocale } from './agentsTasksLocale';
import { TaskOutcomes } from './TaskOutcomes';
import { TaskTable, defaultTaskFilters, type TaskFilters } from './TaskTable';
import './agents-tasks.css';

const rolePurpose = {
  collect: 'Collects and structures relevant information for later evaluation.',
  review: 'Evaluates the collected information and provides an assessment for the decision.',
  decide: 'Combines available analyses and assessments into an analytical decision.',
};
const roleIcon = {
  collect: 'M8 3H4v14h12v-4M7 7h3m-3 3h2m-2 3h5M14 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm2.2 5.2 2.3 2.3',
  review: 'M4 3h12v14H4zM7 7h6m-6 5 2 2 4-4',
  decide: 'M8 2h4v4H8zM10 6v4m-5 3v-3h10v3M3 13h4v4H3zm10 0h4v4h-4z',
};
const queueCards = [
  ['waiting', 'Waiting tasks', 'Eligible for processing', statusInfo.waiting, 'neutral'],
  ['claimed', 'Claimed tasks', 'Recorded task claim', statusInfo.claimed, 'blue'],
  ['deferred', 'Deferred tasks', 'Eligibility still pending', statusInfo.deferred, 'warn'],
  ['completed', 'Completed · 24 h', 'Successful terminal outcomes', 'Completion uses retained successful terminal records in the fixed 24-hour window. The table shows matching supplied records.', 'good'],
] as const;

function CoordinatorObservation({ title, signal, asOf, current, explanation }: {
  title: string; signal: StatusSnapshot['tasks']['heartbeat']; asOf: string; current: string; explanation: string;
}) {
  const { t, label, duration, exactStamp } = useAgentsLocale();
  const tone = signal.state === 'recent' ? 'blue' : signal.state === 'stale' ? 'warn' : 'neutral';
  return <section className="agents-group">
    <h4>{t(title)} <Hint title={t(title)} text={t(explanation)} /></h4>
    <strong className={'agents-value status-tone-' + tone}>{duration(elapsedSeconds(signal.at, asOf))}</strong>
    <div className={'status-tone-' + tone}>{signal.state === 'recent' ? t(current) : label(signal.state)}</div>
    <div className="status-meta">{t('Freshness threshold')} · {duration(signal.maxAgeSeconds)}</div>
    <details className="agents-evidence"><summary>{t('Observation time')}</summary>
      <div>{exactStamp(signal.at)}</div>
    </details>
  </section>;
}

export function AgentsView({ data, target, navigate }: ViewProps) {
  const { t, label, count, exactStamp } = useAgentsLocale();
  const [localFilters, setFilters] = useState<TaskFilters>(defaultTaskFilters);
  const [relationshipJump, setRelationshipJump] = useState<{ from: string; to: string }>();
  const { tasks, asOf } = data;
  const { queue } = tasks;
  const daily = history(data, 'tasks', '24h');
  const incomingWaiting = target.record === 'waiting';
  const filters = incomingWaiting ? { ...defaultTaskFilters, state: 'waiting' as const } : localFilters;
  const task = tasks.records.find((row) => row.id === target.record);
  const go = (record?: string) => navigate({ view: 'agents', section: 'tasks', record });
  const change = (next: TaskFilters, scroll = false) => {
    setFilters(next);
    if (incomingWaiting || scroll) setRelationshipJump(undefined);
    if (incomingWaiting || scroll) go();
  };
  const collectionUnavailable = tasks.records.length === 0 && queue.coverage === 'unavailable' &&
    (!daily || daily.coverage === 'unavailable');
  const emptySupplied = tasks.records.length === 0 && queue.coverage === 'complete' &&
    daily?.coverage === 'complete' && daily.recordCount === 0;
  const selectedRef = target.record?.startsWith('task:') ? target.record : undefined;

  return <div className="agents-status">
    <div className="portfolio-metrics status-grid agents-kpis">
      {queueCards.map(([state, title, caption, info, tone]) => {
        const value = state === 'completed' ? daily?.totals?.[0] : queue[state];
        const available = !collectionUnavailable && (state !== 'completed' || Boolean(daily));
        return <article className="portfolio-card status-card" key={state}>
          <div className="status-card-label"><strong>{t(title)}</strong>
            <Hint title={t(title)} text={t(info) + (state === 'completed' ? '' : ' ' + t('Eligibility is checked at the snapshot reference time. The table drill-down is limited to supplied records.'))} />
          </div>
          <div className={'agents-value status-tone-' + (value == null ? 'neutral' : tone)}>{count(value)}</div>
          <div className="status-meta">{t(caption)}</div>
          {available && <button type="button" className="status-link agents-kpi-link" aria-label={t('Show tasks') + ' · ' + t(title) + ': ' + count(value)}
            onClick={() => change({ ...defaultTaskFilters, state, completedWindow: state === 'completed' }, true)}>
            <span aria-hidden="true">↗</span>
          </button>}
        </article>;
      })}
    </div>
    <div className="agents-kpi-meta status-meta">
      <span>{t('Queue metric coverage')} · {label(queue.coverage)}</span>
      <span>{t('24-hour outcome coverage')} · {label(daily?.coverage ?? 'unavailable')}</span>
      <details className="agents-evidence">
        <summary>{t('Observation time')}</summary>
        <div>{t('Queue metric coverage')} · {exactStamp(queue.at)}</div>
        <div>{t('Snapshot reference')} · {exactStamp(asOf)}</div>
        {daily && <div>24 h · {exactStamp(daily.from)} – {exactStamp(daily.to)}</div>}
      </details>
    </div>

    <Panel title="Analyst Coordinator" id="status-coordinator" info={t('Observation ages are relative to the snapshot reference time.') + ' ' + t(statusInfo.coordinator)}>
      <div className="agents-three">
        <CoordinatorObservation title="Coordinator heartbeat" signal={tasks.heartbeat} asOf={asOf} current="Heartbeat current" explanation={statusInfo.heartbeat} />
        <CoordinatorObservation title="Latest task scan" signal={tasks.scan} asOf={asOf} current="Scan current" explanation="A completed scan records enqueue scanning activity. Queue backpressure can occur during a completed scan. Model invocations and successful task outcomes require separate observations." />
        <section className="agents-group">
          <h4>{t('Backend configuration')} <Hint title={t('Backend configuration')} text={t('Configured and preferred backends are separate configuration fields. Observed outcomes and model assignments are shown in Data & AI Models.')} /></h4>
          <Facts rows={[[ 'Configured backend', label(tasks.configuredBackend)], ['Preferred backend', label(tasks.preferredBackend)]]} />
          <button type="button" className="status-link" onClick={() => navigate({ view: 'data', section: 'backends' })}>{t('View AI backends and model assignments')} ↗</button>
        </section>
      </div>
    </Panel>

    <Panel title={t('Analytical workflow')} info={t('The coordinator can arrange collectors, one or more reviewers, and deciders. Cards describe roles. Their counts are based on the supplied task selection and do not measure live agent activity.')}>
      <p className="status-meta">{t('Conceptual workflow across configured roles. Analysis paths can vary.')}</p>
      <ol className="agents-three agents-roles">{taskKinds.map((kind) => {
        const counts = suppliedTaskCounts(tasks.records.filter((row) => row.kind === kind), daily);
        return <li className="agents-group" key={kind}>
          <h4><button type="button" className="status-link agents-role-link" aria-pressed={filters.kind === kind}
            aria-label={t('Show role tasks') + ' · ' + analyticalRoles[kind]}
            onClick={() => change({ ...filters, kind: filters.kind === kind ? 'all' : kind }, true)}>
            <svg className="agents-role-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor"
              strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
              <path d={roleIcon[kind]} />
            </svg>
            {analyticalRoles[kind]} <span aria-hidden="true">↗</span>
          </button></h4>
          <p>{t(rolePurpose[kind])}</p>
          <div className="status-meta">{t('Recorded tasks for this role')}</div>
          <dl className="agents-role-counts">
            {(['waiting', 'claimed', 'deferred', ...(daily ? ['completed', 'failed'] as const : [])] as const).map((state) => {
              const value = collectionUnavailable ? null : counts[state];
              return <div key={state}><dt>{label(state)}{state === 'completed' || state === 'failed' ? ' · 24 h' : ''}</dt>
                <dd className={value === 0 ? 'agents-role-zero' : value === null ? 'status-tone-neutral' : taskTone(state)}>{count(value)}</dd></div>;
            })}
          </dl>
        </li>;
      })}</ol>
    </Panel>

    <TaskOutcomes data={data} />

    <Panel title={t('Task Overview')} id="status-tasks" info={t('Timing uses retained terminal time, otherwise retained start, otherwise creation. Counts and search cover the supplied records. Queue aggregates and historical coverage are reported separately.')}>
      <TaskTable records={tasks.records} filters={filters} daily={daily} change={change}
        selected={task?.id} unavailable={collectionUnavailable} verifiedEmpty={emptySupplied}
        open={(id) => { setRelationshipJump(undefined); go(id); }} />
      {task ? <TaskDetail task={task} records={tasks.records} asOf={asOf}
        close={() => { setRelationshipJump(undefined); go(); }}
        related={(id) => { setRelationshipJump({ from: task.id, to: id }); go(id); }}
        back={relationshipJump?.to === task.id ? () => { go(relationshipJump.from); setRelationshipJump(undefined); } : undefined} /> :
        selectedRef && <Detail title="Task details" reference={selectedRef} close={() => go()}><p>{t('Task record unavailable in supplied selection')}</p></Detail>}
    </Panel>
  </div>;
}

function TaskDetail({ task, records, asOf, close, related, back }: {
  task: TaskRecord; records: TaskRecord[]; asOf: string; close: () => void; related: (id: string) => void; back?: () => void;
}) {
  const { t, label, count, duration, exactStamp } = useAgentsLocale();
  const refs = (id: string) => id !== task.id && records.some((row) => row.id === id) ?
    <button type="button" className="status-link" key={id} onClick={() => related(id)}>{shortId(id)} ↗</button> :
    <span key={id}>{shortId(id)} · {t('Task record unavailable in supplied selection')}</span>;
  const children = records.filter((row) => row.parent === task.id && row.id !== task.id);
  const timePoints = [
    { time: task.createdAt, field: 'Created' }, { time: task.eligibleAt, field: 'Eligible from' },
    { time: task.startedAt, field: 'Retained start' }, { time: task.terminalAt, field: 'Retained end' },
  ].toSorted((left, right) => (left.time ? Date.parse(left.time) : Infinity) - (right.time ? Date.parse(right.time) : Infinity));

  return <Detail title="Task details" reference={task.id} close={close}>
    <div className="agents-detail-lead"><strong>{label(task.kind)}</strong><strong className={taskTone(task.state)}>{label(task.state)}</strong>
      {back && <button type="button" className="status-link" onClick={back}>← {t('Back to previous task')}</button>}</div>
    <div className="agents-detail-grid">
      <section className="agents-group"><h4>{t('Task type purpose')}</h4>
        <p>{t(rolePurpose[task.kind] ?? 'Unavailable')}</p>
        <Facts rows={[[ 'Priority', label(task.priority)], ['Source', t('Task record')], [t('Snapshot reference'), exactStamp(asOf)]]} />
      </section>
      <section className="agents-group">
        <h4>{t('Recorded task timestamps')} <Hint title={t('Recorded task timestamps')} text={t('Times are retained record fields. Retries can replace timestamps. The list describes recorded time points.')} /></h4>
        <ol className="agents-timepoints">{timePoints.map(({ time, field }) => <li key={field}><span>{t(field)}</span>
          {time ? <time dateTime={time}>{exactStamp(time)}</time> : <span>{t('Unavailable')}</span>}</li>)}</ol>
      </section>
      <section className="agents-group">
        <h4>{t('Attempt and execution evidence')} <Hint title={t('Attempt and execution evidence')} text={t('The source increments the counter on claim. A reschedule can reset it or replace retained timing. Duration, when supplied, spans the retained start and terminal timestamps.')} /></h4>
        <Facts rows={[[ 'Configured backend', label(task.configuredBackend)], ['Observed backend', label(task.backend ?? 'unknown')],
          ['Observed model', task.model], ['Attempts', count(task.attempts)], ['Retained duration', duration(task.durationSeconds)],
          ...(task.reason !== 'none' || task.state === 'failed' ? [[task.state === 'failed' ? t('Recorded failure category') : 'Reason',
            task.reason === 'none' ? t('Unavailable') : label(task.reason)] as [string, string]] : [])]} />
      </section>
      <section className="agents-group">
        <h4>{t('Explicit task relationships')} <Hint title={t('Explicit task relationships')} text={t('Links use the explicit parent reference and resolve only within supplied records.')} /></h4>
        {task.parent || children.length ? <Facts rows={[
          ...(task.parent ? [['Parent task', refs(task.parent)] as [string, React.ReactNode]] : []),
          ...(children.length ? [['Child tasks', children.map((child) => refs(child.id))] as [string, React.ReactNode]] : []),
        ]} /> : <p>{t('No linked task supplied')}</p>}
      </section>
    </div>
  </Detail>;
}
