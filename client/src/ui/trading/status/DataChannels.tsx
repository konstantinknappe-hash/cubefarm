// Supplied channel selection and source-specific observation details.
import { useState } from 'react';
import { Card, Catalog, Detail, Facts, Hint, Panel, Select, type ViewProps } from './statusComponents';
import { statusInfo } from './statusLocale';
import { elapsedSeconds } from './tradingSafetyData';
import { channelStates, channelTypes, emphasizesReceiptAge, suppliedChannels, type Channel } from './dataAiModelsData';
import { useDataAiLocale } from './dataAiModelsLocale';

const cards = [
  ['all', 'Recorded data channels', 'Supplied channel records', 'Recorded data channels count distinct identities in the supplied selection. Coverage is reported per channel.'],
  ['stale', 'Stale data channels', 'Reported stale', 'Stale counts only channels with a supplied stale state. The channel-specific expectation and policy determine that state.'],
  ['retrieval-failed', 'Channels with retrieval failures', 'Reported retrieval failure', 'The count covers channels explicitly reporting a retrieval failure. A historical failure timestamp alone does not count.'],
  ['unknown', 'Channels with unknown status', 'Explicitly unknown', 'Unknown is the explicit unknown state. Unavailable observations and failed retrievals have separate states.'],
] as const;
const channelTone: Partial<Record<Channel['status'], string>> = { recent: 'blue', stale: 'warn', 'retrieval-failed': 'bad' };
const descriptions: Partial<Record<Channel['status'], string>> = {
  recent: 'The source marks this observation as recent.',
  stale: 'A continuous channel is reported beyond its freshness threshold.',
  'retrieval-failed': 'The supplied state records a retrieval failure. Earlier successful retrieval evidence remains separate.',
  'expected-inactivity': 'The supplied activity expectation permits inactivity.',
  'no-publication': 'No recent publication was supplied. Retrieval evidence is shown separately.',
  unknown: 'The available information does not establish a channel state.',
  unavailable: 'Channel observation evidence is unavailable.',
};

function ChannelState({ row }: { row: Channel }) {
  const { label } = useDataAiLocale();
  return <span className={'status-tone-' + (channelTone[row.status] ?? 'neutral')}>{label(row.status)}</span>;
}

export function DataChannels({ data, target, navigate }: ViewProps) {
  const { t, label, count, receiveDuration, compactTime } = useDataAiLocale();
  const [status, setStatus] = useState<Channel['status'] | 'all'>('all');
  const [type, setType] = useState('all');
  const [query, setQuery] = useState('');
  const { total, counts, observationsUnavailable } = suppliedChannels(data.data);
  const source = data.data.find((row) => row.id === target.record);
  const go = (record?: string) => navigate({ view: 'data', section: 'sources', record });
  const reset = () => { setStatus('all'); setType('all'); setQuery(''); };
  const filterActive = status !== 'all' || type !== 'all' || Boolean(query.trim());
  const rows = data.data.filter((row) => (status === 'all' || row.status === status) &&
    (type === 'all' || type === row.type) &&
    [row.id, label(row.id), row.type, label(row.type)].some((value) => value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())));

  return <>
    <div className="portfolio-metrics status-grid da-kpis da-channel-kpis">
      {cards.map(([id, title, caption, info]) => {
        const value = id === 'all' ? total : counts[id];
        return <Card key={id} title={t(title)} value={count(value)} caption={t(caption)} info={t(info)}
          state={value && id !== 'all' ? id : undefined}
          onOpen={value === null ? undefined : () => { reset(); setStatus(id); go(); }} />;
      })}
    </div>
    <Panel title="Market data and information supply" id="status-sources" info={t(statusInfo.inactivity)}>
      <div className="da-buttons" role="group" aria-label={t('Channel status')}>
        {(['all', ...channelStates] as const).map((id) => {
          const value = id === 'all' ? total : counts[id];
          return <button className="btn btn-small" key={id} type="button" aria-pressed={status === id} disabled={value === null}
            onClick={() => setStatus(id)}>{id === 'all' ? t('All') : label(id)} <strong>{value === null ? '—' : count(value)}</strong></button>;
        })}
      </div>
      <div className="status-filters">
        <label className="status-filter">{t('Search channels')}<input type="search" maxLength={70} value={query} placeholder={t('Search channels')}
          onChange={(event) => setQuery(event.currentTarget.value)} /></label>
        <Select label={t('Channel type')} value={type} onChange={setType} options={[
          ['all', t('All channel types')], ...channelTypes.map((id): [string, string] => [id, label(id)]),
        ]} />
        {filterActive && <button className="btn btn-small" type="button" onClick={reset}>{t('Reset filters')}</button>}
      </div>
      <p className="status-meta">{t(observationsUnavailable ? 'Channel observations unavailable' : 'Channel observation coverage is reported per channel.')}</p>
      {rows.length ? <Catalog rows={rows} pageSize={8} search={false} selected={source?.id} select={go}
        summary={t('Matching channels') + ': ' + count(rows.length) + ' / ' + count(total)}
        columns={[
          { name: 'Channel', value: (row) => label(row.id) },
          { name: 'Expected activity', value: (row) => label(row.expectation) },
          { name: 'Status', value: (row) => label(row.status), render: (row) => <ChannelState row={row} /> },
          { name: t('Receive age'), value: (row) => elapsedSeconds(row.receiptAt, data.asOf), render: (row) => {
            const seconds = elapsedSeconds(row.receiptAt, data.asOf);
            return <span className={emphasizesReceiptAge(row, seconds) ? 'status-tone-warn' : undefined}>
              {receiveDuration(seconds)}
            </span>;
          } },
          { name: 'Last successful retrieval', value: (row) => row.retrievalAt === null ? null : Date.parse(row.retrievalAt), render: (row) =>
            <>{compactTime(row.retrievalAt)}</> },
        ]} /> : <p className="status-empty">{t(total === 0 ? 'Empty supplied channel selection' : 'No matching channels')}</p>}
      {source && <ChannelDetails source={source} asOf={data.asOf} close={() => go()} />}
    </Panel>
  </>;
}

