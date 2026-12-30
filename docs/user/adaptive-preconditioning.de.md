<a id="adaptive-preconditioning"></a>
# Adaptive Vorkonditionierung
<!-- velair-docs:start -->
Übersetzungen: [Englisches Original](adaptive-preconditioning.md) · [Español](adaptive-preconditioning.es.md) · [Français](adaptive-preconditioning.fr.md) · [Deutsch](adaptive-preconditioning.de.md) · [Italiano](adaptive-preconditioning.it.md) · [Nederlands](adaptive-preconditioning.nl.md) · [Polski](adaptive-preconditioning.pl.md) · [Português (Brasil)](adaptive-preconditioning.pt-br.md) · [Português (Portugal)](adaptive-preconditioning.pt-pt.md) · [Русский](adaptive-preconditioning.ru.md) · [Übersetzungsstatus](../translation-status.md)

<details>
<summary>Status dieser Übersetzung</summary>

| Angabe | Status |
| --- | --- |
| Referenzversion | 1.9.3-beta.22 |
| Letzte Synchronisierung | 2026-12-27 |
| Sprachliche Prüfung | KI-gestützte Übersetzung |
| Vergleich mit dem Original | Mit dem englischen Original synchronisiert. |

</details>

---
<!-- velair-docs:end -->

Mit adaptiver Vorkonditionierung kann Velair vor einem geplanten Block mit dem Heizen oder Kühlen beginnen, damit die Raumtemperatur beim Blockbeginn näher am Ziel liegt.

Ein Zeitplanblock um `07:00` mit `21 °C` bedeutet beispielsweise „um `07:00` möglichst nahe an `21 °C` sein“, nicht „um `07:00` mit der Änderung auf `21 °C` beginnen“.

Die adaptive Vorkonditionierung läuft lokal in Home Assistant. Velair speichert Einstellungen und Lernbeispiele im Home-Assistant-Speicher und sendet weder Temperaturverlauf noch Beobachtungen oder Kalibrierdaten an einen externen Regler. Zonen mit externer Zeitplanausführung verwenden keine adaptive Vorkonditionierung; für sie wird nur der wirksame Wochenzeitplan veröffentlicht.

Ein Block mit **Nur Temperatur** erlaubt keinen HVAC-Moduswechsel. Solange das Klimagerät aus ist, beginnt Velair weder die vorzeitige Vorbereitung noch das Sammeln thermischer Lerndaten für diesen Sollwert. Nach externem Einschalten kann die Vorbereitung anhand des tatsächlichen kompatiblen Modus neu berechnet werden. Solange das Gerät aus bleibt, kann diese Option keinen Komfort zum Blockbeginn versprechen.

<a id="setup"></a>
## Einrichtung

Der Tab für die Vorkonditionierung enthält adaptive Einstellungen und Lerndaten für jedes unabhängige Klimagerät oder jede Raumgruppe. Gruppierte Mitglieder erscheinen hier als ein Raum. Geplante Rückkehr hat einen eigenen Tab für Anwesenheit, wöchentliche Ankünfte und die aktuelle Abwesenheit. Beide Tabs enthalten Einführung und kontextbezogene Hilfe. Die direkten Pfade sind `/velair/preconditioning` und `/velair/planned-return`. Frühere Bereichslinks öffnen weiterhin den jeweiligen Tab. Siehe [Geplante Rückkehr](planned-return.de.md).

1. Öffne den Tab für die Vorkonditionierung.
2. Klappe das gewünschte Klimagerät oder die Raumgruppe auf.
3. Aktiviere die Vorkonditionierung.
4. Behalte die Standardmodelleinstellungen bei, sofern es keinen konkreten Grund zur Anpassung gibt.
5. Wähle bei Bedarf einen Außentemperatursensor.

Die Vorkonditionierung wird je unabhängigem Klimagerät oder Raumgruppe konfiguriert. Heiz- und Kühllernen bleiben getrennt; Beispiele einer Richtung ersetzen keine der anderen.

