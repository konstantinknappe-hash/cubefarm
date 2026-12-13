// Data & AI Models view over the versioned synthetic snapshot.
import { useState } from 'react';
import { Card, Detail, Facts, Panel, history, type ViewProps } from './statusComponents';
import { statusInfo } from './statusLocale';
import { elapsedSeconds } from './tradingSafetyData';
import { DataChannels } from './DataChannels';
import { InvocationHistory } from './InvocationHistory';
import { budgetPresentation, invocationSummary, type Backend, type Budget } from './dataAiModelsData';
import { useDataAiLocale } from './dataAiModelsLocale';
import './data-ai-models.css';

const invocationCards = [
  ['Recorded invocations', undefined], ['Successful invocations', 'passed'],
  ['Failed invocations', 'failed'], ['Other invocation states', undefined],
] as const;
const invocationInfo = 'Invocation counts use the recorded start time. A local invocation record represents an execution through the backend integration. Billing requests, tokens, tasks and agents are separate units.';
const otherInfo = 'Other collects the supplied outcomes outside successful and failed. Local records can include running, limit or interrupted states. No breakdown is supplied.';
const backendInfo = 'Backend preference and configuration describe the assignment. Model fields are supplied independently. The last success and failure timestamps show when those recorded invocations started. Completion times and current reachability are separate.';
const backendIcons: Partial<Record<string, string>> = {
  cubefarm: 'M8 3h4v4H8zM10 7v4m-5 2v-2h10v2M3 13h4v4H3zm10 0h4v4h-4z',
  codex: 'M3 4h14v12H3zM6 8l3 2-3 2m5 0h3',
  claude: 'M3 4h14v10h-6l-4 3v-3H3zM6 8h8m-8 3h5',
};

export function DataView(props: ViewProps) {
  const { data, target, navigate } = props;
  const { t, label, count, exact } = useDataAiLocale();
  const [scope, setScope] = useState<Backend['id'] | null>(null);
  const daily = history(data, 'invocations', '24h');
  const { recorded, counts, mismatch } = invocationSummary(daily);
  const values = [recorded, counts?.[0], counts?.[1], counts?.[2]];
  const selected = data.ai.backends.find((backend) => backend.id === target.record);
  const openHistory = (backend: Backend['id']) => {
    setScope(backend);
    navigate({ view: 'data', section: 'invocations' });
  };

  return <div className="data-ai-status">
    <DataChannels {...props} />
    <div className="da-ai-head">
      <h3>{t('AI invocations · 24 hours')}</h3>
      <div className="portfolio-metrics status-grid da-kpis da-invocation-kpis">
        {invocationCards.map(([title, tone], i) => <Card key={title} title={t(title)} value={count(values[i])}
          state={values[i] ? tone : undefined}
          info={t(i === 3 ? otherInfo : invocationInfo) + ' ' + t('The fixed cards use all backends over 24 hours. Chart filters apply only to the chart.')} />)}
      </div>
      <p className="status-meta">{t('All backends')} · {t('Fixed window coverage')}: {label(daily?.coverage ?? 'unavailable')}
        {daily && <> · {exact(daily.from)} – {exact(daily.to)}</>}
        {daily?.coverage === 'partial' && <> · {t('Recorded in observed intervals')}</>}</p>
      {mismatch && <p className="status-tone-warn">{t('Retained count and outcome totals differ in the supplied series.')}</p>}
    </div>

    <Panel title="AI backends and model assignments" id="status-backends" info={t(backendInfo)}>
      {data.ai.backends.length ? <div className="da-three da-backend-grid">{data.ai.backends.map((backend) =>
        <BackendCard key={backend.id} row={backend} active={selected?.id === backend.id}
          open={() => navigate({ view: 'data', section: 'backends', record: backend.id })}
          showHistory={() => openHistory(backend.id)} />
      )}</div> : <p className="status-empty">{t('No backend records supplied')}</p>}
      {selected && <BackendDetails row={selected} budget={data.ai.budget} showHistory={() => openHistory(selected.id)}
        close={() => navigate({ view: 'data', section: 'backends' })} />}
    </Panel>

    <InvocationHistory data={data} scope={scope} setScope={setScope} />
    <LocalBudget budget={data.ai.budget} asOf={data.asOf} />
    <Panel title="External usage information" info={statusInfo.quotas}>
      <div className="da-three da-external">
        <section className="da-group"><h4>{t('Token usage')}</h4><div className="status-meta">{t('Input and output tokens')}</div>
          <strong>{t('Unavailable')}</strong><p className="status-meta">{t('Reliable input and output token accounting is unavailable in the supplied evidence.')}</p></section>
        <section className="da-group"><h4>{t('Provider quotas')}</h4><div className="status-meta">{t('Remaining external quota')}</div>
          <strong>{t('Unknown')}</strong><p className="status-meta">{t('Remaining external quota and renewal time are unknown. MoneyPrint’s local budget covers local admission.')}</p></section>
        <section className="da-group"><h4>{t('AI costs')}</h4><div className="status-meta">{t('Actual AI costs')}</div>
          <strong>{t('Unavailable')}</strong><p className="status-meta">{t('Actual AI costs require billing or dedicated accounting evidence. Invocation counts do not supply that evidence.')}</p></section>
      </div>
    </Panel>
  </div>;
}

