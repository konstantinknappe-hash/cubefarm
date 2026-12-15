import { Fragment, useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  cycleSort, experimentFamilies, experimentQuery, experimentResponse, jobStates,
  type ExperimentQuery, type ExperimentResponse,
} from '../../../../shared/tabletExperiments';
import { useTabletLocale } from '../tabletLocale';
import { dashboardScrollOwner } from './dashboardScroll';
import { AnchoredStrategyInfo, InfoButton } from './StrategyCatalog';
import './experiments.css';

const root = '/api/tablet/research/experiments';
const tabs = ['Overview', 'Backtests', 'Candidates & Results', 'Validation', 'Robustness', 'Development & Relationships'] as const;
const de: Record<string, string> = {
  'Research cycles': 'Forschungszyklen', 'Queued jobs': 'Wartende Aufträge', 'Jobs marked running': 'Aufträge in Bearbeitung',
  'Completed jobs': 'Abgeschlossene Aufträge', 'Screened-out jobs': 'Aussortierte Aufträge', 'Execution failures': 'Ausführungsfehler',
  'Research cycle': 'Forschungszyklus', 'Cycle creation period': 'Erstellungszeitraum', 'Snapshot': 'Datenstand',
  'Counts cover the selected cycle creation period before other filters.': 'Die Anzahl bezieht sich auf den Erstellungszeitraum vor weiteren Filtern.',
  'Partial job coverage': 'Teilweise Auftragsabdeckung', 'Job-status distribution': 'Verteilung der Auftragsstatus',
  'All periods': 'Alle Zeiträume', 'Last 30 days': 'Letzte 30 Tage', 'Last 90 days': 'Letzte 90 Tage',
  'Search cycles': 'Zyklen suchen', 'Advanced filters': 'Weitere Filter', Reset: 'Zurücksetzen', Family: 'Strategiefamilie',
  'Job state': 'Auftragsstatus', 'Pause state': 'Pausenstatus', Report: 'Forschungsbericht', 'Validation evidence': 'Validierungsnachweis',
  All: 'Alle', Paused: 'Pausiert', 'Not paused': 'Nicht pausiert', Partial: 'Teilweise', Available: 'Verfügbar',
  Unavailable: 'Nicht verfügbar', 'Not applicable': 'Nicht anwendbar', 'Created at': 'Erstellt am',
  'Recorded jobs': 'Erfasste Aufträge', 'Job-processing progress': 'Auftragsfortschritt', 'Processed jobs': 'Bearbeitete Aufträge',
  'Previous page': 'Vorherige Seite', 'Next page': 'Nächste Seite', 'No matching cycles': 'Keine passenden Zyklen',
  'No jobs on this page': 'Keine Aufträge auf dieser Seite', Loading: 'Wird geladen', 'Back to cycles': 'Zurück zu den Zyklen',
  'Synthetic data · read only': 'Synthetische Daten · schreibgeschützt', Overview: 'Übersicht', 'Candidates & Results': 'Kandidaten & Ergebnisse',
  Validation: 'Validierung', Robustness: 'Robustheit', 'Development & Relationships': 'Entwicklung & Verknüpfungen',
  'Research context': 'Forschungskontext', 'Report summary': 'Berichtsübersicht', 'Reported shortlist': 'Dokumentierte Vorauswahl',
  'Search budget': 'Geplantes Suchbudget', Hypothesis: 'Hypothese', 'Net return': 'Nettorendite', 'Maximum drawdown': 'Max. Drawdown',
  'Simulated executions': 'Simulierte Ausführungen', 'Cost factor': 'Kostenfaktor', 'Processing duration': 'Bearbeitungsdauer',
  'Job reference': 'Auftragsreferenz', 'Evaluation context': 'Auswertungskontext', 'Technical details': 'Technische Details',
  'Configuration reference': 'Konfigurationsreferenz', 'Non-positive return': 'Keine positive Rendite',
  'Insufficient executions': 'Zu wenige simulierte Ausführungen', 'Technical failure': 'Technischer Fehler',
  'Candidate reference': 'Kandidatenreferenz', 'Research qualified': 'Für weitere Forschung qualifiziert', 'Open strategy': 'Strategie öffnen',
  'Return vs. drawdown': 'Rendite und maximaler Rückgang', 'Missing values': 'Fehlende Werte',
  'Incompatible contexts': 'Nicht vergleichbare Kontexte', 'No comparable candidates': 'Keine vergleichbaren Kandidaten',
  'No validation evidence': 'Kein Validierungsnachweis', 'Walk-forward windows': 'Walk-Forward-Zeitfenster', Training: 'Training', Test: 'Test',
  Embargo: 'Sperrfrist', 'Fold returns': 'Rendite je Testfenster', 'Final holdout': 'Abschließender Testzeitraum',
  'Validation checklist': 'Validierungskriterien', 'Recorded result': 'Erfasstes Ergebnis', 'Applied requirement': 'Angewandte Grenze',
  Outcome: 'Ergebnis', Passed: 'Bestanden', Failed: 'Nicht bestanden', Yes: 'Ja', No: 'Nein', 'Evidence publication': 'Nachweis veröffentlicht',
  'Initial screening': 'Erste Auswahl', 'Cost stress': 'Kostenstresstest', 'Parameter stability': 'Parameterstabilität',
  'Market phases': 'Marktphasen', 'Other instruments': 'Weitere Instrumente', 'Technical screening': 'Technische Eignungsprüfung',
  'Technical eligibility can be recorded with zero executions or a negative return.': 'Technische Eignung kann auch bei null Ausführungen oder negativer Rendite vorliegen.',
  'DSR and PBO describe statistical evidence. They are not probabilities of future trading success.': 'DSR und PBO beschreiben statistische Evidenz. Sie geben keine Wahrscheinlichkeit für künftigen Handelserfolg an.',
  'Documented milestones': 'Dokumentierte Meilensteine', 'Cycle created': 'Forschungszyklus angelegt',
  'Candidate shortlist': 'Kandidaten vorausgewählt', 'Undated evidence': 'Nachweise ohne Datum',
  Bull: 'Aufwärtsmarkt', Bear: 'Abwärtsmarkt', Sideways: 'Seitwärtsmarkt', 'High volatility': 'Hohe Volatilität',
  'Incomplete development history': 'Unvollständige Entwicklungshistorie', 'Historical series unavailable': 'Historische Zeitreihe nicht verfügbar',
  'Positive out-of-sample return': 'Positive Rendite außerhalb der Stichprobe', 'Deflated Sharpe Ratio': 'Deflationierte Sharpe-Kennzahl',
  'Probability of Backtest Overfitting': 'Wahrscheinlichkeit der Überanpassung', 'Minimum simulated executions': 'Mindestens erforderliche Ausführungen',
  Reproducibility: 'Reproduzierbarkeit', 'Strategy summary': 'Strategieübersicht', 'Return to strategy': 'Zurück zur Strategie',
  Queued: 'Wartend', Running: 'In Bearbeitung', Completed: 'Abgeschlossen', 'Screened out': 'Aussortiert',
  'Execution failed': 'Ausführungsfehler', 'Backtest job': 'Backtest-Auftrag', 'Tested configuration': 'Geprüfte Konfiguration',
  'Performance and risk': 'Rendite und Risiko', 'Shortlisted candidates': 'Kandidaten in der Vorauswahl', 'Research objective': 'Forschungsziel',
  'Evaluation basis': 'Auswertungsgrundlage', Dataset: 'Datensatz', Instruments: 'Instrumente', Timeframe: 'Zeitrahmen',
  'Evaluation period': 'Auswertungszeitraum', 'Initial capital': 'Startkapital', 'Evidence coverage': 'Nachweisabdeckung',
  'Base costs': 'Einfache Kosten', 'Double costs': 'Doppelte Kosten', 'Triple costs': 'Dreifache Kosten', 'Sample count': 'Stichprobenzahl',
  'Strategy reference unresolved': 'Strategiereferenz nicht auflösbar', 'Active filters': 'Aktive Filter',
  'Start of evaluation': 'Beginn der Auswertung', 'Applied cost scenario': 'Angewandtes Kostenszenario', 'Unavailable result': 'Ergebnis nicht verfügbar',
  'No recorded jobs': 'Keine erfassten Aufträge', 'No documented threshold': 'Keine dokumentierte Grenze',
};
const concepts: Record<string, [string, string]> = {
  'Research cycle': ['A recorded group of research jobs and associated evidence.', 'Eine erfasste Gruppe von Forschungsaufträgen und zugehörigen Nachweisen.'],
  'Backtest job': ['One historical simulation for a configuration, fold and cost scenario.', 'Eine historische Simulation für eine Konfiguration, ein Zeitfenster und ein Kostenszenario.'],
  'Search budget': ['The planned search limit. It can differ from the actual job count.', 'Das geplante Suchlimit kann von der Zahl der erfassten Aufträge abweichen.'],
  'Job-processing progress': ['Completed, screened-out and failed jobs as a share of recorded jobs. Research and validation can still be open.', 'Abgeschlossene, aussortierte und fehlgeschlagene Aufträge im Verhältnis zu den erfassten Aufträgen. Forschung und Validierung können noch offen sein.'],
  'Simulated executions': ['Simulated execution rows can include entries and partial fills. They differ from completed round trips.', 'Simulierte Ausführungen können Einstiege und Teilausführungen enthalten. Ein vollständiger Handel umfasst Ein- und Ausstieg.'],
  'Net return': ['The percentage change from initial capital after modeled costs.', 'Prozentuale Veränderung gegenüber dem Startkapital nach modellierten Kosten.'],
  'Minimum simulated executions': ['The recorded execution count is checked against the requirement for the stated sample and cost scenario.', 'Die erfasste Zahl simulierter Ausführungen wird anhand der Vorgabe für die angegebene Stichprobe und das Kostenszenario geprüft.'],
  'Positive out-of-sample return': ['Checks the recorded return for the separate evaluation sample.', 'Prüft die erfasste Rendite für die getrennte Auswertungsstichprobe.'],
  Reproducibility: ['Shows whether the documented evaluation could be reproduced under its recorded conditions.', 'Zeigt, ob die Auswertung unter ihren dokumentierten Bedingungen reproduziert werden konnte.'],
  'Maximum drawdown': ['The largest percentage decline from an earlier equity peak.', 'Der größte prozentuale Rückgang gegenüber einem vorherigen Höchststand des Kapitals.'],
  'Walk-forward windows': ['Parameters are selected in earlier windows and checked in later, separate test windows.', 'Parameter werden in früheren Zeitfenstern ausgewählt und in späteren, getrennten Zeitfenstern geprüft.'],
  Training: ['Historical data is used to select strategy parameters.', 'Anhand vergangener Marktdaten werden geeignete Strategieparameter ausgewählt.'],
  Embargo: ['A gap between training and testing reduces information overlap.', 'Ein zeitlicher Abstand zwischen Training und Test reduziert Informationsüberschneidungen.'],
  Test: ['The selected configuration is checked on later data kept separate from training.', 'Die ausgewählte Konfiguration wird anhand nachfolgender, vom Training getrennter Daten geprüft.'],
  'Final holdout': ['A reserved final evaluation sample, separate from parameter selection.', 'Eine reservierte Stichprobe für die abschließende Prüfung, getrennt von der Parameterauswahl.'],
  'Research qualified': ['The documented research criteria support further evaluation. Approval is a separate decision.', 'Die dokumentierten Forschungskriterien sprechen für eine weitere Prüfung. Die Freigabe ist eine separate Entscheidung.'],
  'Cost stress': ['Checks how net returns change under different modeled transaction costs.', 'Prüft, wie sich die Nettorendite bei unterschiedlich hohen angenommenen Handelskosten verändert.'],
  'Parameter stability': ['Measures the share of nearby configurations with a positive result.', 'Misst den Anteil leicht veränderter Konfigurationen mit positivem Ergebnis.'],
  'Market phases': ['Shows results for the market conditions represented in the evidence.', 'Zeigt Ergebnisse für die Marktbedingungen, die durch Nachweise abgedeckt sind.'],
  'Other instruments': ['Shows recorded evaluations on additional instruments in their own context.', 'Zeigt dokumentierte Auswertungen für weitere Instrumente mit ihrem jeweiligen Kontext.'],
  'Deflated Sharpe Ratio': ['Assesses risk-adjusted evidence while accounting for uncertainty and the number of configurations tested.', 'Bewertet die statistische Belastbarkeit der risikobereinigten Ergebnisse unter Berücksichtigung der Unsicherheit und der Anzahl getesteter Konfigurationen.'],
  'Probability of Backtest Overfitting': ['Estimates how often a selected configuration underperforms out of sample in the recorded evaluation method.', 'Schätzt, wie oft eine ausgewählte Konfiguration nach der dokumentierten Prüfmethode außerhalb der Stichprobe schlechter abschneidet.'],
  'Evidence coverage': ['Describes how much of the relevant evidence is available. Partial coverage can leave outcomes unknown.', 'Gibt an, welcher Teil der relevanten Nachweise vorliegt. Bei teilweiser Abdeckung können Ergebnisse offenbleiben.'],
};
const cards = [
  ['cycles', 'Research cycles', 'Number of research cycles created during the selected period.', 'Anzahl der Forschungszyklen, die im ausgewählten Zeitraum angelegt wurden.'],
  ['queued', 'Queued jobs', 'Backtest jobs waiting to be processed.', 'Backtest-Aufträge, die noch auf ihre Bearbeitung warten.'],
  ['running', 'Jobs marked running', 'Backtest jobs recorded as running. This state alone does not confirm that a process is working on the job now.', 'Backtest-Aufträge, die als in Bearbeitung gespeichert sind. Der Status allein bestätigt nicht, dass aktuell ein Prozess daran arbeitet.'],
  ['done', 'Completed jobs', 'Backtest jobs completed with a saved result. Screened-out and failed jobs are counted separately.', 'Regulär abgeschlossene Backtest-Aufträge mit gespeichertem Ergebnis. Aussortierte und fehlgeschlagene Aufträge werden separat gezählt.'],
  ['pruned', 'Screened-out jobs', 'Evaluated backtest jobs that missed at least one initial screening criterion.', 'Ausgewertete Backtest-Aufträge, die mindestens ein Kriterium der ersten Auswahl nicht erfüllt haben.'],
  ['failed', 'Execution failures', 'Backtest jobs that encountered a technical execution error.', 'Backtest-Aufträge, bei deren Bearbeitung ein technischer Fehler aufgetreten ist.'],
] as const;
const statuses = Object.fromEntries(cards.slice(1).map(([key, title]) => [key, title]));
const individual = { queued: 'Queued', running: 'Running', done: 'Completed', pruned: 'Screened out', failed: 'Execution failed' };
const coverageLabels = { available: 'Available', partial: 'Partial', unavailable: 'Unavailable', not_applicable: 'Not applicable' };
const checkLabels = { oos: 'Positive out-of-sample return', dsr: 'Deflated Sharpe Ratio', pbo: 'Probability of Backtest Overfitting',
  executions: 'Minimum simulated executions', reproduction: 'Reproducibility' };
