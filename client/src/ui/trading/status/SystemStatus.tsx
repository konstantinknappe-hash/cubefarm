import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import {
  scenarios, statusErrors, statusSnapshot, systemStatusPath, type StatusScenario, type StatusSnapshot,
} from '../../../../../shared/tabletSystemStatus';
import { DiagnosticsView } from './activityStatusViews';
import { DataView } from './DataAiModels';
import { AgentsView } from './AgentsTasks';
import { TradingView } from './tradingStatusViews';
import { OverviewView } from './StatusOverview';
import { Facts, Hint, Select, StatusInfoProvider, secondsBetween, type StatusTarget, type StatusView, type ViewProps } from './statusComponents';
import { statusInfo, statusScenarioNames, useStatusLocale } from './statusLocale';
import './system-status.css';

const views: { id: StatusView; title: string; render: ComponentType<ViewProps> }[] = [
  { id: 'overview', title: 'Overview', render: OverviewView },
  { id: 'trading', title: 'Trading & Safety', render: TradingView },
  { id: 'agents', title: 'Agents & Tasks', render: AgentsView },
  { id: 'data', title: 'Data & AI Models', render: DataView },
  { id: 'diagnostics', title: 'Diagnostics & History', render: DiagnosticsView },
];
const errors: Record<string, string> = {
  transport: 'Unreachable provider', invalid: 'Invalid provider response', version: 'Unsupported API version',
  scope: 'Rejected data scope', denied: 'Access denied', query: 'Invalid query',
  'not-configured': 'Provider not configured', method: 'Method rejected',
};
type RequestState = {
  attempt: string | null; received: string | null; validated: string | null;
  pending: boolean; upstream: boolean | null; error: string | null; data: StatusSnapshot | null;
};
const emptyRequest: RequestState = { attempt: null, received: null, validated: null, pending: true, upstream: null, error: null, data: null };
const activeTime = () => new Date().toISOString();

