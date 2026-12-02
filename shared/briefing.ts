// The desk briefing board's contract (docs/desk-briefing.md): MoneyPrint's CEO briefing (what the desk watches,
// holds and plans, and why), the manager's questions to the research team with their answers, and the watchlist.
// The server reads MoneyPrint's /briefing.json and sends this view over /ws; `parseBriefing` keeps only bounded,
// typed fields so nothing unexpected reaches a tab.

export const BRIEFING_SCHEMA = 'cubefarm.briefing/v1';
export const QUESTION_MAX = 1000;

export type BriefingState = 'live' | 'stale' | 'offline' | 'mock';

export interface WatchItem {
  symbol: string;
  stance: string;
  why: string;
  trigger: string;
}
export interface PositionPlan {
  symbol: string;
  thesis: string;
  exit_plan: string;
}
export interface PlannedMove {
  when: string;
  symbol: string;
  action: string;
  because: string;
}
export interface SectorView {
  sector: string;
  view: string;
  symbols: string[];
}
export interface Briefing {
  headline: string;
  what_changed: string;
  watchlist: WatchItem[];
  positions: PositionPlan[];
  planned: PlannedMove[];
  sectors: SectorView[];
  risks: string;
}
export interface InquiryAnswer {
  answer: string;
  verdict: string;
  entry_plan: string;
  exit_plan: string;
  signals_to_watch: string[];
  risks: string[];
  watch_symbols: string[];
  sources: string[];
  confidence: number;
}
export interface Inquiry {
  id: string;
  question: string;
  status: string;
  /** Epoch ms. */
  askedAt: number | null;
  answeredAt: number | null;
  answer: InquiryAnswer | null;
}
/** A task an analyst runs or is about to: what, on which symbol, about what. */
export interface ActivityItem {
  kind: string;
  desk: string;
  status: 'running' | 'queued';
  symbol: string;
  title: string;
  since: number | null;
}
/** A decider's latest verdict on a symbol, and why. */
export interface DecisionItem {
  desk: string;
  at: number | null;
  symbol: string;
  action: string;
  confidence: number | null;
  reason: string;
}
/** The research team's long-term monthly savings plan (separate from the trading desk). */
export interface SavingsPlan {
  month: string;
  stage: string;
  summary: string;
  lookingAt: { symbol: string; name: string; status: string; why: string }[];
  allocation: { symbol: string; name: string; isin: string; eur: number; why: string; sleeve: string; holdFor: string; exitPlan: string }[];
  changes: string;
  risks: string;
  sources: string[];
}
/** A loss review's proposal: two analysts assessed a big losing trade independently, a third chaired the review
 * and proposes desk rules; they only apply once the manager approves (docs/desk-briefing.md). */
export type ProposalStatus = 'pending' | 'approved' | 'rejected';
export interface ProposalChange {
  rule: string;
  /** The desk the rule applies to: the manager's choice once he took it over, else the proposal's. */
  appliesTo: string;
  proposedAppliesTo: string;
  why: string;
  /** Taken over by the manager; null while the proposal waits. */
  accepted: boolean | null;
}
export const RULE_TARGETS = ['decide', 'movers', 'positions', 'all'] as const;
/** One rule the manager takes over (0-based), optionally for another desk. */
export interface RuleChoice {
  index: number;
  appliesTo: string | null;
}
export interface ChangeProposal {
  id: string;
  createdAt: number | null;
  symbol: string;
  pnl: number | null;
  returnPct: number | null;
  status: ProposalStatus;
  decidedAt: number | null;
  note: string;
  summary: string;
  rootCause: string;
  agreement: string;
  changes: ProposalChange[];
  expectedImprovement: string;
  reviews: { whatHappened: string; rootCause: string; avoidable: string }[];
  /** Plain facts from the record: entry/exit time and price, the day's high before the entry and how far below it. */
  facts: { label: string; value: string }[];
}
export type ProposalDecision = 'approve' | 'reject';
export const PROPOSAL_NOTE_MAX = 500;