type Detail = Extract<ExperimentResponse, { resource: 'experiment' }>;
type Summary = Detail['cycle'];
type Candidate = Summary['candidates'][number];
type Counts = Summary['counts'];
type Context = NonNullable<Summary['context']>;
const initial = experimentQuery.parse({});

function useCopy() {
  const { language, locale, timestamp } = useTabletLocale();
  const german = language === 'de-DE';
  const calendarDay = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
  const isZoned = (value: string) => /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) && Number.isFinite(Date.parse(value));
  const stamp = (value: string) => isZoned(value) ? timestamp.format(new Date(value)) : '—';
  return {
    german, word: (key: string) => german ? de[key] ?? key : key,
    prose: (text: { en: string; de?: string } | null | undefined) => text && (german ? text.de ?? text.en : text.en),
    family: (key: typeof experimentFamilies[number]) => ({ momentum: 'Momentum', range: 'Range Trading', volatility: german ? 'Volatilität' : 'Volatility' })[key],
    number: (value: number | null | undefined) => value == null ? '—' : new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value),
    percent: (value: number | null | undefined) => value == null ? '—' :
      new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }).format(value),
    date: (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
      ? calendarDay.format(new Date(value)) : stamp(value),
    stamp,
    money: (value: number, currency: string) => new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'code' }).format(value),
    seconds: (value: number) => new Intl.NumberFormat(locale, { style: 'unit', unit: 'second', maximumFractionDigits: 2 }).format(value),
  };
}

