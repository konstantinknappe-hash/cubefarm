import { useState, type ReactNode } from 'react';
import type { StatusSnapshot } from '../../../../../shared/tabletSystemStatus';
import { useTabletLocale } from '../../tabletLocale';
import { Card, Catalog, Detail, Hint, Panel, shortId, type ViewProps } from './statusComponents';
import { statusInfo, useStatusLocale } from './statusLocale';
import { durationParts, elapsedSeconds, entryEvidenceWarning, localOrderEvidence } from './tradingSafetyData';
import './trading-safety.css';

type Trading = StatusSnapshot['trading'];
type Rule = Trading['rules'][number];
type Control = Trading['controls'][number];
type Open = (section: string, record?: string) => void;
const applicability = ['applicable', 'not-applied', 'not-applicable', 'unknown'] as const;
const tone: Record<string, string> = {
  'Conflicting evidence': 'warn', 'Entry permission unconfirmed': 'warn',
  active: 'bad', blocked: 'bad', failed: 'bad', 'entry-blocked': 'bad', stale: 'warn', paused: 'warn',
  warning: 'warn', recent: 'blue', passed: 'good', allowed: 'good', 'entry-allowed': 'good',
};
const killInfo = 'The Kill Switch blocks new entries on the inspected gateway paths. Risk-reducing exits can still be allowed. A stored activation does not automatically cancel orders or close positions. Stored state, runtime evidence and observed enforcement are shown separately.';
const ageInfo = 'Local order age runs from record creation to the snapshot. The marker is the source threshold and warnings apply strictly above it. Bars show local record age, independently of execution or fills.';
const riskInfo = 'Applicability comes from the supplied rule records. Counts cover only loaded rules. Configured and effective limits are separate, and a recorded decision concerns one observation.';
const connectivityInfo = 'Reachability, authentication and permissions require their own evidence. A reconciliation compares records at a specific time.';
const reconciliationCoverageInfo = 'Coverage applies to the supplied reconciliation evidence as a whole. Coverage of the latest comparison and completeness of the retained history are not reported separately.';
const modeInfo = 'The configured mode and profile come from the checked-in example. The observed mode and effective profile are recorded separately.';
const stateInfo = 'State duration runs from the recorded start to the state observation. Heartbeat age is a separate liveness observation.';
const safetyPurpose: Record<Control['id'], [string, string]> = {
  'kill-switch': ['New position entries', 'Applies an entry interlock across the observed gateway path.'],
  'risk-pause': ['Risk-managed entries', 'Represents a pause recorded by risk management.'],
  'autotrade-pause': ['Automatic strategy entries', 'Represents a recorded pause in automatic strategy trading.'],
  'experimental-stop': ['Experimental strategy entries', 'Scopes the stop to experimental strategies.'],
};
const rulePurpose: Record<Rule['id'], string> = {
  'position-size': 'Limits the size of one position relative to equity.',
  'gross-exposure': 'Limits total gross exposure across positions.',
  'daily-loss': 'Limits losses within a trading day.',
  drawdown: 'Limits the decline from an equity peak.',
  'daily-entry': 'Limits the number of new entries in a trading day.',
  'buying-power': 'Checks available buying power for an entry.',
  'account-permissions': 'Checks whether the account and instrument permit the entry.',
  'signal-validity': 'Checks whether the entry signal is still valid.',
  'experimental-limit': 'Applies limits within the experimental strategy scope.',
};

function useTradingFormat() {
  const status = useStatusLocale();
  const { locale } = useTabletLocale();
  const duration = (value: number | null) => value === null ? status.t('Unavailable') :
    durationParts(value).map(({ unit, value }) =>
      new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'short' }).format(value)).join(' ');
  const state = (value: string) => <span className={`status-tone-${tone[value] ?? 'neutral'}`}>{status.label(value)}</span>;
  const time = (at: string | null, asOf: string) => at ? <time dateTime={at} aria-label={status.stamp(at)} title={status.stamp(at)}>
    {duration(elapsedSeconds(at, asOf))}</time> : status.t('Unavailable');
  return { ...status, duration, state, time };
}