export interface WatchEntry {
  symbol: string;
  source: string;
  note: string;
}

export interface BriefingView {
  schema: typeof BRIEFING_SCHEMA;
  state: BriefingState;
  /** Epoch ms of the last good read, null before the first. */
  fetchedAt: number | null;
  error: string | null;
  /** Epoch ms of the briefing itself. */
  briefingAt: number | null;
  briefing: Briefing | null;
  history: { at: number | null; headline: string }[];
  inquiries: Inquiry[];
  proposals: ChangeProposal[];
  watchlist: WatchEntry[];
  activity: ActivityItem[];
  decisions: DecisionItem[];
  savingsPlan: SavingsPlan | null;
  savingsPlanAt: number | null;
}

export const emptyBriefingView = (): BriefingView => ({
  schema: BRIEFING_SCHEMA,
  state: 'offline',
  fetchedAt: null,
  error: null,
  briefingAt: null,
  briefing: null,
  history: [],
  inquiries: [],
  proposals: [],
  watchlist: [],
  activity: [],
  decisions: [],
  savingsPlan: null,
  savingsPlanAt: null,
});

// ---------- parsing ----------

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const strings = (v: unknown, max: number, len: number) => list(v, max).map((s) => str(s, len)).filter(Boolean);
const time = (v: unknown): number | null => {
  const t = typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? t : null;
};
/** Only https links survive: a tab opens them, so nothing like javascript: may get through. */
const httpsOnly = (urls: string[]) => urls.filter((u) => /^https:\/\/[^\s]+$/.test(u));

function parseBriefingBody(v: unknown): Briefing | null {
  const b = obj(v);
  if (!Object.keys(b).length) return null;
  return {
    headline: str(b.headline, 200),
    what_changed: str(b.what_changed, 600),
    watchlist: list(b.watchlist, 12).map((i) => {
      const o = obj(i);
      return { symbol: str(o.symbol, 20), stance: str(o.stance, 20), why: str(o.why, 400), trigger: str(o.trigger, 300) };
    }).filter((i) => i.symbol),
    positions: list(b.positions, 12).map((i) => {
      const o = obj(i);
      return { symbol: str(o.symbol, 20), thesis: str(o.thesis, 400), exit_plan: str(o.exit_plan, 300) };
    }).filter((i) => i.symbol),
    planned: list(b.planned, 12).map((i) => {
      const o = obj(i);
      return { when: str(o.when, 80), symbol: str(o.symbol, 20), action: str(o.action, 20), because: str(o.because, 300) };
    }).filter((i) => i.symbol),
    sectors: list(b.sectors, 12).map((i) => {
      const o = obj(i);
      return { sector: str(o.sector, 60), view: str(o.view, 400), symbols: strings(o.symbols, 8, 20) };
    }).filter((i) => i.sector),
    risks: str(b.risks, 500),
  };
}

function parseAnswer(v: unknown): InquiryAnswer | null {
  const a = obj(v);
  if (!Object.keys(a).length) return null;
  const confidence = typeof a.confidence === 'number' && Number.isFinite(a.confidence) ? Math.min(1, Math.max(0, a.confidence)) : 0;
  return {
    answer: str(a.answer, 3000),
    verdict: str(a.verdict, 200),
    entry_plan: str(a.entry_plan, 800),
    exit_plan: str(a.exit_plan, 600),
    signals_to_watch: strings(a.signals_to_watch, 8, 300),
    risks: strings(a.risks, 8, 300),
    watch_symbols: strings(a.watch_symbols, 8, 20),
    sources: httpsOnly(strings(a.sources, 10, 300)),
    confidence,
  };
}

