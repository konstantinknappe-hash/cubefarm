// Chart view for the source-defined diagnostic windows.
import { useState } from 'react';
import { historyWindows, type StatusHistory, type StatusSnapshot } from '../../../../../shared/tabletSystemStatus';
import { Panel, history } from './statusComponents';
import { selectTaskBucket } from './agentsTasksData';
import { diagnosticChart, type WindowBounds } from './diagnosticsHistoryData';
import { useDiagnosticsLocale } from './diagnosticsHistoryLocale';

const categories = ['Errors', 'Warnings', 'Warning clearances'] as const;

export function DiagnosticHistory({ data, inspect }: {
  data: StatusSnapshot; inspect: (interval: WindowBounds, period: StatusHistory['window']) => void;
}) {
  const { t, period } = useDiagnosticsLocale();
  const [window, setWindow] = useState<StatusHistory['window']>('24h');
  const series = history(data, 'diagnostics', window);
  return <Panel title={t('Diagnostic event history')} id="status-diagnostic-history"
    info={t('The total covers all recorded events in the stated scope. The chart shows errors, warnings, and clearances, so the bars may add up to less than the total. The source counts clearances by event type before classifying other events by severity. A clearance records a warning-state transition. Incident resolution requires separate evidence. Partial coverage limits the counts to the available evidence. Each interval includes its start and excludes its end.')}
    action={<div className="dh-buttons" role="group" aria-label={t('Time window')}>
      {historyWindows.map((id) => <button key={id} type="button" className="btn btn-small" aria-pressed={id === window}
        onClick={() => setWindow(id)}>{period(id)}</button>)}
    </div>}>
    {series ? <DiagnosticPlot key={window} series={series} inspect={(interval) => inspect(interval, window)} /> :
      <p className="status-empty">{t('Diagnostic history unavailable')}</p>}
  </Panel>;
}

function DiagnosticPlot({ series, inspect }: { series: StatusHistory; inspect: (interval: WindowBounds) => void }) {
  const { t, label, count, short, exact } = useDiagnosticsLocale();
  const [selected, setSelected] = useState<WindowBounds>();
  const { counts, maximum, ticks, unobserved } = diagnosticChart(series);
  const active = selectTaskBucket(series.buckets, selected);
  if (selected && (active?.from !== selected.from || active?.to !== selected.to)) setSelected(undefined);
  const range = ({ from, to }: WindowBounds) => exact(from) + ' – ' + exact(to);
  const description = ({ counts }: StatusHistory['buckets'][number]) => counts ?
    counts.map((value, i) => t(categories[i]) + ': ' + count(value)).join(' · ') :
    t('No usable observation in this interval');
  const select = ({ from, to }: WindowBounds) => setSelected({ from, to });

  return <figure className="status-chart dh-history" data-domain="diagnostics" aria-label={t('Diagnostic event history')}>
    <figcaption className="status-meta">
      {range(series)} · {t('Selected window coverage')}: {label(series.coverage)}
    </figcaption>
    <dl className="dh-outcome-summary">
      <div><dt>{t(series.coverage === 'partial' ? 'Retained event count' : 'Recorded events')}</dt>
        <dd data-missing={series.recordCount === null}>{count(series.recordCount)}</dd></div>
      {categories.map((name, i) => <div key={name}><dt>{t(name)}</dt>
        <dd data-missing={counts === null} className={counts?.[i] ? ['status-tone-bad', 'status-tone-warn', 'status-tone-blue'][i] : undefined}>
          {count(counts?.[i])}</dd></div>)}
    </dl>
    {series.coverage === 'partial' && <p className="status-meta">{t('Observed intervals only')} · {categories.map(t).join(' · ')}</p>}
    <div className="status-meta">{t('Recorded count')}</div>
    <div className="dh-plot">
      <div className="dh-ticks" aria-hidden="true">{ticks.map((tick) => <span key={tick}>{count(tick)}</span>)}</div>
      <div className="dh-plot-area">
        <div className="dh-grid-lines" aria-hidden="true">{ticks.map((tick) => <span key={tick} />)}</div>
        <div className="dh-buckets" style={{ gridTemplateColumns: 'repeat(' + series.buckets.length + ', minmax(0, 1fr))' }}>
          {series.buckets.map((bucket, index) => <div className="dh-bucket" key={bucket.from}>
            <button type="button" aria-label={range(bucket) + ' · ' + description(bucket)} aria-pressed={bucket === active}
              className={'status-bars dh-bars' + (bucket.counts ? '' : ' status-bars-missing')}
              onMouseEnter={() => select(bucket)} onFocus={() => select(bucket)} onClick={() => select(bucket)}>
              {bucket.counts?.map((value, i) => <span key={categories[i]} aria-hidden="true" className={'status-bar status-series-' + i}
                style={{ height: value / maximum * 100 + '%' }} data-zero={value === 0} />)}
              {!bucket.counts && <span aria-hidden="true">—</span>}
            </button>
            <span className="dh-tick-label" aria-hidden="true" data-major={index % 2 === 0}>{short(bucket.from, series.window === '24h')}</span>
          </div>)}
        </div>
      </div>
    </div>
    <div className="dh-x-label status-meta">{t(series.window === '24h' ? 'Interval start · local time' : 'Interval start · local date')}</div>
    <ul className="status-legend">{categories.map((name, i) => <li key={name}><span className={'status-series-' + i} />{t(name)}</li>)}
      <li><span className="status-legend-missing" />{t('Unobserved bucket')}</li></ul>
    <p className="status-meta">{t('Informational events outside the plotted categories are included in the total but are not displayed as bars.')}</p>
    <div className="dh-interval">
      <div className="status-meta" role="status">{active ? <>
        <strong>{range(active)}</strong><span>{description(active)}{active.counts && <> · {t('Observed interval')}</>}</span>
      </> : t('Diagnostic history unavailable')}</div>
      {active?.counts && <button type="button" className="status-link" onClick={() => inspect({ from: active.from, to: active.to })}>
        {t('View events in this interval')} ↗</button>}
    </div>
    <p className="status-meta">{t('Retained records in window')}: {count(series.recordCount)} · {t('Coverage starts')}: {exact(series.coveredFrom)}
      {' · '}{t('Unobserved intervals')}: {count(unobserved)}{series.truncated && <> · {t('History is bounded')}</>}</p>
  </figure>;
}
