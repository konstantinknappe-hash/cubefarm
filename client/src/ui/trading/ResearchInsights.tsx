import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import {
  defaultInsightPageSize, insightCollections, insightPageSizes, insightScopes, insightsResponse, taskKinds, taskStates,
  type InsightDetail, type InsightListQuery, type InsightReference, type InsightRow, type InsightsResponse,
} from '../../../../shared/tabletInsights';
import { useTabletLocale } from '../tabletLocale';
import { dashboardScrollOwner } from './dashboardScroll';
import { AnchoredStrategyInfo, InfoButton } from './StrategyCatalog';
import './research-insights.css';

const endpoint = '/api/tablet/research/insights';
const views = ['Overview & Direction', 'Investigations & Findings', 'Learning & Evidence'] as const;
const kpis = ['reports', 'openTasks', 'lessons', 'evaluated'] as const;
const kpiTitles = ['Research reports', 'Open research tasks', 'Paper-Trading lessons', 'Evaluated learning hypotheses'] as const;
const definitions = [
  ['Number of documented research reports in the selected period, including Research Director reports and reports on individual research themes.',
    'Anzahl der dokumentierten Forschungsberichte im ausgewählten Zeitraum. Dazu gehören Berichte des Forschungsdirektors und Berichte zu einzelnen Forschungsthemen.'],
  ['Number of research tasks waiting to be processed or recorded as in progress at the snapshot.',
    'Anzahl der Rechercheaufträge, die noch auf ihre Bearbeitung warten oder zum erfassten Datenstand in Bearbeitung waren.'],
  ['Number of documented lessons drawn from retrospective reviews of completed Paper-Trades.',
    'Anzahl der dokumentierten Erkenntnisse, die aus der nachträglichen Betrachtung abgeschlossener Paper-Trades gewonnen wurden.'],
  ['Number of hypotheses created in the selected period and evaluated using later, explicitly attributed Paper-Trading results.',
    'Anzahl der im ausgewählten Zeitraum erstellten Hypothesen, die anhand späterer, eindeutig zugeordneter Paper-Trading-Ergebnisse bewertet wurden.'],
] as const;
const copy: Record<string, string> = {
  'Overview & Direction': 'Überblick & Ausrichtung', 'Investigations & Findings': 'Untersuchungen & Befunde', 'Learning & Evidence': 'Lernen & Nachweise',
  'Research reports': 'Forschungsberichte', 'Open research tasks': 'Offene Rechercheaufträge', 'Paper-Trading lessons': 'Paper-Trading-Erkenntnisse',
  'Evaluated learning hypotheses': 'Bewertete Lernhypothesen', 'Research Director': 'Forschungsdirektor', 'Research themes': 'Forschungsthemen', 'Report history': 'Berichtsverlauf',
  'Recorded task states': 'Erfasste Auftragsstatus', 'Research tasks': 'Rechercheaufträge', Findings: 'Befunde',
  'Paper-trade lessons': 'Paper-Trading-Erkenntnisse', 'Learning hypotheses': 'Lernhypothesen', 'Research period': 'Forschungszeitraum',
  'All periods': 'Alle Zeiträume', 'Last 30 days': 'Letzte 30 Tage', 'Last 90 days': 'Letzte 90 Tage', 'Snapshot': 'Datenstand',
  'Synthetic research evidence': 'Synthetische Forschungsnachweise', 'Search records': 'Einträge suchen', All: 'Alle', Reset: 'Zurücksetzen',
  'Previous page': 'Vorherige Seite', 'Next page': 'Nächste Seite', Results: 'Treffer', 'No matching records': 'Keine passenden Einträge',
  'Research unavailable': 'Forschungsdaten nicht verfügbar', 'Loading research…': 'Forschungsdaten werden geladen…',
  'No eligible Director report': 'Kein geeigneter Bericht des Forschungsdirektors', 'Back to list': 'Zurück zur Liste',
  'Record': 'Eintrag', 'Kind': 'Art', 'Area': 'Bereich', 'Recorded status': 'Erfasster Status', 'Date': 'Datum', 'Priority': 'Priorität',
  'Evidence coverage': 'Nachweisabdeckung', 'Related evidence': 'Zugehörige Nachweise', 'Unresolved reference': 'Verweis nicht auflösbar',
  'Research direction': 'Forschungsausrichtung', 'Research objective': 'Forschungsziel', 'Source observation': 'Ausgangsbeobachtung',
  'Family hypotheses': 'Familienhypothesen', 'Report-local hypotheses have no independent lifecycle.': 'Hypothesen im Bericht haben keinen eigenständigen Lebenszyklus.',
  'Candidate proposals': 'Kandidatenvorschläge', 'Recorded changes': 'Dokumentierte Änderungen', 'Downstream outcome': 'Nachgelagertes Ergebnis',
  'Technical details': 'Technische Details', 'Investigation objective': 'Untersuchungsziel', 'Documented outcome': 'Dokumentiertes Ergebnis',
  'Completed at': 'Abgeschlossen am', 'Deferred queued work': 'Wartend, zurückgestellt', 'Follow-up investigation': 'Folgeuntersuchung',
  'Source category': 'Quellenkategorie', Instrument: 'Instrument', 'A sourced finding does not establish independent verification.': 'Eine Quellenangabe belegt keine unabhängige Bestätigung.',
  'Latest documented report': 'Letzter dokumentierter Bericht',
  'Retrospective assessment': 'Nachträgliche Bewertung', 'Documented lesson': 'Dokumentierte Erkenntnis', 'Later use and impact': 'Spätere Nutzung und Wirkung',
  'This lesson may be included as context in subsequent decisions. Whether it actually improved those decisions has not been established.':
    'Diese Erkenntnis kann bei späteren Entscheidungen als Kontext berücksichtigt werden. Ob sie tatsächlich zu besseren Entscheidungen geführt hat, ist nicht nachgewiesen.',
  'Model-generated reflection': 'Modellgestützte Reflexion', 'Source cutoff': 'Ende der Ausgangsbeobachtung',
  'Proposed configuration': 'Vorgeschlagene Konfiguration', 'Subsequent Paper-Trading evidence': 'Spätere Paper-Trading-Nachweise',
  'No eligible later evidence documented': 'Keine geeigneten späteren Nachweise dokumentiert', 'Recorded evaluation': 'Dokumentierte Bewertung',
  'Evaluation based on later evidence': 'Bewertung anhand späterer Nachweise', 'No documented quantitative evaluation': 'Keine dokumentierte quantitative Bewertung',
  'Completed trades': 'Abgeschlossene Trades', 'Net P&L': 'Netto-Gewinn und -Verlust', 'Profit factor': 'Profitfaktor', 'Applied criteria': 'Angewandte Kriterien',
  'In the candidate pool': 'Im Kandidatenpool erfasst', 'Membership does not establish approval or trading.': 'Die Aufnahme belegt weder eine Freigabe noch ausgeführten Handel.',
  'Automatic trial scheduling is not established.': 'Eine automatische Planung von Paper-Trading-Versuchen ist nicht belegt.',
  'Recorded tasks': 'Erfasste Aufträge', 'Recorded states do not establish live activity.': 'Die erfassten Status belegen keine aktuelle Aktivität.',
  'Report date, reflection date and hypothesis creation date use the selected period. Open tasks use the snapshot.':
    'Berichtsdatum, Reflexionsdatum und Erstellungsdatum der Hypothesen beziehen sich auf den gewählten Zeitraum. Offene Aufträge beziehen sich auf den Datenstand.',
  'Recorded change applies only to the fixture snapshot.': 'Die dokumentierte Änderung gilt nur für den synthetischen Datenstand.',
  'Latest documented research direction': 'Aktuelle dokumentierte Forschungsausrichtung',
  'Open full report': 'Vollständigen Bericht öffnen', 'Open theme': 'Thema öffnen', 'No documented reports': 'Keine dokumentierten Berichte',
  'Records per page': 'Einträge pro Seite', 'Page': 'Seite', 'Research views': 'Research-Ansichten',
  'Recorded investigation snapshot': 'Erfasster Stand der Untersuchungen',
  'Shares refer to the recorded tasks shown here. Completion describes the task state.':
    'Die Anteile beziehen sich auf die hier erfassten Aufträge. Ein Abschluss beschreibt den Auftragsstatus.',
  'Hypotheses created in the selected period': 'Im ausgewählten Zeitraum erstellte Hypothesen',
  'Other or unknown state': 'Sonstiger oder unbekannter Status',
  'A rejected status can occur without a documented quantitative evaluation.':
    'Eine Ablehnung kann auch ohne dokumentierte quantitative Bewertung vorliegen.',
  'Report date': 'Berichtsdatum', 'Reflection date': 'Reflexionsdatum', 'Creation date': 'Erstellungsdatum',
  'Evidence summary': 'Nachweisübersicht', 'Result not yet documented': 'Ergebnis noch nicht dokumentiert',
  'No recorded links': 'Keine dokumentierten Verknüpfungen', 'Limitations': 'Einschränkungen',
  'Investigation outcome': 'Untersuchungsergebnis', 'Finding assessment': 'Bewertung des Befunds',
  'Parent investigation': 'Übergeordnete Untersuchung', 'Documented verdict': 'Dokumentiertes Urteil',
  'Realized net P&L': 'Realisiertes Nettoergebnis', 'Eligible completed trades': 'Geeignete abgeschlossene Trades',
  'Evidence window': 'Nachweiszeitraum', 'Undefined': 'Nicht definiert',
  'Research-only synthetic Paper-Trading sample for this proposed configuration.':
    'Synthetische Paper-Trading-Stichprobe nur für Research und diese vorgeschlagene Konfiguration.',
  'Profit factor compares gross realized gains with gross realized losses within this sample.':
    'Der Profitfaktor setzt die realisierten Bruttogewinne ins Verhältnis zu den realisierten Bruttoverlusten dieser Stichprobe.',
  available: 'Verfügbar', partial: 'Teilweise abgedeckt', unavailable: 'Nicht verfügbar', 'not-applicable': 'Nicht anwendbar',
  queued: 'Wartend', running: 'In Bearbeitung', completed: 'Abgeschlossen', failed: 'Fehlgeschlagen', cancelled: 'Abgebrochen',
  documented: 'Dokumentiert', pending: 'Bewertung ausstehend', passed: 'Bestanden', rejected: 'Abgelehnt', hold: 'Keine Änderung (HOLD)', proposed: 'Vorgeschlagen',
  'no-findings': 'Keine verwertbaren Befunde', 'Rejected by validation': 'Bei Prüfung abgelehnt',
  low: 'Niedrig', normal: 'Normal', high: 'Hoch', director: 'Forschungsdirektor', momentum: 'Momentum', volatility: 'Volatilität',
  'mean-reversion': 'Rückkehr zum Mittelwert', news: 'Nachrichten', disclosures: 'Offenlegungen', paper: 'Paper-Trading', social: 'Soziale Medien', disclosure: 'Offenlegung',
  'Director report': 'Bericht des Forschungsdirektors', 'theme-report': 'Themenbericht', theme: 'Forschungsthema',
  investigation: 'Untersuchung', finding: 'Befund', lesson: 'Erkenntnis', hypothesis: 'Lernhypothese',
  research_news: 'Nachrichtenrecherche', research_disclosures: 'Recherche zu Offenlegungen', research_theme: 'Themenrecherche',
  research_crypto_news: 'Krypto-Nachrichtenrecherche', research_earnings: 'Recherche zu Geschäftszahlen',
};
const english: Record<string, string> = {
  'not-applicable': 'Not applicable', 'no-findings': 'No usable findings', 'mean-reversion': 'Mean reversion',
  director: 'Research Director', 'theme-report': 'Theme report', theme: 'Research theme', lesson: 'Paper-trade lesson',
  hypothesis: 'Learning hypothesis', hold: 'No action (HOLD)', partial: 'Partial coverage', running: 'Recorded as running',
  pending: 'Evaluation pending', research_news: 'News research', research_disclosures: 'Disclosure research',
  research_theme: 'Theme research', research_crypto_news: 'Crypto news research', research_earnings: 'Earnings research',
};
type ResponseKind<K extends InsightsResponse['resource']> = Extract<InsightsResponse, { resource: K }>;
type Collection = typeof insightCollections[number];
type ResearchView = typeof views[number];
type ExternalLink = { target: 'strategy' | 'experiment' | 'decision'; id: string };
const HintOwner = createContext<{
  activeHint: string | undefined;
  setActiveHint: Dispatch<SetStateAction<string | undefined>>;
} | null>(null);
type ReferenceKind = InsightRow['kind'] | 'proposal';
const referenceMeanings: Partial<Record<ReferenceKind, { prefix: string; en: string; de: string }>> = {
  director: { prefix: 'DR', en: 'Director Report', de: 'Bericht des Forschungsdirektors' },
  'theme-report': { prefix: 'TR', en: 'Theme Report', de: 'Forschungsthemenbericht' },
  investigation: { prefix: 'T', en: 'Task', de: 'Rechercheauftrag' },
  finding: { prefix: 'F', en: 'Finding', de: 'Forschungsbefund' },
  lesson: { prefix: 'L', en: 'Lesson', de: 'Paper-Trading-Erkenntnis' },
  hypothesis: { prefix: 'H', en: 'Hypothesis', de: 'Lernhypothese' },
  proposal: { prefix: 'P', en: 'Proposal', de: 'Kandidatenvorschlag' },
};
const collectionTitle: Record<Collection, string> = { reports: 'Report history', investigations: 'Research tasks', findings: 'Findings',
  lessons: 'Paper-trade lessons', hypotheses: 'Learning hypotheses' };