function useRequest(url: string | null) {
  const [reply, setReply] = useState<{ url: string; result: ExperimentResponse | null }>();
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    fetch(url, { signal: controller.signal, cache: 'no-store' }).then(async (response) => {
      if (!response.ok) throw new Error('Unavailable');
      const result = experimentResponse.parse(await response.json());
      if (!controller.signal.aborted) setReply({ url, result });
    }).catch(() => { if (!controller.signal.aborted) setReply({ url, result: null }); });
    return () => controller.abort();
  }, [url]);
  return reply?.url === url ? reply.result : undefined;
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  const [anchor, setAnchor] = useState<HTMLButtonElement>();
  const id = useId();
  const close = useCallback(() => setAnchor(undefined), []);
  return <>
    <InfoButton className="experiment-info" label={label} open={!!anchor} controls={id}
      toggle={(button) => setAnchor(anchor ? undefined : button)} />
    {anchor && <AnchoredStrategyInfo button={anchor} close={close} id={id} label={label}>{children}</AnchoredStrategyInfo>}
  </>;
}

function Term({ name }: { name: string }) {
  const { word, german } = useCopy();
  return <>{word(name)} {concepts[name] && <Info label={word(name)}>{concepts[name][german ? 1 : 0]}</Info>}</>;
}

function Distribution({ counts, coverage }: { counts: Counts; coverage: Summary['coverage'] }) {
  const { word, number, percent } = useCopy();
  if (!counts) return <p className="muted">{word('Unavailable')}</p>;
  const total = jobStates.reduce((sum, state) => sum + counts[state], 0);
  return <section aria-label={word('Job-status distribution')}>
    <p className="experiment-distribution-total"><strong>{number(total)}</strong> {word('Recorded jobs')}</p>
    {total > 0 && <div className="experiment-distribution" aria-hidden="true">{jobStates.map((state) =>
      <span key={state} data-state={state} style={{ flexGrow: counts[state] }} />)}</div>}
    <div className="experiment-legend">{jobStates.map((state) => <span key={state} data-state={state}>
      {word(statuses[state])} <strong>{number(counts[state])}</strong> {total > 0 && `(${percent(counts[state] / total)})`}
    </span>)}</div>
    {coverage === 'partial' && <p className="muted">{word('Partial job coverage')}</p>}
  </section>;
}

function Progress({ row }: { row: Pick<Summary, 'progress' | 'total' | 'processed'> }) {
  const { word, number } = useCopy();
  return row.progress === null ? <span title={word('Unavailable')}>—</span> : <span className="experiment-progress">
    <progress aria-label={word('Job-processing progress')} max={1} value={row.progress} />
    {number(row.processed)} / {number(row.total)}
  </span>;
}

function CatalogProgress({ row }: { row: Pick<Summary, 'progress' | 'total' | 'processed' | 'counts' | 'coverage'> }) {
  const { word, number, percent } = useCopy();
  const { counts } = row;
  const states = ['done', 'pruned', 'failed', 'queued', 'running'] as const;
  return <div className="experiment-catalog-progress">
    {row.progress === null ? <span className="muted">{word(row.total === 0 ? 'No recorded jobs' : 'Unavailable')}</span> : <>
      <div className="experiment-progress-values"><strong>{number(row.processed)} / {number(row.total)}</strong> <span>{percent(row.progress)}</span></div>
      {counts ? <div className="experiment-distribution" role="img" aria-label={`${word('Job-status distribution')} · ${word('Job-processing progress')} ${percent(row.progress)}`}>
        {states.map((state) => <span key={state} data-state={state} style={{ flexGrow: counts[state] }} />)}
      </div> : <progress max={1} value={row.progress} aria-label={word('Job-processing progress')} />}
    </>}
    {counts && <div className="experiment-progress-outcomes">{states.map((state) =>
      counts[state] > 0 && <span key={state} data-state={state}><strong>{number(counts[state])}</strong> {word(individual[state])}</span>)}</div>}
    {row.coverage === 'partial' && <small className="muted">{word('Partial job coverage')}</small>}
  </div>;
}