function ChannelDetails({ source, asOf, close }: { source: Channel; asOf: string; close: () => void }) {
  const { t, label, duration, exact } = useDataAiLocale();
  const description = descriptions[source.status];
  return <Detail title={label(source.id)} close={close}>
    <p className="da-detail-state"><span className="status-meta">{label(source.type)}</span> · <ChannelState row={source} /></p>
    {description && <p className="status-meta">{t(description)}</p>}
    <div className="da-detail-grid">
      <section className="da-group"><h4>{t('Configuration and expected activity')}</h4>
        <Facts rows={[[ 'Type', label(source.type)], ['Configuration', label(source.configuration)],
          ['Expected activity', label(source.expectation)],
          ...(source.type === 'observer' && source.id === 'etoro' ? [['Scope', t('Read-only data observer')]] as [string, string][] : [])]} />
      </section>
      <section className="da-group">
        <h4>{t('Data freshness')} <Hint title={t('Receive age')} text={t('Receive age uses the recorded receipt time and the snapshot reference time. Channel status uses the supplied classification.')} /></h4>
        <div className="status-meta">{t('Receive age')}</div>
        <strong className={'da-detail-value status-tone-' + (channelTone[source.status] ?? 'neutral')}>{duration(elapsedSeconds(source.receiptAt, asOf))}</strong>
        <Facts rows={[[ 'Freshness threshold', duration(source.thresholdSeconds)]]} />
      </section>
      <section className="da-group">
        <h4>{t('Data reception and retrieval')} <Hint title={t('Data reception and retrieval')} text={t(statusInfo.data) + ' ' + t('A successful retrieval can occur without a new source event.')} /></h4>
        <Facts rows={[[ 'Event time', exact(source.eventAt)], ['Receipt time', exact(source.receiptAt)],
          ['Last successful retrieval', exact(source.retrievalAt)], ['Last retrieval failure', exact(source.errorAt)]]} />
      </section>
      <section className="da-group"><h4>{t('Observation and data coverage')}</h4>
        <Facts rows={[[ 'Observation time', exact(source.observedAt)], [t('Age of observation'), duration(elapsedSeconds(source.observedAt, asOf))],
          [t('Snapshot reference time'), exact(asOf)], [t('Channel observation coverage'), label(source.coverage)]]} />
      </section>
    </div>
  </Detail>;
}