function parseSavingsPlan(v: unknown): SavingsPlan | null {
  const p = obj(v);
  if (!Object.keys(p).length) return null;
  return {
    month: str(p.month, 20),
    stage: str(p.stage, 20),
    summary: str(p.summary, 1200),
    lookingAt: list(p.looking_at, 12).map((c) => {
      const o = obj(c);
      return { symbol: str(o.symbol, 20), name: str(o.name, 80), status: str(o.status, 20), why: str(o.why, 400) };
    }).filter((c) => c.symbol || c.name),
    allocation: list(p.allocation, 12).map((c) => {
      const o = obj(c);
      const eur = typeof o.eur === 'number' && Number.isFinite(o.eur) ? Math.max(0, o.eur) : 0;
      return { symbol: str(o.symbol, 20), name: str(o.name, 80), isin: str(o.isin, 20), eur, why: str(o.why, 400), sleeve: str(o.sleeve, 20), holdFor: str(o.hold_for, 80), exitPlan: str(o.exit_plan, 400) };
    }).filter((c) => c.symbol || c.name),
    changes: str(p.changes, 600),
    risks: str(p.risks, 800),
    sources: httpsOnly(strings(p.sources, 12, 300)),
  };
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const FACT_KEYS = [
  'entry_at',
  'entry_price',
  'exit_at',
  'exit_price',
  'first_seen_at',
  'high_before_entry',
  'high_before_entry_at',
  'pct_below_high_at_entry',
  'minutes_since_high_at_entry',
] as const;

function parseProposal(v: unknown): ChangeProposal | null {
  const o = obj(v);
  const id = str(o.id, 64);
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) return null;
  const status: ProposalStatus = o.status === 'approved' || o.status === 'rejected' ? o.status : 'pending';
  const facts = obj(o.facts);
  return {
    id,
    createdAt: time(o.created_at),
    symbol: str(o.symbol, 20),
    pnl: num(o.pnl),
    returnPct: num(o.return_pct),
    status,
    decidedAt: time(o.decided_at),
    note: str(o.decision_note, PROPOSAL_NOTE_MAX),
    summary: str(o.summary, 800),
    rootCause: str(o.root_cause, 500),
    agreement: str(o.agreement, 400),
    changes: list(o.changes, 3)
      .map((c) => {
        const x = obj(c);
        const appliesTo = str(x.applies_to, 20) || 'all';
        const accepted = x.accepted === true ? true : x.accepted === false ? false : null;
        return { rule: str(x.rule, 300), appliesTo, proposedAppliesTo: str(x.proposed_applies_to, 20) || appliesTo, why: str(x.why, 300), accepted };
      })
      .filter((c) => c.rule),
    expectedImprovement: str(o.expected_improvement, 500),
    reviews: list(o.reviews, 2).map((r) => {
      const x = obj(r);
      return { whatHappened: str(x.what_happened, 800), rootCause: str(x.root_cause, 500), avoidable: str(x.avoidable, 20) };
    }),
    facts: FACT_KEYS.flatMap((key) => {
      const value = facts[key];
      const text = typeof value === 'number' && Number.isFinite(value) ? String(value) : str(value, 40);
      return text ? [{ label: key, value: text }] : [];
    }),
  };
}

