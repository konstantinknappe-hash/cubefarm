# Desk-Briefing-Tafel

Auf der Trading-Etage hängt an der Nordwand, links vom Gong (anstelle von App-Monitor und Pflanze), die **Desk-Briefing-Tafel**.
Sie zeigt MoneyPrints stündlichen **CEO-Bericht**:

- was sich seit dem letzten Bericht geändert hat,
- die Watchlist mit Begründung und Auslöser,
- die geplanten Schritte mit Zeitpunkt und Grund,
- die offenen Positionen mit ihrem Ausstiegsplan,
- die Sicht je Sektor (Robotik, Bioengineering, Edelmetalle),
- was die Agenten gerade bearbeiten und ihre letzten Entscheidungen mit Begründung,
- die letzte Frage ans Research-Team.

`E` (oder ein Klick) öffnet das Panel mit allem im Detail. Dort stellt der Manager dem Research-Team Fragen, zum Beispiel
„Wann könnte ich in Silber einsteigen?“. Das Team recherchiert mit Quellen und antwortet mit Urteil, Einstiegs- und
Ausstiegsplan, Signalen und Risiken. Genannte Symbole kommen auf die Watchlist.

## Verlust-Reviews

Schließt MoneyPrint einen Trade mit großem Verlust (ab `loss_review_min_usd`, 200 $, oder `loss_review_min_pct`,
5 %), prüfen ihn zwei Analysten unabhängig voneinander, möglichst einer mit Claude und einer mit Codex. Beide bekommen
den Kursverlauf des Tages: Tageshoch vor dem Kauf, Abstand dazu, Verlauf danach und wann der Desk die Aktie zuerst
sah. Ein dritter Analyst leitet die Besprechung und schlägt höchstens drei Regeln für die Desks vor.

Solange ein Vorschlag wartet, steht er oben auf der Tafel, und das Handy meldet ihn einmal. Das Panel zeigt, was
passiert ist, die Ursache, beide Prüfer, die Besprechung, die vorgeschlagenen Regeln und was damit besser werden soll.
**Annehmen** oder **Ablehnen** legt eine Datei `<id>.proposal-decision` in den Posteingang. Vor dem Annehmen lässt
sich jede Regel abwählen oder einem anderen Desk zuordnen („1 von 2 annehmen“); die Datei nennt dann die gewählten
Regeln (`rules: [{index, applies_to}]`). Erst angenommene Regeln kommen in die Prompts der Desks. Ohne Büro geht das
auch mit `moneyprint agents proposals --approve <id> [--rules 1,2] [--target 2=movers]`.

| Wand mit wartendem Vorschlag (Demo) | Panel (Demo) |
| --- | --- |
| ![Tafel](images/loss-review-wall.png) | ![Panel](images/loss-review-panel.png) |

| Regeln wählen (Demo) | Teilweise angenommen (Demo) |
| --- | --- |
| ![Auswahl](images/loss-review-pick.png) | ![Angenommen](images/loss-review-picked.png) |

| Wand (Demo, Mock-Daten) | Panel |
| --- | --- |
| ![Tafel](images/desk-briefing-wall.png) | ![Panel](images/desk-briefing-panel.png) |

## Datenfluss

```
MoneyPrint /briefing.json (nur lesend)  ──GET alle 60 s──►  server/briefing.ts  ──/ws `briefing`──►  Tafel + Panel
Panel „Senden“  ──POST /api/briefing/inquiries──►  server/briefing.ts  ──JSON-Datei──►  CUBEFARM_TRADING_INBOX
Panel „Annehmen/Ablehnen“  ──POST /api/briefing/proposals/:id──►  server/briefing.ts  ──*.proposal-decision──►  dto.
```

- Der Browser spricht nie mit MoneyPrint. Der Server liest `/briefing.json`. Den Token teilt er sich mit dem
  Trading-Wallboard (`MONEYPRINT_WALLBOARD_TOKEN`).
- In die andere Richtung gehen nur Fragen (je eine kleine JSON-Datei: `id`, `question`, `asked_by`, `asked_at`) und
  Entscheidungen über Vorschläge (`proposal_id`, `decision`, `note`, `decided_by`, `decided_at`) in den Posteingang von
  MoneyPrint. Die Analysten lesen ihn in jedem Lauf. Weder Tafel, Fragen noch Entscheidungen lösen eine Order aus.
- Höchstens 5 unbeantwortete Fragen gleichzeitig. Eine Frage hat 1 bis 1000 Zeichen.
- `shared/briefing.ts` übernimmt nur begrenzte, typisierte Felder. Bei Quellen bleiben nur `https://`-Links übrig.

## Konfiguration

| Variable | Standard | Zweck |
| --- | --- | --- |
| `MONEYPRINT_BRIEFING_URL` | aus `MONEYPRINT_WALLBOARD_URL` mit `/briefing.json` | MoneyPrints Briefing-Endpunkt |
| `CUBEFARM_TRADING_INBOX` | – | Ordner für Fragen, z. B. `/var/lib/moneyprint/inquiries`. Ohne ihn lehnt das Panel Fragen ab (503) |
| `CUBEFARM_BRIEFING_POLL_MS` | `60000` | Abrufintervall, 15 s bis 10 min |

Ohne URL, und immer in der Demo, zeigt die Tafel deutlich markierte Mock-Daten. Die Mock-Antworten auf Fragen
kommen nach 30 s.
