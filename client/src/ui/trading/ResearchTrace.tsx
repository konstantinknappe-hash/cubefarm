import { useId, useRef, useState, type ReactNode } from 'react';
import { traceStages, type ResearchTrace } from '../../../../shared/tabletResearch';
import { Action, Tag, actionText, useResearchFormat } from './researchPresentation';

const referenceNames = {
  sources: 'Source {{0}}', analyses: 'Analysis {{0}}', reviews: 'Review {{0}}',
  signals: 'Signal {{0}}', orders: 'Order {{0}}',
} as const;
const icons = { sources: '▤', analyses: '≡', reviews: '✓', decision: '◆', signals: '↗', orders: '▦', result: '∑' } as const;
const counts = {
  sources: ['{{0}} linked source', '{{0}} linked sources'],
  analyses: ['{{0}} analysis', '{{0}} analyses'],
  reviews: ['{{0}} review', '{{0}} reviews'],
  signals: ['{{0}} linked signal', '{{0}} linked signals'],
  orders: ['{{0}} linked order', '{{0}} linked orders'],
  result: ['{{0}} attributed result', '{{0}} attributed results'],
} as const;

function TechnicalId({ id }: { id: string }) {
  const { t } = useResearchFormat();
  const [message, setMessage] = useState('');
  return <details className="research-technical"><summary>{t('Technical details')}</summary>
    <code>{id}</code><button className="btn btn-small" type="button" onClick={async () => {
      try {
        await navigator.clipboard.writeText(id);
        setMessage('Identifier copied');
      } catch {
        setMessage('Could not copy identifier');
      }
    }}>{t('Copy ID')}</button>{message && <small role="status">{t(message)}</small>}
  </details>;
}