function useWords() {
  const { language, locale, timestamp } = useTabletLocale();
  const german = language === 'de-DE';
  return {
    german, word: (key: string) => german ? copy[key] ?? key : english[key] ?? (copy[key] && /^[a-z]/.test(key) ? key[0].toUpperCase() + key.slice(1) : key),
    prose: (text: { en: string; de?: string } | null) => text ? german ? text.de ?? text.en : text.en : '—',
    time: (value: string) => timestamp.format(new Date(value)),
    number: (value: number | null) => value === null ? '—' : new Intl.NumberFormat(locale).format(value),
    share: (value: number) => new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(value),
    money: (value: number | null, currency: string) => value === null ? '—' : new Intl.NumberFormat(locale, { style: 'currency', currency }).format(value),
  };
}

function useInsights<K extends InsightsResponse['resource']>(path: string | null, kind: K) {
  const [reply, setReply] = useState<{ path: string; data: ResponseKind<K> | null }>();
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    void fetch(path, { signal: controller.signal, cache: 'no-store' }).then(async (response) => {
      if (!response.ok) throw new Error('Research unavailable');
      const data = insightsResponse.parse(await response.json());
      if (data.resource !== kind) throw new Error('Unexpected research resource');
      if (!controller.signal.aborted) setReply({ path, data: data as ResponseKind<K> });
    }).catch(() => { if (!controller.signal.aborted) setReply({ path, data: null }); });
    return () => controller.abort();
  }, [path, kind]);
  return path && reply?.path === path ? reply.data : undefined;
}