function Select({ label, value, options, change }: {
  label: string; value: string; options: [string, string][]; change: (value: string) => void;
}) {
  return <label>{label}<select value={value} onChange={(event) => change(event.target.value)}>
    {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
  </select></label>;
}

function Pager({ previous, next }: { previous?: () => void; next?: () => void }) {
  const { word } = useCopy();
  return <div className="experiment-pager">
    <button className="btn btn-small" disabled={!previous} onClick={previous}>{word('Previous page')}</button>
    <button className="btn btn-small" disabled={!next} onClick={next}>{word('Next page')}</button>
  </div>;
}

function ContextLine({ context }: { context: Context }) {
  const { word, money, date } = useCopy();
  const sample = { training: 'Training', holdout: 'Final holdout', strategy_summary: 'Strategy summary' }[context.sample];
  return <Facts entries={[
    ['Dataset', context.dataset], ['Instruments', context.universe], ['Timeframe', context.timeframe],
    ['Evaluation period', <>{word(sample)}<br />{date(context.start)} – {date(context.end)}</>],
    ['Initial capital', money(context.capital, context.currency)], ['Cost factor', `${context.cost}×`],
  ]} />;
}

function Facts({ entries, prominent = false }: { entries: [string, ReactNode][]; prominent?: boolean }) {
  return <dl className={`experiment-facts${prominent ? ' experiment-facts-strong' : ''}`}>{entries.map(([key, value]) =>
    <div key={key}><dt><Term name={key} /></dt><dd>{value}</dd></div>)}</dl>;
}

function Card({ title, children, wide }: { title: ReactNode; children: ReactNode; wide?: boolean }) {
  return <section className={`portfolio-card experiment-card${wide ? ' experiment-wide-card' : ''}`}><h3>{title}</h3>{children}</section>;
}

function StrategyReference({ candidate, open }: { candidate: Candidate; open: (id: string) => void }) {
  const { word } = useCopy();
  const { strategyId, strategyName, label } = candidate;
  if (!strategyId && !strategyName) return null;
  return <div className="experiment-relationship">
    {strategyId ? <button className="experiment-link" onClick={() => open(strategyId)}>{strategyName ?? word('Open strategy')}</button> :
      <span>{strategyName} · {word('Strategy reference unresolved')}</span>}
    <small>{word('Candidate reference')} · {label}</small>
  </div>;
}

function Jobs({ id, candidates, openCandidate, onStrategy }: {
  id: string; candidates: Candidate[]; openCandidate: (id: string) => void; onStrategy: (id: string) => void;
}) {
  const { word, number, percent, family, seconds } = useCopy();
  const [state, setState] = useState('');
  const [cursors, setCursors] = useState(['']);
  const [expanded, setExpanded] = useState<string>();
  const response = useRequest(`${root}/${id}/jobs?${new URLSearchParams({ cursor: cursors.at(-1) ?? '', state })}`);
  const page = response?.resource === 'experimentJobs' ? response : null;
  return <>
    <Select label={word('Job state')} value={state} options={ [['', word('All')], ...jobStates.map((key): [string,string] => [key, word(statuses[key])])] }
      change={(value) => { setState(value); setCursors(['']); setExpanded(undefined); }} />
    {!page ? <p role="status">{word(response === undefined ? 'Loading' : 'Unavailable')}</p> : <>
      {page.coverage !== 'available' && <p>{word(coverageLabels[page.coverage])}</p>}
      {page.items.length === 0 && page.coverage !== 'unavailable' && <p>{word('No jobs on this page')}</p>}
      <table className="experiment-table"><thead><tr>{['Job reference', 'Family', 'Job state', 'Cost factor', 'Net return',
        'Maximum drawdown', 'Simulated executions', 'Processing duration'].map((key) => <th key={key} scope="col"><Term name={key === 'Job reference' ? 'Backtest job' : key} /></th>)}</tr></thead>
      <tbody>{page.items.map((row) => {
        const linked = candidates.find((candidate) => candidate.id === row.candidateId);
        const open = expanded === row.id;
        return <Fragment key={row.id}><tr>
        <th scope="row"><button className="experiment-link" aria-label={row.label} aria-expanded={open} aria-controls={open ? row.id : undefined}
          onClick={() => setExpanded(open ? undefined : row.id)}>{row.label} <span aria-hidden="true">{open ? '▾' : '▸'}</span></button></th>
        <td>{family(row.family)}</td><td><span className="experiment-pill" data-state={row.state}>{word(individual[row.state])}</span></td><td>{row.context.cost}×</td>
        <td data-sign={Math.sign(row.metrics?.net ?? 0)}>{percent(row.metrics?.net)}</td>
        <td>{percent(row.metrics?.drawdown)}</td><td>{number(row.metrics?.executions)}</td>
        <td>{row.duration === null ? '—' : seconds(row.duration)}</td>
      </tr>{open && <tr><td colSpan={8}><section className="experiment-job-details" id={row.id}>
        <Card title={word('Evaluation context')}><ContextLine context={row.context} /></Card>
        <div className="experiment-grid">
          <Card title={word('Tested configuration')}><p>{word('Configuration reference')} · {row.configuration}</p>
            {linked && <><button className="experiment-link" onClick={() => openCandidate(linked.id)}>{word('Candidate reference')} · {linked.label}</button>
              <StrategyReference candidate={linked} open={onStrategy} /></>}
          </Card>
          <Card title={word('Performance and risk')}><Facts entries={[
            ['Net return', percent(row.metrics?.net)], ['Maximum drawdown', percent(row.metrics?.drawdown)],
            ['Simulated executions', number(row.metrics?.executions)], ['Cost factor', `${row.context.cost}×`],
          ]} /></Card>
        </div>
        {row.reason && <p>{word({ execution: 'Technical failure', minimum: 'Insufficient executions', return: 'Non-positive return' }[row.reason])}</p>}
        <p className="muted">{word('Historical series unavailable')}</p>
        <details><summary>{word('Technical details')}</summary><code>{row.id}</code></details>
      </section></td></tr>}</Fragment>;
      })}</tbody></table>
      <Pager previous={cursors.length > 1 ? () => setCursors(cursors.slice(0, -1)) : undefined}
        next={page.nextCursor ? () => setCursors([...cursors, page.nextCursor!]) : undefined} />
    </>}
  </>;
}

function SignedBars({ rows }: { rows: { label: string; value: number | null }[] }) {
  const { percent, word } = useCopy();
  const maximum = Math.max(.001, ...rows.map((row) => Math.abs(row.value ?? 0)));
  return <div className="experiment-bars"><div className="experiment-axis"><span /><div>
    {[-1, -.5, 0, .5, 1].map((tick) => <span key={tick}>{percent(tick * maximum)}</span>)}
  </div></div>{rows.map((row) => <div key={row.label}>
    <span>{row.label}</span><span className="experiment-bar-track">
      {row.value !== null && <span data-sign={Math.sign(row.value)} className={row.value === 0 ? 'experiment-zero' : undefined} style={{
        width: `${Math.abs(row.value) / maximum * 50}%`, left: `${50 + Math.min(row.value, 0) / maximum * 50}%`,
      }} />}
    </span><strong aria-label={row.value === null ? word('Unavailable') : undefined}>{percent(row.value)}</strong>
  </div>)}</div>;
}

function Compare({ reply, selected, select }: { reply: Detail; selected: string; select: (id: string) => void }) {
  const { word, percent, family, number } = useCopy();
  const plot = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(620);
  useEffect(() => {
    if (!plot.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(1, Math.floor(entry.contentRect.width))));
    observer.observe(plot.current);
    return () => observer.disconnect();
  }, []);
  const left = 56;
  const right = Math.max(left + 1, width - 18);
  const range = right - left;
  const steps = (max: number, count: number) => {
    const magnitude = 10 ** Math.floor(Math.log10(max / count));
    return ([1, 2, 2.5, 5, 10].find((factor) => factor * magnitude >= max / count) ?? 10) * magnitude;
  };
  return <Card title={word('Return vs. drawdown')}>
    <p className="muted">{word('Missing values')} {reply.comparison.missing} · {word('Incompatible contexts')} {reply.comparison.excluded}</p>
    {!reply.comparison.groups.length && <p>{word('No comparable candidates')}</p>}
    <div ref={plot}>{reply.comparison.groups.map((group) => {
      const rows = reply.cycle.candidates.filter((candidate) => group.ids.includes(candidate.id));
      const observedX = Math.max(.01, ...rows.map((row) => row.metrics.drawdown ?? 0));
      const stepX = steps(observedX, 5);
      const intervals = Math.ceil(observedX / stepX);
      const maxX = intervals * stepX;
      const maxY = 2 * steps(Math.max(.01, ...rows.map((row) => Math.abs(row.metrics.net ?? 0))), 2);
      return <div key={group.ids[0]}>
        <svg className="experiment-scatter" viewBox={`0 0 ${width} 204`} height="204" role="group" aria-label={word('Return vs. drawdown')}>
          <text x={left} y="16">{word('Net return')}</text>
          {[-1, -.5, 0, .5, 1].map((tick) => <g key={tick} className={tick === 0 ? 'experiment-axis-zero' : undefined}>
            <path d={`M${left - 10} ${91 - tick * 61}H${right + 10}`} /><text x={left - 14} y={95 - tick * 61} textAnchor="end">{percent(maxY * tick)}</text>
          </g>)}
          {Array.from({ length: intervals + 1 }, (_, index) => index / intervals).map((tick) => <g key={tick}>
            <path d={`M${left + tick * range} 21V162`} /><text x={left + tick * range} y="178" textAnchor="middle">{percent(maxX * tick)}</text>
          </g>)}
          <text x={(left + right) / 2} y="196" textAnchor="middle">{word('Maximum drawdown')}</text>
          {rows.map((row) => {
            const x = left + (row.metrics.drawdown ?? 0) / maxX * range;
            const y = 91 - (row.metrics.net ?? 0) / maxY * 61;
            const showLabel = row.id === selected || !rows.some((other) => other.id !== row.id &&
              Math.abs((other.metrics.drawdown ?? 0) - (row.metrics.drawdown ?? 0)) / maxX * range < 55 &&
              Math.abs((other.metrics.net ?? 0) - (row.metrics.net ?? 0)) / maxY * 61 < 18);
            const labelOnLeft = x > width - 56;
            const tooltip = [row.label, family(row.family), `${word('Net return')} ${percent(row.metrics.net)}`,
              `${word('Maximum drawdown')} ${percent(row.metrics.drawdown)}`,
              ...(row.metrics.executions === null ? [] : [`${word('Simulated executions')} ${number(row.metrics.executions)}`])].join(', ');
            return <g key={row.id}>{showLabel && <text className="experiment-point-label" x={x + (labelOnLeft ? -12 : 12)} y={y + 4}
              textAnchor={labelOnLeft ? 'end' : 'start'}>{row.label}</text>}
              <circle cx={x} cy={y} r={row.id === selected ? 9 : 6} data-selected={row.id === selected}
            data-sign={Math.sign(row.metrics.net ?? 0)} aria-pressed={row.id === selected}
            role="button" tabIndex={0} aria-label={tooltip}
            onClick={() => select(row.id)} onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select(row.id); }
            }}><title>{tooltip}</title></circle></g>;
          })}
        </svg>
        <details className="experiment-chart-context"><summary>{word('Evaluation context')}</summary><ContextLine context={group.context} /></details>
      </div>;
    })}</div>
  </Card>;
}