function Group({ title, info, children }: { title: string; info?: string; children: ReactNode }) {
  const { t } = useStatusLocale();
  return <section className="ts-group"><h4>{t(title)} {info && <Hint title={title} text={info} />}</h4>{children}</section>;
}

function TradingOperation({ trading, asOf }: { trading: Trading; asOf: string }) {
  const { t, label, time, stamp, duration, state } = useTradingFormat();
  const { language } = useTabletLocale();
  const { heartbeat, startup } = trading;
  const entryWarning = entryEvidenceWarning(trading);
  return <Panel title="Trading operation" id="status-trading-state">
    <div className="ts-groups ts-operation">
      <Group title="Trader state" info={stateInfo}>
        <dl><dt>{t('Trading state')}</dt><dd>{state(trading.state)} · {time(trading.stateAt, asOf)} {trading.stateFreshness.state === 'stale' && state('stale')}</dd>
          <dt>{t('Trader heartbeat')}</dt><dd>{time(heartbeat.at, asOf)} · {heartbeat.state === 'recent' ? <span className="status-tone-blue">{t('Recent heartbeat')}</span> : state(heartbeat.state)}</dd>
          <dt>{t('Freshness threshold')}</dt><dd>{duration(heartbeat.maxAgeSeconds)}</dd>
          <dt>{t('Recorded state duration')}</dt><dd>{duration(elapsedSeconds(trading.since, trading.stateAt))}</dd></dl>
        <details><summary>{t('Observation timestamps')}</summary><dl>
          <dt>{t('Observation time')}</dt><dd>{stamp(trading.stateAt)}</dd>
          <dt>{t('Recorded since')}</dt><dd>{stamp(trading.since)}</dd>
          <dt>{t('Trader heartbeat')}</dt><dd>{stamp(heartbeat.at)}</dd>
        </dl></details>
      </Group>
      <Group title="Trading permission" info={`${t(statusInfo.trading)} ${t('The API provides no timestamp that can be attributed independently to the entry-permission observation.')}`}>
        <dl><dt>{t('New entries')}</dt><dd>{state(entryWarning ?? trading.entry)}</dd>
          {entryWarning && <><dt>{t('Reported entry permission')}</dt><dd>{label(trading.entry)}</dd></>}
          <dt>{t('Reason')}</dt><dd>{label(trading.reason)}</dd></dl>
        <p className="status-meta">{t('No separate observation timestamp')}</p>
        {trading.stateFreshness.state === 'stale' && <p className="status-tone-warn">{t('Trader state is stale.')}</p>}
      </Group>
      <Group title="Trading configuration" info={modeInfo}>
        <dl><dt>{language === 'de-DE' ? 'Konfigurierter Handelsmodus' : 'Configured trading mode'}</dt><dd>{label(trading.configuredMode)}</dd>
          <dt>{t('Observed trading mode')}</dt><dd>{trading.observedMode ? label(trading.observedMode) : t('Unavailable')}</dd>
          <dt>{t('Configured risk profile')}</dt><dd>{trading.configuredProfile}</dd>
          <dt>{t('Effective profile')}</dt><dd>{trading.effectiveProfile ?? t('Unavailable')}</dd></dl>
      </Group>
      <Group title="Startup readiness" info={statusInfo.startup}>
        {startup ? <><p className="ts-result">{state(startup.result)}</p><p>{stamp(startup.at)}</p>
          <p className="status-meta">{t('Historical startup check')} · {label(startup.scope)}</p></> : <p>{t('Unavailable')}</p>}
        <p className="status-meta">{t('Current entry permission is recorded separately.')}</p>
      </Group>
    </div>
  </Panel>;
}