export function ResearchTraceView({ trace }: { trace: ResearchTrace }) {
  const { t, label, deskLabel, stamp, number, money } = useResearchFormat();
  const { entry, decision } = trace;
  const root = useRef<HTMLElement>(null);
  const scope = useId();
  const [showConfidence, setShowConfidence] = useState(false);
  const confidenceInfoId = useId();
  const refs = new Map<string, { name: string; resolved: boolean }>();
  for (const stage of Object.keys(referenceNames) as (keyof typeof referenceNames)[]) {
    trace[stage].forEach((row, index) => {
      if (!refs.has(row.id)) refs.set(row.id, {
        name: t(referenceNames[stage], number(index + 1)),
        resolved: !('link' in row) || !row.link || row.link === 'recorded',
      });
    });
  }
  const targetId = (id: string) => scope + id;
  const follow = (id: string) => {
    const target = document.getElementById(targetId(id));
    if (!target || !root.current?.contains(target)) return;
    for (let ancestor = target.parentElement; ancestor && ancestor !== root.current; ancestor = ancestor.parentElement) {
      if (ancestor instanceof HTMLDetailsElement) ancestor.open = true;
    }
    if (target instanceof HTMLDetailsElement) target.open = true;
    const focus = target.querySelector<HTMLElement>(':scope > summary') ?? target;
    focus.focus({ preventScroll: true });
    const pane = root.current.parentElement;
    if (pane && getComputedStyle(pane).overflowY === 'auto' && pane.scrollHeight > pane.clientHeight) {
      pane.scrollTop += target.getBoundingClientRect().top - pane.getBoundingClientRect().top - 8;
    } else target.scrollIntoView({ block: 'nearest' });
  };
  const reference = (id: string) => {
    const ref = refs.get(id);
    return ref?.resolved
      ? <button className="research-reference" key={id} type="button" onClick={() => follow(id)}>{ref.name}</button>
      : <span key={id} className="research-unresolved">{label('unresolved_id')}</span>;
  };
  const references = (ids: string[]) => <span className="research-references">{[...new Set(ids)].map(reference)}</span>;
  const actor = deskLabel(entry.desk) ?? entry.producer ?? label(entry.kind);
  const stepRows = (steps: ResearchTrace['analyses']) => steps.map((step) =>
    <article key={step.id} id={targetId(step.id)} tabIndex={-1} className="research-record">
      <header><strong>{refs.get(step.id)?.name} · {step.role === 'analyst' ? t('Analyst') : /^reviewer_[0-9]+$/.test(step.role)
        ? t('Reviewer {{0}}', step.role.split('_')[1]) : step.role}</strong><Tag kind={step.status} /></header>
      <small>{stamp(step.at)}</small>
      {step.summary && <p>{step.summary}</p>}
      {step.assessment && <p>{step.assessment}</p>}
      {step.hypothesis && <div><h5>{t('Hypothesis')}</h5><p>{step.hypothesis}</p></div>}
      {(['arguments', 'risks', 'counterarguments'] as const).map((field) => step[field].length > 0 &&
        <section className="research-argument" data-category={field} key={field}>
          <h5>{t({ arguments: 'Supporting arguments', risks: 'Identified risks', counterarguments: 'Counterarguments' }[field])}</h5>
          {step[field].map((text, index) => <p key={index}>{text}</p>)}
        </section>)}
      {step.evidence.length > 0 && <div><h5>{t('Linked sources')}</h5>{references(step.evidence)}</div>}
      <TechnicalId id={step.id} />
    </article>);
  const orderColumns = ['Order', 'Status', 'Quantity', 'Filled quantity', 'Execution price'] as const;
  const content: Record<(typeof traceStages)[number], ReactNode> = {
    sources: trace.sources.map((row) => <article key={row.id} id={targetId(row.id)} tabIndex={-1} className="research-record">
      <header><strong>{refs.get(row.id)?.name} · {label(row.type)}</strong>
        {row.link && row.link !== 'recorded' && <Tag kind={row.link} />}</header>
      {row.provider && <small>{row.provider}</small>}
      {row.title && <h5>{row.title}</h5>}{row.summary && <p>{row.summary}</p>}
      <small>{t('Published')}: {stamp(row.publishedAt)} · {t('First recorded')}: {stamp(row.knownAt)}</small>
      {row.symbols.length > 0 && <small>{row.symbols.join(', ')}</small>}
      <small>{t('Original source link unavailable')}</small><TechnicalId id={row.id} />
    </article>),
    analyses: stepRows(trace.analyses),
    reviews: stepRows(trace.reviews),
    decision: decision && <div className="research-record"><Action action={decision.action} />
      <p>{decision.rationale ?? t('Recorded rationale unavailable')}</p>
      <small>{t('The displayed decision is the current recorded version.')}</small></div>,
    signals: trace.signals.map((row) => <article key={row.id} id={targetId(row.id)} tabIndex={-1} className="research-record">
      <header><strong>{refs.get(row.id)?.name}</strong>{row.action && <Action action={row.action} />}<Tag kind={row.status} /></header>
      <small>{stamp(row.at)}</small>{row.reason && <p>{row.reason}</p>}
      {row.orderIds.length > 0 && <div><h5>{t('Linked orders')}</h5>{references(row.orderIds)}</div>}
      <TechnicalId id={row.id} />
    </article>),
    orders: trace.orders.length > 0 && <div className="research-orders">
      <div className="research-order-head" aria-hidden="true">{orderColumns.map((column) => <span key={column}>{t(column)}</span>)}</div>
      {trace.orders.map((row) => {
        const signalIds = trace.signals.filter((signal) => signal.orderIds.includes(row.id)).map((signal) => signal.id);
        const priceLabel = row.priceKind === 'average' ? 'Average execution price' : 'Recorded execution price';
        return <details key={row.id} id={targetId(row.id)} className="research-order">
          <summary className="research-order-row">
            <strong>{refs.get(row.id)?.name}</strong><Tag kind={row.status} />
            <span><small className="research-order-label">{t('Requested quantity')}</small>{number(row.requested)}</span>
            <span><small className="research-order-label">{t('Cumulative filled quantity')}</small>
              {number(row.filled)}{row.filled !== null && row.requested !== null && ` / ${number(row.requested)}`}</span>
            <span title={t(priceLabel)}><small className="research-order-label">{t(priceLabel)}</small>
              {row.price === null ? t('Not recorded') : money.format(row.price)}</span>
          </summary>
          <div className="research-record">
            <small>{stamp(row.at)} · {t(priceLabel)}: {row.price === null ? t('Not recorded') : money.format(row.price)}</small>
            {row.evidence && <small>{label(row.evidence)}</small>}{row.reason && <p>{row.reason}</p>}
            {row.updates?.map((update) => <small key={update.at}>{label('cumulative')} · {stamp(update.at)} · {number(update.filled)}</small>)}
            {signalIds.length > 0 && <div><h5>{t('Linked signals')}</h5>{references(signalIds)}</div>}
            <TechnicalId id={row.id} />
          </div>
        </details>;
      })}
    </div>,
    result: trace.result.map((row, i) => <article key={i} className="research-record">
      <small>{t('Recorded realized P&L')}</small>
      <strong className="research-result" data-sign={Math.sign(row.amount)}>
        {new Intl.NumberFormat(money.resolvedOptions().locale, { style: 'currency', currency: row.currency, signDisplay: 'exceptZero' }).format(row.amount)}
      </strong>
      <p>{t('Signal-level attribution')} {reference(row.signalId)}</p>
    </article>),
  };
  return <article className="research-trace" ref={root}>
    <header className="research-summary">
      <div className="research-badges"><h3>{entry.symbols.join(', ') || t('Symbol unavailable')}</h3>
        {entry.action && <Action action={entry.action} />}</div>
      {entry.title && <p className="research-detail-title">{entry.title}</p>}
      <small>{actor} · {stamp(entry.at)}</small>
      <div className="research-badges">{entry.kind === 'analyst' && <Tag kind={entry.analysisStatus} />}
        <Tag kind={entry.outcome} /></div>
      <p>{decision?.rationale ?? t('Recorded rationale unavailable')}</p>
      {decision && <div className="research-assessment">
        <span><small>{t('Model confidence')} <button type="button" className="research-confidence-info"
          aria-label={t('About model confidence')} aria-expanded={showConfidence} aria-controls={confidenceInfoId}
          onClick={() => setShowConfidence((visible) => !visible)}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-8h.01" />
          </svg>
        </button></small>
          <strong>{decision.confidence === null ? t('Not recorded') : t('{{0}} out of 1', new Intl.NumberFormat(
            money.resolvedOptions().locale, { maximumSignificantDigits: 17 }).format(decision.confidence))}</strong>
          {decision.confidence !== null && <progress className="research-confidence-progress"
            aria-label={t('Model confidence')} value={decision.confidence} max={1} />}
          <small id={confidenceInfoId} hidden={!showConfidence}>
            {t('Model confidence is a recorded assessment on a 0–1 scale. It is not a calibrated probability of trading success.')}
          </small>
        </span>
        <span><small>{t('Time horizon')}</small><strong>{decision.horizon === null ? t('Not recorded') : t('{{0}} min', number(decision.horizon))}</strong></span>
      </div>}
      <TechnicalId id={entry.id} />
    </header>
    <div className="research-chain">{traceStages.map((stage) => {
      const count = stage === 'decision' ? null : trace[stage].length;
      const summary = stage === 'decision'
        ? (decision && actionText(decision.action))
        : t(counts[stage][count === 1 ? 0 : 1], number(count));
      return <details className="research-stage" key={stage}>
        <summary><span aria-hidden="true" className="research-stage-icon">{icons[stage]}</span><strong>{label(stage)}</strong>
          {trace.links[stage] === 'recorded' ? <small>{summary}</small> : <Tag kind={trace.links[stage]} />}</summary>
        <div className="research-stage-body">{content[stage]}
          {trace.links[stage] !== 'recorded' && <small>{label(trace.links[stage])}</small>}</div>
      </details>;
    })}</div>
  </article>;
}