Eine [Raumgruppe](room-groups.de.md#learning-and-membership-changes) speichert ein thermisches Modell und trifft eine Startentscheidung. Mitglieder lernen und bereiten nicht unabhängig vor. Die Temperaturreferenz liefert den eigenen Messwert; ein aktivierter Room-Assist-Sensor liefert den wirksamen Raummesswert. Entfernen startet das Lernen für das Mitglied und die verbleibende Gruppe neu. Auflösen beginnt unabhängige Verläufe für alle; alte werden weder aufgeteilt noch wiederhergestellt. Umbenennen und Umordnen erhalten das Gruppenlernen.

Native `heat_cool`-Bereiche werden unterstützt. Liegt der Raum um mehr als die minimale Temperaturdifferenz unter der unteren Zielgrenze, berechnet Velair die Vorhersage anhand dieser Grenze und startet den vollständigen Bereich zum Heizen frühzeitig. Liegt der Raum um mehr als diese Differenz über der oberen Zielgrenze, verwendet Velair die obere Grenze und startet den vollständigen Bereich zum Kühlen frühzeitig. Bei Messwerten innerhalb des Bereichs oder des Totbands an seinen Grenzen bleibt die normale Zeitplanzeit erhalten. Velair sendet immer beide Bereichsgrenzen und reduziert einen Bereich niemals auf eine einzelne Temperatur.

Für zwei Sollwerte in festem `heat` oder `cool` wähle unter **Einstellungen → Klimageräte und Gruppen** den **Referenzsollwert** für Gerät und Modus: **Unterer Sollwert** oder **Oberer Sollwert**, je nachdem, welchen das Gerät tatsächlich nutzt. Room Assist teilt diese Einstellung. Heizvorbereitung und Lernen nutzen nur die gewählte Grenze als Heizsollwert, Kühlung als Kühlsollwert. Der Modus bestimmt die Richtung, auch bei oberer Heiz- oder unterer Kühlgrenze. Velair sendet das vollständige nominelle Paar frühzeitig, auch bei geplanter Rückkehr, niemals nur die Referenzgrenze.

Bei **Nicht konfiguriert** behalten Festmoduspaarungen ihre geplante Zeit und erzeugen keine thermischen Lernproben. Geplante Rückkehr wendet sie ohne Vorlauf bei Ankunft an. `auto`-Bereiche behalten diese Einschränkung, da die Grenzwahl das Heiz-/Kühlverhalten nicht bestimmt. Natives `heat_cool` bleibt unverändert. Referenzänderungen verwerfen mit der alten Interpretation gestartete Lernbeobachtungen.

<a id="temporary-setpoint-offset"></a>
## Vorübergehender Sollwertversatz

**Heizversatz** und **Kühlversatz** erhöhen bei Bedarf die Stellwirkung während der vorzeitigen Vorbereitung. Beide beginnen bei `0` und erhalten damit das bisherige Verhalten. Wähle jeden Wert im wirksamen Temperaturschritt des Klimageräts bis `5 °C` (`9 °F`). Der größte wählbare Wert ist der höchste kompatible Schritt innerhalb dieser Grenze. Dies sind Temperaturdifferenzen: Ein Heizversatz von `2 °C` addiert zwei Grad; ein Kühlversatz von `2 °C` zieht zwei Grad ab.

Das geplante Raumziel und das Lernziel bleiben unverändert. Die Vorbereitung eines Heizblocks mit `21 °C` und Versatz `2 °C` sendet vorübergehend `23 °C`. Ein Kühlblock mit `24 °C` und Versatz `1.5 °C` sendet vorübergehend `22.5 °C`. Bei minimaler Temperaturdifferenz `0.1 °C` enden diese Vorbereitungen bei `20.9 °C` beziehungsweise `24.1 °C`. Der Versatz endet auch beim Blockbeginn. Danach gleicht Velair den aktuellen Zeitplan, Room Assist und andere aktive Steuerungen über das bestehende Übermittlungs- und Wiederherstellungsverhalten ab.

Bei zwei Sollwerten verschieben sich beide Grenzen gleich weit. Ein Heizband `20–24 °C` mit angefordertem Versatz `3 °C` und physischem Maximum `25 °C` wird zu `21–25 °C`: Die Breite bleibt vier Grad und der wirksame Versatz sinkt auf `1 °C`. Kühlen verhält sich am physischen Minimum spiegelbildlich. Der wirksame Zusatz wird auf einen kompatiblen Differenzschritt abgerundet und überschreitet nie die Anforderung. Bleibt kein Spielraum, kann ein positiv konfigurierter Versatz `0 °C` bewirken; die Vorbereitungsrichtung bleibt dennoch bis zur ursprünglichen Raumschwelle aktiv.

Ein geänderter Versatz setzt nur das Lernen dieser Richtung zurück. Vorhersage, Probenauswahl und Gültigkeitsregeln für Beobachtungen bleiben gleich. Sitzungen mit durch Gerätegrenzen oder Room Assist wechselndem wirksamem Versatz bleiben nach diesen Regeln zulässig. Wiederherstellen der Vorkonditionierungsstandards setzt beide Versätze auf null, setzt nur Richtungen mit geändertem Versatz zurück und erhält die separaten Room-Assist-Einstellungen einschließlich Bremsung.

Meldet das Gerät später einen anderen Schritt, behält Velair die gespeicherte Anforderung und verringert nur den angewendeten Zusatz auf einen kompatiblen Schritt. Die Umrechnung der Temperatureinheit erhält die physische Differenz und setzt das Lernen nicht zurück. Das portable Modell `28` kennzeichnet exportierte Lerndaten mit dem konfigurierten Versatz ihrer Richtung; ein Lernimport erfordert eine passende resultierende Konfiguration. Ältere Lerndaten gelten als Versatz null. Ändert ein reiner Konfigurationsimport einen Versatz, wird das beibehaltene lokale Lernen dieser Richtung zurückgesetzt.

Im Panel bleiben **Geplanter Sollwert** und der Velair zugeordnete Wert beim ursprünglichen Ziel. Die bestehende Markierung **Angewendeter Sollwert** zeigt den endgültigen Befehl. Ein aktives Versatzabzeichen zeigt den wirksamen Zusatz mit Vorzeichen, auch eine begrenzte Null. Seine Details erklären ursprüngliches Ziel, Room-Assist-Basis, angeforderten und wirksamen Zusatz, endgültigen Befehl und Gerätegrenzen.

<a id="after-reaching-the-target"></a>
## Nach Erreichen des Ziels

Erreicht eine angenommene vorzeitige Vorbereitung ihre Ankunftsschwelle vor Blockbeginn, behält Velair das ursprüngliche Blockziel bis zur geplanten Zeit. Der vorübergehende Versatz endet beim Erreichen der Schwelle. Das funktioniert auch mit Versatz null, ohne Room Assist und bei einer für eine Lernprobe zu kurzen Beobachtung.

Beispiel: Der aktuelle Block hat `20 °C`; die Vorbereitung eines zukünftigen `21 °C`-Blocks endet bei `20.9 °C`. Die Übersicht behält **Ziel** bei `21 °C`, statt nach Beobachtungsende zu `20 °C` zurückzukehren. Mit Heizversatz `2 °C` wird der vorübergehende Befehl `23 °C` zum nominalen `21 °C`. Ist **Angewendet** ebenfalls `21 °C`, wird der doppelte Wert wie üblich ausgeblendet. Kühlen verhält sich spiegelbildlich: Ein bei `24.1 °C` erreichtes zukünftiges Ziel `24 °C` behält nominal `24 °C`, nachdem der vorübergehende Befehl `22 °C` endet. Room Assist kann seine normale Korrektur oder Bremsung auf dieses nominale Ziel anwenden.

Velair speichert diese abgeschlossene Vorbereitung lokal und prüft nach einem Neustart den passenden Zeitplan- und Regelkontext. **Aktiven Zeitplan nach dem Start anwenden** entscheidet weiterhin über eine Befehlsübermittlung:

| Startoption | Gültige abgeschlossene Vorbereitung vor dem Block |
| --- | --- |
| Aktiviert | Wiederhergestelltes nominales Ziel wie `21 °C` normal übermitteln. Den Vorbereitungsversatz nicht wiederherstellen. |
| Deaktiviert | Nominal `21 °C` für Panel und aktuelle Absicht wiederherstellen, ohne wegen dieser Wiederherstellung Sollwert, Modus oder andere Blockoptionen zu senden. Abweichenden tatsächlich angewendeten Sollwert separat anzeigen. |

Die Wiederherstellung öffnet das Lernen nicht erneut und aktiviert den Zusatz nicht wieder, wenn die Raumtemperatur während der Offlinezeit von Home Assistant abweicht. Sie benötigt einen erfolgreich gespeicherten Abschluss; ein gemeldeter Sollwert allein belegt keinen Vorbereitungsabschluss. Ein fehlgeschlagener Speichervorgang kann keine Kontinuität nach einem weiteren Neustart garantieren. Pausen, manuelle Anpassungen, Übersteuerungen, deaktivierte Vorbereitung sowie ersetzte Zeitpläne oder Zuständigkeiten haben weiterhin Vorrang. Änderungen an Referenzsollwert, Raumgruppenmitgliedschaft oder aktivem Modus verwerfen einen gespeicherten Abschluss ebenfalls, wenn dessen Vorbereitungskontext nicht mehr passt. Zur nominalen Blockzeit übernimmt der normale Zeitplan.

Ohne bestätigten Abschluss einer vorzeitigen Vorbereitung gilt die bestehende Unterscheidung weiter: **Ziel** `20 °C` und **Angewendet** `21 °C` können verschiedene Zeitplan- und Gerätewerte beschreiben. Allein das Aktivieren der Vorkonditionierung ändert das nicht.

<a id="live-predictions"></a>
## Aktuelle Vorhersagen

Beim Aufklappen eines Klimageräts erscheint für jeden unterstützten Modus eine Karte mit der aktuellen Vorhersage. Sie verwendet dieselben Backend-Daten zum nächsten Ereignis wie die Übersicht. Pausen, temporäre Anpassungen, nicht unterstützte Modi und Blöcke, die nicht vorkonditioniert werden können, werden dadurch einheitlich berücksichtigt. Existiert ein passender zukünftiger Block, zeigt die Karte den berechneten Start, die Zielzeit, den Vorlauf, die geplante Temperatur und den Modus. Außerdem zeigt sie, ob Velair das Anfangsmodell oder ähnliche lokale Verlaufsdaten verwendet.

Um eine bestimmte Berechnung zu prüfen, öffne **Berechnungsdetails** in der Vorhersagekarte. Dieser optionale Bereich zeigt die Backend-Werte für die Vorhersage: Anzahl der Beispiele, Schätzung aus abgeschlossenen Beobachtungen, Untergrenze aus Teilbeobachtungen, kombinierte Schätzung, Rundung und endgültiger Vorlauf. Standardmäßig bleibt er ausgeblendet, damit die normale Ansicht übersichtlich bleibt.

Die Vorbereitung einer Geplanten Rückkehr wird getrennt von der Vorbereitung des Wochenzeitplans angezeigt. Bei einer angenommenen zukünftigen Rückkehr zeigt jedes Klimagerät Rückkehrstatus, geschätzten Beginn, Ankunftssollwert und gegebenenfalls den Grund für eine Aussetzung oder Nichtverfügbarkeit. Übersicht, Geplante Rückkehr und Klimakarten verwenden dieselben Rückkehrdaten des Backends; dies ist kein weiteres Wochenereignis. Ein Raum kann weiter dem Abwesenheitsmodus folgen und zugleich eine spätere Rückkehrschätzung anzeigen. **Vorbereitung** beschreibt Velairs Steuerungsabsicht und bestätigt weder den Empfang eines Befehls noch tatsächliches Heizen oder Kühlen. Die Rückkehrzeitleiste zeigt die verstrichene Zeit bis zur gespeicherten Ankunft, keinen thermischen Fortschrittsprozentsatz. Siehe [Raumvorbereitung](planned-return.de.md#room-preparation).

<a id="preconditioning-master"></a>
## Vorkonditionierungs-Master

Belasse **Vorkonditionierungs-Master** auf **Unabhängig**, um das bisherige Verhalten beizubehalten. Damit die vorzeitige Vorbereitung eines Klimageräts von einem anderen abhängt, wähle dieses verwaltete Klimagerät in den Einstellungen des abhängigen Raums. Wähle erneut **Unabhängig**, um die Verknüpfung zu lösen. Die Einstellung gilt für den wirksamen Zeitplan des Raums einschließlich Profilen, Zonenausnahmen und geplanter Rückkehr. Sie ersetzt weder Temperaturen noch Blöcke.

Ein Master kann mehrere abhängige Räume versorgen. Ein Raum kann nicht von sich selbst abhängen; Ketten und Zyklen werden nicht unterstützt: Ein abhängiges Gerät kann nicht zugleich Master sein.

Velair wählt den Master-Block, dessen Sollzeitpunkt dem des abhängigen Blocks am nächsten liegt. Bei Gleichstand wird der frühere Block gewählt. Die Sollzeitpunkte müssen nicht übereinstimmen. Das abhängige Gerät beginnt zum späteren Zeitpunkt aus eigenem prognostiziertem Start und Vorbereitungsstart dieses Master-Blocks:

| Eigener Start | Master-Start | Sollzeitpunkt des Raums | Wirksamer Start |
| --- | --- | --- | --- |
| 17:40 | 17:55 | 18:45 | 17:55 |
| 18:10 | 17:55 | 18:45 | 18:10 |
| 17:40 | Keine vorzeitige Vorbereitung | 18:45 | Normaler Block um 18:45 |
| 17:40 | 19:00 | 18:45 | Normaler Block um 18:45 |

Kann sich der gewählte Master-Block nicht vorzeitig vorbereiten, ersetzt Velair ihn nicht durch einen anderen Block. Eine Heizvorbereitung kann keine Kühlvorbereitung freigeben und umgekehrt. Bestehende Pausen, Übersteuerungen, Verfügbarkeitsprüfungen und maximale Vorlaufgrenzen gelten weiterhin. Ein nicht verfügbarer oder deaktivierter Master bleibt konfiguriert; das abhängige Gerät wird nicht stillschweigend unabhängig.

**Mindestvorlauf (Min.)** schließt weiterhin kurze unabhängige Prognosen aus. Das Warten auf den Master kann ebenso wie eine verspätete Befehlsübermittlung ein kürzeres tatsächliches Zeitfenster übriglassen. Das Lernen verwendet dieses Restfenster, ohne einen früheren Start zu erfinden oder den geplanten Sollzeitpunkt zu verschieben.

Der angezeigte Start ist eine Prognose. Bei der Ausführung muss der entsprechende Vorbereitungsbefehl des Masters angenommen werden, bevor ein abhängiges Gerät beginnen kann. Das bestätigt weder den Zustand des Kesselrelais noch Wasserdurchfluss oder tatsächliches Heizen/Kühlen. Velair erhöht die Master-Temperatur nicht, um für andere Räume Wärme anzufordern. Der normale geplante Block wird weiterhin zu seiner eigenen Zeit ausgeführt.

Das Lernen beginnt, wenn das abhängige Gerät seine eingeschränkte Vorbereitung tatsächlich startet, mit seiner damaligen Temperatur und der verbleibenden Zeit bis zum eigenen Block. Die bestehenden Regeln für vorzeitig erreichte Sollwerte, teilweise Beobachtungen und ungültige Stichproben gelten weiter. Ein späterer Abschluss des Masters beendet keine bereits laufende Vorbereitung des abhängigen Geräts. Verknüpfen oder Lösen löscht keine gespeicherten Lernbeispiele.

Öffne **Berechnungsdetails** für die unabhängige Schätzung, den gewählten Master und den wirksamen Start. Diagnose zeigt den Abhängigkeitsgrund neben den bestehenden Vorbereitungs- und Lernnachweisen. Gespeicherte Referenzen zum Befehlsstart ermöglichen Ausführungskontinuität nach einem Neustart; eine unterbrochene Lernbeobachtung wird nicht fortgesetzt. Diese technischen Referenzen sind von portablen Exporten ausgeschlossen.

<a id="understanding-learning-activity"></a>
## Lernaktivität verstehen

Jede unterstützte Richtung kann neben den vorhandenen Lerninformationen eine kurze Erklärung anzeigen: Velair beobachtet einen Übergang, wartet auf einen geeigneten Übergang oder kann aus bekanntem Grund nicht beobachten. Das beschreibt das Lernen und bestätigt kein tatsächliches Heizen oder Kühlen des Geräts. Ein früherer Übergang wird ausdrücklich datiert und nicht als aktuelle Aktivität dargestellt.

Öffne über die zugehörige Aktion **Diagnose** das betreffende Klimagerät und seinen Vorkonditionierungsverlauf, ohne dass ein Datumsfilter ältere Einträge verbirgt. Der bestehende Funktionsabschnitt zeigt die aktuelle Aktivität und den letzten aufbewahrten Lernübergang. Klappe die Details auf, um die für diese Entscheidung verfügbaren Temperaturen, eingestellten Schwellenwerte und Zeitdauern zu prüfen. Siehe [Lernnachweise](diagnostics.de.md#learning-evidence).

Eine unveränderte Stichprobenzahl belegt keinen Defekt. Ein Übergang liefert möglicherweise keine nutzbare Temperaturdifferenz, eine Beobachtung läuft noch oder ihr Ergebnis ist teilweise beziehungsweise ungültig. Erklärungen verwenden nur von Velair aufgezeichnete Nachweise; sie leiten weder Kesselbetrieb noch gemeinsame Wärmeversorgung ab. Lernstatus und Prognose für den nächsten Block bleiben getrennt: Ein Raum kann wenig Lerngeschichte besitzen und für einen bestimmten Sollwert dennoch keinen vorzeitigen Start benötigen.

<a id="how-it-starts"></a>
## Wie der Start berechnet wird

Velair berechnet die aktuelle Temperaturdifferenz für den nächsten geplanten Temperaturblock.

Bei einem `heat_cool`-Bereich bezeichnet „Zieltemperatur“ im Folgenden die untere Grenze beim Heizen und die obere Grenze beim Kühlen. Bei einem festen `heat`- oder `cool`-Bereich ist es die gewählte Referenzgrenze; die Richtung bestimmt der feste Modus.

Beim Heizen:

```text
delta = target temperature - current temperature
```

Beim Kühlen:

```text
delta = current temperature - target temperature
```

Ist die Differenz höchstens so groß wie die minimale Temperaturdifferenz, behält Velair die normale Blockzeit bei und startet nicht früher.

<a id="schedule-boundaries-and-other-climates"></a>

## Zeitplangrenzen und andere Klimageräte

Ein vorgezogener Start im Wochenplan darf den unmittelbar vorhergehenden wirksamen Zeitplanblock desselben Klimageräts weder erreichen noch überschreiten, auch keinen `Off`-Block. Erreicht oder überschreitet das berechnete Zeitfenster diese Grenze, behält Velair die normale Komfortzeit bei. Bei `Off` um `19:00` und `heat` um `20:00` entfällt beispielsweise ein berechneter Start um `18:00`: `Off` wird um `19:00` angewendet und das Heizen beginnt um `20:00`. Ein `Off`-Block um `22:00` am Vorabend verhindert keinen Start um `05:35` für `07:00`, wenn dazwischen kein weiterer Block liegt. Dies gilt auch für Kühlung und native `heat_cool`-Bereiche; Ankunftsprognosen für die geplante Rückkehr bleiben unverändert.

Ein bereits vorkonditionierendes Klimagerät verzögert keine Blöcke oder vorgezogenen Starts anderer Geräte. Wird während der Verarbeitung einer Aktion eine weitere Übergangszeit überschritten, ermittelt Velair das aktuell zulässige Ziel für das betroffene Gerät, statt veraltete Befehle erneut auszuführen. Pausen, Boosts, manuelle Anpassung, deaktivierte Zonen und externe Zeitplanausführung bestimmen weiterhin, ob ein Ziel übermittelt werden darf. Diese Nachholung gilt bei laufendem Scheduler; das konfigurierte Anwendungsverhalten beim Start bleibt unverändert.

<a id="initial-model-example"></a>
## Beispiel für das Anfangsmodell

Das Anfangsmodell enthält 30 feste Minuten. Der Mindestvorlauf schließt zu kurze Vorlaufzeiten aus.

```text
lead = 30 + fallback_minutes_per_degree * delta_t
```

Ausgangslage:

- Geplanter Block: `21 °C`, `heat`, Zielzeit `07:00`
- Raumtemperatur: `18 °C`
- Mindestvorlauf: `10 min`
- Anfangsmodell: `25 min/°C` oder entsprechend `13.89 min/°F`
- Maximaler Vorlauf: `24 h`

Berechnung:

```text
delta = 21 - 18 = 3 °C
lead = 30 + 25 * 3 = 105 min
start = 07:00 - 105 min = 05:15
```

Velair wendet das geplante Ziel um `05:15` an und behält `07:00` als sichtbare Komfortzielzeit bei.

<a id="heating-with-learned-history"></a>
## Heizen mit gelerntem Verlauf

Nach genügend erfolgreichen Beobachtungen kann Velair ähnliche lokale Verlaufsdaten statt des Anfangsmodells verwenden.

Ausgangslage:

- Geplanter Block: `21 °C`, `heat`, Zielzeit `07:00`
- Aktuelle Raumtemperatur: `18.5 °C`
- Aktuelle Differenz: `2.5 °C`
- Ähnliche abgeschlossene Beobachtungen:

```text
A: 2.0 °C in 50 min -> 25.0 min/°C
B: 2.4 °C in 72 min -> 30.0 min/°C
C: 2.8 °C in 84 min -> 30.0 min/°C
D: 2.1 °C in 63 min -> 30.0 min/°C
E: 2.6 °C in 91 min -> 35.0 min/°C
```

Alle fünf Beobachtungen seien gleich alt und ohne Außentemperaturwerte. Bei einem Komfortperzentil von `80` wählt Velair einen konservativen Wert aus den ähnlichen abgeschlossenen Beispielen. Hier sind das `35.0 min/°C`.

```text
lead = 2.5 * 35 = 87.5 min
```

Velair rundet in Fünf-Minuten-Schritten auf. Genaue Vielfache bleiben unverändert.

```text
87.5 min -> 90 min
start = 07:00 - 90 min = 05:30
```

<a id="cooling-example"></a>
## Beispiel für das Kühlen

Ausgangslage:

- Geplanter Block: `23 °C`, `cool`, Zielzeit `22:00`
- Raumtemperatur: `27 °C`
- Mindestvorlauf: `10 min`
- Anfangsmodell: `25 min/°C`
- Maximaler Vorlauf: `24 h`

Berechnung:

```text
delta = 27 - 23 = 4 °C
lead = 30 + 25 * 4 = 130 min
start = 22:00 - 130 min = 19:50
```

Liegen später genügend Kühlbeobachtungen vor, verwendet Velair ausschließlich den Kühlverlauf. Heiz- und Kühlverläufe werden nicht gemischt, weil derselbe Raum und dasselbe Gerät beim Heizen und Kühlen unterschiedliche Änderungsraten haben können.

<a id="partial-and-invalid-observations"></a>
## Teilbeobachtungen und ungültige Beobachtungen

Nach Vorkonditionierungsversuchen speichert Velair kompakte lokale Beobachtungen.

Abgeschlossene Beobachtungen sind hilfreiche Beispiele, bei denen der Raum die Zielschwelle rechtzeitig erreicht hat.

Teilbeobachtungen bedeuten, dass Velair frühzeitig gestartet hat, der Raum die Zielschwelle jedoch bis zur geplanten Komfortzeit nicht erreicht hat. Sie dienen als Untergrenzen: Velair weiß, dass mehr Zeit erforderlich war, erfindet aber keine Abschlusszeit.

Ungültige Beobachtungen werden ausschließlich zur Diagnose aufbewahrt und beeinflussen das Modell nicht. Eine zu kleine Differenz oder eine Zeit bis zum Erreichen des Ziels außerhalb der zulässigen Grenzen kann eine Beobachtung ungültig machen. Bei einer Unterbrechung oder einem fehlenden Temperaturwert überspringt oder verwirft Velair den Versuch in der Regel, ohne eine Beobachtung zu speichern.

Belegen identische Bedingungen alle Plätze, können fünf gleichgerichtete Änderungen in den letzten sieben Versuchen neuere Beobachtungen in die Berechnung einbringen. Ein einzelner Ausnahmetag löst diesen Gleichstand nicht auf.

Bei mindestens fünf ähnlichen abgeschlossenen Beobachtungen kann Velair den Zuschlag aus einem Teilversuch verringern, wenn die heutige Differenz kleiner ist. Drei spätere ähnliche Erfolge heben ihn für die abgedeckten Differenzen auf. Ein langer Versuch kann bis zum Ablauf weiterhin schwierigere Tage absichern.

Ist **Dynamisches Komfortperzentil** aktiviert und liegen zehn gültige Versuche vor, können ein aktueller Fehlversuch mit annähernd der geschätzten Dauer und ein langsamerer erfolgreicher Versuch den geplanten Vorlauf noch um bis zu fünf Minuten verlängern.

Beispielsweise reichten 150 Minuten zum Heizen von 16 auf 18,5 °C nicht aus. Bei einem Ziel von 18,5 °C um 06:45 Uhr und bereits 17,65 °C im Raum kann derselbe Verlauf 80 Minuten Vorlauf (05:25 Uhr) statt 180 Minuten (03:45 Uhr) ergeben. Das Ergebnis hängt vom Verlauf des Raums ab. Kühlt der Raum in der Zwischenzeit weiter ab, kann Velair den Start neu berechnen.

Velair prüft den Komfort zur geplanten Zeit gesondert. Ein Raum kann das Ziel früh erreichen und bis 06:45 Uhr wieder abkühlen. Eine Teilbeobachtung bleibt auch dann eine solche, wenn die Schwelle bis zu 15 Minuten später erreicht wird. Bei fehlenden oder veralteten Messwerten bleibt der Komfort unbekannt. Die Prüfung sendet keine Befehle und beeinflusst das Lernen nicht.

<a id="outdoor-temperature-sensor"></a>
## Außentemperatursensor

Der Außentemperatursensor ist optional.

Wähle **Globalen Sensor verwenden**, um die Temperaturquelle unter [Einstellungen → Außensensoren](usage.de.md#outdoor-sensors) zu nutzen. Du kannst für diese Zone auch einen eigenen Sensor behalten oder den Außenkontext deaktivieren. Änderungen an der gemeinsamen Quelle können künftige Startzeiten beeinflussen, auch bei der Vorbereitung für die geplante Rückkehr. Frühere Beobachtungen behalten die damals erfassten Messwerte.

Ist er konfiguriert, speichert Velair seinen Wert als lokalen Kontext zu den Beobachtungen und vergleicht später die aktuellen Bedingungen mit ähnlichen früheren Beobachtungen. Es werden keine Wetterdienste aufgerufen; eine Internetverbindung ist nicht erforderlich, und das Anfangsmodell erhält keinen festen Zuschlag.

Ist der Außensensor beim Speichern eines Beispiels nicht verfügbar, speichert Velair die Beobachtung einfach ohne diesen Kontext.

<a id="room-assist-interaction"></a>
## Zusammenspiel mit Room Assist

Standardmäßig verwendet die adaptive Vorkonditionierung `current_temperature` der Klimaentität.

Ist die Raumsensorunterstützung für das Klimagerät aktiviert und ein Raumsensor ausgewählt, verwendet die adaptive Vorkonditionierung dessen Messwert als wirksame Raumtemperatur für Entscheidungen und Lernen.

Während der Vorbereitung berechnet Room Assist zuerst seinen normalen gültigen Basissollwert; danach wird der vorübergehende Versatz addiert. Nominales Heizziel `21 °C`, Room-Assist-Basis `22 °C` und Heizversatz `2 °C` senden beispielsweise `24 °C`, sofern das Gerät dies zulässt. Room Assist verwendet diesen vorübergehenden Befehl nie als Lernziel des Raums. Ein positiv konfigurierter Versatz hält die Vorbereitungsrichtung vorübergehend aktiv, auch wenn Room Assist eine nicht anfordernde Hysteresephase übernommen hat. Nach Erreichen der ursprünglichen Vorbereitungsschwelle gelten normale Hysterese und gewählte Bremsstufe wieder. Dieser Vorrang gilt auch, wenn physische Grenzen den wirksamen Zusatz auf null verringern; eine konfigurierte Null erhält das bisherige Verhalten.

Das ist bei Heizkörperthermostaten oder Thermostaten hilfreich, deren eingebauter Sensor zu nahe an einem Heizkörper, Luftauslass oder einer anderen lokalen Wärmequelle sitzt. Die geräteseitige Wirkung ist unter [Room Assist](room-assist.de.md) beschrieben.

<a id="automation-events"></a>
## Automationsereignisse

Velair verwendet für diesen Ablauf drei `velair_event`-Ereignisse:

- `preconditioning_plan_updated`, wenn ein berechneter Plan entsteht oder sich ändert;
- `preconditioning_plan_cancelled`, wenn ein veröffentlichter Plan nicht mehr gilt;
- `preconditioning_observation_recorded`, nachdem ein Lernbeispiel gespeichert wurde.

Die genauen Auslöseregeln und vollständigen Beispieldaten findest du unter [Automationsereignisse](automation-events.de.md#preconditioning-plan-updated).

Beispiel für einen Automationsauslöser:

```yaml
trigger:
  - platform: event
    event_type: velair_event
    event_data:
      event: preconditioning_plan_updated
      entity_id: climate.living_room
```

<a id="when-velair-does-nothing"></a>
## Wann Velair nicht eingreift

Die adaptive Vorkonditionierung startet nicht frühzeitig, wenn:

- die Vorkonditionierung für das Klimagerät deaktiviert ist;
- der Zeitplaner nicht im automatischen Modus läuft;
- die Zone pausiert ist oder eine temporäre Anpassung aktiv ist;
- der nächste Block `Off` ist;
- das Klimagerät die erforderliche Heiz- oder Kühlrichtung nicht unterstützt;
- die Temperaturdifferenz höchstens so groß wie die minimale Temperaturdifferenz ist;
- die benötigte Temperatur nicht verfügbar oder nicht numerisch ist.

<a id="lovelace"></a>
## Lovelace

Die Ansicht für Vorkonditionierung ist als Lovelace-Karte verfügbar:

```yaml
type: custom:velair-card
view: preconditioning
entities:
  - climate.living_room
```

Die Lovelace-Karte verwendet dieselbe Backend-Konfiguration wie das Hauptpanel von Velair.

<a id="technical-details"></a>
## Technische Details

Entwicklerinformationen zu Speicherung, Lernalgorithmus, Teilbeobachtungen, Ähnlichkeitsgewichtung und API-Ausgabe findest du unter [Interna der adaptiven Vorkonditionierung](../developer/adaptive-preconditioning.md).