function SafetyMechanisms({ trading, asOf, selected, go }: { trading: Trading; asOf: string; selected?: string; go: Open }) {
  const { t, label, time, stamp, count, state } = useTradingFormat();
  const kill = trading.controls.find((item) => item.id === 'kill-switch');
  const control = trading.controls.find((item) => item.id === selected);
  const conflict = (item: Control) => (item.stored === 'active' && item.runtime === 'inactive') ||
    (item.stored === 'inactive' && item.runtime === 'active');
  const stored = (item: Control) => <>{state(item.stored)} {item.observation.state === 'stale' && <> · {state('stale')}</>}
    {item.observation.at && <> · {time(item.observation.at, asOf)}</>}</>;
  return <Panel title="Safety mechanisms" id="status-safety" info={killInfo}>
    {kill && <section className="ts-kill" data-restriction={kill.stored === 'active'}>
      <header><h4><button type="button" className="status-link" aria-pressed={selected === kill.id} onClick={() => go('safety', kill.id)}>Kill Switch</button></h4>
        <Hint title="Kill Switch" text={killInfo} /></header>
      <p className="status-meta">{t('Entry interlock on the inspected gateway paths.')}</p>
      <dl className="ts-kill-facts">
        <div><dt>{t('Stored state')}</dt><dd className="ts-result">{state(kill.stored)}</dd>
          <dd className="status-meta">{time(kill.observation.at, asOf)} {kill.observation.state === 'stale' && state('stale')}</dd></div>
        <div><dt>{t('Runtime observation')}</dt><dd>{state(kill.runtime)}</dd>
          {kill.runtimeAt && <dd className="status-meta">{time(kill.runtimeAt, asOf)}</dd>}</div>
        <div><dt>{t('Recorded enforcement')}</dt><dd>{state(kill.enforcement?.result ?? 'unavailable')}</dd>
          {kill.enforcement && <dd className="status-meta">{time(kill.enforcement.at, asOf)} · {label(kill.enforcement.reason)}</dd>}</div>
      </dl>
      {conflict(kill) && <p className="status-alert">{t('Stored and runtime observations disagree')}</p>}
    </section>}
    <Catalog rows={trading.controls.filter((item) => item.id !== 'kill-switch')} search={false} selected={selected}
      select={(id) => go('safety', id)}
      summary={`${count(trading.controls.length)} ${t('recorded safety mechanisms')}`} columns={[
        { name: 'Mechanism', value: (row) => label(row.id) },
        { name: 'Stored state', value: (row) => label(row.stored), render: stored },
        { name: 'Runtime observation', value: (row) => label(row.runtime), render: (row) => <>{state(row.runtime)}
          {conflict(row) && <span className="status-tone-warn"> · {t('Stored and runtime observations disagree')}</span>}</> },
        { name: 'Recorded enforcement', value: (row) => label(row.enforcement?.result ?? 'unavailable'), render: (row) => state(row.enforcement?.result ?? 'unavailable') },
      ]} />
    {control && <Detail title={label(control.id)} close={() => go('safety')}>
      {conflict(control) && <p className="status-alert">{t('Stored and runtime observations disagree')}</p>}
      <dl className="ts-detail-fields">
        <div><dt>{t('Scope')}</dt><dd>{t(safetyPurpose[control.id][0])}</dd></div>
        <div><dt>{t('Purpose')}</dt><dd>{t(safetyPurpose[control.id][1])}</dd></div>
        <div><dt>{t('Stored state')}</dt><dd>{stored(control)} · {stamp(control.observation.at)}</dd></div>
        <div><dt>{t('Runtime observation')}</dt><dd>{state(control.runtime)} · {stamp(control.runtimeAt)}</dd></div>
        <div><dt>{t('Recorded enforcement')}</dt><dd>{control.enforcement ?
          <>{state(control.enforcement.result)} · {stamp(control.enforcement.at)} · {label(control.enforcement.reason)}</> : t('Unavailable')}</dd></div>
      </dl>
      <p className="status-meta">{t(control.id === 'kill-switch' ? killInfo : 'Stored, runtime and enforcement evidence are independent.')}</p>
    </Detail>}
  </Panel>;
}

