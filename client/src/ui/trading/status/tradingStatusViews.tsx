import type { StatusSnapshot } from '../../../../../shared/tabletSystemStatus';
import { Card, Fresh } from './statusComponents';
import { statusInfo, useStatusLocale } from './statusLocale';

export { TradingView } from './TradingSafety';
export function WarningsCard({ data, diagnostics, onOpen }: { data: StatusSnapshot; diagnostics?: boolean; onOpen?: () => void }) {
  const { t, label, count } = useStatusLocale();
  const { checklist, asOf } = data;
  return <Card title={diagnostics ? 'Active check warnings' : 'Check warnings'} value={count(checklist.warnings)}
    state={checklist.observation.state === 'stale' ? 'stale' : checklist.warnings ? 'warning' : 'unknown'}
    caption={<>{label(checklist.id)} · {t('Evaluated checks')} {count(checklist.evaluated)} · {t('Excluded checks')} {count(checklist.excluded)}
      <br /><Fresh observation={checklist.observation} asOf={asOf} /></>} info={statusInfo.checks} onOpen={onOpen} />;
}