function Hint({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  const owner = useContext(HintOwner);
  const [button, setButton] = useState<HTMLButtonElement>();
  const setActiveHint = owner?.setActiveHint;
  const open = owner?.activeHint === id;
  const close = useCallback(() => setActiveHint?.(undefined), [setActiveHint]);
  return <>
    <InfoButton className="insight-info" label={label} open={open} controls={id}
      toggle={(anchor) => { setButton(anchor); setActiveHint?.(open ? undefined : id); }} />
    <AnchoredStrategyInfo button={open ? button : undefined} close={close} id={id} label={label}><p>{children}</p></AnchoredStrategyInfo>
  </>;
}

function Card({ title, children }: { title: ReactNode; children: ReactNode }) {
  return <section className="portfolio-card insight-card"><h3>{title}</h3>{children}</section>;
}

function Chip({ value }: { value: string }) {
  const { word } = useWords();
  return <span className="insight-chip" data-value={value}>{word(value)}</span>;
}

function ReferenceBadge({ label, kind }: { label: string; kind: ReferenceKind }) {
  const { german } = useWords();
  const id = useId();
  const owner = useContext(HintOwner);
  const badge = useRef<HTMLSpanElement>(null);
  const setActiveHint = owner?.setActiveHint;
  const close = useCallback(() => setActiveHint?.((active) => active === id ? undefined : active), [id, setActiveHint]);
  const meaning = referenceMeanings[kind];
  if (!meaning || !label.startsWith(`${meaning.prefix}-`)) return <span className="insight-reference-badge">{label}</span>;

  const open = () => setActiveHint?.(id);
  return <div className="insight-reference" onPointerEnter={open}
    onPointerLeave={() => { if (!badge.current?.matches(':focus')) close(); }}
    onBlur={(event) => { if (!event.currentTarget.matches(':hover')) close(); }}>
    <span ref={badge} className="insight-reference-badge" tabIndex={0} aria-describedby={id} onFocus={open}>{label}</span>
    <AnchoredStrategyInfo button={owner?.activeHint === id ? badge.current ?? undefined : undefined} close={close} id={id} tooltip>
      <p>{meaning.prefix} — {german ? meaning.de : meaning.en}</p>
    </AnchoredStrategyInfo>
  </div>;
}

function References({ links, open }: { links: InsightReference[]; open: (link: InsightReference) => void }) {
  const { word, prose } = useWords();
  return links.length ? <ul className="insight-links">{links.map((link, index) => <li key={link.id ?? index}>
    {link.id ? <button className="insight-link" type="button" onClick={() => open(link)}>{prose(link.label)} <span aria-hidden="true">↗</span></button> :
      <span>{prose(link.label)} · <span className="muted">{word('Unresolved reference')}</span></span>}
  </li>)}</ul> : <p className="muted">{word('unavailable')}</p>;
}

function Detail({ row, open }: { row: InsightDetail; open: (link: InsightReference) => void }) {
  const { word, prose, time, number, money } = useWords();
  const evaluation = row.kind === 'hypothesis' ? row.evidence : null;
  const taskLinks = row.refs.filter((r) => r.target === 'investigation');
  const findings = row.refs.filter((r) => r.target === 'finding');
  const related = row.kind === 'investigation' ? row.refs.filter((r) => r.target !== 'investigation' && r.target !== 'finding') : row.refs;
  const missing = row.kind === 'investigation' ? [
    ...(row.outcome === 'unavailable' ? [['Investigation outcome', 'Result not yet documented']] : []),
    ...(!taskLinks.length ? [['Follow-up investigation', 'No recorded links']] : []),
    ...(!findings.length ? [['Findings', row.outcome === 'no-findings' ? 'no-findings' : 'unavailable']] : []),
  ] : [];
  if (!related.length) missing.push(['Related evidence', 'No recorded links']);
  return <>
    <header className="insight-detail-head">
      <h2>{prose(row.title)}</h2>
      <div className="insight-metadata muted">
        <span>{word(row.kind === 'director' ? 'Director report' : row.kind)}{row.kind !== row.scope && ` · ${word(row.scope)}`}</span>
        <ReferenceBadge label={row.label} kind={row.kind} />
      </div>
      <div className="insight-metadata"><time dateTime={row.at}>{time(row.at)}</time> <Chip value={row.status} /> <Chip value={row.coverage} />
        {row.kind === 'investigation' && <><span>{word(row.taskKind)}</span><span>{word('Priority')} · {word(row.priority)}</span></>}
      </div>
    </header>
    {row.kind === 'director' ? <>
      <Card title={word('Research direction')}><p>{prose(row.summary)}</p>
        <h4>{word('Research objective')}</h4><p>{prose(row.objective)}</p></Card>
      {row.observation && <Card title={word('Source observation')}><p>{prose(row.observation)}</p></Card>}
      <Card title={word('Family hypotheses')}>
        {row.hypotheses.length ? <ul>{row.hypotheses.map((item) => <li key={item.en}>{prose(item)}</li>)}</ul> : <p>{word('unavailable')}</p>}
        <p className="muted">{word('Report-local hypotheses have no independent lifecycle.')}</p>
      </Card>
      <Card title={word('Candidate proposals')}>
        {row.proposals.length ? row.proposals.map((item) => <article className="insight-detail-row" key={item.label}>
          <h4>{prose(item.description)}</h4>
          <div className="insight-metadata muted">
            <span>{word(item.family)}</span> <ReferenceBadge label={item.label} kind="proposal" />
            <Chip value={item.disposition === 'rejected' ? 'Rejected by validation' : 'proposed'} />
          </div>
          {item.reason && <p>{prose(item.reason)}</p>}
          {item.refs.some((link) => !link.id || !related.some((r) => r.target === link.target && r.id === link.id)) &&
            <References links={item.refs.filter((link) => !link.id || !related.some((r) => r.target === link.target && r.id === link.id))} open={open} />}
        </article>) : <p>{word('unavailable')}</p>}
      </Card>
      <Card title={word('Recorded changes')}>
        {row.changes.length ? <ul>{row.changes.map((item) => <li key={item.en}>{prose(item)}</li>)}</ul> : <p>{word('unavailable')}</p>}
        {row.changes.length > 0 && <p className="muted">{word('Recorded change applies only to the fixture snapshot.')}</p>}
      </Card>
      <Card title={word('Downstream outcome')}><p>{row.downstream ? prose(row.downstream) : word('unavailable')}</p></Card>
    </> : row.kind === 'investigation' ? <>
      <Card title={word('Investigation objective')}><p>{prose(row.summary)}</p>
        {row.finishedAt && <p>{word('Completed at')} · {time(row.finishedAt)}</p>}
        {row.deferred && <p>{word('Deferred queued work')}</p>}
      </Card>
      {row.outcome !== 'unavailable' && <Card title={word('Investigation outcome')}><Chip value={row.outcome} /></Card>}
      {!!taskLinks.length && <Card title={word(row.parent ? 'Parent investigation' : 'Follow-up investigation')}>
        <div className="insight-relationship"><References links={taskLinks} open={open} /></div>
      </Card>}
      {!!findings.length && <Card title={word('Findings')}><References links={findings} open={open} /></Card>}
    </> : row.kind === 'finding' ? <>
      <Card title={word('Source observation')}>
        {row.observation && <p>{prose(row.observation)}</p>}
        <p className="muted">{word('Source category')} · {word(row.source)} · {word('Instrument')} {row.instrument}</p>
      </Card>
      <Card title={word('Finding assessment')}><p>{prose(row.summary)}</p><Chip value={row.status} />
        {row.limitations && <><h4>{word('Limitations')}</h4><p>{prose(row.limitations)}</p></>}
        <p className="muted">{word('A sourced finding does not establish independent verification.')}</p>
      </Card>
    </> : row.kind === 'lesson' ? <div className="insight-lesson">
      <Card title={word('Source observation')}><p>{prose(row.observation)}</p></Card>
      <Card title={word('Retrospective assessment')}><p>{prose(row.assessment)}</p><p className="muted">{word('Model-generated reflection')}</p></Card>
      <div className="insight-feature"><Card title={word('Documented lesson')}><p>{prose(row.summary)}</p></Card></div>
      <Card title={word('Later use and impact')}><p>{word('This lesson may be included as context in subsequent decisions. Whether it actually improved those decisions has not been established.')}</p></Card>
    </div> : row.kind === 'hypothesis' ? <>
      <Card title={word('Source observation')}><p>{prose(row.observation)}</p><p>{word('Source cutoff')} · {time(row.sourceEnd)}</p></Card>
      <Card title={word('Research objective')}><p>{prose(row.summary)}</p></Card>
      <Card title={word('Proposed configuration')}><p>{prose(row.candidate)}</p><p className="muted">{word('Automatic trial scheduling is not established.')}</p></Card>
      <Card title={word('Subsequent Paper-Trading evidence')}>
        {evaluation ? <>
          <p>{word('Evidence window')} · {time(evaluation.start)} – {time(evaluation.end)} · <Chip value={row.coverage} /></p>
          <p className="muted">{word('Research-only synthetic Paper-Trading sample for this proposed configuration.')}</p>
          <dl className="insight-values">
            <div><dt>{word('Eligible completed trades')}</dt><dd>{number(evaluation.trades)}</dd></div>
            <div><dt>{word('Realized net P&L')}</dt><dd data-value={evaluation.net !== null && evaluation.net !== 0 ? evaluation.net > 0 ? 'passed' : 'rejected' : 'neutral'}>
              {evaluation.net === null ? word('unavailable') : money(evaluation.net, evaluation.currency)}</dd></div>
            <div><dt>{word('Profit factor')}<Hint label={word('Profit factor')}>{word('Profit factor compares gross realized gains with gross realized losses within this sample.')}</Hint></dt>
              <dd>{evaluation.profitFactor === null ? word('Undefined') : number(evaluation.profitFactor)}</dd></div>
          </dl>
          <h4>{word('Applied criteria')}</h4>
          <ul><li>{word('Eligible completed trades')} ≥ {number(evaluation.minTrades)}</li>
            <li>{word('Realized net P&L')} &gt; {money(evaluation.minNetExclusive, evaluation.currency)}</li>
            <li>{word('Profit factor')} &gt; {number(evaluation.minProfitFactorExclusive)}</li></ul>
        </> : <p>{word('No eligible later evidence documented')}</p>}
      </Card>
      <Card title={word('Recorded evaluation')}><Chip value={row.status} />
        <p>{word(row.assessed ? 'Evaluation based on later evidence' : 'No documented quantitative evaluation')}</p>
        {row.verdict && <><h4>{word('Documented verdict')}</h4><p>{prose(row.verdict)}</p></>}
      </Card>
      {row.pool && <Card title={word('Downstream outcome')}><p>{word('In the candidate pool')}</p>
        <p className="muted">{word('Membership does not establish approval or trading.')}</p></Card>}
    </> : <Card title={word('Research objective')}><p>{prose(row.summary)}</p></Card>}
    {!!related.length && <Card title={word('Related evidence')}><References links={related} open={open} /></Card>}
    {!!missing.length && <Card title={word('Evidence summary')}><dl className="insight-evidence">{missing.map(([section, state]) =>
      <div key={section}><dt>{word(section)}</dt><dd>{word(state)}</dd></div>)}</dl></Card>}
    <details className="insight-technical"><summary>{word('Technical details')}</summary><code>{row.id}</code>
      {row.kind === 'hypothesis' && <p><code>{row.candidateId}</code></p>}
    </details>
  </>;
}

const statusesByCollection: Partial<Record<Collection, readonly string[]>> = {
  investigations: taskStates, findings: ['hold'], hypotheses: ['pending', 'passed', 'rejected', 'unavailable'],
};
const scopesByCollection = {
  reports: ['director', 'momentum', 'volatility', 'mean-reversion'],
  investigations: ['news', 'disclosures', 'volatility'], findings: ['news'], lessons: ['paper'],
  hypotheses: ['momentum'],
} satisfies Record<Collection, (typeof insightScopes[number])[]>;
function Filters({ collection, query, change }: {
  collection: Collection; query: InsightListQuery; change: (patch: Partial<InsightListQuery>) => void;
}) {
  const { word } = useWords();
  const select = (label: string, key: 'scope' | 'status' | 'kind' | 'priority' | 'evidence', values: readonly string[]) =>
    <label key={key}>{word(label)}<select value={query[key] ?? ''} onChange={(e) => change({ [key]: e.target.value })}>
      <option value="">{word('All')}</option>{values.map((value) => <option value={value} key={value}>{word(value)}</option>)}
    </select></label>;
  return <>
    {select('Area', 'scope', scopesByCollection[collection])}
    {statusesByCollection[collection] && select('Recorded status', 'status', statusesByCollection[collection])}
    {collection === 'reports' && select('Kind', 'kind', ['director', 'theme-report'])}
    {collection === 'investigations' && <>
      {select('Kind', 'kind', taskKinds)}{select('Priority', 'priority', ['low', 'normal', 'high'])}
    </>}
    {collection === 'hypotheses' && select('Evidence coverage', 'evidence', ['available', 'partial', 'unavailable'])}
  </>;
}

function Catalog({ collection, period, open, selected }: {
  collection: Collection; period: InsightListQuery['period']; open: (id: string) => void; selected: boolean;
}) {
  const { word, prose, time, number } = useWords();
  const defaults: InsightListQuery = { collection, sort: 'at', direction: 'desc', pageSize: defaultInsightPageSize };
  const [query, setQuery] = useState(defaults);
  const [search, setSearch] = useState('');
  const [history, setHistory] = useState<{ period: typeof period; cursors: string[] }>({ period, cursors: [''] });
  const pages = history.period === period ? history.cursors : [''];
  const setPages = useCallback((cursors: string[]) => setHistory({ period, cursors }), [period]);
  const change = useCallback((patch: Partial<InsightListQuery>) => {
    setQuery((value) => ({ ...value, ...patch }));
    setPages(['']);
  }, [setPages]);
  useEffect(() => {
    const timer = setTimeout(() => change({ search: search.trim() }), 300);
    return () => clearTimeout(timer);
  }, [search, change]);
  const params = new URLSearchParams(Object.entries({ ...query, period, cursor: pages.at(-1) }).filter((entry): entry is [string, string] => !!entry[1]));
  const reply = useInsights(selected ? `${endpoint}/list?${params}` : null, 'list');
  const head = (key: NonNullable<InsightListQuery['sort']>, title: string) =>
    <th scope="col" aria-sort={query.sort === key ? query.direction === 'asc' ? 'ascending' : 'descending' : undefined}>
      <button className="insight-link" onClick={() => change({ sort: key, direction: query.sort === key && query.direction === 'asc' ? 'desc' : 'asc' })}>
        {word(title)} {query.sort === key && (query.direction === 'asc' ? '↑' : '↓')}
      </button></th>;
  const rowContext = (row: InsightRow) => row.kind === 'investigation' ? word(row.taskKind) :
    row.kind === 'finding' ? `${word(row.kind)} · ${word(row.source)} · ${row.instrument}` :
      word(row.kind === 'director' ? 'Director report' : row.kind);
  return <Card title={word(collectionTitle[collection])}>
    <div className="insight-filters">
      <label>{word('Search records')}<input type="search" maxLength={80} value={search} onChange={(e) => setSearch(e.target.value)} /></label>
      <Filters collection={collection} query={query} change={change} />
      <label>{word('Records per page')}<select value={query.pageSize}
        onChange={(e) => change({ pageSize: e.target.value as InsightListQuery['pageSize'] })}>
        {insightPageSizes.map((size) => <option key={size} value={size}>{size}</option>)}
      </select></label>
      <button className="btn btn-small" onClick={() => {
        setSearch(''); setQuery(defaults); setPages(['']);
      }}>{word('Reset')}</button>
    </div>
    {reply ? <>
      <p className="muted">{word('Results')} · {number(reply.total)} · <Chip value={reply.coverage[collection]} /></p>
      {reply.items.length ? <table className="insight-table">
        <thead><tr>{head('label', 'Record')}<th scope="col">{word('Area')}</th>{head('status', 'Recorded status')}
          {collection === 'investigations' && head('priority', 'Priority')}{head('at',
            collection === 'reports' ? 'Report date' : collection === 'lessons' ? 'Reflection date' : 'Creation date')}</tr></thead>
        <tbody>{reply.items.map((row) => <tr key={row.id}><th scope="row">
          <button className="insight-link" onClick={() => open(row.id)}>{prose(row.title)}</button>
          <div className="insight-record-meta"><span>{rowContext(row)}</span> <ReferenceBadge label={row.label} kind={row.kind} /></div>
          {(row.kind === 'lesson' || row.kind === 'finding') && <small>{prose(row.summary)}</small>}
        </th><td>{word(row.scope)}</td><td><Chip value={row.status} /><small>{word(row.coverage)}</small></td>
          {collection === 'investigations' && <td>{row.kind === 'investigation' ? word(row.priority) : '—'}</td>}
          <td><time dateTime={row.at}>{time(row.at)}</time></td></tr>)}</tbody>
      </table> : <p>{word('No matching records')}</p>}
      {(pages.length > 1 || reply.nextCursor) && <div className="insight-tabs">
        <button className="btn btn-small" disabled={pages.length < 2} onClick={() => setPages(pages.slice(0, -1))}>{word('Previous page')}</button>
        <span>{word('Page')} {number(pages.length)}</span>
        <button className="btn btn-small" disabled={!reply.nextCursor} onClick={() => {
          if (reply.nextCursor) setPages([...pages, reply.nextCursor]);
        }}>{word('Next page')}</button>
      </div>}
    </> : <p role={reply === null ? 'alert' : 'status'}>{word(reply === null ? 'Research unavailable' : 'Loading research…')}</p>}
  </Card>;
}

export function ResearchInsights({ active, openTarget }: { active: boolean; openTarget: (target: ExternalLink) => void }) {
  const { word, german, prose, time, number, share } = useWords();
  const [activeHint, setActiveHint] = useState<string>();
  const [view, setView] = useState<ResearchView>(views[0]);
  const [investigations, setInvestigations] = useState<'investigations' | 'findings'>('investigations');
  const [learning, setLearning] = useState<'lessons' | 'hypotheses'>('lessons');
  const [period, setPeriod] = useState<NonNullable<InsightListQuery['period']>>('all');
  const [trail, setTrail] = useState<string[]>([]);
  const scroll = useRef<HTMLDivElement>(null);
  const scrollTrail = useRef<number[]>([]);
  const pendingScroll = useRef<number | undefined>(undefined);
  const externalScroll = useRef<number | undefined>(undefined);
  const overview = useInsights(active ? `${endpoint}?period=${period}` : null, 'overview');
  const latest = useInsights(active && view === views[0] && overview?.latest ? `${endpoint}/detail/${overview.latest.id}` : null, 'detail');
  const current = trail.at(-1);
  const detail = useInsights(active && current ? `${endpoint}/detail/${current}` : null, 'detail');
  useEffect(() => { setActiveHint(undefined); }, [active, view, current]);
  useEffect(() => {
    if (active && detail && externalScroll.current !== undefined) {
      dashboardScrollOwner(scroll.current)?.scrollTo(0, externalScroll.current);
      externalScroll.current = undefined;
    }
    if (pendingScroll.current !== undefined && (!current || detail)) {
      dashboardScrollOwner(scroll.current)?.scrollTo(0, pendingScroll.current);
      pendingScroll.current = undefined;
    }
  }, [active, current, detail]);
  const open = (id: string) => {
    scrollTrail.current.push(dashboardScrollOwner(scroll.current)?.scrollTop ?? 0);
    pendingScroll.current = 0;
    setTrail((previous) => [...previous, id]);
  };
  const follow = (link: InsightReference) => {
    if (!link.id) return;
    if (link.target === 'strategy' || link.target === 'experiment' || link.target === 'decision') {
      externalScroll.current = dashboardScrollOwner(scroll.current)?.scrollTop ?? 0;
      openTarget({ target: link.target, id: link.id });
    } else open(link.id);
  };
  const selected: Collection = view === views[0] ? 'reports' : view === views[1] ? investigations : learning;
  const coverageFor = ['reports', 'investigations', 'lessons', 'hypotheses'] as const;
  const director = latest?.item.kind === 'director' ? latest.item : undefined;
  const hypothesisCounts = overview?.hypothesisCounts;
  return <HintOwner.Provider value={{ activeHint, setActiveHint }}><div className="insight-pane">
    <nav className="insight-tabs insight-primary" aria-label={word('Research views')}>
      {views.map((item) => <button key={item} className="btn btn-small" aria-pressed={view === item} onClick={() => {
        setView(item); setTrail([]); scrollTrail.current = []; dashboardScrollOwner(scroll.current)?.scrollTo(0, 0);
      }}>{word(item)}</button>)}
    </nav>
    <div ref={scroll} className="insight-scroll">
      {current && <>
        <button className="btn btn-small insight-back" onClick={() => {
          pendingScroll.current = scrollTrail.current.pop() ?? 0;
          setTrail((previous) => previous.slice(0, -1));
        }}><span aria-hidden="true">←</span> {word('Back to list')}</button>
        {detail ? <Detail row={detail.item} open={follow} /> :
          <p role={detail === null ? 'alert' : 'status'}>{word(detail === null ? 'Research unavailable' : 'Loading research…')}</p>}
      </>}
      <div hidden={!!current}>
        <div className="insight-scope muted">
          <span>{word('Synthetic research evidence')}</span>
          <label>{word('Research period')}<select value={period} onChange={(e) => setPeriod(e.target.value as typeof period)}>
            <option value="all">{word('All periods')}</option><option value="30d">{word('Last 30 days')}</option><option value="90d">{word('Last 90 days')}</option>
          </select></label>
          {overview && <span>{word('Snapshot')} · {time(overview.observedAt)}
            {overview.window.start && <> · {time(overview.window.start)} – {time(overview.window.end)}</>}</span>}
        </div>
        {view === views[0] && (overview ? <>
          <div className="insight-kpis">
            {kpis.map((key, index) => <section key={key} className="portfolio-card" data-kpi={key}>
              <strong>{number(overview.kpis[key])}</strong>
              <span>{word(kpiTitles[index])}<Hint label={word(kpiTitles[index])}>{definitions[index][german ? 1 : 0]}</Hint></span>
              <small>{word(overview.coverage[coverageFor[index]])}</small>
            </section>)}
          </div>
          <p className="muted">{word('Report date, reflection date and hypothesis creation date use the selected period. Open tasks use the snapshot.')}</p>
          <div className="insight-feature"><Card title={word('Latest documented research direction')}>{overview.latest ? <>
            <div className="insight-metadata muted"><span>{word('Research Director')}</span>
              <ReferenceBadge label={overview.latest.label} kind={overview.latest.kind} />
              <time dateTime={overview.latest.at}>{time(overview.latest.at)}</time><Chip value={overview.latest.coverage} /></div>
            <h2>{prose(overview.latest.title)}</h2>
            <p>{prose(director?.objective ?? overview.latest.summary)}</p>
            {director && <>
              {director.observation && <><h4>{word('Source observation')}</h4><p>{prose(director.observation)}</p></>}
              <dl className="insight-evidence">
                <div><dt>{word('Candidate proposals')}</dt><dd>{number(director.proposals.length)}</dd></div>
                <div><dt>{word('Recorded changes')}</dt><dd>{number(director.changes.length)}</dd></div>
                <div><dt>{word('Downstream outcome')}</dt><dd>{director.downstream ? prose(director.downstream) : word('unavailable')}</dd></div>
              </dl>
            </>}
            <button className="btn btn-small insight-action" onClick={() => open(overview.latest!.id)}>{word('Open full report')}</button>
          </> : <p>{word('No eligible Director report')}</p>}</Card></div>
          <h3>{word('Research themes')}</h3>
          <div className="insight-theme-grid">{overview.themes.map((theme) => <Card title={<button className="insight-link" onClick={() => open(theme.id)}>{prose(theme.title)} <span aria-hidden="true">↗</span></button>} key={theme.id}>
            <p>{prose(theme.summary)}</p><Chip value={theme.coverage} />
            <p className="muted">{theme.status === 'documented' ? <>{word('Latest documented report')} · <time dateTime={theme.at}>{time(theme.at)}</time></> :
              word('No documented reports')}</p>
          </Card>)}</div>
        </> : <p role={overview === null ? 'alert' : 'status'}>{word(overview === null ? 'Research unavailable' : 'Loading research…')}</p>)}
        {view === views[1] && <>
          <nav className="insight-tabs insight-subviews">{(['investigations', 'findings'] as const).map((item) =>
            <button key={item} className="btn btn-small" aria-pressed={investigations === item} onClick={() => setInvestigations(item)}>{word(collectionTitle[item])}</button>)}</nav>
          {investigations === 'investigations' && <div className="insight-task-summary"><Card title={word('Recorded task states')}>
            {overview?.distribution && overview.taskTotal !== null ? <>
              <p>{number(overview.taskTotal)} {word('Recorded tasks')} · {time(overview.observedAt)} · <Chip value={overview.coverage.investigations} /></p>
              {!!overview.taskTotal && <div className="insight-distribution" aria-hidden="true">{taskStates.map((state) =>
                <span key={state} data-value={state} style={{ flexGrow: overview.distribution![state] }} />)}</div>}
              <div className="insight-legend">{taskStates.map((state) => <span key={state}><Chip value={state} /> {number(overview.distribution![state])}
                {overview.taskShares && ` · ${share(overview.taskShares[state])}`}</span>)}</div>
              <p className="muted">{word('Shares refer to the recorded tasks shown here. Completion describes the task state.')} {word('Recorded states do not establish live activity.')}</p>
            </> : <p>{word('unavailable')}</p>}
          </Card></div>}
        </>}
        {view === views[2] && <nav className="insight-tabs insight-subviews">{(['lessons', 'hypotheses'] as const).map((item) =>
          <button key={item} className="btn btn-small" aria-pressed={learning === item} onClick={() => setLearning(item)}>{word(collectionTitle[item])}</button>)}</nav>}
        {selected === 'hypotheses' && <section className="insight-hypothesis-summary">
          <p className="insight-metadata muted">{word('Hypotheses created in the selected period')} {overview && <Chip value={overview.coverage.hypotheses} />}</p>
          <div className="insight-kpis insight-secondary">{([['total', 'Learning hypotheses'], ['pending', 'pending'],
            ['passed', 'passed'], ['rejected', 'rejected']] as const).map(([key, title]) =>
            <section key={key} className="portfolio-card" data-hypothesis={key}><strong data-value={key}>{number(hypothesisCounts?.[key] ?? null)}</strong>
              <span>{word(title)}</span></section>)}</div>
          {!!hypothesisCounts?.other && <p>{word('Other or unknown state')} · {number(hypothesisCounts.other)}</p>}
          {!hypothesisCounts && <p>{word('unavailable')}</p>}
          <p className="muted">{word('A rejected status can occur without a documented quantitative evaluation.')}</p>
        </section>}
        {insightCollections.map((collection) => <div key={collection} hidden={selected !== collection}>
          <Catalog collection={collection} period={period} open={open} selected={selected === collection && active} />
        </div>)}
      </div>
    </div>
  </div></HintOwner.Provider>;
}