function RiskRules({ trading, selected, go }: { trading: Trading; selected?: string; go: Open }) {
  const { t, label, count, stamp, state } = useTradingFormat();
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const rule = trading.rules.find((item) => item.id === selected);
  const name = (id: Rule['id']) => id === 'gross-exposure' ? t('Gross exposure (rule)') :
    id === 'experimental-limit' ? t('Experimental strategy limit') : label(id);
  const category = (value: string) => value === 'all' ? t('All') : value === 'unknown' ? t('Unknown applicability') : label(value);
  const rows = trading.rules.filter((item) => (filter === 'all' || filter === item.applicability) &&
    [item.id, name(item.id), t(rulePurpose[item.id]), category(item.applicability)].some((value) =>
      value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())))
    .sort((a, b) => applicability.indexOf(a.applicability) - applicability.indexOf(b.applicability) || a.id.localeCompare(b.id));
  const limit = (value: number | null, unit: Rule['unit']) => value === null ? t('Unavailable') :
    unit ? `${count(value)} ${label(unit)}` : count(value);
  return <Panel title="Risk rules" id="status-rules" info={riskInfo}>
    <p className="status-meta">{t('Configured risk profile')}: <strong>{trading.configuredProfile}</strong> · {t('Effective profile')}: <strong>{trading.effectiveProfile ?? t('Unavailable')}</strong></p>
    <div className="ts-rule-filters" role="group" aria-label={t('Applicability')}>
      {['all', ...applicability].map((value) => <button key={value} className="btn btn-small" type="button" aria-pressed={filter === value}
        onClick={() => setFilter(value)}>{category(value)} <strong>{count(value === 'all' ? trading.rules.length :
          trading.rules.filter((item) => item.applicability === value).length)}</strong></button>)}
    </div>
    <Catalog rows={rows} search={false} defaultSort={null} pageSize={12} selected={selected} select={(id) => go('rules', id)}
      filtered={filter !== 'all' || Boolean(query.trim())}
      summary={<>{t('{matching} of {total} loaded rules').replace('{matching}', count(rows.length)).replace('{total}', count(trading.rules.length))} · {t('Loaded rule set')}</>}
      filter={<>
        <label className="status-filter">{t('Search risk rules')}<input type="search" maxLength={70} value={query} placeholder={t('Search risk rules')}
          onChange={(event) => setQuery(event.currentTarget.value)} /></label>
        {(filter !== 'all' || query) && <button className="btn btn-small" type="button" onClick={() => { setFilter('all'); setQuery(''); }}>{t('Reset')}</button>}
      </>} columns={[
        { name: 'Risk rule', value: (row) => name(row.id) },
        { name: 'Applicability', value: (row) => category(row.applicability) },
        { name: 'Latest decision', value: (row) => label(row.decision), render: (row) => state(row.decision) },
      ]} />
    {rule && <Detail title={name(rule.id)} close={() => go('rules')}>
      <p>{t(rulePurpose[rule.id])}</p>
      <dl className="ts-detail-fields">
        <div><dt>{t('Configured risk profile')}</dt><dd>{trading.configuredProfile}</dd></div>
        <div><dt>{t('Effective profile')}</dt><dd>{trading.effectiveProfile ?? t('Unavailable')}</dd></div>
        <div><dt>{t('Applicability')}</dt><dd>{category(rule.applicability)}</dd></div>
        <div><dt>{t('Configured limit')}</dt><dd>{limit(rule.configured, rule.unit)}</dd></div>
        <div><dt>{t('Effective limit')}</dt><dd>{limit(rule.effective, rule.unit)}</dd></div>
        <div><dt>{t('Latest decision')}</dt><dd>{state(rule.decision)}</dd></div>
        <div><dt>{t('Rule scope')}</dt><dd>{t('Entry validation')}</dd></div>
        <div><dt>{t('Observation time')}</dt><dd>{stamp(rule.at)}</dd></div>
        <div><dt>{t('Reason')}</dt><dd>{label(rule.reason)}</dd></div>
      </dl>
      <p className="status-meta">{t(riskInfo)}</p>
    </Detail>}
  </Panel>;
}

