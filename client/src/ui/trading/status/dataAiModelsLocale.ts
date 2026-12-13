// Wording scoped to Data & AI Models.
import { useTabletLocale } from '../../tabletLocale';
import { useStatusLocale } from './statusLocale';
import { durationParts } from './tradingSafetyData';
import { compactReceiveSeconds } from './dataAiModelsData';

const messages: Record<string, string> = {
  "Recorded data channels": "Erfasste Datenkanäle",
  "Stale data channels": "Veraltete Datenkanäle",
  "Channels with retrieval failures": "Kanäle mit Abruffehler",
  "Channels with unknown status": "Kanäle mit unbekanntem Status",
  "Supplied channel records": "Bereitgestellte Kanaldatensätze",
  "Reported stale": "Als veraltet erfasst",
  "Reported retrieval failure": "Abruffehler erfasst",
  "Explicitly unknown": "Status ausdrücklich unbekannt",
  "Show matching channels": "Passende Datenkanäle anzeigen",
  "Channel selection": "Bereitgestellte Kanäle",
  "Channel observation coverage is reported per channel.": "Die Beobachtungsabdeckung wird je Kanal ausgewiesen.",
  "Channel observations unavailable": "Kanalbeobachtungen nicht verfügbar",
  "Search channels": "Datenkanäle suchen",
  "Channel type": "Kanaltyp",
  "All channel types": "Alle Kanaltypen",
  "Channel status": "Kanalstatus",
  "Reset filters": "Filter zurücksetzen",
  "Matching channels": "Passende Kanäle",
  "No matching channels": "Keine passenden Datenkanäle",
  "Empty supplied channel selection": "Keine Kanäle in der bereitgestellten Auswahl",
  "Receive age": "Empfangsalter",
  "Configuration and expected activity": "Konfiguration und erwartete Aktivität",
  "Data freshness": "Datenaktualität",
  "Data reception and retrieval": "Datenempfang und Abrufe",
  "Observation and data coverage": "Beobachtung und Datenabdeckung",
  "Age of observation": "Alter der Beobachtung",
  "Channel observation coverage": "Abdeckung der Kanalbeobachtung",
  "Recorded data channels count distinct identities in the supplied selection. Coverage is reported per channel.": "Erfasst werden eindeutige Kanalidentitäten in der bereitgestellten Auswahl. Die Abdeckung wird je Kanal ausgewiesen.",
  "Stale counts only channels with a supplied stale state. The channel-specific expectation and policy determine that state.": "Gezählt werden nur Kanäle, deren bereitgestellter Status veraltet ist. Maßgeblich sind die Erwartungen und Regeln des jeweiligen Kanals.",
  "The count covers channels explicitly reporting a retrieval failure. A historical failure timestamp alone does not count.": "Gezählt werden Kanäle mit ausdrücklich gemeldetem Abruffehler. Ein historischer Fehlerzeitpunkt allein zählt nicht.",
  "Unknown is the explicit unknown state. Unavailable observations and failed retrievals have separate states.": "Unbekannt bezeichnet den ausdrücklich unbekannten Status. Nicht verfügbare Beobachtungen und Abruffehler haben eigene Statuswerte.",
  "Receive age uses the recorded receipt time and the snapshot reference time. Channel status uses the supplied classification.": "Das Empfangsalter nutzt den erfassten Empfangszeitpunkt und den Referenzzeitpunkt der Momentaufnahme. Der Kanalstatus stammt aus den bereitgestellten Daten.",
  "Channel state has source-specific meaning. Market closure or lack of a new publication can be expected.": "Kanalzustände haben eine quellenspezifische Bedeutung. Eine Marktschließung oder fehlende neue Veröffentlichungen können erwartet sein.",
  "A continuous channel is reported beyond its freshness threshold.": "Für den kontinuierlich erwarteten Kanal wurde eine Überschreitung der Aktualitätsgrenze erfasst.",
  "The supplied state records a retrieval failure. Earlier successful retrieval evidence remains separate.": "Der bereitgestellte Status meldet einen Abruffehler. Frühere erfolgreiche Abrufe bleiben als getrennte Beobachtung sichtbar.",
  "The supplied activity expectation permits inactivity.": "Die bereitgestellte Aktivitätserwartung lässt Inaktivität zu.",
  "No recent publication was supplied. Retrieval evidence is shown separately.": "Es wurde keine neue Veröffentlichung erfasst. Abrufinformationen werden getrennt angezeigt.",
  "The available information does not establish a channel state.": "Die vorliegenden Informationen erlauben keine Bestimmung des Kanalstatus.",
  "Channel observation evidence is unavailable.": "Zu diesem Kanal liegt keine verfügbare Beobachtung vor.",
  "The source marks this observation as recent.": "Die Quelle stuft diese Beobachtung als aktuell ein.",
  "A successful retrieval can occur without a new source event.": "Ein erfolgreicher Abruf kann auch ohne neues Quellereignis stattfinden.",
  "Snapshot reference time": "Referenzzeitpunkt der Momentaufnahme",
  "All backends": "Alle Backends",
  "AI invocations · 24 hours": "KI-Aufrufe · 24 Stunden",
  "Fixed window coverage": "Abdeckung des festen Zeitraums",
  "Selected window coverage": "Abdeckung des gewählten Zeitraums",
  "Recorded in observed intervals": "Erfasst in beobachteten Intervallen",
  "Outcomes in observed intervals": "Ergebnisse in beobachteten Intervallen",
  "Retained count and outcome totals differ in the supplied series.": "Die aufbewahrte Anzahl und die Ergebniszahlen der bereitgestellten Reihe weichen voneinander ab.",
  "Invocation counts use the recorded start time. A local invocation record represents an execution through the backend integration. Billing requests, tokens, tasks and agents are separate units.": "Aufrufe werden nach ihrer erfassten Startzeit gezählt. Ein lokaler Aufrufdatensatz dokumentiert eine Ausführung über die Backend-Integration. Abgerechnete Anfragen, Token, Aufgaben und Agenten sind separate Einheiten.",
  "Other collects the supplied outcomes outside successful and failed. Local records can include running, limit or interrupted states. No breakdown is supplied.": "Weitere umfasst die bereitgestellten Zustände außerhalb von erfolgreich und fehlgeschlagen. Lokale Datensätze können laufende, begrenzte oder unterbrochene Aufrufe enthalten. Eine Aufschlüsselung liegt nicht vor.",
  "The fixed cards use all backends over 24 hours. Chart filters apply only to the chart.": "Die Kennzahlen beziehen sich auf alle Backends im festen 24-Stunden-Zeitraum. Die Diagrammfilter gelten ausschließlich für das Diagramm.",
  "Backend details": "Backend-Details",
  "View invocation history": "Aufrufhistorie ansehen",
  "Last recorded success": "Letzter erfasster Erfolg",
  "Last recorded failure": "Letzter erfasster Fehler",
  "Model evidence": "Modellnachweise",
  "Invocation evidence": "Aufrufnachweise",
  "Scope and limitations": "Geltungsbereich und Grenzen",
  "Backend preference and configuration describe the assignment. Model fields are supplied independently. The last success and failure timestamps show when those recorded invocations started. Completion times and current reachability are separate.": "Bevorzugung und Konfiguration beschreiben die Zuordnung. Modellfelder werden unabhängig bereitgestellt. Die letzten Erfolgs- und Fehlerzeitpunkte zeigen, wann die erfassten Aufrufe gestartet wurden. Abschlusszeitpunkte und aktuelle Erreichbarkeit sind davon getrennt.",
  "Model observation time and role assignments are not supplied.": "Der Zeitpunkt der Modellbeobachtung und Zuordnungen zu analytischen Rollen werden nicht bereitgestellt.",
  "No backend records supplied": "Keine Backend-Datensätze bereitgestellt",
  "Historical scopes": "Historische Bereiche",
  "An interval includes invocation starts at its lower boundary and excludes its upper boundary. Hatched intervals have no supplied counts.": "Ein Intervall zählt Aufrufstarts ab seiner Untergrenze und schließt die Obergrenze aus. Für schraffierte Intervalle liegen keine Zahlen vor.",
  "Selected invocation history is unavailable": "Die gewählte Aufrufhistorie ist nicht verfügbar",
  "Interval start · local time": "Intervallbeginn · Ortszeit",
  "Interval start · local date": "Intervallbeginn · lokales Datum",
  "Unobserved intervals": "Unbeobachtete Intervalle",
  "Observed interval": "Beobachtetes Intervall",
  "Invocation count": "Anzahl der Aufrufe",
  "Rolling hour": "Rollierende Stunde",
  "Local budget utilization": "Auslastung des lokalen Budgets",
  "Local invocation admission": "Lokale Aufrufzulassung",
  "Budget utilization unavailable": "Budgetauslastung nicht verfügbar",
  "Invocations above the effective limit": "Aufrufe über dem wirksamen Limit",
  "Scope is incomparable": "Geltungsbereich nicht vergleichbar",
  "Supplied count from incomparable scope": "Bereitgestellte Anzahl aus nicht vergleichbarem Geltungsbereich",
  "Supplied limit": "Bereitgestelltes Limit",
  "The rolling window counts recorded starts for this backend in the preceding 60 minutes. Earlier starts leave the window over time. The arithmetic remainder alone does not establish admission.": "Das rollierende Fenster zählt erfasste Starts dieses Backends in den vorangegangenen 60 Minuten. Ältere Starts fallen mit der Zeit aus dem Fenster. Der rechnerische Rest allein erlaubt keine Aussage zur Zulassung.",
  "MoneyPrint supplies the reported local admission state. External provider availability and quota are separate measurements.": "MoneyPrint meldet den lokalen Zulassungszustand. Die Verfügbarkeit und das Kontingent externer Anbieter sind separate Messgrößen.",
  "Token usage": "Tokenverbrauch",
  "Provider quotas": "Anbieter-Kontingente",
  "AI costs": "KI-Kosten",
  "Reliable input and output token accounting is unavailable in the supplied evidence.": "In den vorliegenden Daten fehlt eine verlässliche Erfassung von Eingabe- und Ausgabetoken.",
  "Remaining external quota and renewal time are unknown. MoneyPrint’s local budget covers local admission.": "Das verbleibende externe Kontingent und sein Erneuerungszeitpunkt sind unbekannt. Das lokale MoneyPrint-Budget gilt für die lokale Zulassung.",
  "Actual AI costs require billing or dedicated accounting evidence. Invocation counts do not supply that evidence.": "Tatsächliche KI-Kosten erfordern Abrechnungsdaten oder eine eigene Kostenerfassung. Aufrufzahlen liefern diese Nachweise nicht."
};

export function useDataAiLocale() {
  const base = useStatusLocale();
  const { language, locale } = useTabletLocale();
  const exact = new Intl.DateTimeFormat(locale, {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    second: '2-digit', timeZoneName: 'short',
  });
  const t = (key: string) => language === 'de-DE' ? messages[key] ?? base.t(key) : key;
  const formatDuration = (seconds: number | null, compact = false) => seconds === null ? t('Unavailable') :
    durationParts(seconds).slice(0, 2).map(({ unit, value }) =>
      compact && language !== 'de-DE' && (unit === 'hour' || unit === 'day') ?
        base.count(value) + (unit === 'hour' ? ' h' : ' d') :
        new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'short' }).format(value)).join(' ');
  return {
    ...base, t,
    exact: (value: string | null) => value === null ? t('Unavailable') : exact.format(new Date(value)),
    compactTime: (value: string | null) => value === null ? t('Unavailable') : base.short(value, false) + ' · ' + base.short(value, true),
    duration: formatDuration,
    receiveDuration: (seconds: number | null) => formatDuration(compactReceiveSeconds(seconds), true),
    period: (value: string) => value === '24h' ? '24 h' : (value === '7d' ? '7' : '30') + (language === 'de-DE' ? ' T.' : ' d'),
  };
}