function Evidence({ candidate, robust }: { candidate: Candidate | undefined; robust: boolean }) {
  const { word, percent, number, date } = useCopy();
  const evidence = candidate?.validation;
  const state = (value: boolean | null | undefined) => word(value == null ? 'Unavailable' : value ? 'Passed' : 'Failed');
  const badge = (value: boolean | null | undefined) => <span className="experiment-pill" data-outcome={value ?? 'unknown'}>{state(value)}</span>;
  const operator = { gt: '>', gte: '≥', lte: '≤' };
  const costLabels = { 1: 'Base costs', 2: 'Double costs', 3: 'Triple costs' };
  if (!evidence) return <p>{word('No validation evidence')}</p>;
  if (evidence.route === 'technical_screen') return <Card title={word('Technical screening')}>
    <p>{state(evidence.technical)}</p><p>{word('Technical eligibility can be recorded with zero executions or a negative return.')}</p>
    <p>{word('Validation')} · {word('Not applicable')}</p>
  </Card>;
  if (robust) return <>
    <Card title={<Term name="Cost stress" />}>
      {evidence.stress.length ? <SignedBars rows={evidence.stress.map((row) => ({ label: `${row.cost}× · ${word(costLabels[row.cost])}`, value: row.net }))} /> : word('Unavailable')}
      {evidence.holdout && <details className="experiment-chart-context"><summary>{word('Evaluation context')}</summary>
        <ContextLine context={evidence.holdout.context} /></details>}
    </Card>
    <div className="experiment-robustness">
      <Card title={<Term name="Parameter stability" />}>{evidence.neighbor ? <>
        <p className="experiment-key-value">{percent(evidence.neighbor.result)} {badge(evidence.neighbor.passed)}</p>
        <div className="experiment-stability">
          {evidence.neighbor.result !== null && <progress max={1} value={evidence.neighbor.result} aria-label={word('Parameter stability')} />}
          {evidence.neighbor.threshold !== null && <span style={{ left: `${evidence.neighbor.threshold * 100}%` }} aria-hidden="true" />}
        </div>
        <p>{word('Applied requirement')} · {percent(evidence.neighbor.threshold)}</p>
      </> : word('Unavailable')}</Card>
      <Card title={<Term name="Market phases" />}>{evidence.phases.length ? <table className="experiment-table">
        <thead><tr>{['Market phases', 'Sample count', 'Net return'].map((key) => <th key={key}>{word(key)}</th>)}</tr></thead>
        <tbody>{evidence.phases.map((row) => <tr key={row.key}><th scope="row">{word(({ bull: 'Bull', bear: 'Bear', sideways: 'Sideways', high_vol: 'High volatility' })[row.key])}</th>
          <td>{number(row.samples)}</td><td data-sign={Math.sign(row.net ?? 0)}>{percent(row.net)}</td></tr>)}</tbody>
      </table> : word('Unavailable')}
        <p className="muted">{word(coverageLabels[evidence.coverage])}</p></Card>
      <Card wide title={<Term name="Other instruments" />}>{evidence.other.length ? evidence.other.map((row) => <div key={row.symbol}>
        <p><strong>{row.symbol}</strong> · {row.cost}× · <span data-sign={Math.sign(row.net)}>{percent(row.net)}</span></p>
        {row.context && <ContextLine context={row.context} />}
      </div>) : word('Unavailable')}</Card>
      {evidence.checks.filter((row) => row.key === 'dsr' || row.key === 'pbo').map((row) =>
        <Card key={row.key} title={<Term name={checkLabels[row.key]} />}>
          <p className="experiment-key-value">{row.key === 'pbo' ? percent(row.result) : number(row.result)} {badge(row.passed)}</p>
          {row.threshold === null ? <p className="muted">{word('No documented threshold')}</p> :
            <p>{word('Applied requirement')} · {row.operator && operator[row.operator] + ' '}
              {row.key === 'pbo' ? percent(row.threshold) : number(row.threshold)}</p>}
        </Card>)}
    </div><p className="muted">{word('DSR and PBO describe statistical evidence. They are not probabilities of future trading success.')}</p>
  </>;
  const times = evidence.folds.flatMap((fold) => [Date.parse(fold.trainStart), Date.parse(fold.testEnd)]);
  const start = Math.min(...times);
  const span = Math.max(...times) - start;
  return <>
    <Card title={word('Validation')}>
      <Facts entries={[
        ['Initial screening', badge(evidence.screening)], ['Validation', badge(evidence.outcome)],
        ['Research qualified', badge(candidate?.qualified)], ['Evidence publication', badge(evidence.publication)],
      ]} /><p className="muted"><Term name="Evidence coverage" /> · {word(coverageLabels[evidence.coverage])}</p>
    </Card>
    <Card title={<Term name="Walk-forward windows" />}>
      {span > 0 ? <>
        <div className="experiment-fold-legend">{['Training', 'Embargo', 'Test'].map((phase) =>
          <span key={phase} data-phase={phase}><Term name={phase} /></span>)}</div>
        <div className="experiment-fold-axis">{[0, .5, 1].map((step) => <span key={step}>{date(new Date(start + span * step).toISOString().slice(0, 10))}</span>)}</div>
        {evidence.folds.map((fold) => <div className="experiment-fold" key={fold.label}><strong>{fold.label}</strong>
          <div className="experiment-fold-track">
            {([[fold.trainStart, fold.trainEnd, 'Training'], [fold.trainEnd, fold.testStart, 'Embargo'], [fold.testStart, fold.testEnd, 'Test']] as const)
              .map(([from, to, phase]) => <span key={phase} data-phase={phase}
                title={`${word(phase)} · ${date(from)} – ${date(to)}`}
                style={{ left: `${(Date.parse(from) - start) / span * 100}%`, width: `${(Date.parse(to) - Date.parse(from)) / span * 100}%` }} />)}
          </div><small>{date(fold.trainStart)}–{date(fold.trainEnd)} / {date(fold.testStart)}–{date(fold.testEnd)} · {fold.cost}×</small>
        </div>)}
        <h4>{word('Fold returns')}</h4>
        <SignedBars rows={evidence.folds.map((fold) => ({ label: fold.label, value: fold.net }))} />
      </> : word('Unavailable')}
    </Card>
    <Card title={<Term name="Final holdout" />}>{evidence.holdout ? <>
      <Facts prominent entries={[
        ['Net return', <span data-sign={Math.sign(evidence.holdout.metrics.net ?? 0)}>{percent(evidence.holdout.metrics.net)}</span>],
        ['Maximum drawdown', percent(evidence.holdout.metrics.drawdown)],
        ['Simulated executions', number(evidence.holdout.metrics.executions)],
      ]} /><ContextLine context={evidence.holdout.context} />
    </> : word('Unavailable')}</Card>
    <Card title={word('Validation checklist')}><table className="experiment-table"><thead><tr>
      {['Validation', 'Recorded result', 'Applied requirement', 'Outcome'].map((label) => <th key={label}>{word(label)}</th>)}
    </tr></thead><tbody>{evidence.checks.map((row) => <tr key={row.key}>
      <th scope="row"><Term name={checkLabels[row.key]} /></th>
      <td>{row.key === 'oos' || row.key === 'pbo' ? percent(row.result) : number(row.result)}
        {row.cost && <small>{word('Final holdout')} · {row.cost}×</small>}</td>
      <td>{row.operator && row.threshold !== null ? operator[row.operator] + ' ' : ''}
        {row.threshold === null ? word('Unavailable') : row.key === 'oos' || row.key === 'pbo' ? percent(row.threshold) : number(row.threshold)}</td><td>{badge(row.passed)}</td>
    </tr>)}</tbody></table></Card>
  </>;
}