function BrokerObservations({ reconciliation, asOf, navigate }: {
  reconciliation: Trading['reconciliation']; asOf: string; navigate: ViewProps['navigate'];
}) {
  const { t, label, count, time, stamp, state } = useTradingFormat();
  const latest = reconciliation.records[0];
  const successful = reconciliation.records.find((row) => row.result === 'passed');
  const failed = reconciliation.records.find((row) => row.result === 'failed');
  return <Panel title="Broker reconciliation" id="status-broker" info={`${t(statusInfo.broker)} ${t(reconciliationCoverageInfo)}`}>
    <div className="ts-broker-result">
      <div><h4>{label(reconciliation.broker)}</h4><p className="status-meta">{t('Paper-trading adapter')} · {label(reconciliation.scope)}</p>
        <p className="status-meta">{t('Supplied reconciliation coverage')}: {label(reconciliation.coverage)}</p></div>
      <div><p>{t('Latest reconciliation')}</p><p className="ts-result">{state(latest?.result ?? 'unavailable')}</p>
        {latest && <p className="status-meta">{stamp(latest.at)} · {time(latest.at, asOf)} {reconciliation.freshness.state === 'stale' && state('stale')}</p>}</div>
      {latest && latest.reason !== 'none' && <p>{t('Reason')}: {label(latest.reason)}</p>}
    </div>
    <div className="ts-groups ts-broker-groups">
      <Group title="Last successful comparison"><p className={successful ? 'status-tone-good' : 'status-tone-neutral'}>{stamp(successful?.at ?? null)}</p></Group>
      <Group title="Last failed comparison"><p className={failed ? 'status-tone-bad' : 'status-tone-neutral'}>{stamp(failed?.at ?? null)}</p></Group>
      <Group title="Connectivity observations" info={connectivityInfo}>
        <dl><dt>{t('Current reachability')}</dt><dd>{label(reconciliation.reachability)}</dd>
          <dt>{t('Current authentication')}</dt><dd>{label(reconciliation.authentication)}</dd>
          <dt>{t('Current permissions')}</dt><dd>{label(reconciliation.permissions)}</dd></dl>
      </Group>
    </div>
    <h4 className="ts-subheading">{t('Recent reconciliation history')} <Hint title="Recent reconciliation history"
      text="The history lists the retained comparisons. Their count does not establish how complete the history is." /></h4>
    <Catalog rows={reconciliation.records} coverage={reconciliation.coverage} search={false} defaultSort={0} descending
      summary={reconciliation.coverage === 'unavailable' ? t('Monitoring data unavailable') :
        <>{count(reconciliation.records.length)} {t('retained comparisons')}</>}
      columns={[
        { name: 'Observation time', value: (row) => Date.parse(row.at), render: (row) => stamp(row.at) },
        { name: 'Result', value: (row) => label(row.result), render: (row) => state(row.result) },
        { name: 'Reason', value: (row) => label(row.reason) }, { name: 'Reference', value: (row) => shortId(row.id) },
      ]} />
    <p className="status-meta ts-observer">{t('Read-only data observer')}: <button type="button" className="status-link"
      onClick={() => navigate({ view: 'data', section: 'sources', record: 'etoro' })}>eToro ↗</button></p>
  </Panel>;
}

function PendingOrders({ orders, evidence }: { orders: Trading['orders']; evidence: ReturnType<typeof localOrderEvidence> }) {
  const { t, label, count, duration, stamp } = useTradingFormat();
  const { rows, threshold, exceeded, scale, oldestExceeded } = evidence;
  const hasAgeBars = threshold !== null && scale !== null && rows.some((row) => row.age !== null);
  return <Panel title="Pending local orders" id="status-orders" info={statusInfo.orders}>
    <div className="ts-groups ts-order-summary">
      <Group title="Pending local orders"><p className="ts-result">{count(orders.count)}</p></Group>
      <Group title="Above age threshold"><p className={`ts-result ${exceeded ? 'status-tone-warn' : ''}`}>{count(exceeded)}</p></Group>
      <Group title="Oldest pending age"><p className={`ts-result ${oldestExceeded ? 'status-tone-warn' : ''}`}>{duration(orders.oldestAgeSeconds)}</p></Group>
    </div>
    <p className="status-meta">{!hasAgeBars && <>{t('Local age threshold')}: {duration(threshold)} · </>}{t('Supplied order coverage')}: {label(orders.coverage)}
      <Hint title="Order age indicator" text={ageInfo} /></p>
    {hasAgeBars && <ul className="ts-age-legend status-meta" aria-label={t('Order age indicator')}>
      <li><span aria-hidden="true" />{t('Within the age threshold')}</li>
      <li><span aria-hidden="true" />{t('Age threshold exceeded')}</li>
      <li><span aria-hidden="true" />{t('Age threshold')}: {duration(threshold)}</li>
    </ul>}
    <Catalog rows={rows} coverage={orders.coverage} search={false} defaultSort={2} descending
      summary={t('Local processing records')} columns={[
        { name: 'Reference', value: (row) => shortId(row.id) },
        { name: 'Local status', value: (row) => label(row.phase) },
        { name: 'Age at snapshot', value: (row) => row.age, render: (row) => {
          const warning = (row.excess ?? 0) > 0;
          return <div className="ts-order-age" data-exceeded={warning}>
            <span className={warning ? 'status-tone-warn' : undefined}>{duration(row.age)}
              {warning && <> · {t('Above age threshold')}: {duration(row.excess)}</>}</span>
            {row.age !== null && threshold !== null && scale !== null && <span className="ts-age-bar" role="img"
              aria-label={`${t('Age at snapshot')}: ${duration(row.age)} · ${t('Local age threshold')}: ${duration(threshold)}`}>
              <span style={{ width: `${row.age / scale * 100}%` }} />
              <i style={{ left: `${threshold / scale * 100}%` }} />
            </span>}
          </div>;
        } },
        { name: 'Created at', value: (row) => Date.parse(row.createdAt), render: (row) => stamp(row.createdAt) },
        { name: 'Observation time', value: (row) => Date.parse(row.observedAt), render: (row) => stamp(row.observedAt) },
      ]} />
  </Panel>;
}