function BackendCard({ row, active, open, showHistory }: { row: Backend; active: boolean; open: () => void; showHistory: () => void }) {
  const { t, label, compactTime } = useDataAiLocale();
  return <article className="da-group da-backend" data-preferred={row.assignment === 'preferred'}>
    <h4><button type="button" className="status-link da-backend-name" aria-pressed={active} onClick={open}>
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round"
        aria-hidden="true" focusable="false"><path d={backendIcons[row.id] ?? 'M4 5h12v10H4zM7 10h6'} /></svg>
      <span>{label(row.id)}</span>
    </button></h4>
    <div className="status-meta">{t('Configuration')} · {label(row.assignment)}</div>
    <Facts rows={[[ 'Observed model', row.observedModel ? <code>{row.observedModel}</code> : null],
      [t('Last recorded success'), <span className={row.lastSuccessAt ? 'status-tone-good' : undefined}>{compactTime(row.lastSuccessAt)}</span>],
      [t('Last recorded failure'), <span className={row.lastFailureAt ? 'status-tone-bad' : undefined}>{compactTime(row.lastFailureAt)}</span>]]} />
    <button type="button" className="status-link" onClick={showHistory}>{t('View invocation history')} ↗</button>
  </article>;
}

function BackendDetails({ row, budget, close, showHistory }: { row: Backend; budget: Budget; close: () => void; showHistory: () => void }) {
  const { t, label, exact } = useDataAiLocale();
  return <Detail title={label(row.id)} close={close}>
    <div className="da-detail-grid">
      <section className="da-group"><h4>{t('Configuration')}</h4>
        <Facts rows={[[ 'Configuration', label(row.assignment)], ['Configured model', row.configuredModel]]} /></section>
      <section className="da-group"><h4>{t('Model evidence')}</h4>
        <Facts rows={[[ 'Observed model', row.observedModel]]} /><p className="status-meta">{t('Model observation time and role assignments are not supplied.')}</p></section>
      <section className="da-group"><h4>{t('Invocation evidence')}</h4>
        <Facts rows={[[t('Last recorded success'), exact(row.lastSuccessAt)], [t('Last recorded failure'), exact(row.lastFailureAt)]]} /></section>
      <section className="da-group"><h4>{t('Scope and limitations')}</h4>
        <Facts rows={[[ 'Current reachability', label('unknown')],
          ...(row.id === budget.backend ? [['Local invocation budget', label(budget.state)]] as [string, string][] : [])]} />
        <button type="button" className="status-link" onClick={showHistory}>{t('View invocation history')} ↗</button>
      </section>
    </div>
  </Detail>;
}

function LocalBudget({ budget, asOf }: { budget: Budget; asOf: string }) {
  const { t, label, count, percent, exact, duration } = useDataAiLocale();
  const usable = budgetPresentation(budget, asOf);
  const tone = usable?.excess ? 'bad' : budget.state === 'throttled' ? 'warn' : 'blue';
  return <Panel title="Local invocation budget" id="status-budget"
    info={t('The rolling window counts recorded starts for this backend in the preceding 60 minutes. Earlier starts leave the window over time. The arithmetic remainder alone does not establish admission.') + ' ' + t('MoneyPrint supplies the reported local admission state. External provider availability and quota are separate measurements.')}>
    <div className="da-budget">
      <div className="da-budget-context">
        <strong>{label(budget.backend)}</strong>
        <span className="status-meta">{t(budget.scope === 'local-rolling-hour' ? 'Rolling hour' : 'Scope is incomparable')}</span>
      </div>
      {usable ? <>
        <div className={'da-budget-main status-tone-' + tone}><strong>{count(budget.used)} / {count(budget.limit)}</strong>
          <span>{percent(usable.ratio)}</span></div>
        <meter data-tone={tone} min={0} max={1} value={usable.meter} aria-label={t('Local budget utilization')}
          aria-valuetext={percent(usable.ratio)} style={{ backgroundSize: (usable.meter * 100) + '% 100%' }} />
        {usable.excess > 0 && <p className="status-tone-bad">{t('Invocations above the effective limit')}: {count(usable.excess)}</p>}
      </> : <p className="status-meta">{t('Budget utilization unavailable')}</p>}
      <dl className="da-three da-budget-values">
        {([['Counted in the rolling hour', budget.scope === 'local-rolling-hour' ? budget.used : null],
          [budget.limit === 0 || budget.scope === 'incomparable' ? 'Supplied limit' : 'Effective local limit', budget.limit],
          ['Arithmetic capacity remaining', budget.remaining]] as const).map(([name, value]) => <div key={name}><dt>{t(name)}</dt><dd>{count(value)}</dd></div>)}
      </dl>
      <Facts rows={[[t('Local invocation admission'), <span className={budget.state === 'throttled' ? 'status-tone-warn' : 'status-tone-neutral'}>{label(budget.state)}</span>],
        ['Observation time', exact(budget.at)],
        [t('Age of observation'), duration(elapsedSeconds(budget.at, asOf))],
        ['Reason', label(budget.reason)]]} />
      {budget.scope === 'incomparable' && budget.used !== null &&
        <p className="status-meta">{t('Supplied count from incomparable scope')}: {count(budget.used)}</p>}
    </div>
  </Panel>;
}