function CycleDetails({ reply, back, onStrategy, returnLabel }: {
  reply: Detail; back: () => void; onStrategy: (id: string) => void; returnLabel?: string;
}) {
  const { word, prose, number, percent, stamp, family } = useCopy();
  const [tab, setTab] = useState<(typeof tabs)[number]>(reply.focus ? 'Candidates & Results' : 'Overview');
  const [selected, setSelected] = useState(reply.focus ?? reply.cycle.candidates[0]?.id ?? '');
  const { cycle } = reply;
  const candidate = cycle.candidates.find((row) => row.id === selected);
  const body = useRef<HTMLDivElement>(null);
  return <>
    <div><button className="btn btn-small" onClick={back}>{word(returnLabel ?? 'Back to cycles')}</button></div>
    <header className="experiment-detail-header"><div><h2>{word('Research cycle')} {cycle.label}</h2>
      {cycle.title && <p className="experiment-cycle-title">{prose(cycle.title)}</p>}
      <p className="muted"><time dateTime={cycle.created}>{stamp(cycle.created)}</time> · {cycle.families.map(family).join(' · ')}</p>
      <p><span className="experiment-pill" data-state={cycle.paused ? 'pruned' : 'queued'}>{word(cycle.paused ? 'Paused' : 'Not paused')}</span>
        {' · '}<Term name="Evidence coverage" /> {word(coverageLabels[cycle.validation])}</p></div>
      <span className="research-badge">{word('Synthetic data · read only')}</span></header>
    <nav className="experiment-tabs" aria-label={word('Research cycle')}>{tabs.map((key) =>
      <button className="btn btn-small" key={key} aria-pressed={tab === key}
        onClick={() => { setTab(key); dashboardScrollOwner(body.current)?.scrollTo(0, 0); }}>{word(key)}</button>)}</nav>
    <div ref={body} className="experiment-body experiment-detail-body">
      {tab === 'Overview' && <>
        <Facts prominent entries={[
          ['Search budget', number(cycle.budget)], ['Recorded jobs', number(cycle.total)],
          ['Processed jobs', number(cycle.processed)], ['Shortlisted candidates', number(cycle.shortlist)],
        ]} />
        <Card title={<Term name="Job-processing progress" />}>
          <div className="experiment-cycle-progress"><strong>{percent(cycle.progress)}</strong>
            <p>{word('Processed jobs')} {number(cycle.processed)} / {number(cycle.total)}</p><Progress row={cycle} />
          </div>
          <Distribution counts={cycle.counts} coverage={cycle.coverage} />
        </Card>
        <div className="experiment-grid"><Card title={word('Research objective')}>
          <p>{prose(cycle.description)}</p><p><strong>{word('Family')}</strong> · {cycle.families.map(family).join(' · ')}</p>
          {cycle.hypothesis && <p><strong>{word('Hypothesis')} </strong>{prose(cycle.hypothesis)}</p>}
        </Card><Card title={word('Report summary')}>
          <p>{word('Report')} · {word(coverageLabels[cycle.report])}</p><p>{word('Validation evidence')} · {word(coverageLabels[cycle.validation])}</p>
        </Card></div>
        <Card title={word('Evaluation basis')}>{cycle.context ? <ContextLine context={cycle.context} /> : word('Unavailable')}</Card>
      </>}
      {tab === 'Backtests' && <Jobs id={cycle.id} candidates={cycle.candidates} onStrategy={onStrategy}
        openCandidate={(id) => { setSelected(id); setTab('Candidates & Results'); dashboardScrollOwner(body.current)?.scrollTo(0, 0); }} />}
      {tab === 'Candidates & Results' && <>
        <Compare reply={reply} selected={selected} select={setSelected} />
        {candidate && <Card title={`${word('Candidate reference')} ${candidate.label}`}>
          <p>{prose(candidate.description)}</p>
          <Facts entries={[
            ['Family', family(candidate.family)], ['Net return', <span data-sign={Math.sign(candidate.metrics.net ?? 0)}>{percent(candidate.metrics.net)}</span>],
            ['Maximum drawdown', percent(candidate.metrics.drawdown)], ['Simulated executions', number(candidate.metrics.executions)],
            ['Validation', word(candidate.validation?.outcome == null ? 'Unavailable' : candidate.validation.outcome ? 'Passed' : 'Failed')],
            ['Research qualified', word(candidate.qualified == null ? 'Unavailable' : candidate.qualified ? 'Yes' : 'No')],
          ]} /><ContextLine context={candidate.context} />
          <StrategyReference candidate={candidate} open={onStrategy} />
        </Card>}
        <table className="experiment-table"><thead><tr>{['Candidate reference', 'Family', 'Net return', 'Maximum drawdown', 'Simulated executions',
          'Validation', 'Research qualified'].map((key) => <th key={key}>{word(key)}</th>)}</tr></thead>
        <tbody>{cycle.candidates.map((row) => <tr key={row.id} data-selected={row.id === selected}>
          <th scope="row"><button className="experiment-link" onClick={() => setSelected(row.id)} aria-pressed={row.id === selected}>{row.label}</button></th>
          <td>{family(row.family)}</td><td data-sign={Math.sign(row.metrics.net ?? 0)}>{percent(row.metrics.net)}</td><td>{percent(row.metrics.drawdown)}</td>
          <td>{number(row.metrics.executions)}</td><td>{word(row.validation?.outcome == null ? 'Unavailable' : row.validation.outcome ? 'Passed' : 'Failed')}</td>
          <td>{word(row.qualified === null ? 'Unavailable' : row.qualified ? 'Yes' : 'No')}</td>
        </tr>)}</tbody></table>
      </>}
      {(tab === 'Validation' || tab === 'Robustness') && <>
        {cycle.candidates.length > 0 && <Select label={word('Candidate reference')} value={selected}
          options={cycle.candidates.map((row) => [row.id, row.label])} change={setSelected} />}
        <Evidence candidate={candidate} robust={tab === 'Robustness'} />
      </>}
      {tab === 'Development & Relationships' && <Card title={word('Documented milestones')}>
        <p className="muted">{word('Incomplete development history')}</p>
        {([false, true] as const).map((undated) => <div key={String(undated)}>
          {undated && cycle.events.some((row) => !row.at) && <h4>{word('Undated evidence')}</h4>}
          <ol className="experiment-timeline">{cycle.events.filter((row) => (row.at === null) === undated)
            .sort((a, b) => (a.at ?? '').localeCompare(b.at ?? '')).map((row, i) => <li key={i}>
            <span className="experiment-event-icon" aria-hidden="true">{row.kind === 'created' ? '+' : '✓'}</span>
            <div className="experiment-event-content"><strong>{word(row.kind === 'created' ? 'Cycle created' : 'Candidate shortlist')}</strong>
              {row.at && <time dateTime={row.at}>{stamp(row.at)}</time>}{row.note && <p>{prose(row.note)}</p>}</div>
          </li>)}</ol>
        </div>)}
        {cycle.candidates.map((row) => <StrategyReference key={row.id} candidate={row} open={onStrategy} />)}
        <details><summary>{word('Technical details')}</summary><code>{cycle.id}</code></details>
      </Card>}
    </div>
  </>;
}