export function TradingView({ data, target, navigate }: ViewProps) {
  const { t, label, count, duration, stamp } = useTradingFormat();
  const { trading, asOf } = data;
  const { heartbeat, orders, reconciliation } = trading;
  const entryWarning = entryEvidenceWarning(trading);
  const evidence = localOrderEvidence(orders, asOf);
  const go: Open = (section, record) => navigate({ view: 'trading', section, record });
  return <div className="trading-safety">
    <div className="portfolio-metrics status-grid ts-kpis">
      <Card title="Configured trading mode" value={trading.configuredMode === 'signals-only' ? t('Signals-only') : label(trading.configuredMode)} info={modeInfo}
        caption={<>{t('Configured mode')} · {t('Risk profile')}: {trading.configuredProfile}</>} />
      <Card title="Trader heartbeat" value={duration(elapsedSeconds(heartbeat.at, asOf))} state={heartbeat.state}
        caption={<>{heartbeat.state === 'recent' ? t('Recent heartbeat') : label(heartbeat.state)}<br />{t('Freshness threshold')}: {duration(heartbeat.maxAgeSeconds)}</>}
        info={`${t(statusInfo.heartbeat)} ${stamp(heartbeat.at)}`} />
      <Card title="New entries" value={label(entryWarning ?? trading.entry)} state={entryWarning ?? trading.entry}
        caption={<>{entryWarning ? <>{t('Reported entry permission')}: {label(trading.entry)}</> : t('Observed entry permission')}
          {trading.reason !== 'none' && <><br />{t('Reason')}: {label(trading.reason)}</>}
          {trading.stateFreshness.state === 'stale' && <><br /><span className="status-tone-warn">{t('Trader state is stale.')}</span></>}</>}
        info={t(statusInfo.trading) + ' ' + t('A warning qualifies the reported permission when relevant safety evidence conflicts, is stale, or cannot confirm it.')} />
      <Card title="Pending local orders" value={count(orders.count)} info={statusInfo.orders}
        caption={<>{t('Oldest pending age')}: {duration(orders.oldestAgeSeconds)}
          {evidence.exceeded !== null && <> <br /><span className={evidence.exceeded ? 'status-tone-warn' : undefined}>{t('Above age threshold')}: {count(evidence.exceeded)}</span></>}</>} />
    </div>
    <p className="status-meta">{t('Observation ages are fixed at the snapshot reference time.')}</p>
    <TradingOperation trading={trading} asOf={asOf} />
    <SafetyMechanisms trading={trading} asOf={asOf} selected={target.section === 'safety' ? target.record : undefined} go={go} />
    <RiskRules trading={trading} selected={target.section === 'rules' ? target.record : undefined} go={go} />
    <BrokerObservations reconciliation={reconciliation} asOf={asOf} navigate={navigate} />
    <PendingOrders orders={orders} evidence={evidence} />
  </div>;
}