export function SystemStatus({ technical }: { technical: ReactNode }) {
  const { t, stamp, age, compactAge } = useStatusLocale();
  const [scenario, setScenario] = useState<StatusScenario>('mixed');
  const [refresh, setRefresh] = useState(0);
  const [request, setRequest] = useState(emptyRequest);
  const [target, setTarget] = useState<StatusTarget>({ view: 'overview' });
  const [saved, setSaved] = useState<Partial<Record<StatusView, StatusTarget>>>({});
  const scroller = useRef<HTMLDivElement>(null);
  const positions = useRef<Partial<Record<StatusView, number>>>({});
  const pendingScroll = useRef<{ restore: boolean } | null>(null);
  const data = request.data?.scenario === scenario ? request.data : null;

  useEffect(() => {
    const cancel = new AbortController();
    const attempt = activeTime();
    setRequest((previous) => ({
      ...previous, attempt, pending: true, upstream: null, error: null,
    }));
    let received: string | null = null;
    let upstream: boolean | null = null;
    void (async () => {
      try {
        const reply = await fetch(`${systemStatusPath}?scenario=${scenario}`, {
          cache: 'no-store', credentials: 'same-origin', redirect: 'error', signal: cancel.signal,
        });
        received = activeTime();
        const body: unknown = await reply.json().catch(() => undefined);
        if (cancel.signal.aborted) return;
        if (reply.ok) {
          upstream = true;
          const parsed = statusSnapshot.safeParse(body);
          if (parsed.success && parsed.data.scenario === scenario) {
            setRequest({ attempt, received, validated: activeTime(), pending: false, upstream, error: null, data: parsed.data });
            return;
          }
          const error = body && typeof body === 'object' && 'mode' in body && body.mode !== 'fixture' ? 'scope' :
            body && typeof body === 'object' && 'version' in body && body.version !== 'moneyprint.tablet.system-status/v1' ? 'version' : 'invalid';
          setRequest((previous) => ({ ...previous, received, upstream, error, pending: false }));
          return;
        }
        const code = body && typeof body === 'object' && 'error' in body ? statusErrors.safeParse(body.error) : undefined;
        upstream = body && typeof body === 'object' && 'upstreamResponse' in body && typeof body.upstreamResponse === 'boolean' ?
          body.upstreamResponse : null;
        setRequest((previous) => ({ ...previous, received, upstream, error: code?.success ? code.data : 'transport', pending: false }));
      } catch {
        if (!cancel.signal.aborted) setRequest((previous) => ({ ...previous, received, upstream, error: 'transport', pending: false }));
      }
    })();
    return () => cancel.abort();
  }, [scenario, refresh]);

  const navigate = (next: StatusTarget, restore = false) => {
    if (scroller.current && next.view !== target.view) positions.current[target.view] = scroller.current.scrollTop;
    setSaved((previous) => ({ ...previous, [next.view]: { ...next, investigation: undefined } }));
    pendingScroll.current = { restore };
    setTarget({ ...next });
  };
  useLayoutEffect(() => {
    const current = scroller.current;
    if (!current || !pendingScroll.current) return;
    const { restore } = pendingScroll.current;
    pendingScroll.current = null;
    if (restore || !target.section) {
      current.scrollTop = positions.current[target.view] ?? 0;
      return;
    }
    const section = current.querySelector<HTMLElement>(`.status-view:not([hidden]) #status-${target.section}`);
    const destination = target.record && section?.querySelector<HTMLElement>('.status-detail') || section;
    if (destination) {
      const inset = parseFloat(getComputedStyle(current).paddingTop);
      current.scrollTop += destination.getBoundingClientRect().top - current.getBoundingClientRect().top - inset;
    }
  }, [target]);
  const overview = target.view === 'overview';
  const sourceAge = request.validated && data ? secondsBetween(data.asOf, request.validated) : null;
  const sourceAgeWarning = sourceAge === null && request.validated && data
    ? t('Browser validation clock precedes the snapshot reference') : undefined;
  const staleEvidence = data && (data.data.some((channel) => channel.status === 'stale') ||
    [data.trading.stateFreshness, data.trading.heartbeat, data.tasks.heartbeat, data.tasks.scan, data.checklist.observation,
      data.trading.reconciliation.freshness, ...data.trading.controls.map((control) => control.observation),
      ...data.checks.map((check) => check.freshness)].some((observation) => observation.state === 'stale'));
  return <div className="trading-theme trading-portfolio status-shell">
    <header className="status-header">
      <div><h2>{t('System Status')}</h2><div className="status-meta">MoneyPrint · {t('Paper trading')} · <strong>{t('Synthetic fixture')}</strong></div></div>
      <div className="status-header-actions">
        <Select label="Demo scenario" value={scenario} options={scenarios.map((value) => [value, statusScenarioNames[value]])}
          onChange={(value) => {
            const next = scenarios.find((candidate) => candidate === value);
            if (!next || next === scenario) return;
            setRequest(emptyRequest);
            setTarget({ view: target.view });
            setSaved({});
            setScenario(next);
          }} />
        <button type="button" className="btn btn-small" disabled={request.pending} onClick={() => setRefresh((old) => old + 1)}>
          {t(request.pending ? 'Refreshing…' : 'Refresh')}
        </button>
      </div>
    </header>
    <nav className="status-nav" aria-label={t('System Status')}>
      {views.map((view) => <button key={view.id} type="button" className="btn btn-small"
        aria-current={target.view === view.id ? 'page' : undefined}
        onClick={() => navigate(saved[view.id] ?? { view: view.id }, true)}>{t(view.title)}</button>)}
    </nav>
    <div className="status-scroll strategy-scroll" ref={scroller}>
      <StatusInfoProvider active={target.view + scenario}>
        {!overview && request.error && <div className="status-alert" role="alert">{t(errors[request.error] ?? 'Unreachable provider')}
          {data && <> · {t('Historical response retained')}</>}</div>}
        {overview && <section className="status-transport overview-transport" aria-label={t('Transport')}>
          <Hint title="Transport" text={`${t(statusInfo.transport)} ${t(statusInfo.overviewAge)}`} />
          <details><summary>
            <strong>{t('Transport')}</strong>
            <span className={request.error ? 'status-tone-bad' : request.pending ? 'status-tone-neutral' : 'status-tone-good'} role={request.error ? 'alert' : undefined}>
              {t(request.error ? errors[request.error] : request.pending ? 'Waiting for validation' : 'Validated fixture response')}
              {request.error && data && <> · {t('Historical response retained')}</>}
            </span>
            <span className="status-meta">{t('Snapshot age at validation')}: {compactAge(sourceAge)}
              {sourceAgeWarning && <> · {sourceAgeWarning}</>}</span>
            {staleEvidence && <span className="status-tone-warn">{t('Some observations are stale')}</span>}
            {data && data.trading.stateFreshness.at === null && <span className="status-tone-neutral">{t('Trader state unavailable')}</span>}
          </summary><Facts rows={[
            ['Last request attempt', stamp(request.attempt)], ['Last response received', stamp(request.received)],
            ['Provider response', t(request.upstream === null ? 'Unknown' : request.upstream ? 'Received' : 'Not received')],
            ['Last validated response', stamp(request.validated)],
            ['Snapshot generated', stamp(data?.generatedAt ?? null)], ['Snapshot reference time', stamp(data?.asOf ?? null)],
            ['Snapshot age at validation', <>{age(sourceAge)}{sourceAgeWarning && <> · {sourceAgeWarning}</>}{' '}
              <Hint title="Snapshot age at validation" text={statusInfo.overviewAge} /></>],
          ]} /></details>
        </section>}
        {!data && <p className="status-empty" role="status">{t(request.pending ? 'Loading synthetic observations…' : 'Unavailable observations')}</p>}
        {data && views.filter(({ id }) => id === target.view || id === 'overview' || saved[id]).map(({ id, render: View }) => <div key={id} hidden={id !== target.view} className="status-view">
          <View data={data} target={id === target.view ? target : saved[id] ?? { view: id }} navigate={navigate} />
        </div>)}
        {overview && <footer className="status-footer">{technical}</footer>}
      </StatusInfoProvider>
    </div>
  </div>;
}