export function ExperimentCatalog({ target, onStrategy, onReturn }: {
  target?: string; onStrategy: (id: string) => void; onReturn?: () => void;
}) {
  const { word, german, date, stamp, number, family, prose } = useCopy();
  const [query, setQuery] = useState(initial);
  const [search, setSearch] = useState('');
  const [advanced, setAdvanced] = useState(false);
  const [cursors, setCursors] = useState(['']);
  const [cycle, setCycle] = useState<string>();
  const selected = target ?? cycle;
  const listRef = useRef<HTMLDivElement>(null);
  const scroll = useRef(0);
  const response = useRequest(`${root}?${new URLSearchParams({ ...query, cursor: cursors.at(-1) ?? '' })}`);
  const detail = useRequest(selected ? `${root}/${selected}` : null);
  const page = response?.resource === 'experiments' ? response : null;
  useEffect(() => {
    const timer = setTimeout(() => {
      if (search.trim() !== query.search) { setQuery((value) => ({ ...value, search: search.trim() })); setCursors(['']); }
    }, 250);
    return () => clearTimeout(timer);
  }, [search, query.search]);
  useEffect(() => { if (!selected) dashboardScrollOwner(listRef.current)?.scrollTo(0, scroll.current); }, [selected]);
  const update = (patch: Partial<ExperimentQuery>) => { setQuery({ ...query, ...patch }); setCursors(['']); };
  const activeFilters = [query.family, query.state, query.pause, query.report, query.validation].filter(Boolean).length;
  const back = () => {
    setCycle(undefined);
    if (target) onReturn?.();
  };
  return <section className="experiment-panel">
    {selected ? detail?.resource === 'experiment' ?
      <CycleDetails key={selected} reply={detail} back={back} onStrategy={onStrategy} returnLabel={target === selected && onReturn ? 'Return to strategy' : undefined} /> :
      <><button className="btn btn-small" onClick={back}>{word('Back to cycles')}</button><p role="status">{word(detail === undefined ? 'Loading' : 'Unavailable')}</p></> : null}
    <div className="experiment-body" ref={listRef} hidden={!!selected}>
      <h2>{word('Research cycles')}</h2>
      <div className="experiment-kpis">{cards.map(([key, title, en, deutsch]) => <div className="portfolio-card" key={key} data-kpi={key} data-state={key}>
        <strong>{number(key === 'cycles' ? page?.cycles : page?.counts?.[key])}</strong>
        <span>{word(title)} <Info label={word(title)}>{german ? deutsch : en}</Info></span>
      </div>)}</div>
      <p className="muted">{word('Counts cover the selected cycle creation period before other filters.')}</p>
      {page && <><p className="muted">{word('Cycle creation period')} · {page.window.start ? date(page.window.start) : word('All periods')}
        {' '}– {date(page.window.end)} · {word('Snapshot')} <time dateTime={page.observedAt}>{stamp(page.observedAt)}</time></p>
        <h3>{word('Job-status distribution')}</h3><Distribution counts={page.counts} coverage={page.coverage} /></>}
      <div className="experiment-toolbar">
        <label className="experiment-search">{word('Search cycles')}<span><svg aria-hidden="true" viewBox="0 0 20 20"><circle cx="8" cy="8" r="5" /><path d="m12 12 5 5" /></svg>
          <input type="search" maxLength={80} value={search} onChange={(event) => setSearch(event.target.value)} /></span></label>
        <Select label={word('Cycle creation period')} value={query.period} change={(value) => update({ period: value as ExperimentQuery['period'] })}
          options={ [['all', word('All periods')], ['30d', word('Last 30 days')], ['90d', word('Last 90 days')]] } />
        <button className="btn btn-small" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>{word('Advanced filters')}</button>
        {activeFilters > 0 && <span className="experiment-pill">{word('Active filters')} · {activeFilters}</span>}
        <button className="btn btn-small" onClick={() => { setSearch(''); setQuery(initial); setCursors(['']); }}>{word('Reset')}</button>
      </div>
      {advanced && <div className="experiment-toolbar">
        <Select label={word('Family')} value={query.family} options={ [['', word('All')], ...experimentFamilies.map((key): [string,string] => [key, family(key)])] }
          change={(value) => update({ family: value as ExperimentQuery['family'] })} />
        <Select label={word('Job state')} value={query.state} options={ [['', word('All')], ...jobStates.map((state): [string,string] => [state, word(statuses[state])])] }
          change={(value) => update({ state: value as ExperimentQuery['state'] })} />
        <Select label={word('Pause state')} value={query.pause} options={ [['', word('All')], ['yes', word('Paused')], ['no', word('Not paused')]] }
          change={(value) => update({ pause: value as ExperimentQuery['pause'] })} />
        {(['report', 'validation'] as const).map((key) => <Select key={key} label={word(key === 'report' ? 'Report' : 'Validation evidence')} value={query[key]}
          options={ [['', word('All')], ['partial', word('Partial')], ['unavailable', word('Unavailable')]] }
          change={(value) => update({ [key]: value })} />)}
      </div>}
      {!page ? <p role="status">{word(response === undefined ? 'Loading' : 'Unavailable')}</p> : <>
        {!page.items.length && <p>{word('No matching cycles')}</p>}
        <table className="experiment-table experiment-cycle-table"><thead><tr>
          {(['label', 'created', 'family', 'total', 'processed', 'state', 'report', 'validation'] as const).map((key) => {
            const title = word({ label: 'Research cycle', created: 'Created at', family: 'Family', total: 'Recorded jobs',
              processed: 'Job-processing progress', state: 'Pause state', report: 'Report', validation: 'Validation evidence' }[key]);
            const sortable = cycleSort.find((item) => item === key);
            return <th scope="col" key={key} aria-sort={query.sort === key ? (query.direction === 'asc' ? 'ascending' : 'descending') : undefined}>
              {sortable ? <button className="experiment-link" onClick={() => update({ sort: sortable, direction: query.sort === key && query.direction === 'asc' ? 'desc' : 'asc' })}>{title}</button> : title}
            </th>;
          })}
        </tr></thead><tbody>{page.items.map((row) => <tr key={row.id}>
          <th scope="row"><button className="experiment-link" onClick={() => { scroll.current = dashboardScrollOwner(listRef.current)?.scrollTop ?? 0; setCycle(row.id); }}>{row.label}</button>
            {row.title && <small>{prose(row.title)}</small>}</th>
          <td><time dateTime={row.created}>{stamp(row.created)}</time></td><td>{row.families.map(family).join(' · ')}</td><td>{number(row.total)}</td>
          <td><CatalogProgress row={row} /></td>
          <td>{word(row.paused ? 'Paused' : 'Not paused')}</td><td>{word(coverageLabels[row.report])}</td><td>{word(coverageLabels[row.validation])}</td>
        </tr>)}</tbody></table>
        <Pager previous={cursors.length > 1 ? () => setCursors(cursors.slice(0, -1)) : undefined}
          next={page.nextCursor ? () => setCursors([...cursors, page.nextCursor!]) : undefined} />
      </>}
    </div>
  </section>;
}
