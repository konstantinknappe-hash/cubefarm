// Grouped invocation counts and inspection of supplied historical intervals.
import { useState } from 'react';
import { historyWindows, type StatusHistory, type StatusSnapshot } from '../../../../../shared/tabletSystemStatus';
import { history, Panel } from './statusComponents';
import { activeInvocationBucket, invocationOutcomes, invocationSummary, type Backend, type Bucket } from './dataAiModelsData';
import { useDataAiLocale } from './dataAiModelsLocale';

export function InvocationHistory({ data, scope, setScope }: {
  data: StatusSnapshot; scope: Backend['id'] | null; setScope: (scope: Backend['id'] | null) => void;
}) {
  const { t, label, period } = useDataAiLocale();
  const [window, setWindow] = useState<StatusHistory['window']>('24h');
  const ids = new Set([...data.ai.backends.map((row) => row.id),
    ...data.histories.filter((series) => series.domain === 'invocations').map((series) => series.backend), scope]);
  const series = history(data, 'invocations', window, scope);
  const scopeLabel = scope ? label(scope) : t('All backends');
  return <Panel title="Backend invocation history" id="status-invocations"
    info={t('An interval includes invocation starts at its lower boundary and excludes its upper boundary. Hatched intervals have no supplied counts.')}
    action={<div className="da-buttons" role="group" aria-label={t('Time window')}>
      {historyWindows.map((id) => <button key={id} type="button" className="btn btn-small" aria-pressed={window === id}
        onClick={() => setWindow(id)}>{period(id)}</button>)}
    </div>}>
    <div className="da-buttons" role="group" aria-label={t('Historical scopes')}>
      {[null, ...[...ids].filter((id) => id !== null)].map((id) => <button key={id ?? 'all'} type="button" className="btn btn-small"
        aria-pressed={scope === id} onClick={() => setScope(id)}>{id ? label(id) : t('All backends')}</button>)}
    </div>
    {series ? <InvocationPlot key={window + ':' + scope} series={series} scopeLabel={scopeLabel} /> :
      <p className="status-empty">{t('Selected invocation history is unavailable')} · {scopeLabel}</p>}
  </Panel>;
}

function InvocationPlot({ series, scopeLabel }: { series: StatusHistory; scopeLabel: string }) {
  const { t, count, label, short, exact } = useDataAiLocale();
  const [selected, setSelected] = useState<Pick<Bucket, 'from' | 'to'>>();
  const { recorded, counts, maximum, ticks, unobserved, mismatch } = invocationSummary(series);
  const active = activeInvocationBucket(series.buckets, selected);
  if (selected && (active?.from !== selected.from || active?.to !== selected.to)) setSelected(undefined);
  const range = ({ from, to }: Bucket) => exact(from) + ' – ' + exact(to);
  const evidence = (bucket: Bucket) => bucket.counts ?
    bucket.counts.map((value, i) => t(invocationOutcomes[i]) + ': ' + count(value)).join(' · ') :
    t('Unobserved bucket');
  const select = ({ from, to }: Bucket) => setSelected({ from, to });
  return <figure className="status-chart da-history" data-domain="invocations" aria-label={t('Backend invocation history')}>
    <figcaption className="status-meta">
      {scopeLabel} · {exact(series.from)} – {exact(series.to)} · {t('Selected window coverage')}: {label(series.coverage)}
      {series.truncated && <> · {t('History is bounded')}</>}
    </figcaption>
    <dl className="da-outcome-summary">
      <div><dt>{t(series.coverage === 'partial' ? 'Outcomes in observed intervals' : 'Recorded invocations')}</dt>
        <dd data-missing={recorded === null}>{count(recorded)}</dd></div>
      {invocationOutcomes.map((name, i) => <div key={name}><dt>{t(name)}</dt>
        <dd data-missing={counts === null} className={counts?.[i] ? ['status-tone-good', 'status-tone-bad', 'status-tone-neutral'][i] : undefined}>
          {count(counts?.[i])}</dd></div>)}
    </dl>
    {mismatch && <p className="status-tone-warn">{t('Retained count and outcome totals differ in the supplied series.')}</p>}
    <div className="status-meta">{t('Invocation count')}</div>
    <div className="da-plot">
      <div className="da-ticks" aria-hidden="true">{ticks.map((tick) => <span key={tick}>{count(tick)}</span>)}</div>
      <div className="da-plot-area">
        <div className="da-grid-lines" aria-hidden="true">{ticks.map((tick) => <span key={tick} />)}</div>
        <div className="da-buckets" style={{ gridTemplateColumns: 'repeat(' + series.buckets.length + ', minmax(0, 1fr))' }}>
          {series.buckets.map((bucket, index) => <div className="da-bucket" key={bucket.from}>
            <button type="button" aria-label={[scopeLabel, range(bucket), evidence(bucket)].join(' · ')} aria-pressed={bucket === active}
              className={'status-bars da-bars' + (bucket.counts ? '' : ' status-bars-missing')}
              onFocus={() => select(bucket)} onMouseEnter={() => select(bucket)} onClick={() => select(bucket)}>
              {bucket.counts?.map((value, i) => <span aria-hidden="true" key={invocationOutcomes[i]} className={'status-bar status-series-' + i}
                style={{ height: value / maximum * 100 + '%' }} data-zero={value === 0} />)}
              {!bucket.counts && <span aria-hidden="true">—</span>}
            </button>
            <span className="da-tick-label" aria-hidden="true" data-major={index % 2 === 0}>{short(bucket.from, series.window === '24h')}</span>
          </div>)}
        </div>
      </div>
    </div>
    <div className="da-x-label status-meta">{t(series.window === '24h' ? 'Interval start · local time' : 'Interval start · local date')}</div>
    <ul className="status-legend">{invocationOutcomes.map((name, i) => <li key={name}><span className={'status-series-' + i} />{t(name)}</li>)}
      <li><span className="status-legend-missing" />{t('Unobserved bucket')}</li></ul>
    <div className="da-interval status-meta" role="status">
      {active ? <><strong>{scopeLabel} · {range(active)}</strong>
        <span>{evidence(active)}{active.counts && <> · {t('Observed interval')}</>}</span></> : t('Selected invocation history is unavailable')}
    </div>
    <p className="status-meta">{t('Retained records in window')}: {count(series.recordCount)} · {t('Coverage starts')}: {exact(series.coveredFrom)}
      {' · '}{t('Unobserved intervals')}: {count(unobserved)}</p>
  </figure>;
}
