// The desk briefing board up close (docs/desk-briefing.md): the CEO's latest briefing in full (what changed, the
// watchlist with why and trigger, each position's thesis and exit plan, the planned moves, the sectors, the risks),
// the earlier headlines, the watchlist, and the manager's questions to the research team with their answers. The
// question box and the approve/reject of a loss review's proposed desk rules are the only things here that send
// anything: one file into MoneyPrint's inbox, never an order.
import { useEffect, useState } from 'react';
import { PROPOSAL_NOTE_MAX, QUESTION_MAX, RULE_TARGETS, type ChangeProposal, type Inquiry, type ProposalDecision, type RuleChoice } from '../../../shared/briefing';
import { api } from '../api';
import { formatDate, formatTime, useT } from '../i18n';
import { useStore } from '../store';
import { BRIEFING_STATE_COLOR, kindLabel } from '../world/briefingDraw';
import { briefingState } from '../world/BriefingWall';
import { Panel } from './Panel';

const when = (ms: number | null) => (ms ? `${formatDate(ms, { day: '2-digit', month: '2-digit' })} ${formatTime(ms)}` : '');

function Answer({ q }: { q: Inquiry }) {
  const t = useT();
  const a = q.answer;
  const status = a ? 'answered' : q.status === 'queued' ? 'queued' : 'sent';
  return (
    <li className="briefing-question">
      <p className="briefing-q">
        „{q.question}“ <span className={`briefing-status ${status}`}>{t(`briefing.status.${status}`)}</span>
        <span className="trading-muted"> · {when(q.askedAt)}</span>
      </p>
      {a && (
        <div className="briefing-answer">
          <p>
            <b>{t('briefing.verdict')}:</b> {a.verdict} <span className="trading-muted">· {t('briefing.confidence', { pct: Math.round(a.confidence * 100) })}</span>
          </p>
          <p>{a.answer}</p>
          {a.entry_plan && (
            <p>
              <b>{t('briefing.entry')}:</b> {a.entry_plan}
            </p>
          )}
          {a.exit_plan && (
            <p>
              <b>{t('briefing.exit')}:</b> {a.exit_plan}
            </p>
          )}
          {!!a.signals_to_watch.length && (
            <p>
              <b>{t('briefing.signals')}:</b> {a.signals_to_watch.join(' · ')}
            </p>
          )}
          {!!a.risks.length && (
            <p>
              <b>{t('briefing.risks')}:</b> {a.risks.join(' · ')}
            </p>
          )}
          {!!a.sources.length && (
            <p className="briefing-sources">
              <b>{t('briefing.sources')}:</b>{' '}
              {a.sources.map((u, i) => (
                <a key={u} href={u} target="_blank" rel="noreferrer noopener">
                  [{i + 1}]
                </a>
              ))}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

const TARGETS: readonly string[] = RULE_TARGETS;
const FACTS = ['entry_at', 'entry_price', 'exit_at', 'exit_price', 'first_seen_at', 'high_before_entry', 'high_before_entry_at', 'pct_below_high_at_entry', 'minutes_since_high_at_entry'];
const factValue = (label: string, value: string) => (label.endsWith('_at') && Number.isFinite(Date.parse(value)) ? when(Date.parse(value)) : value);

function Proposal({ p }: { p: ChangeProposal }) {
  const t = useT();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  // Which rules to take over and for which desk; all, as proposed, until the manager changes it.
  const [picks, setPicks] = useState(() => p.changes.map((c) => ({ take: true, target: TARGETS.includes(c.proposedAppliesTo) ? c.proposedAppliesTo : 'all' })));
  const taken = picks.filter((x) => x.take).length;
  const asProposed = picks.every((x, i) => x.take && x.target === p.changes[i].proposedAppliesTo);
  const rules: RuleChoice[] | null = asProposed ? null : picks.flatMap((x, i) => (x.take ? [{ index: i, appliesTo: x.target }] : []));
  const setPick = (i: number, patch: Partial<{ take: boolean; target: string }>) => setPicks((all) => all.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const decide = async (decision: ProposalDecision) => {
    if (busy || (decision === 'approve' && !taken)) return;
    setBusy(true);
    try {
      await api.decideProposal(p.id, decision, note.trim(), decision === 'approve' ? rules : null);
    } catch {
      // the api already shows the error as a toast
    } finally {
      setBusy(false);
    }
  };
  const statusClass = p.status === 'pending' ? 'queued' : p.status === 'approved' ? 'answered' : 'sent';
  return (
    <li className="briefing-question briefing-proposal">
      <p className="briefing-q">
        <span className="sym">{p.symbol}</span> <b>{p.pnl === null ? '' : `${p.pnl.toFixed(2)} $`}</b>
        {p.returnPct !== null && <span className="trading-muted"> ({p.returnPct.toFixed(1)} %)</span>}{' '}
        <span className={`briefing-status ${statusClass}`}>{t(`briefing.proposal.status.${p.status}`)}</span>
        <span className="trading-muted"> · {when(p.createdAt)}</span>
      </p>
      <div className="briefing-answer">
        <p>
          <b>{t('briefing.proposal.happened')}:</b> {p.summary}
        </p>
        <p>
          <b>{t('briefing.proposal.cause')}:</b> {p.rootCause}
        </p>
        {!!p.facts.length && (
          <p className="trading-muted">
            <b>{t('briefing.proposal.facts')}:</b>{' '}
            {p.facts
              .filter((f) => FACTS.includes(f.label))
              .map((f) => `${t(`briefing.proposal.fact.${f.label.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())}` as 'briefing.proposal.fact.entryAt')}: ${factValue(f.label, f.value)}`)
              .join(' · ')}
          </p>
        )}
        {p.reviews.map((r, i) => (
          <p key={i}>
            <b>{t('briefing.proposal.reviewer', { n: i + 1 })}:</b> {r.whatHappened} <i>{r.rootCause}</i>
            {r.avoidable && <span className="trading-muted"> · {t('briefing.proposal.avoidable', { value: r.avoidable })}</span>}
          </p>
        ))}
        {p.agreement && (
          <p>
            <b>{t('briefing.proposal.agreement')}:</b> {p.agreement}
          </p>
        )}
        <b>{t('briefing.proposal.changes')}</b>
        {p.status === 'pending' && <p className="trading-muted small">{t('briefing.proposal.pickHint')}</p>}
        <ul className="briefing-list briefing-rules">
          {p.changes.map((c, i) => {
            const target = (x: string) => t(`briefing.proposal.target.${TARGETS.includes(x) ? x : 'all'}` as 'briefing.proposal.target.all');
            const pending = p.status === 'pending';
            return (
              <li key={i} className={c.accepted === false ? 'briefing-rule-dropped' : undefined}>
                {pending ? (
                  <label className="briefing-rule-pick">
                    <input type="checkbox" checked={picks[i]?.take ?? true} onChange={(e) => setPick(i, { take: e.target.checked })} aria-label={t('briefing.proposal.take')} />
                    <select value={picks[i]?.target ?? 'all'} disabled={!picks[i]?.take} onChange={(e) => setPick(i, { target: e.target.value })} onKeyDown={(e) => e.stopPropagation()} aria-label={t('briefing.proposal.forDesk')}>
                      {TARGETS.map((x) => (
                        <option key={x} value={x}>
                          {target(x)}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <span className="briefing-stance">
                    {c.accepted === true ? '✓ ' : c.accepted === false ? '✗ ' : ''}
                    {target(c.appliesTo)}
                  </span>
                )}{' '}
                {c.rule}
                {c.why && <span className="trading-muted"> · {c.why}</span>}
                {!pending && c.accepted && c.appliesTo !== c.proposedAppliesTo && (
                  <span className="trading-muted"> · {t('briefing.proposal.movedFrom', { desk: target(c.proposedAppliesTo) })}</span>
                )}
              </li>
            );
          })}
        </ul>
        {p.expectedImprovement && (
          <p>
            <b>{t('briefing.proposal.better')}:</b> {p.expectedImprovement}
          </p>
        )}
        {p.note && (
          <p className="trading-muted">
            {t('briefing.proposal.note')}: {p.note}
          </p>
        )}
        {p.status === 'approved' && <p className="briefing-sent">{t('briefing.proposal.applied')}</p>}
        {p.status === 'pending' && (
          <form
            className="briefing-decide"
            onSubmit={(e) => {
              e.preventDefault();
            }}
          >
            <input
              value={note}
              maxLength={PROPOSAL_NOTE_MAX}
              placeholder={t('briefing.proposal.notePlaceholder')}
              aria-label={t('briefing.proposal.notePlaceholder')}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()} // typing here must not walk the player
            />
            <button type="button" disabled={busy || !taken} onClick={() => void decide('approve')}>
              {taken === p.changes.length ? t('briefing.proposal.approve') : t('briefing.proposal.approveSome', { n: taken, total: p.changes.length })}
            </button>
            <button type="button" disabled={busy} onClick={() => void decide('reject')}>
              {t('briefing.proposal.reject')}
            </button>
          </form>
        )}
      </div>
    </li>
  );
}

function AskBox() {
  const t = useT();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const send = async () => {
    const q = text.trim();
    if (!q || busy) return;
    setBusy(true);
    try {
      await api.askResearch(q);
      setText('');
      setSent(true);
    } catch {
      // the api already shows the error as a toast
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="trading-card briefing-ask">
      <h3>{t('briefing.ask')}</h3>
      <p className="trading-muted">{t('briefing.askHint')}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <textarea
          value={text}
          maxLength={QUESTION_MAX}
          rows={2}
          placeholder={t('briefing.askPlaceholder')}
          aria-label={t('briefing.ask')}
          onChange={(e) => {
            setText(e.target.value);
            setSent(false);
          }}
          onKeyDown={(e) => {
            e.stopPropagation(); // typing here must not walk the player
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <button type="submit" disabled={busy || !text.trim()}>
          {busy ? t('briefing.sending') : t('briefing.send')}
        </button>
      </form>
      {sent && <p className="briefing-sent">{t('briefing.sent')}</p>}
    </section>
  );
}

export function BriefingPanel() {
  const t = useT();
  const v = useStore((s) => s.briefing);
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setClock(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const state = briefingState(v, clock);
  const b = v.briefing;
  const none = <p className="trading-muted">{t('briefing.empty')}</p>;
  return (
    <Panel title={t('briefing.title')} wide accent="#38d6ff" className="trading-panel briefing-panel">
      <div className="trading-body">
        <div className="trading-top">
          <span className="trading-badge paper">{t('trading.paper')}</span>
          <span className="trading-badge" style={{ color: BRIEFING_STATE_COLOR[state], borderColor: BRIEFING_STATE_COLOR[state] }}>
            {t(`briefing.state.${state}`)}
          </span>
          {v.briefingAt && <span className="trading-muted">{t('briefing.at', { time: when(v.briefingAt) })}</span>}
          {v.error && <span className="trading-muted">{t('briefing.error', { error: v.error })}</span>}
        </div>
        {state === 'mock' && <p className="trading-mock">{t('briefing.mockBanner')}</p>}

        {!!v.proposals.length && (
          <section className="trading-card">
            <h3>{t('briefing.proposals')}</h3>
            <p className="trading-muted">{t('briefing.proposalsHint')}</p>
            <ul className="briefing-questions">
              {v.proposals.map((p) => (
                <Proposal key={p.id} p={p} />
              ))}
            </ul>
          </section>
        )}

        <section className="trading-card">
          <h3>{b?.headline || t('briefing.none')}</h3>
          {b?.what_changed && (
            <p>
              <b>{t('briefing.changed')}:</b> {b.what_changed}
            </p>
          )}
          {b?.risks && (
            <p>
              <b>{t('briefing.risks')}:</b> {b.risks}
            </p>
          )}
        </section>

        <AskBox />

        <section className="trading-card">
          <h3>
            {v.savingsPlan ? `${t('briefing.savings', { month: v.savingsPlan.month })} · ${t(`briefing.stage.${v.savingsPlan.stage === 'final' ? 'final' : v.savingsPlan.stage === 'research' ? 'research' : 'proposal'}`)}` : t('briefing.savings', { month: '' })}
          </h3>
          {!v.savingsPlan ? (
            <p className="trading-muted">{t('briefing.savingsNone')}</p>
          ) : (
            <>
              <p>{v.savingsPlan.summary}</p>
              {!!v.savingsPlan.allocation.length && (
                <>
                  <b>{t('briefing.allocation')}</b>
                  <ul className="briefing-list">
                    {v.savingsPlan.allocation.map((a, i) => (
                      <li key={i}>
                        <span className="sym">{a.symbol || a.name}</span> <b>{Math.round(a.eur).toLocaleString('de-DE')} €</b> {a.name}
                        {a.isin && <span className="trading-muted"> · {a.isin}</span>}
                        {a.sleeve && <span className="briefing-stance"> {t(`briefing.sleeve.${['core', 'dividend', 'growth', 'tactical'].includes(a.sleeve) ? a.sleeve : 'core'}` as 'briefing.sleeve.core')}</span>}
                        <br />
                        {a.why}
                        {(a.holdFor || a.exitPlan) && (
                          <span className="trading-muted">
                            <br />
                            {a.holdFor && `${t('briefing.holdFor')}: ${a.holdFor}`}
                            {a.holdFor && a.exitPlan && ' · '}
                            {a.exitPlan && `${t('briefing.exit')}: ${a.exitPlan}`}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {!!v.savingsPlan.lookingAt.length && (
                <>
                  <b>{t('briefing.lookingAt')}</b>
                  <ul className="briefing-list">
                    {v.savingsPlan.lookingAt.map((c, i) => (
                      <li key={i}>
                        <span className="sym">{c.symbol || c.name}</span> <span className="briefing-stance">{c.status}</span> {c.why}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {v.savingsPlan.changes && (
                <p>
                  <b>{t('briefing.changes')}:</b> {v.savingsPlan.changes}
                </p>
              )}
              {v.savingsPlan.risks && (
                <p>
                  <b>{t('briefing.risks')}:</b> {v.savingsPlan.risks}
                </p>
              )}
              {!!v.savingsPlan.sources.length && (
                <p className="briefing-sources">
                  <b>{t('briefing.sources')}:</b>{' '}
                  {v.savingsPlan.sources.map((u, i) => (
                    <a key={u} href={u} target="_blank" rel="noreferrer noopener">
                      [{i + 1}]
                    </a>
                  ))}
                </p>
              )}
            </>
          )}
        </section>

        <div className="trading-cols">
          <section className="trading-card">
            <h3>{t('briefing.activity')}</h3>
            {v.activity.length ? (
              <ul className="briefing-list">
                {v.activity.map((a, i) => (
                  <li key={i}>
                    <span className={`briefing-status ${a.status === 'running' ? 'answered' : 'queued'}`}>{t(a.status === 'running' ? 'briefing.running' : 'briefing.queued')}</span>{' '}
                    <span className="sym">{a.symbol || '—'}</span> {kindLabel(a.kind)}
                    {a.title && <span className="trading-muted"> · {a.title}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="trading-muted">{t('briefing.noActivity')}</p>
            )}
          </section>
          <section className="trading-card">
            <h3>{t('briefing.decisions')}</h3>
            {v.decisions.length ? (
              <ul className="briefing-list">
                {v.decisions.map((d, i) => (
                  <li key={i}>
                    <span className="trading-muted">{when(d.at)}</span> <b>{d.action.toUpperCase()}</b> <span className="sym">{d.symbol}</span>
                    {d.confidence != null && <span className="trading-muted"> · {Math.round(d.confidence * 100)} %</span>}
                    <br />
                    {d.reason}
                  </li>
                ))}
              </ul>
            ) : (
              none
            )}
          </section>
        </div>

        <div className="trading-cols">
          <section className="trading-card">
            <h3>{t('briefing.watchlist')}</h3>
            {b?.watchlist.length ? (
              <ul className="briefing-list">
                {b.watchlist.map((w) => (
                  <li key={w.symbol}>
                    <span className="sym">{w.symbol}</span> <span className="briefing-stance">{w.stance}</span> {w.why}
                    {w.trigger && <span className="trading-muted"> · {t('briefing.trigger')}: {w.trigger}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              none
            )}
            {!!v.watchlist.length && <p className="trading-muted">{v.watchlist.map((w) => w.symbol).join(' · ')}</p>}
          </section>
          <section className="trading-card">
            <h3>{t('briefing.planned')}</h3>
            {b?.planned.length ? (
              <ul className="briefing-list">
                {b.planned.map((m, i) => (
                  <li key={i}>
                    <b>{m.when}</b> · <span className="sym">{m.action.toUpperCase()} {m.symbol}</span> {t('briefing.because')} {m.because}
                  </li>
                ))}
              </ul>
            ) : (
              none
            )}
            <h3>{t('briefing.positions')}</h3>
            {b?.positions.length ? (
              <ul className="briefing-list">
                {b.positions.map((p) => (
                  <li key={p.symbol}>
                    <span className="sym">{p.symbol}</span> {p.thesis}
                    <span className="trading-muted"> · {t('briefing.exit')}: {p.exit_plan}</span>
                  </li>
                ))}
              </ul>
            ) : (
              none
            )}
          </section>
        </div>

        <div className="trading-cols">
          <section className="trading-card">
            <h3>{t('briefing.sectors')}</h3>
            {b?.sectors.length ? (
              <ul className="briefing-list">
                {b.sectors.map((s) => (
                  <li key={s.sector}>
                    <b>{s.sector.replace(/_/g, ' ')}</b>: {s.view}
                    {!!s.symbols.length && <span className="trading-muted"> · {s.symbols.join(', ')}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              none
            )}
          </section>
          <section className="trading-card">
            <h3>{t('briefing.history')}</h3>
            {v.history.length ? (
              <ul className="briefing-list">
                {v.history.map((h, i) => (
                  <li key={i}>
                    <span className="trading-muted">{when(h.at)}</span> {h.headline}
                  </li>
                ))}
              </ul>
            ) : (
              none
            )}
          </section>
        </div>

        <section className="trading-card">
          <h3>{t('briefing.questions')}</h3>
          {v.inquiries.length ? <ul className="briefing-questions">{v.inquiries.map((q) => <Answer key={q.id} q={q} />)}</ul> : none}
        </section>
        <p className="trading-muted small">🔒 {t('briefing.paper')}</p>
      </div>
    </Panel>
  );
}
