// Localization scoped to Agents & Tasks.
import { useTabletLocale } from '../../tabletLocale';
import { useStatusLocale } from './statusLocale';
import { durationParts } from './tradingSafetyData';

const messages: Record<string, string> = {
  "Claimed tasks": "Übernommene Aufgaben",
  "Deferred tasks": "Zurückgestellte Aufgaben",
  "Coordinator heartbeat": "Koordinator-Heartbeat",
  "Eligible for processing": "Zur Bearbeitung verfügbar",
  "Recorded task claim": "Zur Bearbeitung übernommen",
  "Eligibility still pending": "Derzeit nicht zur Bearbeitung verfügbar",
  "Successful terminal outcomes": "Erfolgreich abgeschlossene Aufgaben",
  "Queue metric coverage": "Abdeckung der Warteschlangenkennzahlen",
  "24-hour outcome coverage": "Abdeckung der Ergebnisse · 24 h",
  "Snapshot reference": "Zeitpunkt des Datenstands",
  "Observation ages are relative to the snapshot reference time.": "Beobachtungsalter beziehen sich auf den Zeitpunkt des Datenstands.",
  "Latest task scan": "Letzter Aufgabenscan",
  "Backend configuration": "Backend-Konfiguration",
  "Heartbeat current": "Lebenszeichen aktuell",
  "Scan current": "Scan aktuell",
  "View AI backends and model assignments": "KI-Backends und Modellzuordnungen ansehen",
  "Analytical workflow": "Analytischer Arbeitsablauf",
  "Recorded tasks for this role": "Erfasste Aufgaben dieser Rolle",
  "Role tasks · supplied selection": "Aufgaben pro Rolle · bereitgestellte Auswahl",
  "Collects and structures relevant information for later evaluation.": "Sammelt und strukturiert relevante Informationen für die anschließende Bewertung.",
  "Evaluates the collected information and provides an assessment for the decision.": "Bewertet die gesammelten Informationen und liefert eine Einschätzung für die Entscheidungsfindung.",
  "Combines available analyses and assessments into an analytical decision.": "Führt die verfügbaren Analysen und Bewertungen zu einer analytischen Entscheidung zusammen.",
  "Conceptual workflow across configured roles. Analysis paths can vary.": "Konzeptioneller Ablauf der konfigurierten Rollen. Analysepfade können abweichen.",
  "The coordinator can arrange collectors, one or more reviewers, and deciders. Cards describe roles. Their counts are based on the supplied task selection and do not measure live agent activity.": "Der Koordinator kann Collector, einen oder mehrere Reviewer und Decider einbinden. Die Karten beschreiben Rollen. Ihre Zahlen beruhen auf der bereitgestellten Aufgabenauswahl und messen keine Live-Aktivität von Agenten.",
  "Eligibility is checked at the snapshot reference time. The table drill-down is limited to supplied records.": "Die Ausführbarkeit gilt zum Zeitpunkt des Datenstands. Die Tabellenansicht umfasst die bereitgestellten Datensätze.",
  "Completion uses retained successful terminal records in the fixed 24-hour window. The table shows matching supplied records.": "Der feste 24-Stunden-Zeitraum zählt erfolgreiche Abschlüsse anhand gespeicherter Endzeitpunkte. Die Tabelle zeigt passende bereitgestellte Datensätze.",
  "A completed scan records enqueue scanning activity. Queue backpressure can occur during a completed scan. Model invocations and successful task outcomes require separate observations.": "Ein abgeschlossener Scan dokumentiert die Suche nach einzuplanenden Aufgaben. Auch dabei kann die Warteschlange ausgelastet sein. Modellaufrufe und erfolgreiche Abschlüsse erfordern eigene Beobachtungen.",
  "Configured and preferred backends are separate configuration fields. Observed outcomes and model assignments are shown in Data & AI Models.": "Konfiguriertes und bevorzugtes Backend sind getrennte Konfigurationsfelder. Beobachtete Ergebnisse und Modellzuordnungen stehen unter Daten & KI-Modelle.",
  "Recorded outcomes": "Erfasste Ergebnisse",
  "Outcomes in observed intervals": "Ergebnisse in beobachteten Intervallen",
  "Coverage of the selected period": "Abdeckung des gewählten Zeitraums",
  "Unobserved intervals": "Unbeobachtete Intervalle",
  "Recorded task outcomes": "Erfasste Aufgabenergebnisse",
  "Observed intervals can contain zero outcomes. Hatched intervals have no supplied counts. Summaries in partially covered windows count outcomes in observed intervals only.": "Beobachtete Intervalle können null Ergebnisse enthalten. Für schraffierte Intervalle liegen keine Zahlen vor. Bei teilweiser Abdeckung zählt die Zusammenfassung nur Ergebnisse aus beobachteten Intervallen.",
  "Window start inclusive, end exclusive": "Zeitraumbeginn eingeschlossen, Ende ausgeschlossen",
  "Interval start · local time": "Intervallbeginn · Ortszeit",
  "Interval start · local date": "Intervallbeginn · lokales Datum",
  "Each interval includes its start and excludes its end.": "Der Intervallbeginn ist eingeschlossen, das Intervallende ausgeschlossen.",
  "Start": "Start",
  "End": "Ende",
  "Task Overview": "Aufgabenübersicht",
  "Search tasks": "Aufgabe suchen",
  "All task types": "Alle Typen",
  "All backends": "Alle Backends",
  "Terminal time · 24 h": "Endzeitpunkt · 24 h",
  "Remove time constraint": "Zeitfilter entfernen",
  "Reset task filters": "Aufgabenfilter zurücksetzen",
  "Recorded entries": "Erfasste Datensätze",
  "Matching records": "Passende Datensätze",
  "Show tasks": "Aufgaben anzeigen",
  "Show role tasks": "Aufgaben dieser Rolle anzeigen",
  "Retained task time": "Erfasster Aufgabenzeitpunkt",
  "Timing uses retained terminal time, otherwise retained start, otherwise creation. Counts and search cover the supplied records. Queue aggregates and historical coverage are reported separately.": "Die Zeitspalte verwendet den gespeicherten Endzeitpunkt, sonst den Startzeitpunkt und sonst die Erstellung. Filterzahlen und Suche beziehen sich auf die bereitgestellten Datensätze. Warteschlangenkennzahlen und Historienabdeckung werden separat ausgewiesen.",
  "Task record unavailable in supplied selection": "Aufgabendatensatz in der bereitgestellten Auswahl nicht verfügbar",
  "Task type purpose": "Zweck des Aufgabentyps",
  "Recorded task timestamps": "Erfasste Aufgabenzeitpunkte",
  "Attempt and execution evidence": "Versuchs- und Ausführungsdaten",
  "Recorded failure category": "Erfasste Fehlerkategorie",
  "Explicit task relationships": "Explizite Aufgabenbeziehungen",
  "No linked task supplied": "Keine verknüpfte Aufgabe bereitgestellt",
  "Back to previous task": "Zur vorherigen Aufgabe",
  "The source increments the counter on claim. A reschedule can reset it or replace retained timing. Duration, when supplied, spans the retained start and terminal timestamps.": "Die Quelle erhöht den Zähler bei einer Übernahme. Eine Neuplanung kann ihn zurücksetzen oder gespeicherte Zeitpunkte ersetzen. Eine bereitgestellte Dauer reicht vom gespeicherten Start- bis zum Endzeitpunkt.",
  "Times are retained record fields. Retries can replace timestamps. The list describes recorded time points.": "Die Zeitpunkte stammen aus dem gespeicherten Datensatz. Wiederholungen können sie überschreiben. Die Liste zeigt die erfassten Zeitpunkte.",
  "Links use the explicit parent reference and resolve only within supplied records.": "Links verwenden die explizite Elternreferenz und führen zu bereitgestellten Datensätzen.",
  "No observation in this interval": "Keine Beobachtung in diesem Intervall",
  "Full bucket coverage": "Intervall vollständig abgedeckt",
  "Queue metric availability": "Verfügbarkeit der Warteschlangenkennzahlen",
  "Task outcomes unavailable": "Aufgabenergebnisse nicht verfügbar",
  "Some retained task outcomes exceed the corresponding observed bucket counts. The two sources are shown separately.": "Für einige beobachtete Intervalle liegen mehr aufbewahrte Aufgabenergebnisse vor als in der Historie gezählt. Beide Angaben werden getrennt angezeigt."
};

export function useAgentsLocale() {
  const base = useStatusLocale();
  const { language, locale } = useTabletLocale();
  const exact = new Intl.DateTimeFormat(locale, {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', timeZoneName: 'short',
  });
  return {
    ...base,
    t: (key: string) => language === 'de-DE' ? messages[key] ?? base.t(key) : key,
    exactStamp: (value: string | null) => value === null ? base.t('Unavailable') : exact.format(new Date(value)),
    duration: (seconds: number | null) => seconds === null ? base.t('Unavailable') :
      durationParts(seconds).map(({ unit, value }) =>
        new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'short' }).format(value)).join(' '),
    period: (value: string) => value === '24h' ? '24 h' : `${value === '7d' ? 7 : 30} ${language === 'de-DE' ? 'T.' : 'd'}`,
  };
}
