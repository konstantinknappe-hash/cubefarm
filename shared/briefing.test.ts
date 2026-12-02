import { describe, expect, it } from 'vitest';
import { applyDecision, cleanDecision, cleanQuestion, parseBriefing } from './briefing.ts';

const sample = {
  schema: 'moneyprint.briefing/v1',
  briefing_at: '2026-11-18T12:00:00+00:00',
  briefing: {
    headline: 'NVDA zur Eröffnung',
    what_changed: 'BTC gehalten',
    watchlist: [{ symbol: 'NVDA', stance: 'long', why: 'KI-Capex', trigger: 'über 160 USD' }, { why: 'no symbol' }],
    positions: [{ symbol: 'BTC/USD', thesis: 'ETF', exit_plan: 'Stop 5 %' }],
    planned: [{ when: 'US-Eröffnung', symbol: 'NVDA', action: 'buy', because: 'Ausbruch' }],
    sectors: [{ sector: 'robotics', view: 'knapp', symbols: ['TER', 7] }],
    risks: 'Fed',
    extra: 'ignored',
  },
  history: [{ at: '2026-11-18T11:00:00+00:00', headline: 'früher' }],
  inquiries: [
    {
      id: 'abc123def456',
      question: 'Silber?',
      status: 'answered',
      asked_at: '2026-11-18T10:00:00+00:00',
      answered_at: 'nonsense',
      answer: { verdict: 'warten', confidence: 7, sources: ['https://ok.example/a', 'javascript:alert(1)', 'http://plain.example'] },
    },
  ],
  watchlist: [{ symbol: 'SLV', source: 'inquiry', note: 'Silber?' }],
};

describe('parseBriefing', () => {
  it('keeps bounded, typed fields and drops unsafe links', () => {
    const r = parseBriefing(sample);
    expect(r.briefingAt).toBe(Date.parse('2026-11-18T12:00:00+00:00'));
    expect(r.briefing?.watchlist).toEqual([{ symbol: 'NVDA', stance: 'long', why: 'KI-Capex', trigger: 'über 160 USD' }]);
    expect(r.briefing?.sectors[0].symbols).toEqual(['TER']);
    expect(r.briefing).not.toHaveProperty('extra');
    const [q] = r.inquiries;
    expect(q.answeredAt).toBeNull();
    expect(q.answer?.confidence).toBe(1);
    expect(q.answer?.sources).toEqual(['https://ok.example/a']);
    expect(r.watchlist.map((w) => w.symbol)).toEqual(['SLV']);
  });

  it('reads what the desk works on and its latest decisions', () => {
    const r = parseBriefing({
      schema: 'moneyprint.briefing/v1',
      activity: [{ kind: 'decide', desk: 'news', status: 'running', symbol: 'AMD', title: 'Q3', since: '2026-11-18T14:00:00Z' }, { status: 'queued' }],
      decisions: [{ desk: 'news', at: 'x', symbol: 'NVDA', action: 'buy', confidence: 2, reason: 'Beat' }],
    });
    expect(r.activity).toEqual([{ kind: 'decide', desk: 'news', status: 'running', symbol: 'AMD', title: 'Q3', since: Date.parse('2026-11-18T14:00:00Z') }]);
    expect(r.decisions).toEqual([{ desk: 'news', at: null, symbol: 'NVDA', action: 'buy', confidence: 1, reason: 'Beat' }]);
  });

  it('reads the savings plan with EUR amounts and https sources only', () => {
    const r = parseBriefing({
      schema: 'moneyprint.briefing/v1',
      savings_plan_at: '2026-11-18T17:00:00Z',
      savings_plan: { month: '2026-11', stage: 'proposal', allocation: [{ symbol: 'IWDA', eur: 1400 }, { eur: 'x' }], sources: ['https://a.example', 'javascript:x'] },
    });
    expect(r.savingsPlan?.allocation).toEqual([{ symbol: 'IWDA', name: '', isin: '', eur: 1400, why: '', sleeve: '', holdFor: '', exitPlan: '' }]);
    expect(r.savingsPlan?.sources).toEqual(['https://a.example']);
    expect(r.savingsPlanAt).toBe(Date.parse('2026-11-18T17:00:00Z'));
  });

  it('refuses another format and tolerates an empty briefing', () => {
    expect(() => parseBriefing({ schema: 'other' })).toThrow('unknown format');
    expect(parseBriefing({ schema: 'moneyprint.briefing/v1', briefing: null }).briefing).toBeNull();
  });
});

describe('loss review proposals', () => {
  it('reads bounded proposals with known facts only and checks decisions', () => {
    const parsed = parseBriefing({
      schema: 'moneyprint.briefing/v1',
      proposals: [
        {
          id: 'abc123def',
          status: 'weird',
          symbol: 'TRUG',
          pnl: -512.8,
          return_pct: -10,
          summary: 'x'.repeat(2000),
          root_cause: 'Fade',
          changes: [{ rule: 'Regel', applies_to: 'movers' }, { rule: '' }, { rule: 'a' }, { rule: 'b' }],
          reviews: [{ what_happened: 'A', root_cause: 'B', avoidable: 'yes' }],
          facts: { pct_below_high_at_entry: -47.51, secret: 'no', entry_at: '2026-12-01T16:31:46Z' },
        },
        { id: '../bad', status: 'pending' },
      ],
    });
    expect(parsed.proposals).toHaveLength(1);
    const [p] = parsed.proposals;
    expect(p.status).toBe('pending');
    expect(p.summary).toHaveLength(800);
    expect(p.changes.map((c) => c.rule)).toEqual(['Regel', 'a']);
    expect(p.facts).toEqual([
      { label: 'entry_at', value: '2026-12-01T16:31:46Z' },
      { label: 'pct_below_high_at_entry', value: '-47.51' },
    ]);
    expect(cleanDecision('approve', '  ok  ')).toEqual({ decision: 'approve', note: 'ok', rules: null });
    expect(cleanDecision('delete', '')).toBeNull();
    expect(cleanDecision('reject', 'x'.repeat(501))).toBeNull();
    expect(cleanDecision('approve', '', [{ index: 1, appliesTo: 'movers' }, { index: 0 }])).toEqual({
      decision: 'approve',
      note: '',
      rules: [
        { index: 0, appliesTo: null },
        { index: 1, appliesTo: 'movers' },
      ],
    });
    expect(cleanDecision('approve', '', [])).toBeNull();
    expect(cleanDecision('approve', '', [{ index: 5 }])).toBeNull();
    expect(cleanDecision('approve', '', [{ index: 0 }, { index: 0 }])).toBeNull();
    expect(cleanDecision('approve', '', [{ index: 0, appliesTo: 'orders' }])).toBeNull();
    expect(cleanDecision('reject', '', [{ index: 9 }])).toEqual({ decision: 'reject', note: '', rules: null });
    const proposal = parsed.proposals[0];
    const decided = applyDecision(proposal, 'approve', 'ok', [{ index: 1, appliesTo: 'decide' }], 1);
    expect(decided.changes.map((c) => [c.accepted, c.appliesTo])).toEqual([
      [false, 'movers'],
      [true, 'decide'],
    ]);
  });
});

describe('cleanQuestion', () => {
  it('trims and bounds the manager question', () => {
    expect(cleanQuestion('  Wann   Silber? ')).toBe('Wann Silber?');
    expect(cleanQuestion('')).toBeNull();
    expect(cleanQuestion(42)).toBeNull();
    expect(cleanQuestion('x'.repeat(1001))).toBeNull();
  });
});
