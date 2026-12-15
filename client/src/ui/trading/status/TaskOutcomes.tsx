// Historical outcomes from the source-provided, half-open task buckets.
import { useState } from 'react';
import { historyWindows, type StatusHistory, type StatusSnapshot } from '../../../../../shared/tabletSystemStatus';
import { outcomes, retainedTaskOutcomeMismatch, selectTaskBucket, summarizeTaskBuckets } from './agentsTasksData';
import { useAgentsLocale } from './agentsTasksLocale';
import { history, Panel } from './statusComponents';

export function TaskOutcomes({ data }: { data: StatusSnapshot }) {
  const { t, period } = useAgentsLocale();
  const [window, setWindow] = useState<StatusHistory['window']>('24h');
  const series = history(data, 'tasks', window);
  return <Panel title="Task outcomes" info={t('Observed intervals can contain zero outcomes. Hatched intervals have no supplied counts. Summaries in partially covered windows count outcomes in observed intervals only.') + ' ' + t('Each interval includes its start and excludes its end.')}
    action={<div className="agents-buttons" role="group" aria-label={t('Time window')}>
      {historyWindows.map((id) => <button key={id} type="button" className="btn btn-small" aria-pressed={window === id}
        onClick={() => setWindow(id)}>{period(id)}</button>)}
    </div>}>
    {series ? <OutcomeChart key={window} series={series} mismatch={retainedTaskOutcomeMismatch(data.tasks.records, series)} /> : <p>{t('Task outcomes unavailable')}</p>}
  </Panel>;
}

function OutcomeChart({ series, mismatch }: { series: StatusHistory; mismatch: boolean }) {
  const { t, label, count, short, stamp, exactStamp } = useAgentsLocale();
  const [selected, setSelected] = useState<Pick<StatusHistory['buckets'][number], 'from' | 'to'>>();
  const { counts, total, maximum, ticks, unobserved } = summarizeTaskBuckets(series);
  const active = selectTaskBucket(series.buckets, selected);
  if (selected && (active?.from !== selected.from || active?.to !== selected.to)) setSelected(undefined);
  const description = (bucket: StatusHistory['buckets'][number]) => [
    exactStamp(bucket.from) + ' – ' + exactStamp(bucket.to),
    bucket.counts ? bucket.counts.map((value, i) => label(outcomes[i]) + ': ' + count(value)).join(' · ') :
      t('Unobserved bucket'),
  ];
  return <figure className="status-chart agents-chart" data-domain="tasks" aria-label={t('Recorded task outcomes')}>
    <figcaption className="status-meta">
      {stamp(series.from)} – {stamp(series.to)} · {t('Coverage of the selected period')}: {label(series.coverage)}
      {series.truncated && <> · {t('History is bounded')}</>}
    </figcaption>
    <dl className="agents-outcome-summary">
      <div><dt>{t(series.coverage === 'partial' ? 'Outcomes in observed intervals' : 'Recorded outcomes')}</dt><dd data-unavailable={total === null}>{count(total)}</dd></div>
      {outcomes.map((state, i) => <div key={state}><dt>{label(state)}</dt><dd data-unavailable={counts === null} className={counts ? ['status-tone-good', 'status-tone-bad', 'status-tone-neutral'][i] : undefined}>{count(counts?.[i])}</dd></div>)}
    </dl>
    {mismatch && <p className="status-tone-warn">{t('Some retained task outcomes exceed the corresponding observed bucket counts. The two sources are shown separately.')}</p>}
    <div className="status-meta">{t('Recorded count')}</div>
    <div className="agents-plot">
      <div className="agents-ticks" aria-hidden="true">{ticks.map((tick) => <span key={tick}>{count(tick)}</span>)}</div>
      <div className="agents-plot-area">
        <div className="agents-grid-lines" aria-hidden="true">{ticks.map((tick) => <span key={tick} />)}</div>
        <div className="agents-buckets" style={{ gridTemplateColumns: 'repeat(' + series.buckets.length + ', minmax(0, 1fr))' }}>
          {series.buckets.map((bucket, index) => <div className="agents-bucket" key={bucket.from}>
            <button type="button" aria-label={description(bucket).join(' · ')} aria-pressed={bucket === active}
              className={'agents-bars' + (bucket.counts ? '' : ' status-bars-missing')}
              onFocus={() => setSelected(bucket)}
              onMouseEnter={(event) => {
                // Scroll can move another bar under the pointer while keyboard focus stays put.
                if (!event.currentTarget.closest('.agents-buckets')?.contains(document.activeElement)) setSelected(bucket);
              }}
              onClick={() => setSelected(bucket)}>
              {bucket.counts?.map((value, i) => <span aria-hidden="true" key={outcomes[i]} className={'status-bar status-series-' + i}
                style={{ height: value / maximum * 100 + '%' }} data-zero={value === 0} />)}
              {!bucket.counts && <span aria-hidden="true">—</span>}
            </button>
            <span className="agents-tick-label" aria-hidden="true" data-major={index % 2 === 0}>
              {short(bucket.from, series.window === '24h')}
            </span>
          </div>)}
        </div>
      </div>
    </div>
    <div className="agents-x-label status-meta">{t(series.window === '24h' ? 'Interval start · local time' : 'Interval start · local date')}</div>
    <ul className="status-legend">{outcomes.map((state, i) => <li key={state}><span className={'status-series-' + i} />{label(state)}</li>)}
      <li><span className="status-legend-missing" />{t('Unobserved bucket')}</li></ul>
    <div className="agents-interval status-meta" role="status">
      {active ? <><strong>{description(active)[0]}</strong><span>{description(active)[1]} · {t(active.counts ? 'Full bucket coverage' : 'No observation in this interval')}</span></> :
        t('Task outcomes unavailable')}
    </div>
    <div className="status-meta">{t('Retained records in window')}: {count(series.recordCount)} · {t('Coverage starts')}: {stamp(series.coveredFrom)}
      {' · '}{t('Unobserved intervals')}: {count(unobserved)}</div>
  </figure>;
}
