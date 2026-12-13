import type { researchActions } from '../../../../shared/tabletResearch';
import { useTabletLocale } from '../tabletLocale';

const labels = {
  buy: 'Buy', sell: 'Sell', short: 'Short', cover: 'Cover', close: 'Close position',
  close_all: 'Close all positions', reduce: 'Reduce', hold: 'Hold', none: 'No action',
  news: 'News', bluesky: 'Bluesky', disclosure: 'Disclosures', etoro: 'eToro observations',
  market: 'Market data', other: 'Other source',
  completed: 'Analysis complete', pending: 'Analysis pending or incomplete', failed: 'Analysis failed',
  no_signal_expected: 'No signal expected', generated: 'Signal generated', deferred: 'Signal deferred',
  rejected_before_order: 'Rejected before submission', submitted: 'Order submitted', order_rejected: 'Order rejected',
  canceled: 'Order canceled', partial: 'Partially filled', filled: 'Filled', mixed: 'Mixed outcomes', unknown: 'Outcome unknown',
  sources: 'Information sources', analyses: 'Analyst findings', reviews: 'Reviewer assessments', decision: 'Final decision',
  signals: 'Signals and risk processing', orders: 'Orders and execution evidence', result: 'Trading result',
  recorded: 'Recorded', expected_absence: 'Expected absence', not_recorded: 'Not recorded',
  unresolved_id: 'Unresolved identifier', unavailable_store: 'Source store unavailable',
  outside_coverage: 'Outside available coverage', redacted: 'Private details withheld',
  analyst: 'Analyst run', external: 'External signal', unlinked: 'Signal with unresolved origin', cumulative: 'Cumulative order snapshot',
} as const;
type Label = keyof typeof labels;
export function useResearchFormat() {
  const { t, locale, timestamp } = useTabletLocale();
  const numeric = new Intl.NumberFormat(locale, { maximumFractionDigits: 4 });
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' });
  return {
    deskLabel: (desk: string | null) => desk === 'news' ? t('News analysis') : desk === 'positions' ? t('Position Analysis') : desk,
    t, locale, label: (key: Label) => t(labels[key]), stamp: (value: string | null) => value ? timestamp.format(new Date(value)) : t('Not recorded'),
    number: (value: number | null) => value === null ? '—' : numeric.format(value), money,
  };
}

export function Tag({ kind }: { kind: Label }) {
  const { t } = useTabletLocale();
  return <span className="research-badge" data-status={kind}>{t(labels[kind])}</span>;
}

export const actionText = (action: string) => action.toUpperCase().replaceAll('_', '-');

export function Action({ action }: { action: (typeof researchActions)[number] }) {
  const { label } = useResearchFormat();
  return <span className="research-action" data-action={action} title={label(action)}>{actionText(action)}</span>;
}