/** MoneyPrint's `moneyprint.briefing/v1` answer as the board's fields; throws on another format. */
export function parseBriefing(raw: unknown): Pick<BriefingView, 'briefingAt' | 'briefing' | 'history' | 'inquiries' | 'proposals' | 'watchlist' | 'activity' | 'decisions' | 'savingsPlan' | 'savingsPlanAt'> {
  const r = obj(raw);
  if (r.schema !== 'moneyprint.briefing/v1') throw new Error('unknown format');
  return {
    briefingAt: time(r.briefing_at),
    briefing: parseBriefingBody(r.briefing),
    history: list(r.history, 5).map((h) => ({ at: time(obj(h).at), headline: str(obj(h).headline, 200) })),
    inquiries: list(r.inquiries, 10).map((i) => {
      const o = obj(i);
      return {
        id: str(o.id, 64),
        question: str(o.question, QUESTION_MAX),
        status: str(o.status, 20),
        askedAt: time(o.asked_at),
        answeredAt: time(o.answered_at),
        answer: parseAnswer(o.answer),
      };
    }).filter((i) => i.id && i.question),
    proposals: list(r.proposals, 10).map(parseProposal).filter((p): p is ChangeProposal => p !== null),
    watchlist: list(r.watchlist, 30).map((w) => {
      const o = obj(w);
      return { symbol: str(o.symbol, 20), source: str(o.source, 20), note: str(o.note, 200) };
    }).filter((w) => w.symbol),
    activity: list(r.activity, 10).map((a) => {
      const o = obj(a);
      return {
        kind: str(o.kind, 40),
        desk: str(o.desk, 40),
        status: o.status === 'running' ? ('running' as const) : ('queued' as const),
        symbol: str(o.symbol, 20),
        title: str(o.title, 160),
        since: time(o.since),
      };
    }).filter((a) => a.kind),
    decisions: list(r.decisions, 12).map((d) => {
      const o = obj(d);
      const c = typeof o.confidence === 'number' && Number.isFinite(o.confidence) ? Math.min(1, Math.max(0, o.confidence)) : null;
      return { desk: str(o.desk, 40), at: time(o.at), symbol: str(o.symbol, 20), action: str(o.action, 12), confidence: c, reason: str(o.reason, 400) };
    }).filter((d) => d.symbol),
    savingsPlan: parseSavingsPlan(r.savings_plan),
    savingsPlanAt: time(r.savings_plan_at),
  };
}

/** A question the manager may send: trimmed, 1 to QUESTION_MAX characters; null when it isn't one. */
export function cleanQuestion(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const q = v.replace(/\s+/g, ' ').trim();
  return q && q.length <= QUESTION_MAX ? q : null;
}

/** The rules an approval takes over: null = all; an array of up to three distinct choices, else invalid (undefined). */
function cleanRules(v: unknown): RuleChoice[] | null | undefined {
  if (v === undefined || v === null) return null;
  if (!Array.isArray(v) || v.length > 3) return undefined;
  const out: RuleChoice[] = [];
  for (const item of v) {
    const o = obj(item);
    const index = o.index;
    if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index > 2 || out.some((c) => c.index === index)) return undefined;
    const target = o.appliesTo ?? null;
    if (target !== null && !RULE_TARGETS.includes(target as (typeof RULE_TARGETS)[number])) return undefined;
    out.push({ index, appliesTo: target as string | null });
  }
  return out.sort((a, b) => a.index - b.index);
}

/** The manager's answer to a proposal: approve (all rules, or the chosen ones for the chosen desks) or reject, with
 * an optional short note; null when it isn't one. */
export function cleanDecision(decision: unknown, note: unknown, rules?: unknown): { decision: ProposalDecision; note: string; rules: RuleChoice[] | null } | null {
  if (decision !== 'approve' && decision !== 'reject') return null;
  const text = typeof note === 'string' ? note.replace(/\s+/g, ' ').trim() : '';
  if (text.length > PROPOSAL_NOTE_MAX) return null;
  if (decision === 'reject') return { decision, note: text, rules: null };
  const chosen = cleanRules(rules);
  if (chosen === undefined || (chosen && !chosen.length)) return null;
  return { decision, note: text, rules: chosen };
}

/** A proposal as decided here: status, note and which rules were taken over for which desk. */
export function applyDecision(p: ChangeProposal, decision: ProposalDecision, note: string, rules: RuleChoice[] | null, at: number): ChangeProposal {
  const approved = decision === 'approve';
  return {
    ...p,
    status: approved ? 'approved' : 'rejected',
    decidedAt: at,
    note,
    changes: p.changes.map((c, i) => {
      const pick = rules?.find((r) => r.index === i);
      const accepted = approved && (rules === null || !!pick);
      return { ...c, accepted, appliesTo: (accepted && pick?.appliesTo) || c.proposedAppliesTo };
    }),
  };
}
