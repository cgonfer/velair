<a id="usage-guide"></a>
# Benutzerhandbuch
<!-- velair-docs:start -->
Übersetzungen: [Englisches Original](usage.md) · [Español](usage.es.md) · [Français](usage.fr.md) · [Deutsch](usage.de.md) · [Italiano](usage.it.md) · [Nederlands](usage.nl.md) · [Polski](usage.pl.md) · [Português (Brasil)](usage.pt-br.md) · [Português (Portugal)](usage.pt-pt.md) · [Русский](usage.ru.md) · [Übersetzungsstatus](../translation-status.md)

<details>
<summary>Status dieser Übersetzung</summary>

| Angabe | Status |
| --- | --- |
| Referenzversion | 1.9.3-beta.23 |
| Letzte Synchronisierung | 2026-12-31 |
| Sprachliche Prüfung | KI-gestützte Übersetzung |
| Vergleich mit dem Original | Mit dem englischen Original synchronisiert. |

</details>

---
<!-- velair-docs:end -->

Dieses Handbuch erklärt Velair aus Sicht eines Home-Assistant-Nutzers.

Verwende [Raumgruppen](room-groups.de.md), wenn mehrere Geräte denselben Raum steuern. Die Gruppe besitzt einen Zeitplan, eine Profilzuordnung und ein Lernmodell; die Übersicht zeigt weiterhin Einzelgeräte. Mitgliedschaft wird im Tab Raumgruppen, Anzeigereihenfolge in den Einstellungen konfiguriert.

Wenn mehrere Innengeräte ein Außengerät nutzen, das nicht gleichzeitig heizen und kühlen kann, öffne **Einstellungen → HVAC-Kompatibilität**. Wähle **Kompatibilitätsgruppe hinzufügen**, vergib einen eindeutigen Namen und wähle mindestens zwei verwaltete Klimageräte aus. Jedes Klimagerät kann nur einer Kompatibilitätsgruppe angehören, auch bei deaktivierter Überwachung. Die Mitglieder einer Raumgruppe können unterschiedliche Außengeräte nutzen. Die Überwachung lässt Zeitpläne, manuelle Anpassungen und Gerätebefehle unverändert.

Bei neuen Gruppen sind **Überwachung aktivieren** und **Dauerhafte Benachrichtigungen** eingeschaltet. Du kannst die Benachrichtigungen ausschalten und den [Binärsensor für HVAC-Moduskonflikte](sensors.de.md#hvac-mode-conflict) für eigene Automationen verwenden. Velair kann die in Home Assistant erkennbaren Modi melden, aber keine Sperre des Geräts verhindern.

Die Überschrift **HVAC-Kompatibilität** zeigt **Konflikt**, sobald in einer überwachten Gruppe gegensätzliche Modi ausgewählt sind. Andernfalls erscheint **Nicht verfügbar**, wenn ein Sensor fehlt oder nicht verfügbar ist, **Unbekannt** bei unvollständigen Messwerten oder **OK**, wenn alle überwachten Gruppen konfliktfrei sind. Deaktivierte Gruppen zählen nicht mit. Ohne aktive Gruppen erscheint kein Status in der Überschrift.

Klappe den Abschnitt auf, um den Status der einzelnen Gruppen zu sehen. Wähle eine Zeile zum Bearbeiten aus oder entferne die Gruppe und ihren Sensor nach Bestätigung über das Papierkorbsymbol. Frühere Benachrichtigungen bleiben in Home Assistant erhalten.

<a id="outdoor-sensors"></a>
## Außensensoren

Nutzen mehrere Räume dieselbe Wetterstation, wähle unter **Einstellungen → Außensensoren** ihren Temperatur- oder Luftfeuchtigkeitssensor oder beide aus. Beim Speichern bleibt die bisherige Sensorauswahl in den Räumen unverändert, auch wenn sie auf dieselbe Entität verweist.

Wähle **Globalen Sensor verwenden** in [Komfort](comfort.de.md#indoor-vs-outdoor) für jeden der beiden Außenwerte einzeln oder in der [Vorkonditionierung](adaptive-preconditioning.de.md#outdoor-temperature-sensor) für die Außentemperatur. Änderst du den globalen Sensor, betrifft das nur diese Verknüpfungen. Entfernst du ihn, bleibt der Messwert bis zur Auswahl einer neuen Quelle nicht verfügbar. Für eine Ausnahme wählst du in der jeweiligen Funktion einen bestimmten Sensor aus. Die Außenanzeige der Klimakarte behält ihre eigene Auswahl.

Um mehrere Räume gleichzeitig einzurichten, wähle **Auf Zonen anwenden**. Wechsle zwischen **Komfort** und **Vorkonditionierung**, um die Messwerte für jeden Raum auszuwählen. **Alle auswählen** erfasst alle verfügbaren Messwerte der aktuellen Liste, auch solche mit einem anderen lokalen Sensor. Entferne das Häkchen bei Werten, die lokal bleiben sollen. Bereits global verknüpfte Werte bleiben verknüpft und zählen nicht als Änderungen. Prüfe die Gesamtzahl und die Anzahl der Ersetzungen. Mit **Anwenden** speicherst du beide Listen zusammen.

In einer Raumgruppe gilt Komfort für jedes Mitglied. Haben nur einige Mitglieder abweichende lokale Sensoren, erscheint bei der Auswahl eines Messwerts eine separate Option zum **Ersetzen**. **Alle auswählen** aktiviert auch diese Option. Deaktiviere sie, um die lokalen Sensoren dieser Mitglieder zu behalten. Die Vorkonditionierung gilt für die Gruppe und überspringt extern gesteuerte Zonen. Alle Ein-/Ausschalter behalten ihre Stellung.

<a id="library-order"></a>
## Bibliotheksreihenfolge

Mit **Nach oben** und **Nach unten** neben gespeicherten Einträgen ordnest du Profile, eigene Modi, Vorlagen, Klima-Presets, Raumgruppen und gemeinsame Versorgungen. Die Schaltflächen erscheinen erst bei mindestens zwei sichtbaren gespeicherten Einträgen; neue Entwürfe zählen nicht und erhalten keine Pfeile. Die Regler stehen auf Smartphone, Tablet und Desktop bereit. Jede Verschiebung wird sofort und unabhängig von ungespeicherten Änderungen im Ressourcen-Editor gespeichert. Das Verwerfen eines Entwurfs behält die gespeicherte Reihenfolge bei.

Auswahllisten übernehmen die jeweilige Bibliotheksreihenfolge, einschließlich aktiver Konfiguration, Profilen in Modi, Zeitplanvorlagen und Presets, Zielen der geplanten Rückkehr und Versorgungsauswahl im Karteneditor. Integrierte Einträge behalten ihre Positionen. Neue Profile, eigene Modi, Vorlagen, Presets und Versorgungen erscheinen am Ende; Umbenennen behält die Position bei.

Raumgruppen teilen sich die in den Einstellungen gespeicherte Einheitenreihenfolge. Das Verschieben einer Gruppe in ihrer Bibliothek ändert die relative Gruppenreihenfolge in anderen einheitenbasierten Ansichten, während unabhängige Klimageräte ihre Positionen behalten. Eine neue Gruppe übernimmt zunächst die Position ihres frühesten Mitglieds. Die Mitgliederreihenfolge innerhalb einer Gruppe bleibt eine separate Einstellung.

Velair speichert die Reihenfolge und teilt sie zwischen Browsern. Schließe beim Exportieren und Importieren einer Sicherung **Einstellungen** ein, um die Bibliothekspräferenzen zu übertragen. Werden nur Ressourcen importiert, bleiben kompatible lokale Reihenfolgepräferenzen erhalten.

<a id="climate-name-display"></a>

## Anzeige der Klimagerätenamen

In den **Einstellungen** des Seitenleisten-Panels legt **Anzeige der Klimagerätenamen** fest, wie verwaltete Klimageräte in ganz Velair bezeichnet werden. **Aktuelle Namen (Standard)** behält die Namen bei, die Velair bereits anzeigt, einschließlich kombinierter Geräte- und Entitätsnamen. Bestehende Installationen behalten dieses Format automatisch.

**Aktuelle Namen mit Bereichsangabe** behält diese Namen bei und ergänzt den wirksamen Home-Assistant-Bereich separat, wenn verwaltete Klimageräte denselben Namen haben. **Entitätsnamen mit Kontext** verwendet den eigenen Namen der Entität oder bei der Hauptentität eines Geräts den Gerätenamen. Bei wiederholten Namen wird separater Home-Assistant-Kontext angezeigt. Bei einem Gerät namens `Test` und einer Entität namens `Test 2` lautet das aktuelle Format `Test Test 2`; das Entitätsformat lautet `Test 2`, bei Bedarf mit Bereichs- oder Gerätekontext. Der eigene Bereich einer Entität hat Vorrang vor dem Bereich ihres Geräts.

Wenn der Bereichs- oder Gerätekontext wiederholte Namen nicht unterscheiden kann, bleibt die Entitäts-ID als Referenz verfügbar. Native Auswahllisten zeigen den Kontext in derselben Zeile. Benutzerdefinierte Kartennamen und Raumgruppennamen behalten Vorrang. Velair speichert diese Einstellung und teilt sie zwischen Browsern und Karten; ändere sie in den Einstellungen des Seitenleisten-Panels. Sie benennt keine Home-Assistant-Entitäten um und verändert weder deren IDs noch Zeitpläne oder Klimabefehle. Frühere Home-Assistant-Versionen behalten die bisherigen Namen bei, wenn strukturierte Namensmetadaten fehlen.

<a id="sensor-entity-ids"></a>
## Entitäts-IDs der Sensoren

Neue Velair-Sensoren verwenden die Entitäts-ID des zugehörigen Klimageräts und den Zweck des Sensors als Grundlage für ihre anfänglichen IDs. Home Assistant wendet seine Namensregeln an und löst Konflikte mit bereits belegten IDs. Klimageräte mit demselben sichtbaren Namen können dadurch unterscheidbare Sensor-IDs erhalten. Sensornamen bleiben wie bisher übersetzt.

Bestehende Sensoren behalten ihre registrierten IDs, einschließlich benutzerdefinierter IDs. Das Ändern von **Anzeige der Klimagerätenamen**, das Importieren von Einstellungen oder ein Neustart benennt sie nicht um.

Administratoren können unter **Einstellungen → Wartung → Sensor-Entitäts-IDs prüfen** bestehende Sensoren überprüfen. Die Übersicht zeigt das zugehörige Klimagerät sowie die aktuelle und die vorgeschlagene ID, auch für Sensoren ohne numerisches Suffix und deaktivierte Diagnosesensoren. Nichts wird automatisch ausgewählt. Wähle die gewünschten Änderungen aus und bestätige die Umbenennung; du kannst die Übersicht auch ohne Änderungen schließen. Beim Aktualisieren der Übersicht wird die Auswahl aufgehoben. Ein geänderter oder veralteter Vorschlag muss vor dem Anwenden erneut geprüft werden.

Das Ändern einer Entitäts-ID kann Anpassungen an Automationen, Dashboards, Vorlagen und externen Verweisen erfordern. Prüfe diese Verweise vor dem Bestätigen; Velair verspricht nicht, sie umzuschreiben. Sensornamen, interne Identitäten, Einstellungen und Klimabefehle bleiben dabei unverändert. Schlägt eine Stapeländerung fehl, versucht Velair, die vorherigen IDs wiederherzustellen, und meldet verbleibende Änderungen.

<a id="panel-navigation-and-direct-links"></a>
## Navigation im Panel und direkte Links

**Übersicht** ist immer als Tab verfügbar. Wenn nicht alle Tabs auf den Bildschirm passen, wische oder scrolle horizontal über die Tab-Leiste. **Mehr** bleibt in der Velair-Kopfzeile und öffnet einen Dialog über dem aktuellen Bereich. Wähle eine Verknüpfung, um den Bereich zu öffnen und den Dialog zu schließen. Unterstützt der Browser keine modalen Dialoge, öffnet **Mehr** direkt den vollständigen Menüeditor.

Wähle im Dialog **Menü anpassen**, um alle Bereiche zu sehen und festzulegen, was in der Tab-Leiste und unter **Mehr** erscheint. Tippe neben einem Bereich ohne Tab auf das leere Raster, um eine Verknüpfung hinzuzufügen. Ein ausgefülltes Raster zeigt eine vorhandene Verknüpfung an. Tippe erneut darauf, um sie zu entfernen. Die Stecknadel bietet **Als Tab anzeigen** oder **Tab ausblenden**. Eine ausgefüllte Stecknadel zeigt an, dass der Bereich einen Tab hat. Beim ersten Öffnen des Editors auf einem Smartphone erklärt ein kurzer Hinweis die Stecknadeln. Liegt ein neu hinzugefügter Tab außerhalb des sichtbaren Bereichs, bestätigt Velair, dass er hinzugefügt wurde.

Bei **Zeitpläne und Profile** und **Vorlagen und Presets** öffnet die Stecknadel mit Pfeil ein Menü. Du kannst einen der Bereiche, beide zusammen oder keinen der beiden anzeigen. Ein Häkchen kennzeichnet jeden Bereich, der über die Tabs erreichbar ist. Teilen sich beide einen Tab, wähle unter **Beim Öffnen des Tabs** aus, welcher Bereich zuerst geöffnet wird. Über den Menüeditor kannst du beide Bereiche auch direkt öffnen.

Deine Navigationseinstellungen werden für dein Home-Assistant-Konto in dieser Installation gespeichert. Beim Update bleiben deine Tabs, ihre Reihenfolge und Darstellung erhalten. Beim ersten Umstieg auf anpassbare Tabs zeigt Velair zunächst **Zeitpläne** und fügt Tabs für bereits eingerichtete Funktionen hinzu. Bei neuen Konten ist **Zeitpläne** der einzige optionale Tab. Du kannst alle optionalen Tabs ausblenden.

**Mehr** enthält anfangs alle Bereiche ohne Tab. Kurze Listen zeigen die Verknüpfungen direkt, längere verwenden dieselben Kategorien wie der Katalog. Zeigst du zum Beispiel nur **Standardzeitpläne** als Tab an, findest du **Profilzeitpläne** unter **Mehr**. Ein gemeinsamer Tab **Zeitpläne und Profile** umfasst beide. Velair speichert deine geänderte Auswahl für **Mehr**, auch eine leere. **Menü anpassen** bleibt im Dialog verfügbar. Heftest du eine ausgewählte Verknüpfung als Tab an, verschwindet sie aus **Mehr**, bis du den Tab wieder löst.

Mit **„Mehr“ anpassen…** im Menüeditor kannst du die Verknüpfungen ordnen und die Schaltfläche in der Kopfzeile ändern. **Automatisch** übernimmt die Katalogreihenfolge und gruppiert längere Listen nach Kategorie. Mit **Benutzerdefiniert** ordnest du eine Liste ohne Gruppen über die Pfeile. Beim Wechsel zu **Automatisch** bleibt die eigene Reihenfolge für später gespeichert. Vergleiche unter **Schaltflächenformat** die Optionen **Symbol und Text** und **Nur Symbol** in der Vorschau der Kopfzeile. Änderungen werden sofort für dein Konto gespeichert. Die ausgewählten Verknüpfungen bleiben erhalten.

Wähle im Menüeditor die Option **Tabs anpassen…**. Für jeden sichtbaren Tab, auch **Übersicht**, kannst du **Symbol und Text**, **Nur Symbol** oder **Nur Text** wählen. Sortiere die Tabs mit **Nach oben** und **Nach unten**. Jede Änderung wird sofort gespeichert. Ein eingeblendeter Tab wird am Ende hinzugefügt. Wenn du einen Tab ausblendest, behalten die übrigen ihre Reihenfolge. Die Position eines Tabs bleibt gleich, wenn du zwischen einem Bereich und beiden Bereichen einer Gruppe wechselst.

Mit **Tabs zurücksetzen** im selben Dialog kannst du die Standard-Tabs für dein Konto prüfen und wiederherstellen. Dadurch werden **Übersicht** und **Zeitpläne** wiederhergestellt. Auch Reihenfolge, Darstellung und Startbereich jeder Tab-Gruppe werden zurückgesetzt. Die für **Mehr** ausgewählten Verknüpfungen bleiben erhalten. Danach kannst du zu einem geöffneten Editor zurückkehren und deinen Entwurf weiterbearbeiten.

Wenn Velair nach dem Update eine kurze Einführung anbietet, kannst du sie schließen und später über **Änderungen am Menü** wieder öffnen. **Tabs ansehen** öffnet den Menüeditor und schließt die Einführung ab. Aktiviere **Nicht mehr anzeigen**, bevor du **Überspringen** wählst, um die Einführung für dein Konto auszublenden.

Das Seitenleisten-Panel aktualisiert seine URL, wenn du einen Bereich öffnest, den Unterbereich wechselst oder den Menüeditor aufrufst. Öffnen und Schließen von **Mehr** lässt die URL unverändert. Beim Neuladen oder Öffnen einer kopierten URL erscheint wieder der entsprechende Bereich. Auch die Vorwärts- und Zurück-Funktionen des Browsers folgen diesen Aufrufen.

| Bereich | Pfad |
| --- | --- |
| Übersicht | `/velair` |
| Menüeditor | `/velair/more` |
| Zeitpläne: Standard | `/velair/schedules/default` |
| Zeitpläne: Profile | `/velair/schedules/profiles` |
| Modi | `/velair/modes` |
| Vorlagen: Vorlagen | `/velair/templates/templates` |
| Vorlagen: Klima-Presets | `/velair/templates/presets` |
| [Versorgungssteuerung](shared-climate-supply.de.md) | `/velair/supply-control` |
| [Raumgruppen](room-groups.de.md) | `/velair/room-groups` |
| Sensoren | `/velair/sensors` |
| Komfort | `/velair/comfort` |
| Vorkonditionierung | `/velair/preconditioning` |
| Geplante Rückkehr | `/velair/planned-return` |
| Diagnose | `/velair/diagnostics` |
| Einstellungen | `/velair/settings` |

Verwende diese Pfade in Navigationsaktionen eines Home-Assistant-Dashboards oder hänge sie an deine Home-Assistant-Adresse an, um einen vollständigen Link zu erstellen. Das Öffnen eines Links wählt einen Bereich aus; es aktiviert keinen Modus und ändert keine Klimaeinstellungen.

Ein Dashboard-Button kann beispielsweise die Bibliothek der Klima-Presets öffnen:

```yaml
type: button
name: Velair climate presets
icon: mdi:thermometer-lines
tap_action:
  action: navigate
  navigation_path: /velair/templates/presets
```

Ersetze `navigation_path` durch einen beliebigen Pfad aus der Tabelle. Dabei wird die normale [Dashboard-Navigationsaktion](https://www.home-assistant.io/dashboards/actions/) von Home Assistant verwendet. Für ein Lesezeichen oder einen Link aus einer anderen Anwendung verwende deine eigene Home-Assistant-Adresse mit dem Pfad, beispielsweise `https://your-home-assistant.example/velair/schedules/profiles`.

`/velair/schedules` öffnet Standard und `/velair/templates` öffnet Vorlagen. `/velair/preconditioning` öffnet Vorkonditionierung und `/velair/planned-return` den eigenen Tab Geplante Rückkehr. Frühere Bereichslinks öffnen den jeweiligen Tab. `/velair/overview` öffnet die Übersicht und der frühere Pfad `/velair/profiles` die Modi. Ein unbekannter Unterbereich öffnet den Standardunterbereich seines Tabs, ein unbekannter Tab die Übersicht. Die Pfade werden ohne zusätzlichen Verlaufseintrag normalisiert.

Links speichern keine Auswahl einer einzelnen Klimaentität, eines Wochentags, Profils, einer Vorlage oder eines Presets. Nicht gespeicherte Änderungen werden nach dem Neuladen nicht wiederhergestellt. Würde die Navigation Änderungen verwerfen, gelten die bestehenden Rückfragen. Bei Abbruch bleiben Bereich und URL erhalten. Optionale Lovelace-Karten behalten ihre Dashboard-URLs.

Solange das Seitenleisten-Panel geöffnet ist, verwenden seine Tabs gemeinsam die neuesten bestätigten Backend-Daten. Nach dem ersten Laden wiederholt ein Tabwechsel diese erste Abfrage nicht. Aktualisierungen laufen während der Navigation weiter; Rückfragen zu nicht gespeicherten Änderungen gelten weiterhin. Beim Neuladen werden die Daten erneut geladen und Entwürfe gehen verloren.
Optionale Lovelace-Karten verwenden eine eigene Sitzung. Eingebundene Karten derselben Home-Assistant-Verbindung teilen sich die erste Datenabfrage und Live-Aktualisierungen, behalten aber ihre eigenen Bedienelemente und nicht gespeicherten Änderungen. Lovelace kann Karten beim Wechsel zu einer anderen Dashboard-Ansicht eingebunden lassen, sodass sie bei der Rückkehr nicht neu laden müssen. Die gemeinsame Sitzung endet, sobald die letzte Karte entfernt wird. Beim Neuladen beginnt eine neue Abfrage. YAML-Änderungen sind nicht erforderlich.

<a id="help-and-documentation"></a>
## Hilfe und Dokumentation

Unter **Einstellungen → Hilfe und Community** findest du die Dokumentation, können ein Problem in GitHub Issues melden oder Fragen und Vorschläge in Discussions teilen. Das Hilfesymbol neben einer Bereichsüberschrift oder rechts in einer Unterbereichsauswahl öffnet eine kurze Erklärung und den Link **Anleitung öffnen**. Hilfe für eine Unterbereichsauswahl öffnet diesen Bereich nicht und ändert keine Bearbeitungen. Erklärung und Anleitung beziehen sich auf diese Auswahl, auch wenn sie gerade nicht aktiv ist. In den Einstellungen bietet auch das Hilfesymbol für **Externe Anpassungen** die zugehörige Anleitung. Alle Hilfesymbole verwenden ein einheitliches Fragezeichen und werden beim Darüberfahren hervorgehoben. Informationssymbole bieten weiterhin kurze Erklärungen einzelner Felder. Schließe den Hilfedialog mit seiner Schaltfläche, Escape oder einem Klick außerhalb. Der Tastaturfokus kehrt zum Hilfesymbol zurück.

Kurze Erklärungen sind in Velair in allen unterstützten Oberflächensprachen verfügbar, auch ohne Internetverbindung. Die Anleitungslinks verwenden deine Home-Assistant-Sprache, wenn eine Übersetzung verfügbar ist; andernfalls öffnen sie für die jeweilige Anleitung Englisch. Nur bei diesem Rückgriff auf Englisch erscheint **Auf Englisch**. Übersetzte Anleitungen zeigen den Stand des Abgleichs mit dem Original und der sprachlichen Prüfung sowie bei ausstehenden Änderungen einen Link zum englischen Original. Veröffentlichte Release-Builds öffnen die Dokumentation ihres passenden Versions-Tags, Entwicklungsbuilds die aktuelle Dokumentation unter `main`. Dokumentations- und Community-Links öffnen GitHub in einem neuen Tab. Erst beim Öffnen benötigen sie Internetzugang. Diagnoseinformationen oder lokale Konfigurationen werden nicht automatisch hochgeladen.

<a id="concepts"></a>
## Grundbegriffe

Velair verwaltet Zeitpläne für die bei der Einrichtung ausgewählten `climate.*`-Entitäten. Jede ausgewählte Entität ist eine verwaltete Klimazone.

Ein Zeitplan besteht aus Wochentagsblöcken. Ein Block beginnt zu einer bestimmten Uhrzeit und kann:

- eine Solltemperatur setzen, optional mit HVAC-Modus und unterstützten Klimaoptionen wie Lüftermodus, Gerätepreset, Schwenkmodus, horizontalem Schwenkmodus oder Zielluftfeuchtigkeit;
- eine oder mehrere unterstützte Klimaoptionen setzen, ohne eine Solltemperatur zu senden oder den HVAC-Modus zu ändern;
- nur den HVAC-Modus ändern und die Sollwertsteuerung dem Gerät überlassen;
- die Klimaentität ausschalten.

Ein Block bleibt bis zum Beginn des nächsten Blocks im Wochenzeitplan aktiv. Das gilt auch über Mitternacht und an leeren Wochentagen: Vor dem ersten Block eines Tages gilt der letzte Block eines früheren Tages weiter. Die Zeitleiste stellt diesen übernommenen Zeitraum getrennt dar, damit der ursprüngliche Konfigurationstag klar bleibt.

<a id="external-adjustments-and-manual-adjustment"></a>
## Externe Anpassungen und manuelle Anpassung

Für jede Zone lässt sich wählen, was Velair bei einer Änderung des HVAC-Modus oder Sollwerts außerhalb von Velair tun soll, etwa über eine Home-Assistant-Klimakarte, eine Infrarotfernbedienung oder andere Automatisierung. Konfiguriere **Externe Anpassungen** in der Zeile der jeweiligen verwalteten Klimaentität unter **Einstellungen**:

- **Automatisch beibehalten** ist der Standard und wendet die aktuelle Velair-Steuerungsabsicht erneut an.
- **Bis zum nächsten Block** respektiert die Anpassung bis zum Beginn des nächsten wirksamen Blocks.
- **Für eine Dauer** setzt nach der konfigurierten Anzahl von Minuten fort.
- **Bis zur Fortsetzung** wartet auf eine ausdrückliche Aktion.

Während die Steuerung abgegeben ist, zeigt die dauerhafte Automatisch/Manuell-Auswahl der Übersicht **Manuelle Anpassung**. Das ist nicht der Velair-Modus **Manuell**: Dieser beschreibt die Profilauswahl, eine manuelle Anpassung dagegen die aktuelle Steuerungsverantwortung für eine einzelne Klimaentität. Beim Fortsetzen wird der aktive Profilzeitplan, Standardzeitplan oder eine andere aktuelle Steuerungsabsicht des Zeitplaners wieder angewendet. Andere unabhängige Pausengründe bleiben bestehen.

Die Übersicht wählt **Automatische Zeitplanung**, solange Velair die Klimaentität steuert. Wähle **Manuelle Anpassung**, um deren aktuellen Zustand zu halten, ohne zuvor das Gerät ändern zu müssen. Dafür gilt die bereits in den Einstellungen gespeicherte Regel. Ist **Automatisch beibehalten** gespeichert, bleibt eine ausdrückliche manuelle Aktion bis zur Fortsetzung manuell, ohne diese Einstellung zu ändern. Rufe `velair.enter_manual_adjustment` nur mit der Entitäts-ID des Klimageräts auf, um den aktuellen Heiz-, Kühl-, Aus- oder nativen Bereichszustand gemäß der gespeicherten Regel zu erfassen.

Bei **Automatisch beibehalten** berechnet Room Assist seinen maßgeblichen Sollwert neu und wendet ihn erneut an. Bei einer Regel für manuelle Anpassungen gibt es die Steuerung ab, ohne die Zeitplankorrektur wiederherzustellen. Einzelne Sollwerte und native Sollwertbereiche werden unterstützt.

Die vollständige Anleitung erklärt Erkennungsgrenzen, sämtliche Regeln, wiederholte Anpassungen, Profile und Modi, den Vorrang von temporären Anpassungen und Pausen, Neustartverhalten, genaue Dienst- und Ereignis-YAML sowie schrittweise Praxisabläufe. Siehe [Externe Änderungen und manuelle Anpassung](manual-control.de.md).

Velair berechnet anstehende Ereignisse im Backend und plant über Home Assistant genaue einmalige Rückrufe. Das Frontend erhält Backend-Aktualisierungen über WebSocket und benötigt daher keine ständigen Abfragen.

Während einer Geplanten Rückkehr zeigt die Übersicht eine kompakte Haushaltszusammenfassung mit wöchentlichem/einmaligem Ursprung, aktuellem Prozess und gegebenenfalls Bestätigungs- oder Ankunftszeit. Sie verwendet den normalen Kartenhintergrund des Themes, einen dezenten violetten Rahmen und das Rückkehr-Hauptsymbol; andere Symbole behalten ihre Textfarbe. Eine angenommene zukünftige Rückkehr ergänzt Vorbereitungszähler mit Hover-, Tastatur- und Touchhilfe. Bestätigte Abreise zeigt eine kompakte schreibgeschützte Zeitleiste mit Zeiten und Modi, bei Platz neben der Zusammenfassung, sonst darunter. Die Navigationsschaltfläche öffnet den Tab Geplante Rückkehr; die Zusammenfassung dupliziert keine Abreisesteuerungen. Ein Problem kann auch ohne laufende Abreise sichtbar bleiben.

Jede betroffene Klimaentität zeigt ein violettes Signal für geplante Rückkehr, wenn das Backend derzeit die Steuerung durch den Abwesenheitsmodus oder die Ankunftsvorbereitung meldet. Normaler Betriebszustand, Profil und Room-Assist-Informationen bleiben sichtbar. Zukünftige Vorbereitungszeiten sind Vorschauen, kein Signal für aktive Steuerung. Manuelle Steuerung, temporäre Anpassungen, unabhängige Pausen, gestoppte Zeitplanung und externe Ausführung behalten ihren Vorrang. Eine Klimaentität, die unter einem benutzerdefinierten Abwesenheitsmodus einfach ihren Standardzeitplan behält, erhält kein Abwesenheitssignal. Die Anzeige beschreibt die Steuerungsabsicht und bestätigt weder eine erfolgreiche Befehlsübertragung noch das Erreichen des Raum-Sollwerts.

Rückkehrvorbereitungsinformationen sind vom Zuständigkeitsindikator getrennt: Jedes Gerät kann Wartet, Vorbereitung, Sollwert erreicht, Ausgesetzt, Nicht verfügbar oder Nur bei Ankunft sowie geschätzten Beginn, Ankunftssollwert und Grund zeigen, auch wenn es noch Abwesenheit folgt. Fehlende Schätzungen werden nicht durch erfundene Zeiten ersetzt. Inaktive Rückkehr behält keine zukünftige Vorbereitungsvorschau.

Unter **Einstellungen → Klimageräte und Gruppen** sind die Zeilen zunächst eingeklappt. Wähle mehrere Namen aus, um ihre Einstellungen gleichzeitig zu sehen, oder nutze **Alle ausklappen** und **Alle einklappen**. **Bremsschritte für Stark** erscheint, wenn Room Assist für die Zone aktiviert ist. Wähle **Neu anordnen** und verschiebe die Zeilen durch Ziehen am Griff oder mit den Pfeilen. Velair speichert jede Verschiebung. **Fertig** klappt die zuvor geöffneten Zeilen wieder auf.

Stellt deine Zentrale Befehle in eine Warteschlange, klappe die Zone auf und deaktiviere unter **Verhalten** die Option **Automatisches erneutes Senden**. Für lokal gesteuerte Zonen ist sie standardmäßig aktiviert. In einer Raumgruppe gilt dieselbe Einstellung für alle Mitglieder. Velair prüft weiterhin die Bestätigung und zeigt das Ergebnis unter [Diagnose](diagnostics.de.md) an. Wie Velair bei einer Wiederverbindung vorgeht, erfährst du unter [Zuverlässige Übermittlung von Klimasteuerbefehlen](resilient-climate-delivery.de.md).

Veröffentlicht eine verwaltete Klimaentität kein `target_temp_step`, zeigt ihre Zeile unter **Einstellungen** die **Temperaturschrittweite**. Velair verwendet standardmäßig `1` und erlaubt die Angabe der tatsächlichen positiven Geräteschrittweite. Es merkt sich die zuletzt von Home Assistant gemeldete gültige Schrittweite. Verschwindet das Attribut, werden vorhandene Dezimalsollwerte daher nicht ungültig. Eine aktuell veröffentlichte Schrittweite hat stets Vorrang. Ein gespeicherter manueller Wert ersetzt bei fehlendem Attribut den gemerkten Fallback. Veröffentlicht die Entität später wieder eine Schrittweite, merkt Velair sich dieses neuere Raster, obwohl der manuelle Fallback gespeichert bleibt.

Wenn dein Thermostat 68 °F akzeptiert, Velair aber daraus 68,1 °F macht, wähle **Beispiele vergleichen** unter **Einstellungen → Klimageräte und Gruppen** bei **Ausgangspunkt der Temperaturschritte**. **Geräteminimum** behält das bisherige Verhalten bei. **Null** verwendet Vielfache derselben Schrittweite. Die Auswahl erscheint nur, wenn die Ergebnisse unterschiedlich sind. Siehe [Ausgangspunkt der Temperaturschritte](temperature-units.de.md#temperature-step-alignment).

**Diagnose** im Panel bietet eine schreibgeschützte Momentaufnahme des Zeitplaners und jeder Zone, einen begrenzten Laufzeitverlauf und einen bereinigten JSON-Bericht für Problemmeldungen. Sie erzeugt keine regelmäßigen Abfragen und hängt nicht von Recorder ab. Am Desktop lassen sich Spalten des Laufzeitprotokolls für die aktuelle Sitzung verbreitern. Die Breiten werden nie gespeichert und beim Neuladen zurückgesetzt. Mobil werden dieselben Ereignisse kompakt dargestellt, ohne Bedienelemente für die Spaltenbreite.

Diagnose zeigt auch den Haushaltszustand der geplanten Rückkehr sowie wirksame Beteiligung, Vorbereitungsschätzung und mögliche Aussetzungsgründe der ausgewählten Klimaentität. Eine deaktivierte Wochenroutine ist von der Verfügbarkeit einmaliger Rückkehrpläne getrennt. Die Verlaufskategorie **Geplante Rückkehr** erfasst angenommene Planungen, Bestätigung, bestätigte Abwesenheit, Ankunftsänderungen, Vorbereitungsbeginn, Abschluss, Abbruch und Fehler. Sie teilt sich die bestehende Grenze von 100 Ereignissen und wird bei Neustart geleert; die Kategorieauswahl bleibt gespeichert. Aktualisieren einer Ansicht erzeugt keine Verlaufseinträge. Berichte enthalten diesen Kontext, entfernen aber Modus- und Profilkennungen selbst dann, wenn Entitäts-IDs ausdrücklich enthalten sein sollen.

<a id="home-assistant-entities"></a>
## Home-Assistant-Entitäten

Velair erstellt dauerhafte Home-Assistant-Entitäten als Ergänzung zu seinen kurzlebigen Automatisierungsereignissen:

- **Nächstes geplantes Ereignis** ist ein Zeitstempelsensor für die früheste anstehende Velair-Aktion. Seine Attribute umfassen alle Ereignisse dieses Zeitpunkts, die berechnete Anwendungszeit und die ursprüngliche Zielzeit, wenn adaptive Vorkonditionierung einen Block vorzieht.
- **Zeitplanstatus** beschreibt Leerlauf, Zeitplanbetrieb, Übersteuerung oder Pause. Die Attribute enthalten den globalen Modus und das Ende der Pause. Anstehende Ereignisse und zonenbezogene Übersteuerungen bleiben in ihren eigenen Sensoren, um den Recorder-Verlauf nicht zu duplizieren.
- **Diagnosestatus** ist ein diagnostischer Enum-Sensor mit den Zuständen `ok`, `warning` und `error`. Er enthält nur kompakte Attribute: Zeitplanerzustand, Anzahl unauffälliger Einheiten beziehungsweise Einheiten mit Warnungen oder Fehlern, Problemzahlen und aktive Problemcodes. Dashboards und zustandsbasierte Automatisierungen erhalten damit den aktuellen Zustand ohne unverarbeitete Ausnahmetexte.
- **Aktive Solltemperatur** wird je verwalteter Klimaentität erstellt und zeigt den von Velair aktuell verwalteten Sollwert, einschließlich temporärer Anpassungen und durch Vorkonditionierung bereits gestarteter Blöcke. Die Einheit folgt der Klimaentität. Bei einem nativen Bereich ist der einzelne Sensorwert nicht verfügbar, da kein einzelner Wert korrekt wäre. Verwende stattdessen `target_temp_low` und `target_temp_high`.
- **Zonenzeitplan** folgt dem Wochenplan auch bei Pausen, manuellen Änderungen und temporären Anpassungen. Nutze [den aktuellen Block und die nächste Änderung](sensors.de.md#zone-schedule) für ein Dashboard oder eine externe Steuerung.
- **Raumklima** wird je verwalteter Klimaentität erstellt und zeigt verständliche Zustände wie angenehm, kalt, feucht oder heiß und feucht. Datenqualität und Quellentitäts-IDs sind kompakte Attribute; die ursprünglichen Temperatur- und Luftfeuchtigkeitsmesswerte werden nicht kopiert.
- **Lüftungsmöglichkeit** wird je verwalteter Klimaentität erstellt. Die vorsichtige beobachtende Einstufung beschreibt, ob Außenluft den Raum in Richtung seines konfigurierten Komfortbereichs bewegen könnte. Sie öffnet keine Fenster und steuert keine Klimaentität.
- **Luftqualität** wird je verwalteter Klimaentität erstellt und führt die unabhängige CO2-Bewertung: gut, erhöht, schlecht, nicht verfügbar oder nicht überwacht.
- **Übersteuerung** zeigt, ob die Klimaentität keine Übersteuerung, eine aktive temporäre Anpassung oder eine aktive Zonenpause besitzt.
- **Steuerung** wird je verwalteter Klimaentität erstellt und zeigt die lokale Steuerung `automatic`, eine aktive manuelle Anpassung oder die Ausführung durch einen externen Zeitplananbieter. Seine Attribute liefern den aktuellen Kontext zu Zeitplaner, Profil, Modus und manueller Anpassung. Eine explizite Profilausnahme ergänzt `profile_override: true`.
- **Lieferdiagnose** ist ein je verwalteter Klimaentität erstellter, standardmäßig deaktivierter Diagnosesensor. Er zeigt das letzte nur zur Laufzeit vorhandene Ergebnis einer Klimabefehlsübertragung und den letzten Sollwert, dessen vollständige Dienstaufruffolge Home Assistant angenommen hat. Unverarbeitete Fehlertexte und Aussagen über die tatsächliche Gerätewirkung werden nicht ausgegeben.
- **Start der Vorkonditionierung** ist ein Zeitstempelsensor für den berechneten Start des nächsten oder aktuell vorzeitig gestarteten Blocks. Attribute enthalten geplante Zielzeit, Vorlauf, Richtung, Modellquelle, Solltemperatur und HVAC-Modus.
- **Room Assist** zeigt den aktuellen Laufzeitzustand und kompakten Sollwertkontext, ohne die ursprünglichen Raum- und Klimamesswerte zu duplizieren.
- **Automatische Zeitplanung** und **Modus** sind die beschreibbaren Steuerentitäten. Ausschalten der automatischen Zeitplanung stoppt den Zeitplaner unbefristet, Einschalten setzt den aktiven Zeitplan fort. Ein benutzerdefinierter Modus aktiviert seine zugeordneten Profile; **Standard** leert die aktive Auswahl. **Manuell** bedeutet, dass kein benutzerdefinierter Modus die gesamte wirksame Profilauswahl beschreibt. Bei Zonenausnahmen bleibt der Basismodus in `base_mode_id` und `base_mode_name` erhalten. Die Live-Attribute zeigen auch die IDs der Basisprofile und der wirksamen Profile sowie vorhandene Ausnahmen. Velair zeigt ihn als Zustand statt als auswählbare Aktion. Für eine befristete Pause verwende `velair.pause`.

Diese Entitäten verwenden Backend-Momentaufnahmen und Dispatcher-Aktualisierungen; sie fragen Home Assistant nicht regelmäßig ab. Ereignisse eignen sich für Reaktionen auf Übergänge, Entitäten für Abfragen des aktuellen Zustands in Automatisierungen oder Dashboards. Room Assist kann den gesendeten Sollwert nach Annahme des Steuerungssollwerts noch anpassen. Der eigene **Room Assist**-Sensor liefert den Kontext dieser angewandten Anpassung. [Sensorreferenz](sensors.de.md) enthält alle Velair-Sensoren mit Hauptattributen und Beispielen. [Sensoren für Zonensteuerung und Übertragungsdiagnose](zone-sensors.de.md) erläutert genauer Steuerungsverantwortung, Komfort, Lüftung und Übertragung.

Wird eine Klimaentität aus den Integrationsoptionen entfernt, löscht Velair beim Neuladen ihre erzeugten Zonensensoren aus dem Home-Assistant-Entitätsregister. Globale Velair-Entitäten und Entitäten anderer Integrationen sind nicht betroffen. Erneutes Hinzufügen erstellt die Sensoren mit deterministischen eindeutigen IDs neu.

Home Assistant wählt übersetzte Entitätsnamen anhand der Backend-Sprache bei der ersten Erstellung. Nur die Oberflächensprache eines Nutzers zu ändern benennt bestehende Registereinträge nicht um. Du kannst bestehende Entitäten in Home Assistant manuell umbenennen, ohne das Velair-Verhalten zu ändern.

<a id="open-velair"></a>
## Velair öffnen

Nach der Einrichtung erscheint Velair in der Home-Assistant-Seitenleiste.

Das Seitenleisten-Panel ist die empfohlene Oberfläche. Die optionale Lovelace-Karte eignet sich zum Einbetten bestimmter Velair-Bereiche in ein vorhandenes Dashboard.

In Dashboards vom Typ Abschnitte verwenden Velair-Karten eine automatische Höhe, damit ausgeklappte Steuerelemente, zusätzliche Zonen und umgebrochener Text Platz oberhalb der nächsten Karte erhalten. Überlappt eine vorhandene Karte nach dem Update weiterhin eine andere, prüfe ihr Dashboard-YAML: Entferne einen numerischen Wert für `grid_options.rows` oder ändere ihn in `auto`. Gespeicherte Layoutoptionen haben Vorrang vor den Standardwerten der Karte:

```yaml
grid_options:
  columns: 12
  rows: auto
```

Die Liste anstehender Ereignisse in Übersicht und Dashboard-Ereigniskarten zeigt die nächste prognostizierte Steuerungsänderung je Klimagerät, einschließlich geschätzter Vorbereitung und Ankunft bei bestätigter Geplanter Rückkehr. Alle Zeilen verwenden Name/Quelle/Zeit/Aktion/HVAC ohne Zustandsuntertitel unter dem Namen. Die Hilfe am Ende erklärt Phase und bei Rückkehrvorrang Ankunftsmodus, Aussetzungsdetails und aktuelle Wochenreferenz. Sie öffnet bei Hover, Tastaturfokus oder Tippen. Aussetzungen erklären höher priorisierte Blocker statt einen blockierten Start zu versprechen. Vorhandene Ereignissensoren und spezielle Wochenvorbereitungsansichten behalten ihre Wochenbedeutung. Die Prognose dient der Anzeige; sie ändert keine Zeitplanerausführung und bestätigt keine Geräteübertragung.

Kompakte, anpassungsfähige Zonenkarten zeigen, was Velair und das Klimagerät gerade im Raum tun. Meldet die Entität `hvac_action`, verwendet die Zusammenfassung die aktuelle Geräteaktivität Heizen, Kühlen, Trocknen, Lüften, Leerlauf, Aus, Vorheizen oder Abtauen als Hauptstatus. Anschließend zeigt sie Velairs Zeitplan-, manuelle, Anpassungs-, Pausen-, Vorkonditionierungs- oder Automatik-aus-Zustände, den gemeldeten HVAC-Modus und relevante Zeiten, ohne die Aktivität nochmals als separates Signal zu wiederholen. Fehlt `hvac_action` oder ist der Wert ungültig, erscheint ein eingeschalteter Heiz- oder Kühlmodus als angefordert, mit dem Hinweis **Keine Aktivität gemeldet**. Ein gemeldetes **Aus** hat Vorrang vor veralteten Aktivitätsdaten. Ist der Grund bekannt, erscheint **Aus · Room Assist**, **Aus · Manuelle Steuerung** oder **Aus · Zeitplan**. Andernfalls bleibt es bei **Aus** mit unbekanntem Grund. Bei Geräteabschaltung durch Room Assist zeigt Velair die Schwelle für den Wiederanlauf, sofern sie bekannt ist. Mindestlauf- und Mindeststillstandszeit erscheinen als **Wartet auf Abschaltung** oder **Wartet auf Wiederanlauf** mit der Restzeit bis zur nächsten möglichen Steuerungsaktion. Auch währenddessen zeigt Velair den gemeldeten Heiz- oder Kühlbetrieb. Die Zeit bezieht sich auf den Schutz vor Moduswechseln. Daraus lässt sich weder der Kompressorbetrieb noch ein garantierter Start ableiten.
Jede Karte zeigt zuerst Klimaname und Entitäts-ID, danach das aktive Profil und geordnete Room-Assist-, Komfort-, Luftqualitäts- und Datensignale. Bei sehr breiten Karten teilen sich diese Signale und die kompakte Statuszusammenfassung den Kopfbereich. Bei schmalen Karten, mobil und in kompakten Lovelace-Ansichten bleiben Identität und Kurzstatus nebeneinander, solange der Platz reicht. Bei besonders schmalen Karten rückt der Status unter die Identität. Profil- und Komfortsignale nutzen die ganze Zeile darunter. Profil-, Rückkehr-, Room-Assist-, Komfort-, Luft- und Datenchips teilen kompakte Typografie mit getrennter Symbol-/Beschriftungs- und Wertdarstellung. Rückkehr ist dezent violett; Komfortfarben unterscheiden Normal, Information, Warnung und Fehler. Lange Werte können für kompakte Höhe optisch gekürzt werden, bleiben aber vollständig per Hover-, Tastaturfokus- oder Tipphilfe verfügbar. Die Zusammenfassung verwendet ein einheitliches Symbol, ausgewogenen Text und eine zurückhaltende Aktivitätsfarbe ohne feste Überschrift oder dekorative Umrandung.
Bei aktivem oder haltendem Room Assist sind Details nach Temperatur (zuerst Klimaentität, dann Sensor), Sollwert (zuerst Klimaentität, dann Zeitplan) und richtungsabhängiger Abweichung gruppiert. Fehlende Werte entfallen. Neutrale Signale bleiben dezent; Warnfarben kennzeichnen nur Zustände mit Handlungsbedarf.

Wenn ein gespeichertes Velair-Preset das aktuelle Ziel vorgibt, zeigt die Übersicht daneben ein dezentes Thermometersymbol. Es kennzeichnet ein Preset aus der Bibliothek und ist unabhängig vom geräteeigenen Preset-Modus. In der Diagnose stehen der Name und der markierbare Automatisierungsschlüssel unter **Velair-Preset** in **Aktive Konfiguration**. Bei direkten Blockeinstellungen fehlt das Symbol auch dann, wenn die Temperatur mit einem gespeicherten Preset übereinstimmt. Bei temporärer Anpassung, manueller Anpassung, Pause und externer Ausführung wird das vorherige Zeitplan-Preset nicht weiter angezeigt.

**Nächste Ereignisse** und **Geplante Rückkehr** zeigen dasselbe Symbol neben dem jeweiligen künftigen Zielwert oder der jeweiligen Aktion. Das zugehörige Preset kann vom aktuell aktiven abweichen. Ein Zielbereich hat ein Symbol für beide Grenzwerte. Die Klimakarte zeigt kein Velair-Preset-Symbol.

Zeige mit der Maus auf das Symbol, tippe es an oder fokussiere es per Tastatur, um in der Kontexthilfe **Preset: vollständiger Name** anzuzeigen. Das Symbol passt sich der Größe des benachbarten Zielwerts an. Der Name erscheint nur in der Hilfe, und beim Darüberfahren gibt es keine Unterstreichung. Schließe die Hilfe mit Escape oder durch Drücken außerhalb der Hilfe. Weicht der angepasste Sollwert eines Raums in einer Gruppe vom Nennziel des Presets ab, zeigt die Hilfe auch dieses Nennziel. Bei **Aus**, reinem Moduswechsel oder reinen Geräteoptionen steht die Aktion neben dem Symbol. In der Diagnose wird der Name auf höchstens 24 sichtbare Zeichen einschließlich Auslassungspunkten gekürzt. Darunter bleibt der vollständige Automatisierungsschlüssel markierbar. Die Hilfe zeigt den vollständigen Namen. Die Darstellung ändert weder den gespeicherten Namen noch den Schlüssel.

Die Lovelace-Karte unterstützt folgende `view`-Werte:

- `climate`;
- `climate-everyday`;
- `overview-status`;
- `overview-boosts`;
- `overview-events`;
- `overview-timeline`;
- `overview-zones`;
- `active-setup`;
- `schedules`;
- `sensors`;
- `comfort`;
- `preconditioning`;
- `planned-return`;
- `supply-live`;
- `diagnostics`.

<a id="supply-live-status-card"></a>
### Karte für den Live-Versorgungsstatus

Wähle im visuellen Editor die Ansicht `supply-live` und eine konfigurierte Versorgung anhand ihres Namens aus. Die Karte zeigt denselben schreibgeschützten Live-Monitor wie die Seitenleiste: Backend-Messwerte, Sollwerte, Hysterese und Heiz- oder Kühlbedarf, mit einem climate pro Zeile und einer an den Inhalt angepassten Höhe. Solange sie eingebunden ist, empfängt sie Live-Aktualisierungen, auch außerhalb des sichtbaren Bereichs; beim Entfernen wird das Abonnement beendet. Versorgung und Regeln werden nicht bearbeitet.

Der Editor speichert die stabile interne Versorgungs-ID in `supply_id`. Ersetze im Beispiel `boiler` durch die vom Editor gespeicherte ID; sie ist weder eine `switch.*`-Entitäts-ID noch eine Raumgruppen-ID. Es wird keine Versorgung automatisch ausgewählt. Wird die ausgewählte Versorgung gelöscht, fordert die Karte zur Auswahl einer anderen auf, statt zur ersten verfügbaren zu wechseln.

```yaml
type: custom:velair-card
view: supply-live
supply_id: boiler
supply_show_header: true
supply_show_connection: true
supply_show_switch_state: true
supply_show_room_count: true
supply_show_legend: true
supply_show_demand_description: true
```

Alle sechs Anzeigeoptionen sind standardmäßig `true`. Mit `false` lässt sich die jeweilige reguläre Information ausblenden. Das optionale Feld `title` ersetzt den Standardtitel, wenn die Kopfzeile angezeigt wird.

| YAML | Information |
| --- | --- |
| `supply_show_header` | Kopfzeile |
| `supply_show_connection` | Live-Verbindungsanzeige |
| `supply_show_switch_state` | Schalterzustand |
| `supply_show_room_count` | Anzahl der Räume mit Versorgungsbedarf |
| `supply_show_legend` | Diagrammlegende |
| `supply_show_demand_description` | Reguläre Bedarfsbeschreibung, etwa Geschätzter Bedarf |

Ladezustand, Fehler, Verbindungsabbruch, Aussetzung, unbekannter Schalterzustand oder Bedarf und laufende Wartezeiten bleiben auch bei deaktivierten Anzeigeoptionen sichtbar. Das Ausblenden regulärer Informationen verbirgt keine Bedingungen, die die Interpretation der Messwerte beeinflussen.

<a id="planned-return-card"></a>
### Karte für geplante Rückkehr

Füge dieselben Haushalts-Rückkehrbedienelemente wie in der Seitenleiste einem beliebigen Dashboard hinzu:

```yaml
type: custom:velair-card
view: planned-return
```

Bei einer normalen ausstehenden Abreise erklärt eine Timerzeile die Prüfung, ob das Zuhause leer bleibt, und zeigt deren Backend-Endzeit in der lokalen Home-Assistant-Zeit. Die Abwesenheitskonfiguration wird erst nach Bestätigung aktiviert, sofern alle Quellen weiterhin Abwesenheit melden. Vor der Bestätigung gibt es weder einen laufenden Countdown noch eine Abwesenheitszeitleiste. Mit **Abwesenheitskonfiguration jetzt anwenden** beginnen Abwesenheit und ihre Zeitleiste sofort; die Abreisebestätigung gibt die automatische Rückkehr durch Anwesenheit separat frei, während geplante Vorbereitung und Ankunft aktiv bleiben.

Der visuelle Karteneditor nennt diese Ansicht **Geplante Rückkehr**. Sie zeigt nur die kompakten Bedienelemente für **Einmalige Rückkehr**, mit der Anzahl anwesender, abwesender und unbekannter Quellen rechts oben. Die gespeicherte Verzögerung zur Abwesenheitsbestätigung erscheint dort nur vor einer bestätigten aktiven Abwesenheit. Ohne gespeicherte Anwesenheitsquellen entfallen diese Anzeigen: **Rückkehr planen** bestätigt die Abwesenheit ausdrücklich und aktiviert die Abwesenheitskonfiguration sofort, ohne Wartezeit. Die gespeicherte Ankunft steuert weiterhin Vorbereitung und Zielaktivierung; ohne Quellen erkennt Velair keine tatsächliche Heimkehr. Konfigurierte unbekannte oder nicht verfügbare Quellen behalten ihr normales Warteverhalten, sofern **Abwesenheitskonfiguration jetzt anwenden** nicht gewählt ist; die Wochenroutine benötigt Quellen.
Lege vor dem Verlassen oder während deiner Abwesenheit ein zukünftiges Rückkehrdatum mit Uhrzeit fest. Eine aktive Episode bietet nur **Abbrechen** und **Ankunft ändern**. Abbrechen beendet die Rückkehrautomatik und stellt nach bestätigter Abreise oder sofortiger manueller Abwesenheit die vorherige Modus-/Profilauswahl auch vor bestätigter überwachter Abreise wieder her. Eine normale ausstehende Bestätigung ändert die Auswahl nicht. Beginne etwa im Modus Comfort mit fünf Minuten Verzögerung: Abbruch nach zwei Minuten lässt Comfort aktiv; Abbruch nach Aktivierung von Away stellt Comfort mit seinen ursprünglichen Profilen wieder her. Siehe die [Abbruchbeispiele](planned-return.de.md#cancelling-a-return-examples), einschließlich Starts ohne Sensoren, Ankunftsänderungen und ausdrücklicher Modusauswahl.
Nach Abschluss oder Abbruch zeigt die Karte ein neues Datums-/Uhrzeitformular, auch wenn die Haushaltsanwesenheit weiterhin vollständige Abwesenheit meldet. **Rückkehr planen** bleibt sichtbar, ist aber deaktiviert, wenn gespeicherte Konfiguration oder Zeitplaner nicht verfügbar sind. Die Seitenleiste verwendet dieselben Schaltflächen zum Abbrechen und Ändern der Ankunft sowie dasselbe neue Formular. Nur die abschließenden Anwesenheits-/Verzögerungsanzeigen sind kartenspezifisch; die Seitenleiste bietet vollständige Wochen-, Anwesenheits- und Vorbereitungseinstellungen.
Beide Ansichten zeigen einen kompakten Phasenuntertitel am Titel und Kontexthilfe zur Erklärung. Während der Bestätigung liefert die Prozessüberschrift diesen Kontext. Vor bestätigter Abwesenheit kennzeichnen ein zugängliches Ankunftssymbol und **Erwartete Ankunft** die gespeicherte Rückkehr, ausgerichtet mit Titel und Zustand. Der gespeicherte Wert erscheint als kompakter anklickbarer Chip ohne Stift oder Unterstreichung. Die bestätigte Grafik verwendet eine dunkle feldartige Ankunftsfläche mit derselben Typografie wie die Abreise, ohne Stift oder Unterstreichung. Beides öffnet denselben Ankunftseditor.
Die blaue Schaltfläche **Zurück** mit Linkspfeil in der Aktionszeile verwirft die Ankunftsbearbeitung und schließt sie lokal. Die zuletzt gespeicherte Ankunft wird wiederhergestellt; Warnung und Navigationsschutz für diese Bearbeitung werden aufgehoben. Unabhängige nicht gespeicherte Routineänderungen bleiben geschützt. Erneutes Öffnen beginnt mit dem gespeicherten Wert. Erfolg schließt den Editor, fehlgeschlagenes Speichern und Live-Aktualisierungen erhalten den Entwurf. Abwesenheits- und Ankunftswerte verwenden dieselbe Typografie.
**Abbrechen** ist eine kompakte rote Schaltfläche mit weißer Schrift unter den Episodendaten links. Sie erscheint nur bei abbrechbarer aktiver Rückkehr und geschlossenem Editor. Beim Bearbeiten schließt **Zurück** links den Editor; **Ankunft ändern** bleibt rechts auf kompakter grüner Fläche. Beide besitzen 32 Pixel große sichtbare Flächen innerhalb 44 Pixel großer Berührungsziele. Die Anwesenheitsanzeigen bleiben rechts oben; die Verzögerungsanzeige verschwindet nach bestätigter Abwesenheit.

Konfiguriere Anwesenheitsquellen, Modi, Abwesenheitsbestätigung und Wochenroutine unter dem Tab **Geplante Rückkehr** in der Seitenleiste. Die Karte verwendet diese gespeicherte Haushaltskonfiguration und zeigt weder Konfigurationsfelder noch den Schalter der Wochenroutine. Thermostat-Anzeigefilter begrenzen diese Haushaltskarte nicht. Dashboard und Seitenleiste ändern dieselbe Backend-Episode; Ankunftsentwürfe bleiben bis zum Absenden lokal in der jeweiligen offenen Karte.

Während bestätigter Abwesenheit stehen gespeicherte Abreise und bearbeitbare Ankunft über der Zeitleiste; Abwesenheits-/Rückkehrmodus darunter. Hilfen für Abreisezeit, Ankunftssymbol und Modi erklären sie bei Hover, Tastaturfokus oder Tippen. Ankunft bleibt eine separate Bearbeitungsschaltfläche. Ein neutraler senkrechter Jetzt-Strich zeigt verstrichene UTC-Zeit am Ende des farbigen Balkens. Daten erscheinen bei verschiedenen Home-Assistant-Kalendertagen. Ankunftsentwürfe bewegen den Endpunkt erst nach Annahme. Ausstehende/abschließende Zustände oder fehlende bestätigte Abreise haben keine laufende Zeitleiste. Eine aktive Fehlerepisode mit gültiger Abreise behält Zeitleiste und Abbruch. Die lokale Uhr aktualisiert nur sichtbar und aktiv einmal pro Minute ohne Home-Assistant-Polling.

Geeignete adaptive Geräte haben individuelle farbige Vorbereitungspunkte mit passender Legende aus Namen und sichtbar geschätzten Startzeiten sowie vollständigen Hilfen. Überlappende Punkte teilen einen segmentierten Kreis. Ausgesetzte, bereits am Ziel befindliche, nicht verfügbare und nur bei Ankunft aktive Räume erhalten keine Punkte. Die Haushaltslegende beginnt einzeilig; +N erweitert weitere Räume innerhalb der Karte, Weniger anzeigen schließt sie. Normale Updates erhalten die Erweiterung; geänderte gespeicherte Ankunft, Ziel oder Episode setzt sie zurück. Haushaltskennzeichnungen behalten Zähler und Ankunfts-/Frühstartdetails in Kontexthilfen. Anwesenheitszähler, Bestätigungsdauer und Phase haben ebenfalls Tastatur-/Mobilhilfen. Wochenkonfiguration, Quellen und vollständige Raumdetails bleiben in der Seitenleiste. Schätzung und verstrichene Zeit bestätigen weder physischen HVAC-Betrieb noch thermischen Fortschritt.

<a id="everyday-climate-card"></a>
### Klimakarte für den Alltag

Wähle im Velair-Karteneditor **Klimagerät: Alltagsansicht**. Jeder der fünf Bereiche fasst deine Auswahl zusammen. Beim Öffnen schließt sich der vorherige Bereich. Unter **Thermostate in dieser Karte** wählst du die Thermostate für diese Karte und legst ihre Reihenfolge fest. Unter **Steuerung und Verhalten** findest du Rechte, Temperaturtasten und Aktionen. Wähle unter **Informationen und Anzeigen** die sichtbaren Elemente und ordne am Ende des Bereichs ihre Symbole an. Unter **Zeitplan** und **Darstellung** findest du Zeitleiste, nächstes Ereignis, Hintergrund und Fußzeile. Hinweise zu Schriftarten und Farben findest du unter [Alltagsansicht mit card-mod gestalten](#styling-everyday-with-card-mod).

Beim Öffnen ist das erste Thermostat in der festgelegten Reihenfolge ausgewählt. Ab zwei Thermostaten zeigt die Karte standardmäßig eine scrollbare Zeile. Wenn die Namen nicht nebeneinander passen, befindet sich das ausgewählte Thermostat in der Kartenmitte. Wische oder ziehe die Liste. Sobald das Scrollen endet, wird das Thermostat ausgewählt, dessen Name der Mitte am nächsten ist. Mit den Pfeilen wechselst du jeweils zum nächsten oder vorherigen Thermostat. Bei einer mehrzeiligen Liste wählst du ein Thermostat über seinen Namen aus.

Wische an einer beliebigen Stelle der Karte seitlich oder ziehe mit gedrückter linker Maustaste. Das funktioniert auch auf der Zeitleiste, den Bedienelementen, den Rändern und dem Logo. Beim Loslassen wechselst du um ein Thermostat vor oder zurück. Tippe oder klicke auf einen Block in der Zeitleiste, um seine Details anzuzeigen. Senkrechtes Wischen scrollt weiterhin das Dashboard. Für die Thermostatauswahl, die aufgeklappte **Schnellanpassung**, Pop-ups, offene Menüs und Dialoge gelten die jeweiligen eigenen Gesten.

Bei nur einem Thermostat steht der Name standardmäßig mittig über der Solltemperatur. Zeigt dein Dashboard schon den Raumnamen, deaktiviere **Name des Klimageräts anzeigen** unter **Thermostate in dieser Karte** (`everyday_show_name: false`). Die Karte behält deinen eigenen Namen bei und zeigt die Auswahl immer an, sobald du ein zweites Thermostat hinzufügst.

Bei langsamem Start zeigt die Karte **Verbindung mit Velair wird hergestellt…**. Nach dem Laden des Zeitplans wartet sie bis zu acht Sekunden auf die erste Zustandsmeldung des ersten Thermostats der Karte. Auch ein ausgeschaltetes Thermostat gilt als bereit.

Ist ein Thermostat nicht verfügbar, kannst du weiterhin einen anderen Raum wählen. Die Karte blendet Steuerung und Messwerte des betroffenen Raums aus. Bekannte Angaben zur Zeitleiste und zum nächsten Ereignis bleiben sichtbar. Die Steuerung erscheint wieder, sobald die Verbindung steht. Ist Velair selbst nicht erreichbar oder dauert die erste Anfrage länger als zehn Sekunden, fordere den Zeitplan mit **Erneut versuchen** erneut an.

Bei mindestens zwei Thermostaten zeigt **Aktivität neben Thermostatnamen anzeigen** den Betrieb an, ohne das Thermostat auszuwählen. Die Punkte verwenden dieselbe gemeldete Geräteaktivität wie der Schein hinter dem Sollwert. Standardmäßig steht Orange für Heizen und Vorheizen, Blau für Kühlen und Grau für Leerlauf. Ein nur umrandeter Punkt zeigt ein ausgeschaltetes oder nicht verfügbares Thermostat an.

Bei mindestens zwei Thermostaten findest du **Übergang zwischen Thermostaten** neben **Anordnung der Thermostatliste**. Bei **Fließendes Ziehen** (Standard) folgt das benachbarte Thermostat deinem Wischen oder Ziehen. Zum Wechsel ziehst du mindestens 24 % der Breite des Karteninhalts, bevor du loslässt. Bei Auswahl eines Namens gleitet die Ansicht vollständig zum gewählten Thermostat. **Gleiten mit Überblendung** blendet beide Thermostate beim Verschieben in entgegengesetzte Richtungen über. Bei **Sanfte Größenänderung** erscheint das Thermostat mit einer kleinen Größenänderung.

Bei allen diesen Animationen wechselt die Markierung des Namens zum neuen Raum, sobald der Übergang abgeschlossen ist. Eine scrollbare Liste zentriert den ausgewählten Namen. Die Zeitplanblöcke und das nächste Ereignis werden eingeblendet, während die Zeitskala an derselben Stelle bleibt. **Ohne Animation** wechselt sofort. Das gilt auch bei aktivierter Bewegungsreduktion. Karten mit den bisherigen Einstellungen **Dezent** oder **Deutlicher** verwenden jetzt **Fließendes Ziehen**, Karten mit **Sofort** verwenden **Ohne Animation**.

Unter **Thermostatnamen auf dieser Karte** kannst du kürzere Namen vergeben.

```yaml
type: custom:velair-card
view: climate-everyday
entities:
  - climate.living_room
  - climate.bedroom
everyday_show_thermostat_activity: true
everyday_thermostat_names:
  climate.living_room: Living room
everyday_humidity_entities:
  climate.living_room: sensor.living_room_humidity
```

Die große Zahl zeigt die Solltemperatur. Die kleineren Werte zeigen die vom ausgewählten Thermostat gemeldete Temperatur und den Luftfeuchtigkeitswert. Öffne unter **Temperatur, Luftfeuchtigkeit und Komfort** die **Feuchtigkeitssensoren**. Dort ist die **Feuchtigkeitsquelle** für jedes Thermostat standardmäßig auf **Automatisch** eingestellt. Wenn Komfort die Luftfeuchtigkeit dieses Thermostats überwacht, verwendet die Karte dessen Messwert, einschließlich einer gerade verwendeten Ersatzquelle. Andernfalls nutzt sie die vom Thermostat gemeldete Luftfeuchtigkeit. Bei **Automatisch** stehen der Name und die Entitäts-ID der verwendeten Quelle. Die ausgewählte ID steht als **Quelle** über der jeweiligen Auswahl und bei mehreren Thermostaten neben deren Namen. Die Hilfe neben **Feuchtigkeitsquelle** erklärt die Auswahl.

Wähle einen Sensor aus Home Assistant, um ihn auf dieser Karte zu verwenden. Eine bereits gespeicherte Sensorauswahl hat Vorrang, bis du wieder **Automatisch** wählst. Fehlt ein brauchbarer Messwert, zeigt die Karte einen Strich.

Ist Komfort für das Thermostat aktiviert, erscheint in der Messwertzeile ein farbiges Sofasymbol. Zeige darauf oder tippe es an, um den aktuellen Komfortstatus zu sehen. Unter **Temperatur, Luftfeuchtigkeit und Komfort** wählst du, welche Messwerte und ob das Komfortsymbol angezeigt werden. Unter **Statusanzeigen** wählst du, ob Room Assist, Vorkonditionierung, Fehler und aktive Abweichungen vom Zeitplan angezeigt werden. Zeige auf ein Statussymbol oder tippe es an, um Details zu sehen. Ein Statussymbol erscheint, wenn die zugehörige Funktion für das ausgewählte Thermostat aktiviert ist und ein Status vorliegt.

Öffne **Fenster und Türen** und wähle unter **Fensteranzeige** die Option **Keine**, **Offene Fenster**, **Geschlossene Fenster** oder **Offene und geschlossene Fenster**. Öffne **Kontakte konfigurieren**, um Fenster- oder Türkontakte je Thermostat auszuwählen. **Keine** blendet diese Liste aus und behält deine Auswahl bei. Kontakte aus dem Home-Assistant-Bereich des Thermostats stehen mit Name, Bereich und Entitäts-ID zuerst. Die Karte zeigt für jede aktivierte Gruppe mit passenden Kontakten ein Symbol und eine Anzahl. Zeige auf das Symbol oder tippe darauf, um die Namen zu sehen. Nicht verfügbare Kontakte werden nicht mitgezählt. Die Anzeige dient zur Information. Eine separate Automation oder die [Vorlage für eine Pause bei offenen Fenstern](blueprints/pause-zone-for-open-windows.de.md) kann das Thermostat pausieren.

Unter **Informationen und Anzeigen** ordnest du über **Anordnung der Informationen** Messwerte und Anzeigen für alle Thermostate dieser Karte in Zeilen an. Standardmäßig stehen Temperatur, Luftfeuchtigkeit, Komfort und aktivierte Fensterzähler in der ersten Zeile, weitere Anzeigen darunter. Der Thermostatmodus bleibt neben **Steuerung**, bis du eine andere **Modusanzeige** wählst.

Der Editor zeigt Beispiele für aktivierte Elemente. So kannst du auch eine inaktive Warnung oder temporäre Anpassung platzieren. Ziehe ein Element an die gewünschte Stelle oder wähle es aus, um unter der Vorschau die Pfeile einzublenden. Du kannst auch die Pfeiltasten verwenden. Drücke Esc oder wähle die Schließen-Schaltfläche, um das Verschieben zu beenden.

**Zeile hinzufügen** erstellt eine leere Zeile. Mit ihrer Schließen-Schaltfläche entfernst du sie. Wähle ein Element und **Zeilen zusammenführen**, um seine Zeile mit der vorherigen zu verbinden. Die erste Zeile wird mit der zweiten verbunden. **Wiederherstellen** setzt die Reihenfolge zurück. Sichtbarkeit und Modusanzeige bleiben unverändert. Ausgeblendete Elemente behalten beim erneuten Aktivieren ihre Position. Auf dem Dashboard brechen die Elemente je nach Platz um und leere Zeilen verschwinden.

Der Schein hinter dem Sollwert folgt der vom ausgewählten Thermostat gemeldeten Aktivität. Die Heiz- oder Kühlfarbe verschwindet, sobald das Gerät im Leerlauf ist oder keine Aktivität meldet. Bei einer temporären Anpassung bleiben ihr Hinweis und die Endzeit auch im Leerlauf sichtbar.

Aktiviere unter **Darstellung** die Option **Hintergrund animieren**, um beim Heizen langsame Wärmewellen und beim Kühlen schwebende Schneeflocken anzuzeigen. Die Animation ist standardmäßig ausgeschaltet und berücksichtigt die Geräteeinstellung für reduzierte Bewegung. Das bernsteinfarbene Leuchten bei einer Pause bleibt unbewegt.

**Steuerung** bietet standardmäßig **Manuell**, **Temporäre Anpassung** und **Pausieren**. Unter **Steuerung und Verhalten** → **Menü „Steuerung“** wählst du die Befehle aus, fügst Skripte von Home Assistant hinzu und legst ihre Reihenfolge fest. Für Skriptaktionen sind Name, Symbol, Farbe und eine optionale Bestätigung einstellbar. Ist nur eine Aktion aktiv, ersetzt ihre Taste **Steuerung**. Bei mehreren Aktionen öffnet **Steuerung** das Menü. Das einfarbige Velair-Logo steht mittig am unteren Kartenrand. Mit **Velair-Panel über das Logo am Kartenende öffnen** unter **Darstellung** dient das Logo als Verknüpfung zum Panel. Diese Option ist standardmäßig ausgeschaltet.

Manuelle Steuerung, temporäre Anpassung und Pause öffnen sich in einem Dialog über dem Dashboard, auch wenn die Karte in einem Bubble-Card-Popup liegt. Auf kurzen Bildschirmen scrollen die Felder innerhalb des Dialogs, während Titel und Aktionstasten sichtbar bleiben. Auswahllisten öffnen sich über dem Formular. Ihre Einträge lassen sich separat scrollen.

Für eine temporäre Anpassung oder eine befristete Pause kannst du die Dauer in Stunden oder Minuten angeben. Wähle **Fester Sollwert**, um einen Zielwert einzugeben, oder **Relative Anpassung**, um den aktuellen Sollwert des Geräts zu erhöhen oder zu senken. Bei einem Thermostat mit Sollwertbereich verschiebt eine relative Anpassung beide Grenzen gemeinsam.

Unter **Pausieren** legst du mit **Während der Pause** fest, was mit dem Gerät geschieht. **Ausschalten und externe Anpassungen zulassen** schaltet es einmal aus. Du kannst es danach wieder einschalten, ohne die Pause zu beenden. Beide Ausschaltoptionen sind nur bei **Volle Steuerung** verfügbar, wenn die Karte **Aus** zulässt.

Verwende unter **Steuerung und Verhalten** die **Temperaturtasten (+ und −)**, um das Verhalten auf dieser Karte einzustellen. Die temporäre Anpassung und die Schnellanpassung lassen sich auch öffnen, wenn die Aktion im **Menü „Steuerung“** ausgeblendet ist. Standard ist **Thermostatregeln folgen**. Im Automatikmodus gelten die [Regeln für externe Änderungen](#external-adjustments-and-manual-adjustment). Regeln, die Anpassungen zulassen, starten die manuelle Steuerung. Bei **Automatisch beibehalten** zeigen die abgeblendeten Tasten, wo du die Regel ändern kannst.

Wenn eine neue temporäre Anpassung möglich ist, öffnet **Temporäre Anpassung öffnen** den Dialog mit dem vorgeschlagenen Sollwert, unabhängig von der Regel für externe Änderungen. Wähle eine Dauer und dann **Anwenden**.

**Schnellanpassung in der Karte öffnen** zeigt die vorgeschlagene Temperatur und die einstellbare Dauer unter den Bedienelementen des Thermostats. Wähle unter **Änderungen anwenden** eine Option.

- **Manuell** ist voreingestellt. Ändere den Vorschlag mit **+** und **−**. Bestätige mit **Anwenden** oder kehre mit **Verwerfen** zum aktuellen Sollwert zurück.
- **Automatisch** sendet standardmäßig sechs Sekunden nach deiner letzten Änderung eine einzige Anpassung. Gib unter **Wartezeit vor dem Anwenden (Sekunden)** eine ganze Zahl ab 3 ein. Lass das Dashboard bis zum Ende des Countdowns geöffnet. Während du den Regler ziehst oder die Dauer eingibst, pausiert der Countdown. Der Kreis auf **Anwenden** zeigt die Restzeit. Tippe auf **Anwenden**, um sofort zu bestätigen, oder auf **Rückgängig**, um abzubrechen. Beide Tasten bleiben auch im eingeklappten Bereich verfügbar. Tippe auf den Sollwert oder drücke **Esc**, um den Bereich bei laufendem Countdown einzuklappen. Die vorgeschlagene Temperatur bleibt mit der vorgesehenen Endzeit oder **Manuell ∞** sichtbar. Tippe auf die Zusammenfassung, um den Bereich ohne Neustart des Countdowns zu öffnen. Auch wenn du beide Werte zurücksetzt, wird die ausstehende Änderung abgebrochen. Das Öffnen allein startet keine temporäre Anpassung.

Solange die Karte offen ist, behält jedes Thermostat seine ausstehende Änderung. Auch beim Raumwechsel oder Öffnen einer anderen Steuerung läuft der Countdown weiter. Bei null übernimmt Velair die Änderung für das ursprüngliche Thermostat. Kehre bei manueller Bestätigung zu diesem Thermostat zurück und wähle **Anwenden** oder **Verwerfen**. Tritt das Thermostat einer Raumgruppe bei, verlässt es sie oder ändern sich die Mitglieder, verwirft die Karte den Entwurf. Eine reine Umsortierung erhält Entwurf und Countdown.

**Steuerung → Temporäre Anpassung** übernimmt nach Möglichkeit die vorgeschlagene Temperatur und den Timer. Schließt du den Dialog, bleibt die Schnellanpassung erhalten. Bestätigst du für dasselbe Thermostat eine andere Aktion, ersetzt sie den Entwurf.

Nach einer erfolgreichen automatischen Änderung zeigt der offene Bereich kurz **Angewendet** und klappt zur aktiven Anzeige zusammen. War er schon eingeklappt, erscheint die Anzeige direkt. Bei einem Fehler öffnet er sich mit der Meldung und der Wahl zwischen **Erneut versuchen** und **Rückgängig**.

Unter **Daueroptionen** behält **Nur mit Timer** den bisherigen Regler bei. Für beide Möglichkeiten wähle **Standardmäßig mit Timer, ∞ zulassen** oder **Standardmäßig ∞, Timer zulassen**. Die erste markierte Rastposition rechts ist die maximale Timerdauer. Ziehe darüber hinaus oder tippe auf **∞** für eine unbefristete manuelle Anpassung. Tippe beim Bearbeiten erneut auf **∞**, um den vorherigen Timer wiederherzustellen, oder ziehe zurück auf einen Zeitwert. Timer und Wartezeit vor dem Anwenden sind unabhängig.

**Manuell ∞** hält die Temperatur oder den Bereich bis zur Fortsetzung der Automatik, auch bei **Automatisch beibehalten**. Die Regel für externe Änderungen bleibt unverändert. Tippe zum Bearbeiten auf die Anzeige oder zum Fortsetzen des aktuellen Zeitplans auf die quadratische Stopptaste. Mit aktiviertem ∞ kannst du direkt zwischen einer temporären und einer ausdrücklich unbefristeten manuellen Anpassung wechseln. Andere manuelle Anpassungen behalten ihre direkte Steuerung.

Mit **Automatisch** oder ∞ kannst du während einer temporären Anpassung weiter **+** und **−** verwenden. Änderst du nur die Temperatur, bleibt die Endzeit exakt erhalten. Eine neue Dauer beginnt, sobald Velair die Änderung annimmt. Endet die Anpassung um 21:30 Uhr, ändert eine Erhöhung um 21:15 Uhr nichts am Ende um 21:30 Uhr. Mit der quadratischen Stopptaste beendest du die Anpassung. Bis zur Annahme der Änderung zeigen die Zeitleiste und **Aktuelle temporäre Anpassung endet** weiterhin die bestätigte Anpassung.

Unter **Anzeigeart** verdeckt **Überlagerung** wie bisher vorübergehend Messwerte und Zeitleiste. Mit **Aufklappbar** bleiben sie sichtbar. Tippe auf die Solltemperatur, um die Schnellanpassung ohne Sollwertänderung zu öffnen. Erneutes Tippen oder **Esc** klappt den Bereich ein. Bei **Manuell** und ungespeicherten Änderungen steht der aktuelle Sollwert über der Schaltfläche **Ausstehend** mit vorgeschlagener Temperatur und Dauer oder ∞. Änderst du bei einer laufenden temporären Anpassung nur die Temperatur, ist die Dauer die Restzeit. Bei ungültiger Dauer erscheint **Ausstehende Änderungen**. Tippe auf die Schaltfläche, um den Vorschlag zu prüfen und anzuwenden oder zu verwerfen.

Bei **Aufklappbar** oder **Automatisch** gibst du unter **Bei Inaktivität schließen** eine ganze Zahl von 1 bis 300 Sekunden ein. Standard sind 10 Sekunden. Mit **Nie** deaktivierst du den Timer. Wenn du **Nie** abwählst, gelten wieder 10 Sekunden. Die Zeit läuft bei gültigem Vorschlag ohne ausstehende Änderungen und pausiert beim Tippen oder Ziehen des Reglers. Auch bei **Nie** klappt der Bereich nach einer erfolgreichen automatischen Änderung ein. Eine bereits angewendete temporäre Anpassung läuft beim Schließen weiter.

Lege die **Anfangsdauer** für diese Karte in Stunden und Minuten fest. Ist ∞ voreingestellt, bestimmt **Standarddauer des Timers** den Vorschlag beim Wechsel zum Timer. Jeder neue Timer beginnt mit der eingestellten Dauer, standardmäßig einer Stunde. Die Karte begrenzt den Anfangswert auf den Reglerbereich, ohne ihn auf einen Schritt zu runden. So kannst du bei 10-Minuten-Schritten mit 45 Minuten beginnen.

Stelle Minimum, Maximum und Schrittweite der Schnellanpassung in ganzen Minuten ein. Lass das Minimum für **Automatisch** leer. Der Regler beginnt bei einem Schritt oder beim Maximum, falls dieses kleiner ist. Standardmäßig reicht er von 10 bis 240 Minuten in 10-Minuten-Schritten. Du kannst weiterhin ab 1 Minute eingeben. Bestehende Karten mit Minimum null verwenden **Automatisch**.

Ein positives Minimum gilt für Regler und Eingaben. Bei Minimum 5, Schrittweite 10 und Maximum 32 bietet der Regler 5, 15, 25 und 32 Minuten an. Gleiche Grenzen legen die Dauer fest und deaktivieren die Felder für die Anfangsdauer. Tippe auf eine Zahl, um sie zu markieren und eine genaue Dauer einzugeben, beispielsweise **1 h 25 min**. Mit **↑** und **↓** änderst du das aktive Feld um eine Stunde beziehungsweise Minute. **Weiter** oder **Enter** wechselt von den Stunden zu den Minuten. Eingegebene Werte dürfen zwischen Reglerschritten liegen. Eine Dauer von null oder außerhalb der Grenzen verhindert die manuelle und automatische Anwendung.

Bei einem Sollwert von 21 °C und einer Schrittweite von 0,5 °C schlägt **+** beispielsweise 21,5 °C vor. Bei einem Bereich von 20–24 °C schlägt **+** am unteren Sollwert einen Bereich von 20,5–24 °C vor. Die Tasten beachten Schrittweite und Grenzen des Thermostats. Eine laufende temporäre Anpassung bearbeitest du über deren Statusanzeige. Mit der quadratischen Stopp-Taste an derselben Anzeige beendest du sie direkt.

Wähle den Namen oder die Endzeit einer aktiven Pause der Alltagskarte, um ihren Dialog zu öffnen. Das rote Quadrat beendet die karteneigene Pause oder führt eine manuelle Anpassung zur Automatik zurück. Pausen anderer Automationen bleiben bestehen. Solange eine weitere Pause aktiv ist, bleibt die Anzeige sichtbar.

Öffne unter **Steuerung und Verhalten** den **Thermostatmodus** und wähle die **Modusanzeige**.

- **Neben der Steuerung** zeigt den aktuellen Modus neben **Steuerung**. Dies ist der Standard für neue und bestehende Karten. Ein Pfeil zeigt an, wenn du die Auswahl öffnen kannst.
- **Als Symbol** zeigt den Modus neben den Messwerten. Tippe auf das Symbol oder zeige darauf, um Modus und gemeldete Aktivität zu sehen. Verschiebe es unter **Anordnung der Informationen**. Die Karte merkt sich die Position beim Wechsel der Anzeige.
- **Ausgeblendet** entfernt den Modus aus der Hauptansicht. Die Karte meldet weiterhin, wenn das Thermostat ausgeschaltet, nicht verfügbar oder extern gesteuert ist.

Ohne Modusauswahl zentriert die Karte die übrige Schaltfläche und lässt die Steuerungszeile ganz weg, wenn es keine Aktionen gibt. Die Anzeige ändert deine Rechte nicht. Wähle direkt darunter die **Steuerungsrechte**.

- **Nur ansehen** (`everyday_mode_control: view`) zeigt Messwerte und Status. Die Karte kann weder Temperatur noch Modus ändern und keine Anpassung starten oder beenden.
- **Nur Temperatur** (`everyday_mode_control: temperature`) erlaubt Sollwertänderungen im laufenden Modus über die eingestellten Temperaturtasten, einschließlich Schnellanpassung und ∞. Die Anpassungsregel des Thermostats gilt weiterhin. Tippe bei ausgeschaltetem Thermostat auf eine gesperrte Temperaturtaste, um Hilfe zu erhalten. In einer Raumgruppe müssen alle Mitglieder eingeschaltet und im selben Modus sein. Die Karte blendet Moduswechsel, Pause und eigene Skripte aus. Nach einer Temperaturanpassung übernimmt wieder der Zeitplan und kann den Modus ändern.
- **Volle Steuerung** (Standard, `everyday_mode_control: change`) bietet **Erlaubte Modi je Thermostat**. Entferne die Häkchen der auszuschließenden Modi. Thermostate einer Raumgruppe teilen diese Einstellungen. Beim Wechsel der Rechte bleiben die Ausschlüsse für die Rückkehr zur vollen Steuerung gespeichert.

Bestehende Karten mit `everyday_mode_control: show` behalten das bisherige Verhalten. **Nur anzeigen (bisherige Einstellung)** sperrt Moduswechsel und neue temporäre Anpassungen. Direkte Temperaturänderungen können weiterhin möglich sein. **Nur ansehen** deaktiviert auch diese. Die Einstellungen gelten nur für diese Karte. Andere Home-Assistant-Bedienelemente bleiben unabhängig.

Bei voller Steuerung gilt dieselbe Auswahl auch für die temporäre Anpassung und ihren Zugriff über **+** und **−**. Bei eingeschränkten Modi braucht die Anpassung einen erlaubten Modus. Ist der aktuelle Modus ausgeschlossen, zeigt die Karte ihn weiterhin an. Wähle einen erlaubten Modus im Dialog für die temporäre Anpassung. Ist **Aus** ausgeschlossen, ändert die Pause den Thermostatmodus nicht. Benutzerdefinierte Skripte werden bei Moduseinschränkungen ausgeblendet, da sie den Modus selbst ändern können. Nach einer Pause, einer Anpassung oder bei Rückkehr zum Automatikmodus kann der aktive Zeitplan weiterhin wiederhergestellt werden.

Wählst du bei **Automatisch beibehalten** in der Modusauswahl einen anderen Modus, zeigt Velair, wie du zu **Manuelle Anpassung** wechselst oder die Regel unter **Externe Anpassungen** änderst. Der aktuelle Modus bleibt aktiv. Für einen befristeten Moduswechsel bei dieser Regel öffnest du **Temporäre Anpassung** und wählst dort einen unterstützten Modus und eine Dauer. Erlaubt die Regel Anpassungen, öffnet die Wahl eines Heiz- oder Kühlmodus im automatischen Betrieb einen befristeten Wechsel. Sein Titel nennt den gewählten Modus, und die Vorschau zeigt, wann der Zeitplan fortgesetzt wird. In einer Raumgruppe wirken manuelle Anpassungen über die Gruppensteuerung. Die Messwerte stammen vom ausgewählten Thermostat.

Die Zeitleiste zeigt den heute wirksamen Zeitplan. Eine Hand auf einem einfarbig goldenen Block markiert eine manuelle Anpassung. Ein gestreifter Block mit Pausensymbol kennzeichnet einen pausierten Zeitplan. Eine unbefristete Änderung beginnt bei der Aktivierung und gilt über Mitternacht hinaus bis zur Fortsetzung. **∞** und **Bis zur Fortsetzung** unterscheiden sie von einer befristeten Änderung. Wähle einen Block, um Beginn und Ende zu sehen. Auch schmale Blöcke behalten ihr Symbol.

Öffne **Zeitplan**, um Zeitleiste und nächstes Ereignis getrennt einzustellen. Deaktiviere **Aktuelle Uhrzeit anzeigen**, um die Zeitmarkierung und ihre Beschriftung auszublenden. Sie ist standardmäßig sichtbar. Unter **Beschriftung der Zeitblöcke** stehen **Temperatur**, **Modus** und **Temperatur und Modus** zur Wahl. In schmalen Blöcken hat der Sollwert Vorrang, wenn beides angezeigt wird. Blöcke ohne Sollwert zeigen ihre Aktion an. Wähle einen Block aus, um Zeitraum, Aktion, gegebenenfalls HVAC-Modus und vorhandene Sollwerte zu sehen. Passt die Temperatur nicht vollständig hinein, wird die Beschriftung ausgeblendet. Tippe auf den Block, um den vollständigen Wert zu sehen.

Wähle unter **Zeitleistenfarben** für diese Karte **Nach Preset** oder **Nach Temperatur**. Bei neuen Karten ist **Nach Preset** voreingestellt. Ein Block verwendet die [Farbe seines Klima-Presets](linked-schedules.de.md#block-presets), sofern sie festgelegt ist. Andernfalls gelten die üblichen Velair-Farben. **Nach Temperatur** verwendet die Bereichsfarben dieser Karte. Karten mit bereits aktivierten Temperaturbereichen verwenden diese weiter. Beim Wechsel zu **Nach Preset** bleiben die gespeicherten Bereiche erhalten.

Öffne bei **Nach Temperatur** die **Temperaturbereiche**, um bis zu 12 Bereichen Farben zuzuweisen. Benachbarte Bereiche teilen sich eine Grenze. Ein Sollwert genau auf der Grenze gehört zum unteren Bereich. Bei einer Grenze von 17 °C erhält 17 °C also die Farbe des unteren Bereichs, 17,5 °C die nächste Farbe. **Bereich hinzufügen** teilt einen bestehenden Bereich an einer neuen Grenze. Beim Entfernen siehst du vor der Bestätigung den zusammengeführten Bereich und seine Farbe. Wähle je Bereich eine Farbe. Das Muster neben der Farbauswahl zeigt Umrandung und Füllung im aktiven Design. Zeitplanblöcke und temporäre Anpassungen verwenden dieselben Temperaturbereiche. Ein Sollwertpaar übernimmt die Bereichsfarbe, wenn beide Werte in diesem Bereich liegen. Der Blitz kennzeichnet eine temporäre Anpassung. Manuelle Anpassungen und Pausen behalten ihre üblichen Farben.

Die Zusammenfassung zeigt das Ende einer befristeten Übersteuerung und, sofern Velair das bestimmen kann, welche Einstellung dann voraussichtlich angewendet wird.

<a id="styling-everyday-with-card-mod"></a>
#### Alltagsansicht mit card-mod gestalten

Du kannst Schrift und Farben einer einzelnen Karte in der Alltagsansicht ändern, ohne das Dashboard-Theme anzupassen. Installiere und lade [card-mod](https://github.com/thomasloven/lovelace-card-mod) in Home Assistant, um die Beispiele zu nutzen. Velair selbst funktioniert auch ohne diese Erweiterung.

**Messwerte auf dem Smartphone besser lesen.** Öffne den Code-Editor der Karte. Kopiere bei einer vorhandenen Karte nur den Abschnitt `card_mod` mit derselben Einrückung wie `view`. Ersetze bei einer neuen Karte `climate.living_room` durch dein Thermostat.

```yaml
type: custom:velair-card
view: climate-everyday
entities:
  - climate.living_room
card_mod:
  style: |
    ha-card {
      --velair-everyday-reading-size: 1.125rem;
      --velair-everyday-target-size: clamp(28px, 10cqi, 42px);
      --velair-everyday-target-weight: 500;
    }
```

So werden die aktuellen Messwerte größer und die Solltemperatur dünner dargestellt. `10cqi` entspricht 10 % der Innenbreite der Karte. `clamp()` begrenzt das Ergebnis auf 28 bis 42 Pixel. Lass bei einem Thermostat mit zwei Sollwerten zunächst `target-size` weg, damit Velair die kompaktere Bereichsanzeige beibehält.

**Farben an das Dashboard anpassen.** Lege für jede Aktivität eine feste Farbe fest und lass Home Assistant beim Themewechsel die Aktionsfarbe auswählen.

```yaml
card_mod:
  style: |
    ha-card {
      --velair-everyday-heat-color: #df7139;
      --velair-everyday-cool-color: #378bd5;
      --velair-everyday-accent-color: var(--primary-color);
    }
```

Um beide Beispiele zu kombinieren, füge die Farbzeilen in den ersten Block `ha-card { ... }` ein. Verwende pro Karte nur einen Schlüssel `card_mod`. Füge die folgenden Variablen genauso hinzu und beende jede Zeile mit einem Semikolon. Entferne eine Zeile, um den Standardwert wiederherzustellen. Prüfe nach Änderungen der Schriftgrößen oder Farben die schmalste Dashboard-Spalte sowie helle und dunkle Themes.

| Variable | Wirkung |
| --- | --- |
| `--velair-everyday-name-size` | Schriftgröße der Raumüberschrift oder der Namen in der Thermostatauswahl |
| `--velair-everyday-name-weight` | Schriftstärke dieser Namen |
| `--velair-everyday-target-size` | Größe der Solltemperatur einschließlich beider Werte eines Bereichs. Die Einheit skaliert mit |
| `--velair-everyday-target-weight` | Schriftstärke der Solltemperatur und ihrer Einheit |
| `--velair-everyday-target-color` | Normale Textfarbe der Solltemperatur. Die Vorschau der Schnellanpassung verwendet die Farbe der temporären Anpassung |
| `--velair-everyday-reading-size` | Größe von aktueller Temperatur, Luftfeuchtigkeit und Anzeigen in den Informationszeilen |
| `--velair-everyday-heat-color` | Schein beim Heizen, Aktivitätspunkte, Heizungs- und Temperatursymbole |
| `--velair-everyday-cool-color` | Schein beim Kühlen, Aktivitätspunkte, Kühlungs- und Feuchtigkeitssymbole |
| `--velair-everyday-boost-color` | Anzeigen der temporären Anpassung, Vorschau der Schnellanpassung, Schieberegler, Countdown und Standardfarbe temporärer Anpassungen in der Zeitleiste |
| `--velair-everyday-accent-color` | Hervorhebung von Aktionen wie die Tönung der Taste **Anwenden** und das Symbol für das nächste Ereignis |

Verwende für Größen CSS-Längen wie `18px` oder `1.125rem`, für Schriftstärken Zahlen ohne Einheit wie `400` oder `700` und für Farben CSS-Farben oder Theme-Variablen. Velair mischt den Schein und die Tastenhintergründe mit der Kartenfarbe. Die Zeitleiste behält Farben bei, die über ein Preset oder einen Temperaturbereich festgelegt wurden.

<a id="climate-status-and-control-card"></a>
### Karte für Klimastatus und Steuerung

Wähle im Karteneditor **Klimagerät: Technische Ansicht** oder verwende `view: climate` für eine kompakte Karte einer einzelnen von Velair verwalteten `climate.*`-Entität. Sie folgt dem aktiven Home-Assistant-Theme über dessen Farb- und Oberflächenvariablen und passt sich an helle und dunkle Themes sowie Mobil-, Tablet- und Desktopansichten an.

Die Karte kombiniert vom Gerät gemeldete Temperatur, Luftfeuchtigkeit, HVAC-Modus und `hvac_action` mit Velairs aktueller Steuerungsverantwortung und Laufzeitdaten. Sie verwendet dieselbe wirksame Tageszeitleiste, dasselbe Profilsymbol und dieselbe Profilfarbe wie die Übersicht. Modus-, Profil-, Komfort-, Room-Assist- und Vorkonditionierungsinformationen erscheinen nur, wenn sie konfiguriert und relevant sind. Eine extern ausgeführte Klimaentität zeigt Anbieter und Veröffentlichungsstatus statt rein lokaler Velair-Funktionen oder klimabezogener Aktionen. Die optionale einmalige Rückkehraktion steuert den Haushalt unabhängig davon, wer die ausgewählte Klimaentität steuert.

Bei einem Gruppenmitglied zeigt die Karte weiterhin die eigenen Messwerte und den individuellen Komfort des Thermostats an, verwendet aber die gemeinsamen Steuerungen und den gemeinsamen Zeitplan. Temperatursteuerungen beachten die gemeinsamen Gruppengrenzen. Eine dritte Kopfzeile zeigt Gruppensymbol, Namen und Informationsschaltfläche unter dem bisherigen Status, ohne die Ausrichtung des Modussymbols zu verändern. Die Hilfe erklärt gemeinsame Aktionen und listet die Mitglieder auf. **Gruppe anzeigen** ist standardmäßig aktiviert (`climate_show_group: true`), unabhängig von der Anzeige des Thermostatnamens. Das Ausschalten blendet nur diesen Kontext aus. Thermostate ohne Gruppe zeigen auch bei aktivierter Option keine Gruppenzeile.

Die Karten Übersicht, Heutiger Zeitverlauf und Zonenübersicht beschränken einen einzelnen Mitgliederfilter weiterhin auf dieses Thermostat. Bei Auswahl einer Gruppe werden alle Mitglieder einbezogen.

```yaml
type: custom:velair-card
view: climate
selected_entity: climate.living_room
climate_name: Living room
climate_humidity_entity: sensor.living_room_humidity
climate_outdoor_temperature_entity: sensor.outdoor_temperature
climate_window_entities:
  - binary_sensor.living_room_window
  - binary_sensor.patio_door
climate_window_display: grouped
climate_room_assist_display: both
climate_preconditioning_display: both
climate_show_group: true
climate_show_control_mode: true
climate_show_target_control: true
climate_show_hvac_mode_control: true
climate_show_native_climate_link: true
climate_actions:
  - type: boost
  - type: pause
    placement: more
  - type: planned-return
    enabled: true
  - type: script
    name: Ventilate room
    script: script.ventilate_living_room
    icon: mdi:window-open-variant
    color: "#03a9f4"
    confirmation: true
    placement: auto
```

Die Klimasteuerungsfläche kombiniert geordnete Schnellaktionen mit einer unabhängig konfigurierbaren Automatisch/Manuell-Auswahl nach demselben Verantwortungsmodell wie die Übersicht. Der untere Bereich bündelt HVAC-Modus, aktuellen Sollwert bei eingeschalteter Klimaentität und den Link zum nativen Home-Assistant-Klimadialog. Jeder veröffentlichte HVAC-Modus erscheint mit Symbol. Direkte Änderungen bleiben schreibgeschützt, solange Velair den aktiven Zeitplan steuert: Wähle zuerst **Manuell**, warte die Bestätigung der manuellen Anpassung ab und verwende anschließend Sollwert- und Modusbedienelemente. **Automatisch** setzt die Zeitplanung fort.
Temporäre Anpassungen, unabhängige Pausen, gestoppte und nicht verfügbare Zustände verhindern direkte Bearbeitung und zeigen eine Erklärung. Die interne Pause der manuellen Anpassung selbst blockiert diese Bedienelemente nicht. Extern ausgeführte Zonen behalten den nativen Home-Assistant-Link; eine aktivierte einmalige Rückkehraktion kann weiterhin die Haushalts-Abwesenheitsbedienelemente öffnen.

Einzelne Sollwerte und kompatible native Bereiche werden unterstützt, einschließlich Heizen, Kühlen und Auto bei Entitäten, die nur zwei Sollwerte akzeptieren. Bereichsänderungen senden beide Grenzen gemeinsam. Velair verwendet die von der Klimaentität veröffentlichten `min_temp`, `max_temp` und `hvac_modes`. Sollwertänderungen verwenden `target_temp_step`, sofern veröffentlicht. Verschwindet das Attribut, gilt die zuletzt gemeldete gültige Schrittweite weiter, damit vorhandene Dezimalsollwerte gültig bleiben. Danach folgt der manuelle Zonen-Fallback aus den Einstellungen, schließlich `1`, wenn nie eine Schrittweite gemeldet oder konfiguriert wurde. Velair erfindet keine HVAC-Modi.

Vor der geordneten Aktionsliste erstellte Karten verwendeten `climate_show_boost_action`, `climate_show_pause_action` und `climate_custom_actions`. Velair liest diese älteren Felder weiterhin. Der visuelle Editor schreibt bei Änderung der Aktionsliste `climate_actions`.

**Einmalige Rückkehr** ist eine weitere von Velair bereitgestellte Aktion. Sie unterstützt dieselben Sichtbarkeits-, Namensausblendungs- und Automatisch/Mehr-Platzierungsoptionen wie temporäre Anpassung und Pause. Der Editor listet bereitgestellte Aktionen zuerst auf: temporäre Anpassung, Pause und einmalige Rückkehr, auch ausgeblendete Aktionen. Die einmalige Rückkehr verwendet zur Unterscheidung von Pause einen violetten Akzent. Öffnen ersetzt den unteren Steuerungsbereich durch das kompakte Abwesenheitsformular oder die Zeitleiste und Bedienelemente der aktuellen Episode. Das X schließt den Bereich und zeigt wieder die Klimasteuerung; eine aktive Abwesenheit wird dadurch nicht abgebrochen. Nicht gespeicherte Ankunftsänderungen erfordern vor dem Schließen eine Bestätigung; eine laufende Aktion muss zuerst abgeschlossen werden. Abwesenheitseinstellungen und Auswirkungen gelten für den ganzen Haushalt, nicht nur die ausgewählte Klimaentität.

Die Bereiche für temporäre Anpassung, Pause und einmalige Rückkehr schließen wie die normalen Thermostatbedienelemente an Rand und Oberfläche der Werkzeugleiste an. Direkte reine Symbolaktionen behalten ihre kompakte Breite und zentrieren ihr Symbol. Beim Öffnen eines Bereichs kommt Platz für dessen Schließsymbol hinzu.

Vorhandene Karten behalten diese Aktion ausgeblendet, bis sie ausdrücklich aktiviert wird. Über die Home-Assistant-Kartenauswahl neu erstellte Karten haben sie in der anfänglichen Aktionsliste aktiviert. Das gilt auch, wenn die Ansicht dieser neuen Karte auf `climate` geändert wird. Eine YAML-Karte ohne `planned-return`-Aktion blendet sie aus. Aktiviere sie im visuellen Editor oder füge die oben gezeigte Aktion hinzu.

Der Editor belässt bereitgestellte Aktionen in ihrem festen Abschnitt und bietet Sortierbedienelemente für benutzerdefinierte Aktionen. Öffnen des Editors sortiert die gespeicherte Dashboard-Aktionsliste nicht um.

Standardmäßig verwenden aktuelle Luftfeuchtigkeit und Verlaufslink die Attribute der gewählten Klimaentität. Mit `climate_humidity_entity` verwende stattdessen Live-Wert und nativen Home-Assistant-Verlauf eines eigenen Luftfeuchtigkeitssensors. Velair leitet diese Zuordnung nicht selbst ab, da Home-Assistant-Integrationen sie nicht einheitlich veröffentlichen.

Außentemperatur- und Fensterentitäten sind optionaler Dashboard-Kontext. Die Karte entdeckt, verwaltet oder automatisiert sie nicht. Fensterzustände dienen ausschließlich der Information, auch wenn eine separate Automatisierung oder der [Fenster-Blueprint](blueprints/pause-zone-for-open-windows.de.md) diese Entitäten verwendet. Setze `climate_window_display` auf `grouped` oder `individual`. Der visuelle Editor bietet separate Kontrollkästchen für Außenmesswert und Fenster und zeigt den jeweiligen Bereich erst nach Auswahl einer Entität.
Die gesamte Überschrift des aktuellen Zustands klappt den geöffneten Bereich ein. Kompakte Messwerte und Kontext verwenden umbrechende Chips statt horizontalem Scrollen, sodass jeder aktivierte Sensor auch bei geringer Breite sichtbar bleibt. Eine verfügbare Komfortbewertung erscheint als eigene beschreibende Zeile unter der eingeklappten Überschrift mit Zustand, passendem Komforthinweis, Symbol und Zustandsfarbe. Der Karteneditor kann aktivierte abgeleitete Komfortwerte ebenfalls dort zeigen; andernfalls bleiben sie im aufgeklappten Bereich. Bei nicht verfügbarer Bewertung entfällt die Komfortzeile. Das Aufklappelement bleibt fest stehen, während die Chips so viele kompakte Zeilen verwenden, wie die Kartenbreite erfordert. Dieser Anzeigezustand gilt nur für die laufende Kartensitzung.
Der aktuelle Zustand beginnt standardmäßig eingeklappt. Der visuelle Editor kann stattdessen einen aufgeklappten Start wählen; manuelles Ein- und Aufklappen bleibt möglich.

Der visuelle Editor folgt derselben Reihenfolge wie die Karte. Er kann Zustandsleiste, Klimaname, Betriebszustand, einzelne Thermostatbedienelemente und Aktionen, aktuelle Temperatur, Luftfeuchtigkeit, Außenwert, Fenster, Komfort, optionale Komfortwerte in der eingeklappten Ansicht, Zeitleiste, Room Assist und Vorkonditionierung unabhängig ausblenden. Der Klimaname lässt sich durch eine nur für die Karte geltende Beschriftung ersetzen, auch eine leere, und auf den aktuellen Entitäts-Anzeigenamen zurücksetzen. Sind alle Elemente des aktuellen Zustands deaktiviert, entfällt der gesamte Bereich. Nicht angegebene Sichtbarkeitswerte bedeuten sichtbar, damit bestehende Karten ihr Aussehen behalten.
Jeder sichtbare aktuelle Temperatur- oder Luftfeuchtigkeitswert besitzt einen kompakten Link zum nativen Home-Assistant-Verlauf seiner Quelle. Mit dem Wert entfällt auch der Link. Jede Konfigurationskategorie lässt sich einklappen; einzelne eigene Skriptaktionen bleiben eingeklappt, bis sie bearbeitet werden müssen. Das hält den Editor auf schmalen Bildschirmen handhabbar. Ein anderes Skript zu wählen aktualisiert den Aktionsnamen aus dessen Entität; danach ist er erneut anpassbar. Der Velair-Link im Kopfbereich bleibt immer vorhanden, damit die Karte erkennbar ist und ein einheitlicher Weg zur Integration besteht. Jede direkte Aktion kann ihren sichtbaren Namen ausblenden und auf einen Symbolbutton reduziert werden. Zugängliche Beschriftung und vollständiger Name im Menü **Mehr** bleiben erhalten.

Schnellaktionen teilen sich die obere Steuerungszeile mit der Automatisch/Manuell-Auswahl, bleiben aber in einer eigenen Gruppe am gegenüberliegenden Ende dieser Zeile, bei jeder Kartenbreite. Überschreiten ihre Beschriftungen den Platz, behalten die vollständigen Texte ihre natürliche Breite; die Gruppe scrollt horizontal statt umzubrechen oder zu kürzen. Temporäre Anpassung oder Pause ersetzen den normalen Thermostatbereich an derselben Stelle. **Abbrechen** oder ein erneuter Druck auf die gewählte Aktion stellt die normalen Bedienelemente wieder her.
Die native Scrollleiste bleibt verborgen. Bei Überlauf erscheinen Richtungsbedienelemente in festen äußeren Plätzen nur, solange weitere Aktionen außerhalb des sichtbaren Bereichs liegen. Sie überdecken oder verändern die Aktionszeile nicht; passen alle Aktionen, entfallen diese Plätze vollständig. Die Zeile unterstützt Wischen und Ziehen mit Maus oder Stift, ohne die zum Beginn des Ziehens verwendete Aktion auszuführen. Skriptaktionen bestätigen angenommene Ausführung oder Fehler kurz direkt am Button; eine offene temporäre Anpassung oder Pause zeigt ein Schließsymbol.

Der Klimakopf verwendet die aktuelle Betriebsaktivität als vorrangiges visuelles Signal und bündelt Aktivität, Ausführungsquelle und HVAC-Modus unter dem Klimanamen. Eine kompakte Velair-Kennung verlinkt zum Hauptpanel und zeigt Projektname und Autor bei jeder Breite auf zwei Zeilen.

Zeitleiste und Room Assist verwenden die zugehörigen Velair-Grafiken, einschließlich horizontalem Scrollen auf schmalen Bildschirmen. `climate_room_assist_display` kann `text`, `chart` oder `both` sein: kurze Laufzeiterklärung, Temperaturgrafik oder beides. Der Room-Assist-Zustand bleibt stets neben dem Titel; eine aktivierte Erklärung nutzt eine zweite Zeile. Nur Ansichten mit Grafik lassen sich einklappen. Reiner Text bleibt sichtbar und erhält kein irreführendes Aufklappelement.

Angenommene Rückkehrvorbereitung wird getrennt von Wochenvorbereitung mit Raumstatus, geschätztem Beginn, Ankunftsziel und Grund angezeigt. Diese Details beschreiben gespeicherte Rückkehr und aktuelle Steuerungsabsicht, keinen bestätigten Gerätebetrieb. Eingebettete Einmalige-Rückkehr-Aktionen zeigen nur den geeigneten Punkt des ausgewählten Geräts, ohne Vorbereitungskennzeichnungen, behalten aber Namen und geschätzten Beginn in der Legende. Ohne aktuellen Punkt ersetzt ein kurzer Status-/Grundhinweis die Zeitleiste. Gespeicherte Ankunft bleibt bearbeitbar und Abbruch verfügbar; diese Aktionen wirken weiterhin auf den Haushalt. Die Zeitleiste misst Zeit bis Ankunft, keinen thermischen Fortschritt.

`climate_preconditioning_display` folgt demselben Modell `text`, `chart` oder `both`. Die Überschrift zeigt weiter den geplanten oder aktiven Zustand; die optionale zweite Zeile nennt Sollwert und berechneten Start. Reine Grafikansicht behält nur den Zustand über der aufklappbaren Vorschau. Beide Grafikbereiche beginnen eingeklappt, sofern nichts anderes konfiguriert ist. Die Option für den Anfangszustand erscheint im visuellen Editor nur bei gewählter Grafik. Zeitleistentitel, aktives Profil und aktiver Modus behalten eigene Sichtbarkeitsoptionen; Modus- und Profilchips verwenden eine geringere kartenspezifische Höhe. Manuelles Aufklappen bleibt lokal in der laufenden Kartensitzung.

Die temporäre Anpassung öffnet ein Kartenformular für einen absoluten Sollwert oder Bereich und die von der Klimaentität unterstützten Optionen: Dauer, HVAC-Modus, Lüfter, Preset, Schwenken, horizontales Schwenken und Luftfeuchtigkeit. Unter **Pausieren** wählst du eine befristete oder unbefristete Dauer und eine [Aktion für die Zonenpause](#velairpause_zone). Du kannst das Klimagerät unverändert lassen, ausgeschaltet halten oder einmal ausschalten und externe Anpassungen zulassen. Die Karte bietet kein Feld für `pause_id`, die Kennung für Pausengründe von Automationen. Könnte eine Pause einen anderen Verantwortlichen oder Grund besitzen, öffnet die Karte Velair, statt Gründe stillschweigend zu löschen. Manuelle Steuerung kann aus der Karte zur automatischen Steuerung zurückkehren.
Diese lokalen Aktionen werden für extern ausgeführte Zonen nie gezeigt. Temporäre Anpassung und Pause/Fortsetzen lassen sich unabhängig ausblenden und in derselben geordneten Aktionsliste wie Skriptlinks verschieben. Verhalten, Beschriftungen, Symbole und Formulare liefert Velair; sie sind nicht anpassbar.

Die Aktionsliste kann auch selbst ausgewählte Home-Assistant-Entitäten `script.*` enthalten. Jeder Link besitzt einen kartenspezifischen Namen, ein MDI-Symbol, eine Farbe und optional eine Bestätigung. Velair speichert nur diese Darstellungseinstellungen in der Lovelace-Karte und startet die gewählte Entität über `script.turn_on`. Skript, Berechtigungen und Aktionen verbleiben bei Home Assistant. Die Karte akzeptiert kein beliebiges JavaScript, Templates, Dienstdaten oder eingebettete Aktionsfolgen. Skriptlinks müssen daher ohne erforderliche Eingabefelder ausführbar sein. Definiere nötige Werte im Home-Assistant-Skript oder hinterlege dort Standardwerte.
Jede Aktion kann `placement: auto` oder `placement: more` verwenden. Automatische Aktionen belegen die ersten drei verfügbaren direkten Plätze und wandern bei voller Belegung nach **Mehr**. Mit `more` zugewiesene Aktionen bleiben unabhängig von ihrer Listenposition immer in diesem Menü. Die Grenze von drei Plätzen ist fest und keine weitere Anzeigeeinstellung. **Mehr** entfällt, wenn es keine Aktionen enthält. **Velair öffnen** bleibt sein fester letzter Eintrag und lässt das Menü allein nicht erscheinen. Skriptlinks bleiben bei extern ausgeführten Zonen verfügbar, da sie unabhängige Home-Assistant-Aktionen sind. Velair-spezifische Aktionen behalten ihre üblichen Einschränkungen bezüglich Steuerungsverantwortung und Verfügbarkeit.

Die dünne Linie oben kennzeichnet den Betriebszustand, keinen Fortschritt. Heizen und Vorheizen verwenden einen warmen, Kühlen einen kühlen Akzent; Trocknen und Lüften bleiben gleichmäßig. Leerlauf ist eine abgeschwächte Darstellung des aktiven Modus, Aus neutral, Nicht verfügbar eine unterbrochene Fehlerdarstellung. Bewegung weist kurz auf einen Zustandswechsel hin und entfällt bei gewünschter reduzierter Bewegung. Der HVAC-Modus `off` hat Vorrang vor einer veralteten Aktivität `idle`: Die Karte zeigt **Aus** mit Ein-/Aus-Symbol. Leerlauf bei weiterhin aktivem Modus verwendet ein neutrales Thermostatsymbol und ähnelt keiner Velair-Pause.

Zonenbezogene Lovelace-Karten können die angezeigten Thermostate begrenzen. Das ist nur ein Dashboard-Anzeigefilter und ändert weder gespeicherte Zeitpläne noch das Zeitplanerverhalten. Globale Karten wie `overview-status` und `active-setup` zeigen im Editor keine Thermostat- oder Wochentagsauswahl, da sie nicht einem einzelnen Thermostat oder Zeitplaneditor zugeordnet sind.

Füge `view: active-setup` unabhängig von der Zeitplanstatuskarte hinzu. Im visuellen Editor oder mit `active_setup_controls` wähle, ob die aktive Konfiguration `modes`, `profiles` oder `both` ändern kann:

```yaml
type: custom:velair-card
view: active-setup
active_setup_controls: profiles
```

Standard ist <code>both</code>; jede Variante zeigt **Basis** und **Ausnahmen** mit tatsächlicher Modus-/Profil-/Standardidentität und Raumzahlen je Ausnahmegruppe. Basis und Typ stehen über dem Namen; lange Namen umbrechen auf Mobilgeräten und schmalen Karten. Die Basis zeigt außerdem die Zahl ihrer eingeschlossenen Zonen, die sie noch erben; Ausnahmen und Standardzonen außerhalb einer Profilbasis zählen nicht dazu. Eine Standardbasis umfasst alle Zonen. Dies beschreibt Auswahlabdeckung, keine Geräteaktivität.

**Verteilung im Haushalt** unter der Basis ist zunächst geschlossen. Die Beschriftung öffnet Balken und Legende; erneute Auswahl oder Escape schließt bei feststehender Überschrift. Der Balken umfasst alle verwalteten Zonen und nennt deren Gesamtzahl. Die kompakte Legende verwendet Profilfarben, kleine Symbole und rechtsbündige Zahlen. Ausnahmen stimmen mit der Liste überein, auch außerhalb der Basis. Nicht abgedeckte Zonen ohne Ausnahme bilden ein neutrales Standardsegment. Haushaltsgesamtzahl und Basisabdeckung bleiben getrennt. Ohne Zonen gibt es keinen Balken. Basisprofile stehen in der erweiterten Legende ohne separate Moduskomponentenliste. Breite Layouts geben Ausnahmen mehr Raum, schmale behalten die gestapelte Zusammenfassung.

Die ganze Ausnahmezeile öffnet ihre Räume darunter, während alle Ausnahmen sichtbar bleiben. Erneut wählen oder Escape schließt; Zeile und Zähler bleiben stehen, während Details nach unten wachsen. Eine andere Gruppe schließt die vorherige. Raumnamen fehlen in der kompakten Zusammenfassung, lange Listen scrollen intern. Diese Details sind in allen Varianten schreibgeschützt; Aktive Konfiguration hat kein separates Zonenmenü. Die reine Profilsteuerung behält Standardzeitpläne als Aktion. Direkte Profilauswahl ersetzt alle Basisprofile und setzt den nativen Modus auf Manuell. Nicht mehr umfasste Zonen kehren zu Standard zurück statt vorherige Moduseinstellungen zu behalten. Verwende für mehrere überschneidungsfreie Basisprofile einen Modus. Das Ebenensymbol wendet ein Profil nur auf seine konfigurierten Zonen als Ausnahmen an und erhält andere Räume. Siehe [Basis und Zonenausnahmen](climate-profiles.de.md#a-base-with-independent-zone-exceptions).

```yaml
type: custom:velair-card
view: preconditioning
entities:
  - climate.living_room
  - climate.bedroom
zone_order:
  - climate.bedroom
  - climate.living_room
```

Fehlt `entities`, zeigen zonenbezogene Karten alle von Velair verwalteten Thermostate.

Bei `view: sensors` kann der Karteneditor Ein-/Aus-Schalter, Raumsensorauswahl, Room-Assist-Totband, maximale Korrektur, Aktualisierungsverzögerung oder Live-Statusbereich ausblenden. So kann eine Dashboard-Karte rein zur Anzeige dienen oder kompakter sein.

Bei `view: comfort` kann der Editor die Karte auf ausgewählte Thermostate begrenzen und Konfigurationsbereich sowie Temperatur-, Luftfeuchtigkeits- und CO2-Grafik unabhängig ausblenden. Diese Dashboard-Anzeigeoptionen ändern weder Komforteinstellungen noch überwachte Sensoren, Schwellenwerte, Ereignisse oder erzeugte Home-Assistant-Entitäten.

```yaml
type: custom:velair-card
view: comfort
entities:
  - climate.living_room
show_comfort_configuration: false
show_comfort_temperature: true
show_comfort_humidity: false
show_comfort_co2: true
```

<a id="create-a-daily-schedule"></a>
## Einen Tageszeitplan erstellen

Beim Öffnen von **Zeitpläne** wählt Velair den aktuellen lokalen Wochentag. Die Auswahl bleibt beim Wechsel zwischen Thermostaten, Standard- und Profilzeitplänen oder bei aktualisierten Backend-Daten erhalten.

1. Wähle die zu konfigurierende Klimaentität.
2. Wähle eine **Tagesaufteilung** und dann einen Tag oder eine Tagesgruppe.
3. Wähle für unabhängige Blöcke **Eigener Zeitplan** oder eine Vorlage mit **Nur Zeiten** beziehungsweise **Zeiten und Einstellungen**. Für unabhängige Blöcke fahre wie folgt fort.
4. Füge einen Block hinzu.
5. Wähle die Startzeit.
6. Wähle einen HVAC-Modus oder belasse **Aktuellen Modus beibehalten**.
7. Gib eine Solltemperatur oder einen Bereich ein oder wähle Klimaoptionen ohne Sollwert.
8. Speichere.

Unter den zusätzlichen Einstellungen kann ein **Velair-Preset** die Klimakonfiguration liefern, während die Blockzeit unabhängig bleibt. Verknüpfte Tage folgen dem gewählten Vorlagenumfang. Lies vor der Wahl zwischen Kopieren und Verknüpfen die [vollständigen Regeln](linked-schedules.de.md) und [praktischen Haushaltsbeispiele](linked-schedule-examples.de.md).

Nach Auswahl eines ausdrücklichen HVAC-Modus außer Aus deaktiviert der kompakte Thermometerbutton in der Sollwertzelle die Temperatureingabe. Das graue Feld zeigt dann einen Strich. Der Block ruft ausschließlich `climate.set_hvac_mode` von Home Assistant auf, ohne einzelnen Sollwert oder Bereich. Das ist etwa bei `auto` nützlich, wenn Integration oder Gerät das eigene Programm fortsetzen sollen. Die Option steht aber für jeden von der Entität gemeldeten HVAC-Modus außer Aus bereit. Derselbe Button aktiviert die Eingabe wieder und stellt den vorherigen Sollwertentwurf her. Dieser muss gültig sein, bevor der Zeitplan gespeichert werden kann. Vorhandene Blöcke behalten ihr bisheriges Sollwertverhalten.

Reine Modusblöcke verwenden weder Vorkonditionierung noch Room Assist, da kein Temperatursollwert zum Erreichen oder Anpassen vorliegt. Optionale Klimaeinstellungen sind ebenfalls nicht verfügbar, damit die gespeicherte Aktion eine eindeutige HVAC-Modusänderung bleibt. Externe Zeitplananbieter müssen diese Aktion ausdrücklich unterstützen. Velair wandelt sie niemals in einen Temperaturblock um.

Um ein Gerätepreset oder eine andere Klimaoption ohne Solltemperatur zu planen, wähle die Option in den zusätzlichen Blockbedienelementen und deaktiviere die Sollwerteingabe. Der Block kann Preset, Lüfter, Schwenken, horizontales Schwenken und Zielluftfeuchtigkeit kombinieren. Er ruft nur die entsprechenden Home-Assistant-Klimadienste auf, sendet kein `climate.set_temperature`, ändert keinen HVAC-Modus und schaltet eine ausgeschaltete Klimaentität nicht ein. Mindestens eine unterstützte Option ist erforderlich. Direkte Änderungen dieser Optionen zwischen geplanten Ereignissen stellt Velair nicht sofort wieder her. Reine Optionsblöcke verwenden weder Vorkonditionierung noch Room Assist. Bei mehreren Bedienelementen erhält Home Assistant nacheinander separate Dienstaufrufe. Schlägt ein späterer Aufruf fehl, können frühere Optionen bereits geändert sein; Velair meldet die fehlgeschlagene Übertragung.

Beim Anwenden einer Vorlage oder eines Profils auf eine andere Klimaentität bleiben deren unterstützte Optionen erhalten. Bleibt bei einem reinen Optionsblock keine übrig, wird der Zielzeitplan abgewiesen, statt eine leere Aktion zu speichern.

Der Zeitplaneditor verwendet die Fähigkeiten der gewählten Klimaentität. Nicht unterstützte Modi werden nicht angeboten; Temperaturen sind auf deren Grenzen beschränkt.

In einem Temperaturblock sendet **Aktuellen Modus beibehalten** den Sollwert und gewählte Klimaoptionen, ohne bei eingeschaltetem Gerät einen anderen Modus anzufordern. Ist die Klimaentität aus, startet Velair sie im ersten unterstützten, zum Sollwert passenden Modus. Ein Keep-Block lässt sich speichern, wenn mindestens ein unterstützter Modus außer Aus zum Sollwerttyp passt. Das garantiert jedoch nicht, dass der beim Ausführen aktive Modus kompatibel ist. Kann dieser Modus den Sollwert nicht annehmen, schlägt die Übertragung fehl, ohne einen anderen Modus zu wählen.
Einige Integrationen melden ihre Unterstützung für einzelne Solltemperaturen erst nach Modusstart. Velair startet deshalb zuerst den kompatiblen Modus und überlässt gerätespezifische Fehler dem Home-Assistant-Dienst. Native Bereiche benötigen weiterhin ausdrücklich gemeldete Bereichsunterstützung. Velair wandelt weder einen einzelnen Sollwert in einen Bereich noch einen Bereich in einen einzelnen Sollwert um.

Wähle **Nur Temperatur** im Modusfeld eines Blocks, um seinen Sollwert zu aktualisieren, ohne Velair zum Einschalten oder zum HVAC-Moduswechsel aufzufordern. Ein ausgeschaltetes Klimagerät bleibt aus, wenn seine Integration Sollwertänderungen ausgeschaltet akzeptiert; ein laufendes behält seinen tatsächlichen Modus. Dies ist eine separate Auswahl: **Aktuellen Modus beibehalten**, explizite Modi und vorhandene Zeitpläne behalten ihr Verhalten. Solche Blöcke dürfen keine zusätzlichen Klimaoptionen wie Presets enthalten, weil diese Befehle den Betriebszustand ändern könnten.

Die Auswahl gilt während des ganzen aktiven Blocks, auch bei manuellen HVAC-Modusänderungen, Start, Fortsetzen und Übertragungswiederherstellung. Ein reiner HVAC-Moduswechsel startet keine Manuelle Anpassung; Temperaturänderungen folgen weiterhin der externen Änderungsrichtlinie. Room Assist und Frühvorbereitung arbeiten bei einem ausgeschalteten Nur-Temperatur-Gerät nicht. Nach externem Einschalten können sie mit dem tatsächlichen kompatiblen Modus fortsetzen. Eine ausdrückliche temporäre Anpassung bleibt ein separater Auftrag, der einschalten darf.

Die Unterstützung hängt von der Klimaintegration ab. Einige verbergen oder verweigern Sollwerte im ausgeschalteten Zustand oder schalten beim Empfang intern ein. Velair sendet für Nur-Temperatur-Blöcke keinen Moduswechsel und kein Einschalten als Ersatz. Fehlgeschlagene Aktualisierungen werden gemeldet; es schaltet nicht kurz ein, um den Sollwert zu setzen. Native Bereiche erfordern die entsprechende Bereichsfähigkeit. Externe Zeitplananbieter müssen diese Blockrichtlinie ausdrücklich unterstützen.

Gewählte Klimaoptionen bleiben im Editor in einer kompakten Zeile sichtbar. Öffne bei einem Block mit Optionen dessen Optionsbedienelement, um Sollwert (sofern vorhanden), HVAC-Modusbehandlung und gewählte Optionen zu sehen. Die Erklärung stellt auch klar, dass aus einer einzelnen Temperatur kein Bereich wird. Dies gilt für Zeitpläne, Profile und Vorlagen.
Der Editor warnt ohne Speichersperre, wenn ein früherer Block desselben Tages einen möglicherweise nicht zum Sollwerttyp passenden Modus wählt. Bestimmt kein früherer ausdrücklicher Modus- oder Ausschaltblock den Modus, verwendet der Hinweis den aktuellen Klimamodus. Da er sich vor Blockstart ändern kann, ist die Warnung bedingt.

Temperaturblöcke enthalten entweder eine einzelne Solltemperatur oder einen vollständigen unteren und oberen Bereich. Der Editor nutzt die veröffentlichten Fähigkeiten und erstellt neue `heat_cool`-Blöcke bei entsprechender Unterstützung standardmäßig als Bereich. Ein Bereich erscheint beispielsweise als `20–24 °C`. Velair erfindet keinen Bereich aus einer einzelnen Temperatur und weist unvollständige, vertauschte oder inkompatible Sollwerte vor dem Senden ab.

Entitäten, die nur Bereiche unterstützen, verwenden beide Grenzen in den gemeldeten Modi `heat`, `cool`, `auto` oder `heat_cool`. Der Editor bewahrt sie beim Wechsel zwischen kompatiblen Modi, **Aktuellen Modus beibehalten** und **Nur Temperatur**. Beide Grenzen dürfen gleich sein. Bei Entitäten mit beiden Formaten gilt die Modusrichtlinie aus den Einstellungen. Reine Bereichsentitäten verwenden Entfeuchten und Nur Lüfter weiterhin ohne Temperatur; bei gemischten Formaten bestimmt die Richtlinie das Format, wobei die Integration nicht unterstützte Vorgänge dennoch ablehnen kann.

Beibehalten startet eine ausgeschaltete reine Bereichsentität im ersten gemeldeten kompatiblen Modus. Ein bereits laufender inkompatibler Modus wird nicht durch einen Wechsel umgangen. Bei beiden Formaten bevorzugt ein Bereichsblock mit Beibehalten aus Aus weiterhin `heat_cool`. Nur Temperatur kann beide Grenzen bei ausgeschaltetem Gerät senden, wenn Bereichsunterstützung und ein kompatibler Klimamodus gemeldet sind, ohne einzuschalten oder den Modus zu ändern. Eine bekannte reine Bereichsentität akzeptiert auch ausgeschaltet kein Einzelziel.

Der Editor verwendet für diese Entitäten untere und obere Zieltemperatur. Das sind die beiden akzeptierten Werte; Velair unterstellt Auto nicht die automatische Heiz-/Kühlbandfunktion von `heat_cool`. Dieselben Prüfungen gelten für Profile, Presets, temporäre Anpassung sowie kopierte oder verknüpfte Vorlagen. Vorlagen und Presets folgen den Formaten ihrer möglichen Ziele; beim Anwenden prüft Velair jedes tatsächliche Ziel. Hat eine temporäre Anpassung keine brauchbaren aktuellen Grenzen, gib beide vor dem Anwenden ein.

Room Assist und adaptive Vorkonditionierung unterstützen native `heat_cool`-Bereiche sowie feste Heiz- oder Kühlbereiche mit gewähltem Referenzsollwert unter **Einstellungen → Klimageräte und Gruppen**. Ohne Auswahl gilt das nominelle Festmoduspaar zur geplanten Zeit, ohne Room-Assist-Verschiebung, Frühstart oder thermisches Lernen; geplante Rückkehr wendet es bei Ankunft an. Auto-Bereiche behalten diese Einschränkung.

Veröffentlicht die gewählte Klimaentität zusätzliche Bedienelemente, zeigt der Blockeditor diese ebenfalls. Eine Klimaanlage kann etwa Lüfter-, Preset-, Schwenk- und horizontalen Schwenkmodus sowie Luftfeuchtigkeit anbieten. Velair speichert und sendet ausschließlich unterstützte Optionen; nicht unterstützte werden weggelassen und nicht blind gesendet.

Bei **Aus** werden Sollwertfelder nicht verwendet, da der Block die Klimaentität ausschaltet.

**Tagesaufteilungen und mehrere Tage bearbeiten**

Jeder Standardzeitplan und jeder Klimazeitplan innerhalb eines Profils merkt seine eigene **Tagesaufteilung**. Wähle **Einzelne Tage**, **Wochentage / Wochenende** oder **Alle Tage** vor der Tagesauswahl. Bestehende Zeitpläne beginnen mit Einzelne Tage.

Alle Aufteilungen behalten dieselben sieben Zellen in deiner Wochenreihenfolge. Einzelne Tage wählt eine Zelle, Wochentage / Wochenende gemeinsam Montag–Freitag oder Samstag–Sonntag. Bei Sonntag zuerst wählt ein Klick auf Samstag auch Sonntag am anderen Streifenende. Alle Tage wählt die ganze Woche unabhängig von der geklickten Zelle. Benachbarte gewählte Zellen verbinden sich optisch, getrennte behalten ihre Position. Ein Klick auf die bereits gewählte Gruppe erhält den Entwurf.

Die Aufteilungsauswahl erhält vorhandene Blöcke. Speichere sie mit dem Standardzeitplan oder **Profil speichern**. Jede Zone kann anders aufgeteilt sein; Tagesvorlagen bleiben tägliche Blocklisten.

Bei identischen gespeicherten Konfigurationen bearbeitest du den gemeinsamen Zeitplan direkt. **Unterschiedliche Zeitpläne** lässt sonst Varianten prüfen und eine Grundlage ausdrücklich wählen. Gleiche Blöcke und Vorlagenlinks bilden eine Variante mit Tagesnamen. Jede Variante verwendet kompakte Übersichts-Zeitleisten mit Sollwert-/Modusbeschriftungen im farbigen Segment, ohne dauerhafte Blockliste darunter. Das Infosymbol öffnet alle Zeiten, Einstellungen und Verweise bei Hover, Tastaturfokus oder Tippen; diese Prüfung wählt keine Variante. Klick oder Tippen wählt eine Grundlage, Hintergrund und Rahmen markieren genau eine. Pfeiltasten, Leertaste und Eingabe funktionieren ebenfalls. Alle Varianten bleiben für eine andere Wahl vor dem Speichern sichtbar.

Bei **Alle Tage** oder **Wochentage / Wochenende** wähle zuerst eine Variante und speichere sie für die Gruppe: sieben Tage, fünf Wochentage oder zwei Wochenendtage. **Speichern** wendet sie direkt ohne zusätzliche Ersetzungsbestätigung an. Erst nach Erfolg öffnet sich der gemeinsame Blockeditor für weitere Änderungen. Fehler erhalten Auswahl und Vergleich für einen neuen Versuch. Leere Varianten zeigen **Keine eigenen Blöcke** ohne zusätzliche Nullzählung. Ihre Hilfe erklärt: Anwenden entfernt eigene Blöcke der gewählten Tage; ein leerer Tag schaltet nicht aus und Wochenkontinuität kann weitergelten. Die Darstellung passt auch mobil.

Eine Grundlagenwahl speichert noch nichts. **Speichern** bleibt ohne Grundlage deaktiviert und steht rechts unter dem Inhalt. Daneben nennt eine Zusammenfassung Quelltag und Zieltage. Speichern ersetzt die gewählten Tage durch diese Konfiguration; andere bleiben erhalten. Gleiche sichtbare Temperaturen bedeuten keine gleichen Konfigurationen bei unterschiedlichen Vorlagen-/Preset-Verweisen. Kompakte Abhängigkeitslabels nennen bei gleich aussehenden Varianten Vorlage und Umfang, Presetnamen oder unabhängige Konfiguration. Vollständige Verweise stehen in der Infohilfe.

Blöcke hinzufügen, entfernen oder verschieben, Vorlage anwenden, Linkumfang ändern und lösen betrifft beim Speichern alle gewählten Tage. Andere bleiben unverändert. **Als Vorlage speichern** speichert eine wiederverwendbare Tagesliste. Kopieren auf andere Geräte zielt auf dieselben Wochentage und erhält deren eigene Aufteilungen. Für Tagesklonen wechsle zu Einzelne Tage.

Die Gruppenzeitleiste zeigt gemeinsame bearbeitete Blöcke ohne separate Tagesvorschau oder tagesspezifisches übernommenes Segment. Einzelne Tage zeigt weiterhin Kontinuität vom Vortag. Wochenkontinuität des Zeitplaners bleibt unverändert; übernommene Blöcke werden nie in gespeicherte Blöcke kopiert. Gerätegrenzen werden je betroffenem Tag vor dem vollständigen Speichern validiert.

Aufteilungen überstehen Home-Assistant-Neustarts und portable Exporte. Ältere Exporte ohne Aufteilung und frühere benutzerdefinierte Aufteilungsverweise öffnen als Einzelne Tage und behalten alle Tagesblöcke und Vorlagenlinks.

<a id="target-format-by-climate-and-mode"></a>
## Sollwertformat je Klimaentität und Modus

Home Assistant meldet die Unterstützung einzelner Temperaturen und Bereiche, aber keine Kompatibilitätstabelle je HVAC-Modus. Unter **Einstellungen → Klimageräte und Gruppen** bietet jede Entität mit beiden Formaten **Modi mit zwei Sollwerten**. Die geschlossene Auswahl zeigt gewählte Modi; geöffnet kannst du einzelne Modi auswählen oder abwählen. Angeboten werden nur gemeldete Modi ohne Aus. Heizen/Kühlen ist anfangs gewählt, falls verfügbar; weitere Modi werden nicht automatisch gewählt. Eine leere Auswahl ist gültig. Entitäten mit nur einem Format verwenden es ohne Auswahl. Die Hilfe erläutert die Grenzen. Änderungen durchlaufen vor der Anwendung die Inkompatibilitätsprüfung.

Diese Einstellung bestimmt, wie Velair Ziele sendet; sie beweist nicht, dass das Gerät beide Werte akzeptiert oder nutzt. Die Integration kann Parameter ablehnen oder ignorieren. Velair meldet bekannte Inkompatibilitäten vor dem Speichern und empfangene Übermittlungsfehler. Es gibt weder automatischen Gerätetest noch probeweise Moduswechsel.

Für Modi mit zwei Sollwerten erscheint **Referenzsollwert** bei Heizen und Kühlen, auch bei reinen Bereichsgeräten. Wähle **Unterer Sollwert** oder **Oberer Sollwert** gemäß Gerätenutzung. **Nicht konfiguriert** erhält die Zeitplanübermittlung, deaktiviert aber Room Assist und adaptive Vorkonditionierung für diesen Festmodusbereich. Konfiguriere einmal pro Gerät und Modus; beide Funktionen teilen die im Backend gespeicherte, exportierte und importierte Auswahl. Ändern beendet veraltete Unterstützung und Lernbeobachtungen, ohne Zeitplantemperaturen oder Zielformat zu ändern.

Room Assist berechnet die Festmodushysterese um die Referenz und verschiebt beide Sollwerte gleich weit innerhalb der Gerätegrenzen. Vorkonditionierung prognostiziert und lernt anhand dieser Grenze in Modusrichtung und sendet das vollständige ursprüngliche Paar früh. `heat_cool` behält seine Bandregelung ohne Auswahl; `auto`-Bereiche bleiben für diese Funktionen ohne Unterstützung.

**Standard**, Zonen in **Profilen**, **Temporäre Anpassung** und die Klimasteuerung zeigen anhand dieser Richtlinie ein oder zwei Felder für einen expliziten Modus. Moduswechsel halten getrennte temporäre Entwürfe beider Formate vor. Die Rückkehr stellt die während dieser Bearbeitung eingegebenen Werte wieder her; fehlende Werte musst du ergänzen. Velair erfindet keinen Bereich und reduziert kein Paar auf einen Wert. Alternative Entwürfe werden nicht gespeichert und überstehen kein Neuladen.

**Aktuellen Modus beibehalten** und **Nur Temperatur** nennen keinen expliziten Modus. Kann das Gerät je nach Modus beide Formate verwenden, wähle das gewünschte Format in **Weitere Einstellungen** des Blocks. Der tatsächliche Modus wird bei der Ausführung erneut geprüft. Nur Temperatur aktiviert oder ändert den HVAC-Modus nicht.

<a id="formats-in-templates-and-presets"></a>
### Formate in Vorlagen und Presets

Für einen expliziten Modus berücksichtigt Velair verwaltete Entitäten, die ihn anbieten:

- Verwenden alle eine Temperatur, erscheint ein Feld.
- Verwenden alle zwei Sollwerte, erscheinen zwei Felder.
- Bei beiden Formaten wechselt die erste Aktion in **Weitere Einstellungen** zwischen **Zwei Sollwerte verwenden** und **Eine Temperatur verwenden**. Neue Blöcke beginnen mit einer Temperatur, Heizen/Kühlen mit zwei.
- Ohne kompatible Ziele oder bei unklaren Fähigkeiten bleibt die Wahl offen.

Beibehalten und Nur Temperatur berücksichtigen alle möglichen wirksamen Modi. Heizen/Kühlen erlaubt ebenfalls den Wechsel bei unterschiedlichen Zielformaten. Die Aktion liegt auf Desktop und Mobilgerät in der vorhandenen Einstellungstaste und fügt keine Spalte neben den Temperaturfeldern hinzu. Verknüpfte Preset-Werte bleiben bis zum Lösen schreibgeschützt.

Bestehende Vorlagen und Presets behalten beim Ändern der Geräteeinstellungen ihre Werte. Ein jetzt inkompatibles Format erhält eine ausdrückliche Korrekturaktion; das Öffnen eines Editors konvertiert oder entfernt nichts. Zuweisen und Kopieren prüfen jedes Ziel.

<a id="reviewing-changes-to-the-mode-policy"></a>
### Änderungen der Modusrichtlinie prüfen

Eine Änderung zeigt zuerst Auswirkungen auf Standardzeitpläne, alle Profile und Verwendungen gemeinsamer Vorlagen und Presets. Korrekturen gelten lokal für den betroffenen Tag und die Entität in Standard oder dem Profil. Fehlende Ziele gibst du selbst ein; Velair wählt keine Ersatztemperaturen. Eine inkompatible aktive Korrektur von Room Assist wird beim Speichern automatisch beendet; die Prüfung erklärt dies. Einstellungen von Room Assist bleiben für kompatible Modi erhalten. Andere inkompatible temporäre Ziele müssen vor Anwendung korrigiert oder beendet werden.

Die Prüfung gruppiert Tage unter Standard oder ihrem Profil. Nach **Änderungen prüfen** sind Gruppen und Tage eingeklappt, damit die Anzahlen übersichtlich bleiben. Öffne einen Tag zur Bearbeitung; nur ein Tageseditor ist gleichzeitig geöffnet. Große Listen haben Seiten. **Nächsten Eintrag prüfen** führt zur nächsten Korrektur, auch auf einer anderen Seite. Einklappen und Seitenwechsel bewahren Eingaben. Vor der ersten Prüfung erscheint neben Abbrechen nur Änderungen prüfen; danach ersetzt **Speichern** diese Aktion. Vervollständige die Felder und speichere: Das Backend prüft aktuelle Korrekturen und Hindernisse und speichert nur bei Erfolg. Eine getrennte zweite Prüfung entfällt. Prüfungs-, Verbindungs- und Speicherfehler bewahren Eingaben.

Hinzufügen oder Entfernen eines Zwei-Sollwert-Modus führt zurück zu Änderungen prüfen und verbirgt Speichern bis zur erneuten Prüfung. Temperaturentwürfe bleiben erhalten, auch alternative Einzel-/Bereichswerte beim Rückwechsel. Nur aktuell betroffene Blöcke werden korrigiert; wieder kompatible behalten ursprüngliche Verweise.

Es gibt keine Auswahl eines Korrekturumfangs. Die Reparatur eines Preset-Blocks erzeugt einen lokalen eingebetteten Wert. Ein vorlagenverknüpfter Tag verliert bei Reparatur seine Tagesverknüpfung; übrige Blöcke bewahren Werte und nicht betroffene Preset-Verweise. Andere Tage behalten ihre Verknüpfungen. Die Prüfung zeigt diese Folgen vor dem Speichern. Vorlagen, Presets und andere Ziele bleiben unverändert, daher braucht jeder betroffene Tag eigene vollständige Korrekturen. Künftige Änderungen am ursprünglichen Baustein erreichen gelöste Blöcke oder Tage nicht mehr.

Die aktuelle Konfiguration bleibt erhalten, bis Richtlinie und Korrekturen gemeinsam gespeichert werden können. Gleichzeitige Änderungen verlangen eine neue Prüfung; Speicherfehler lassen die bisherige Konfiguration bestehen. Nicht mehr gemeldete gespeicherte Modi bleiben erhalten und werden gemeldet, statt stillschweigend gelöscht. Room Assist endet erst nach erfolgreichem Speichern und ohne Wiederherstellen seines alten Ziels. Danach wendet Velair das aktuelle nominelle Zeitplanziel an; Fehler nutzen die normale Wiederherstellung. Ein fehlgeschlagenes Speichern bewahrt bisherige Korrektur und Konfiguration.

Zwei Sollwerte für Heizen, Kühlen oder Auto aktivieren weder Room Assist noch adaptive Vorkonditionierung. Thermische Bereichsunterstützung bleibt auf Heizen/Kühlen begrenzt; Geplante Rückkehr wendet das nominelle Ziel bei Ankunft an.

<a id="repairing-saved-temperatures"></a>
## Gespeicherte Temperaturen korrigieren

Wenn sich der zulässige Bereich ändert, wähle unter **Zeitpläne** die Option **In Diagnose anzeigen**. Unter [Probleme im Zeitplan](diagnostics.de.md) siehst du, woher der jeweilige Sollwert stammt und welchen Bereich der Thermostat zulässt. Auch nach erfolgreichem Speichern kann Velair anzeigen, wie viele Blöcke an anderer Stelle noch korrigiert werden müssen.

Korrigiere im Standardzeitplan den ausgewählten Tag oder die ausgewählte Tagesgruppe. Korrigiere bei einem Profil vor dem Speichern alle betroffenen Blöcke dieses Profils. Gemeinsame Presets müssen mit allen Thermostaten kompatibel sein, die sie verwenden. Externe Steuerungen erhalten jeweils eine ganze Woche. Daher muss vor der Veröffentlichung die gesamte Woche gültig sein. Beim Start überspringt Velair lokale Sollwerte außerhalb des zulässigen Bereichs und sendet sie nicht.

<a id="timeline-editing"></a>
## Zeitleiste bearbeiten

Die Zeitleiste stellt den ausgewählten Tag über 24 Stunden dar.

- Ziehe einen Block, um seine Startzeit zu verschieben.
- Ziehe einen Blockrand, um den Zeitraum zwischen benachbarten Blöcken zu ändern.
- Verwende die Blockliste für genaue Uhrzeit-, Modus- und Temperaturangaben.

<a id="preconditioning"></a>
## Vorkonditionierung

Für anwesenheitsabhängige Abwesenheit mit vorkonfigurierten wöchentlichen oder einmaligen Ankünften siehe [Geplante Rückkehr](planned-return.de.md). Konfiguriere die Routine im entsprechenden Unterbereich der Vorkonditionierung. Dessen Live-Status zeigt einzelne Quellenzustände und erlaubt einmalige Ankunftsänderungen, ohne die gespeicherte Woche zu bearbeiten. **Rückkehr planen** kann auch bei deaktivierter Wochenroutine mit einmaliger Ankunftszeit auf bestätigte Abwesenheit warten. Ohne gespeicherte Anwesenheitsquellen aktiviert der ausdrückliche Start den Abwesenheitsmodus sofort; normale Vorbereitung und gespeicherte Ankunft werden weiterhin ausgeführt.

Wähle für die Rückkehr [Vorherige Konfiguration wiederherstellen](planned-return.de.md#restore-previous-setup), damit Velair die vor der Abreise aktiven Zeitpläne einschließlich der Raumausnahmen vorbereitet. **Standard** hebt die Auswahl aktiver Profile auf und verwendet den Standardzeitplan jedes Raums. Zeitlich begrenzte Raumpausen und temporäre Anpassungen enden in beiden Fällen zur ursprünglich vorgesehenen Zeit.

Vorkonditionierung lässt Velair einen geplanten Komfortsollwert für eine verwaltete Klimaentität vor der sichtbaren Blockzeit starten.

Ist sie im Vorkonditionierungs-Tab aktiviert, bezeichnet die Blockzeit den gewünschten Komfortzeitpunkt. Velair kann den Sollwert mit seiner adaptiven Vorhersage früher anwenden und zeigt die ursprüngliche Zielzeit weiterhin bei anstehenden Ereignissen.

Berechnet Velair innerhalb eines bereits laufenden Vorkonditionierungsfensters neu, wendet es den Sollwert sofort an, sofern die aktuelle Temperatur noch Heizen oder Kühlen erfordert.

Der Tab listet verwaltete Klimaentitäten in der in den Einstellungen festgelegten Reihenfolge. Je Klimaentität kannst du:

- Vorkonditionierung aktivieren oder deaktivieren;
- einen maximalen Vorlauf bis 1440 Minuten setzen;
- adaptive Modellparameter und Mindesttemperaturdifferenz einstellen;
- das Lernen für Heizen und Kühlen getrennt prüfen;
- Abstimmungsparameter auf Standardwerte zurücksetzen;
- eine Lernrichtung zurücksetzen, ohne die andere zu beeinflussen.

Die Konfiguration ist nach Zeitplanung und Grenzen, Lernmodell, Verlauf und optionalem Außenkontext gruppiert. Ohne Außenkontext ist auch dessen Sensorauswahl deaktiviert. Für nicht verfügbare Klimaentitäten lässt sich die Vorkonditionierung nicht aktivieren; der Tab erklärt den Grund.

Jeder Abstimmungsparameter hat eine kurze kontextbezogene Hilfe. Darüberfahren, Fokus oder Tippen auf das Informationssymbol erklärt, wie Erhöhen, Verringern oder Aktivieren dieses Werts die Vorkonditionierung beeinflusst.

Die Vorkonditionierung ist adaptiv. Velair prognostiziert jedes zukünftige Ereignis anhand der aktuellen Temperaturdifferenz, zunächst mit einem lokalen Ausgangsmodell und später mit ähnlichen lokalen Verlaufsdaten, sobald genug vollständige Beobachtungen vorliegen. Verlaufsprognosen lernen das thermische Potenzial pro Grad. Kleine vergangene Temperaturänderungen lassen sich damit auf größere zukünftige Differenzen hochrechnen und große vergangene Änderungen auf kleinere herunterrechnen. Ähnlichere und neuere Beobachtungen haben mehr Gewicht.

Für **Aus**-Blöcke startet Velair nicht früher. Liegt die Temperatur bereits nahe genug am Sollwert, bleibt die normale Blockzeit bestehen.

Bei nativen `heat_cool`-Bereichen verwendet Velair zum Heizen die untere, zum Kühlen die obere Grenze. Der vollständige Bereich wird dennoch früher angewendet; die Lernaufzeichnung hält fest, welche Grenze die Sitzung bestimmt hat.

Ausführliche Beispiele zu Einrichtung, Heizen, Kühlen, Außensensoren, Automatisierung und Lovelace findest du unter [Adaptive Vorkonditionierung](adaptive-preconditioning.de.md).

Vor einem vorgezogenen Start hört Velair auf relevante Temperaturänderungen verwalteter Klimaentitäten mit aktivierter Vorkonditionierung. Standard ist `current_temperature` des Thermostats. Bei aktiviertem Room Sensor Assist gilt dessen gewählter Raumsensor als wirksame Raumtemperatur für Entscheidungen und Lernen. Ändert sich die Temperatur ausreichend, um die aktuelle Differenz zu beeinflussen, bündelt Velair Änderungen verzögert und berechnet die nächste Zeitplaneraktion lokal neu.
Offene Panels bündeln ebenfalls relevante Innen- oder konfigurierte Außentemperaturänderungen in einer Aktualisierung, ohne ständige Abfragen. Ändert sich der vorgezogene Start desselben sichtbaren Ereignisses, wird dessen Zeile kurz hervorgehoben, ohne Dialog oder globale Benachrichtigung.

<a id="room-assist"></a>
## Room Assist

Der Room-Assist-Tab listet verwaltete Klimaentitäten in der eingestellten Reihenfolge. Für jede lässt sich die Unterstützung durch einen Raumsensor konfigurieren.

Ein ausgewählter Raumtemperatursensor eignet sich für Heizkörperthermostate oder andere Thermostate, deren eingebauter Sensor zu nahe an Heizkörper, Luftauslass oder einer anderen örtlichen Wärmequelle liegt. Allein die Auswahl ändert die Velair-Steuerung nicht. Erst bei aktiviertem Room Sensor Assist wird er zur wirksamen Raumtemperatur. Velair passt dann zusätzlich den Thermostatsollwert an, damit das Gerät weiter in Richtung der am separaten Raumsensor gemessenen Temperatur heizt oder kühlt.

Ausführliche Heiz-, Kühl-, Automatisierungs- und Lovelace-Beispiele findest du unter [Room Assist](room-assist.de.md).

Room Sensor Assist ist eine erweiterte Option, die einen Raumtemperatursensor, aber keine adaptive Vorkonditionierung benötigt. Bei festen `heat`- oder `cool`-Blöcken mit einem Totband größer null verwendet Velair dessen untere und obere Grenze als Umschaltgrenzen. Eine Laufzeitphase bleibt erhalten, bis der separate Raumsensor die gegenüberliegende Grenze erreicht; danach wird umgeschaltet. Festes Heizen beginnt vorsichtig in Richtung der unteren, festes Kühlen in Richtung der oberen Grenze. Die maximale Korrektur begrenzt die vorzeichenbehaftete Anpassung ab der aktuell aktiven Grenze.
Ein Totband von `0` erhält die bisherige vorzeichenbehaftete Korrektur um den mittleren Sollwert. Einzelne `auto`- und `heat_cool`-Sollwerte behalten dieses neutrale Verhalten; native `heat_cool`-Bereiche ihr stabiles Halteband. Velair zwingt automatische Geräte also nicht zum aktiven Wechsel zwischen Heizen und Kühlen.
Das Totband beträgt standardmäßig `0.3 °C` oder `1 °F`, unterstützt Schritte von `0.1` Grad zwischen `0` und `5 °C` beziehungsweise `9 °F` und wirkt sofort nach dem Speichern. Die maximale Korrektur beträgt standardmäßig `2 °C` oder `4 °F` und ist in `0.1`-Grad-Schritten bis `10 °C` beziehungsweise `18 °F` konfigurierbar. Sichtbarer Zeitplansollwert beziehungsweise Bereich bleiben unverändert. Schrittweitenanpassung, Schutz des Zeitplanziels und physische Gerätegrenzen gelten weiterhin.
Die Phase existiert nur zur Laufzeit und beginnt nach Block-, Sollwert- oder Moduswechsel, Löschen des Room-Assist-Zustands oder Neuladen der Integration neu. Die gewöhnliche Room-Assist-Regelung wirkt über den Sollwert und kann die Gerätefirmware nicht umgehen. Verwende einen `Off`-Block für einen geplanten Stopp oder aktiviere Geräteabschaltung für eine explizite Aus-Anforderung an der bestehenden Rücknahmeschwelle.

Room-Assist-Einstellungen sind in **Wann anfordern und zurücknehmen**, **Thermostatreaktion**, **Schutz und Aktualisierungen** und **Geräteabschaltung** mit Zusammenfassungen gespeicherter Werte gegliedert. Normale Bedienelemente speichern sofort. **Verstehen und ausprobieren** öffnet einen getrennten Entwurf mit einem begrenzten beispielhaften Heiz-/Kühlzyklus derselben Berechnung. Bis **Änderungen anwenden** wird nichts gesendet oder gespeichert; das Beispiel sagt keine physischen Heiz-/Kühlzeiten voraus. Siehe [geführtes Beispiel](room-assist.de.md#understand-and-try) zu Vergleich, Vererbung, effektiver Aktualisierungsverzögerung und unterstützten Referenzen fester Bereiche.

Die optionale [Geräteabschaltung](room-assist.de.md#equipment-shutdown) verwendet dieselben Hystereseschwellen, um bei Bedarfsende `off` zu senden und bei erneutem Bedarf den aktuell geplanten Heiz-/Kühlmodus und Zielwert wiederherzustellen. Standardmäßig ist sie deaktiviert, beide Mindest-Moduszeiten betragen null Sekunden. Erforderlich sind positives Totband, gültige externe Referenz, expliziter Heiz-/Kühlblock und gemeldete Aus-Unterstützung. Das Diagramm trennt angeforderte Aktion und ausstehenden Schutz von der [Versorgungssteuerung](shared-climate-supply.de.md#equipment-shutdown), deren Wartezeiten parallel laufen, ohne einen zweiten thermischen Zyklus zu erzeugen.

Velair folgt der konfigurierten Home-Assistant-Temperatureinheit. Es gibt keine separate Celsius- oder Fahrenheit-Einstellung. Die Einstellungen zeigen die Home-Assistant-Einheit schreibgeschützt zur Kontrolle. Ändere sie in Home Assistants Einheitensystem-Einstellungen. Neue Zeitpläne, mitgelieferte Vorlagen, Komfortschwellen, Room-Assist-Grenzen und Vorkonditionierungs-Standardwerte sind in beiden Einheiten physikalisch gleichwertig. Externe Temperatursensoren werden vor dem Vergleich mit einem Klimasollwert umgerechnet.

Velair speichert Temperaturwerte unverändert in der mit seinen Daten aufgezeichneten Einheit. Ändert Home Assistant die Einheit, stoppt Velair Zeitplanung und schreibende Temperaturvorgänge, erstellt eine dauerhafte Benachrichtigung und bietet in den Einstellungen eine ausdrückliche Migration von der gespeicherten zur aktuellen Home-Assistant-Einheit an. Fahre nur fort, wenn alle gespeicherten Werte weiterhin die gezeigte Quelleinheit verwenden. Bereits in der Zieleinheit vorliegende Werte würden falsch umgerechnet.
Zeitpläne, Vorlagen, aktuelle und vorherige Übersteuerungssollwerte, Komfortgrenzen, Room-Assist-Werte, Vorkonditionierungseinstellungen, Raten und Lernbeobachtungen werden atomar migriert.

Das einmalige Upgrade früher veröffentlichter, ausschließlich Celsius unterstützender Velair-Daten ist anders. Verwendet Home Assistant bereits Fahrenheit, nimmt Velair für die Altdaten ohne Rückfrage Celsius an, hält den Zeitplaner gestoppt und verweist auf **Velair zurücksetzen**. Dies verwirft die alte Konfiguration und erstellt atomar neue Fahrenheit-Standardwerte. Spätere Home-Assistant-Einheitenwechsel nach diesem Upgrade verwenden die vollständige ausdrückliche Umrechnung oben und erhalten Daten.

Aktuelle Exporte des portablen Modells v33 erhalten Rohwerte und geben deren Einheit an. Frühere Velair-Versionen können v33 nicht importieren; verwende zur Wiederherstellung eine unterstützende Version. Ältere unterstützte Dateien, darunter v4, v5, v8 und v9, bleiben importierbar. Beim Import werden ausgewählte Temperaturdaten umgerechnet, wenn Datei und aktuelle Home-Assistant-Einheit abweichen. Ältere Dateien ohne Einheit gelten als Celsius, da alle veröffentlichten Versionen, die diese Dateien erzeugten, Celsius speicherten. Export bleibt bei gestoppter Zeitplanung wegen einer Einheitenaktualisierung verfügbar, sodass vor einem Reset eine Referenzkopie gespeichert und danach importiert werden kann.

War eine Klimaentität bei Migration oder Import nicht verfügbar, prüft Velair ihre Grenzen und wirksame Temperaturschrittweite. Ein gültiges, aktuell von Home Assistant veröffentlichtes `target_temp_step` hat Vorrang vor der zuletzt gemeldeten Schrittweite und danach dem manuellen Zonen-Fallback. Das Panel warnt bei nicht mehr kompatiblen gespeicherten Zeitplansollwerten, damit du sie vor der Nutzung korrigieren kannst.

Das vollständige Upgrade-, Migrations-, Sicherungs- und Wiederherstellungsverhalten beschreibt [Temperatureinheiten und Migration](temperature-units.de.md).

Bei aktivierter Raumsensorunterstützung trennt die Livegrafik **Raum**, **Ziel**, **Gerät** und **Sollwert** in kompakten Chips, die senkrecht mit ihren Temperaturpositionen verbunden sind. Klappe einen Chip für Details auf. **Normal** zeigt aktuelle Anforderung, nächste wirksame Schwelle und gegebenenfalls Vorbereitungszusatz; **Detailliert** ergänzt Raumdifferenz, Gesamtanpassung und den darin bereits enthaltenen Zusatz. Beschriftungen stehen bei genügend Platz auf ihren Messlinien, sonst darunter. Ein durchgezogener Pfeil stellt Anforderung dar, ein gestrichelter Pfeil zeigt während des Wartens zur Wiederaufnahme. Keiner zeigt einen gemessenen Sensortrend oder physischen HVAC-Betrieb.

Ein dünner schraffierter Streifen über der Achse zeigt das nominale Regelband mit Legende darunter. Wirksame Bremsschwellen bleiben getrennt. Ein nativer `heat_cool`-Bereich schraffiert nur die äußeren Room-Assist-Ränder. Bei einem festen Heiz- oder Kühlbereich liegt der Streifen stattdessen um den gewählten Referenzsollwert. Separate Klammern zeigen vollständige nominale und angewendete Bänder; **Detailliert** misst ihre gemeinsame Verschiebung mit Vorzeichen, wenn sie nicht null ist. Bei Totband null gibt es keine schraffierte Fläche und die Legende zeigt null. Ausblenden von `show_room_assist_deadband` blendet Einstellung, Streifen und Legende aus.

Die Grafik zeigt die Anforderung einmal im Statusabzeichen und die Abschalt- oder Wiedereinschaltschwelle neben dem Pfeil. **Erklärung** öffnet unter der Grafik einen kurzen Kontext, ohne diese Beschriftungen oder Temperaturmesswerte zu wiederholen. **Technische Daten** gruppieren Gerätesollwerte, Regelgrenzen sowie Quelle und Zeitangaben im selben Bereich. Es ist nur eine Detailansicht gleichzeitig geöffnet. Wähle ihre Schaltfläche erneut oder drücke Escape zum Schließen; diese Darstellungsfunktionen ändern die Anforderung nicht. Übereinstimmende Berechnungs-, Anforderungs- und Anwendungsstufen teilen sich einen Wert unter Beibehaltung aller Stufenbezeichnungen. Abweichende Werte, Nachweise des Bereichsreferenzwerts und Vorbereitungsgrenzen bleiben getrennt. Messwerte bleiben in der Grafik; Gruppen für Vorbereitungszusatz oder Schutz erscheinen nur bei Bedarf.

Unbekannte Anforderung bleibt unbekannt. Die Werte stammen aus Home Assistant und Velairs Laufzeitzustand, ohne neuen Verlauf. Ohne aktiven verwalteten Temperaturblock zeigt der Tab einen Wartezustand. Ein ausgewählter Sensor bleibt bei ausgeschalteter Unterstützung gespeichert und wird als inaktiv angezeigt.

Room Sensor Assist arbeitet ereignisgesteuert, ohne regelmäßige Temperaturabfragen. Bei aktiver Unterstützung hört Velair nur auf den gewählten Raumsensor und die Klimaentität. Änderungen werden anhand der zonenbezogenen Aktualisierungsverzögerung gebündelt. Temporäre Sollwerte werden an die wirksame veröffentlichte, zuletzt gemeldete oder konfigurierte Schrittweite angepasst; kleinere Bewegungen werden ignoriert.
Der echte Zeitplansollwert wird wiederhergestellt, wenn der Zeitplaner oder eine Zone pausiert, eine temporäre Anpassung beginnt, ein Block ausschaltet, der Sensor unbrauchbar wird oder die Funktion deaktiviert wird. Löschen dieses Laufzeitzustands löscht auch die Hysteresephase fester Modi. Hat Vorkonditionierung einen zukünftigen Block vorzeitig gestartet, folgt Room Sensor Assist bis zum geplanten Komfortzeitpunkt diesem zukünftigen Sollwert statt dem vorherigen Zeitblock.

Bei deaktivierter Vorkonditionierung registriert Velair für diese Klimaentität keine entsprechenden Temperatur-Listener oder Neuberechnungsrückrufe, startet keine Lernsitzungen und speichert keine neuen Beobachtungen. Bestehende Lerndaten bleiben erhalten und können bei erneutem Aktivieren wiederverwendet werden.

Velair führt außerdem einen kompakten lokalen Lernverlauf für Vorkonditionierungsversuche. Beim vorzeitigen Anwenden eines Komfortsollwerts beginnt eine Laufzeit-Lernsitzung. Eine kompakte Beobachtung wird gespeichert, wenn die Zielschwelle erreicht wird oder der Komfortzeitpunkt eintritt. Durch temporäre Anpassungen, Pausen, Zeitplanerstopp oder Zeitplanänderungen unterbrochene Sitzungen werden verworfen.

Der Vorkonditionierungs-Tab zeigt den lokalen Lernstand je Klimaentität. Heizen und Kühlen werden getrennt erfasst; eine nicht unterstützte Richtung erscheint als nicht verfügbar. Sobald genug vollständige Beobachtungen einer unterstützten Richtung vorliegen, kann Velair ähnliche lokale Verlaufsdaten statt des Ausgangsmodells nutzen.

Jede unterstützte Richtung hat eine kompakte Statuskarte mit Lernbereitschaft, aktiver Modellquelle sowie Anzahl vollständiger, teilweiser und ungültiger Beobachtungen. Eine eigene Rücksetzaktion je Richtung kalibriert Heizen oder Kühlen unabhängig von null neu und erhält Zeitpläne, Vorkonditionierungseinstellungen und den Verlauf der anderen Richtung.

**Standardeinstellungen wiederherstellen** setzt die Vorkonditionierung für dieses Gerät auf die Standardwerte zurück. Der Aktivierungszustand und die separaten Raumsensoreinstellungen bleiben erhalten. Nur wenn sich der Versatz einer Betriebsart ändert, löscht Velair deren Lerndaten. Bei einem Heizversatz von +2 °C und einem Kühlversatz von 0 °C stehen anschließend beide Werte auf null. Nur die Lerndaten für das Heizen werden gelöscht.

Ein unvollständiger Versuch kann einen späteren Start vorverlegen. An milderen Tagen kann der Zuschlag sinken, während schwierigere Tage abgesichert bleiben. Velair prüft den Komfort zur geplanten Zeit getrennt von der Lernbeobachtung. [Beispiele](adaptive-preconditioning.de.md#partial-and-invalid-observations).

Velair führt getrennte kompakte Verläufe für Heizen und Kühlen, damit saisonale Nutzung einer Richtung nicht die Lerndaten der anderen verdrängt.

Alle Vorkonditionierungseinstellungen und Berechnungen laufen lokal in Home Assistant. Velair sendet weder Klimaverlauf noch Zeitplandaten an externe Dienste.

Entwicklerdetails zu Lernzuständen, API-Ausgaben und Vorhersageregeln findest du in [Adaptive preconditioning internals](../developer/adaptive-preconditioning.md) auf Englisch.

<a id="environmental-comfort"></a>
## Umgebungskomfort

Der Komfort-Tab listet verwaltete Klimaentitäten in der eingestellten Reihenfolge. Je Klimaentität kann er Raumtemperatur, Luftfeuchtigkeit und CO2 überwachen. Optional zeigt er Taupunkt, absolute Luftfeuchtigkeit und Humidex, lokal aus wirksamer Temperatur und Luftfeuchtigkeit berechnet oder von einem vorhandenen Home-Assistant-Sensor bezogen.

Komfort dient ausschließlich der Überwachung. Es ändert weder Zeitplanblöcke, Klimasollwerte, Lüftermodi, Presets noch Pausen. Velair beschreibt den Raum mit verständlichen Zuständen wie `Kalt und feucht`, bewertet CO2-Luftqualität unabhängig, zeigt die Vollständigkeit der Messwerte und sendet bei Bewertungsänderungen Automatisierungsereignisse.

Temperatur kann von einem eigenen Komforttemperatursensor, dem konfigurierten Room-Assist-Raumsensor oder `current_temperature` der Klimaentität stammen. Luftfeuchtigkeit kann von einem gewählten Sensor oder verfügbarem `current_humidity` kommen. CO2 wird nur bei ausgewähltem CO2-Sensor bewertet.

Das standardmäßige einfache Komfortmodell verwendet einen rechteckigen Temperatur- und Luftfeuchtigkeitsbereich. Der geführte Modus macht aus einer Luftfeuchtigkeitsreferenz am Temperaturmittelpunkt eine temperaturabhängige psychrometrische Kurve. Im benutzerdefinierten temperaturabhängigen Modell können sich Feuchtigkeitsgrenzen am kühleren und wärmeren Temperaturendpunkt unterscheiden. Velair interpoliert den wirksamen Bereich und zeigt dessen geneigte Zielfläche, ohne allgemeingültige Komfortaussagen zu treffen. Bestehende Zonen bleiben bis zu einer ausdrücklichen Änderung im einfachen Modell.

Zusätzliche Messgrößen sind standardmäßig deaktiviert und rein informativ; sie ändern weder Komfortklassifikation noch Klimaverhalten. Bei deaktiviertem Komfort registriert Velair keine Komfortsensor-Listener für diese Klimaentität. Bei Aktivierung hört es nur auf relevante gewählte Sensoren und die Klimaentität, ohne ständige Abfragen.

Komfort kann außerdem den Raum mit ausdrücklich gewählten Außentemperatur- und optionalen Außenluftfeuchtigkeitssensoren vergleichen. **Innen und außen** zeigt Temperaturdifferenz, absolute Luftfeuchtigkeit innen und außen sowie die relative Luftfeuchtigkeit, die Außenluft bei der Innentemperatur hätte. Erkennt das Backend eine hilfreiche Richtung oder einen Zielkonflikt, zeigt Velair einen vorsichtigen Lüftungshinweis. Der Vergleich wird nie als Befehl behandelt.
Die Konfiguration liegt im eingeklappten Komfort-Einstellungsbereich; Deaktivierung des Vergleichs erhält gewählte Sensor-IDs. Zonenbezogene **Lüftungshinweise** können größere oder kleinere Unterschiede bei Temperatur, projizierter Luftfeuchtigkeit und Wassergehalt der Luft verlangen, bevor ein Hinweis erscheint. Die ursprünglichen vorsichtigen Abstände bleiben die Standardwerte.

Ausführliche Beispiele zu Einrichtung, Heizen, Kühlen, CO2, Automatisierung und Datenschutz findest du unter [Umgebungskomfort](comfort.de.md).

<a id="templates"></a>
## Vorlagen

Vorlagen sind wiederverwendbare Tagesgruppen von Blöcken. Ihre Einstellungen können manuell sein oder gemeinsame Velair-Presets verwenden. Der Vorlagen-Tab enthält außerdem die Klima-Preset-Bibliothek. Ein Velair-Preset teilt Klimaeinstellungen ohne Blockzeiten.

Der Tab erlaubt:

- eine neue Vorlage zu erstellen;
- eine Vorlage umzubenennen;
- ihre Blöcke zu bearbeiten;
- eine Vorlage auf gewählte Klimaentitäten und Wochentage anzuwenden;
- Vorlagen ohne verknüpfte Tage zu löschen.

Wähle unter Zeitpläne eine Vorlage als Tagesquelle, um deren Zeiten oder vollständige Konfiguration zu verknüpfen. Kopieren bleibt ein gesonderter Vorgang. Der Zeitplan-Tab kann den aktuellen Tag auch als neue Vorlage speichern.

Beim Kopieren oder Verknüpfen prüft Velair HVAC-Modi, Sollwerttypen, Temperaturgrenzen und Anbietereinschränkungen der Zielklimaentität. Außerhalb der Grenzen liegende Sollwerte und inkompatible Modi werden abgewiesen. Manuelle Einstellungen werden an unterstützte Schrittweiten angepasst, gemeinsame Presetwerte je Ziel, ohne die Bibliothek zu ändern. Nicht unterstützte optionale Einstellungen entfallen, sofern der Block eine gültige Aktion behält.

Kopieren erzeugt unabhängige Vorlagenzeiten, behält aber live wirksame Presetreferenzen. **Nur Zeiten** teilt Zeiten mit unabhängigen Klimaeinstellungen. **Zeiten und Einstellungen** teilt die vollständige Vorlage; die Zielbedienelemente sind schreibgeschützt. Vorlagenänderungen prüfen jeden verknüpften Tag, auch in inaktiven Profilen. Bearbeitung erhält die Position der Vorlage in der Bibliothek.

[Block-Presets und verknüpfte Vorlagen](linked-schedules.de.md) erklärt alle Regeln. [Praxisbeispiele](linked-schedule-examples.de.md) erläutert vollständige Konfigurationen, Fallbacks neuer Blöcke, Umwandlung von Verknüpfungen, Nutzungszahlen und Fehlerbehebung.

Vorlagen können jede optionale Klimaeinstellung enthalten, die in den verwalteten Klimaentitäten verfügbar ist, und eignen sich dadurch für gemischte Installationen. Beim Anwenden auf eine bestimmte Klimaentität bleiben nur deren unterstützte Optionen. Eine Vorlage kann etwa `fan_mode: quiet` für eine Klimaanlage enthalten; bei einem Heizkörperthermostat ohne Lüftermodi entfällt das Feld automatisch.

<a id="climate-profiles"></a>
## Klimaprofile

Mit Klimaprofilen wechselst du für mehrere Zonen zwischen abgestimmten Wochenzeitplänen, ohne die Standardzeitpläne zu überschreiben. Ein Profil kann einer Zone einen alternativen Wochenzeitplan zuweisen, sie pausieren oder ihren Standardzeitplan beibehalten. Nicht enthaltene Zonen verwenden weiter ihre Standardzeitpläne. Wähle unter **Pausieren** die Aktion **Ausschalten und externe Anpassungen zulassen**, um das Gerät nur beim Wechsel zu diesem Verhalten auszuschalten. Danach kannst du es bedienen, ohne das Profil zu verlassen. Alle Pausenoptionen findest du unter [Klimaprofile](climate-profiles.de.md).

Ein Modus kann mehrere Profile gemeinsam aktivieren, wenn deren konfigurierte Zonen nicht überlappen. Direkte Aktivierung ersetzt die aktive Auswahl durch ein einzelnes Profil und wählt Manuell. Zonen, die zuvor abgedeckt waren, vom neuen Profil aber nicht, kehren zum Standardzeitplan zurück. Aktivierung wendet die zum aktuellen Zeitpunkt gültigen Blöcke an, einschließlich an früheren Tagen gestarteter Blöcke, und beendet temporäre Anpassungen betroffener Zonen. Globale und zonenbezogene Pausen behalten Vorrang.

Die Seitenleiste verwendet **Zeitpläne** als vollständigen Planungsbereich. **Standardzeitpläne** bearbeitet den normalen Wochenplan. **Profilzeitpläne** erstellt ein Profil und konfiguriert Thermostate einzeln mit **Standardzeitplan**, **Profilzeitplan** oder **Pause**. Beide Quellen bieten dieselbe Zeitleiste, Blockoptionen, Vorlagen und Kopierwerkzeuge; bewusst unterschiedlich ist das Speichern: Ein Standardtag wird direkt gespeichert, Profilmetadaten und Thermostatverhalten atomar als vollständiges Profil. Ein Profil kann weiter direkt aus seiner Zeile aktiviert werden. Der separate Tab **Modi** kombiniert Profile zu wiederverwendbaren Konfigurationen und dupliziert deren Zeitplaneditor nicht.

Während Velair betroffene Zonen verarbeitet, zeigt eine globale Vorgangsleiste tabübergreifend die aktuelle Zone, Anzahl verarbeiteter Zonen und abschließenden Erfolg beziehungsweise Teilerfolg mit Fehlern. In Lovelace erscheint sie nur in der Karte für die aktive Konfiguration, wo Modi und Profile aktiviert werden. Verarbeitet bedeutet, dass Home Assistant und Velair die Behandlung dieser Zone abgeschlossen haben, auch wenn aufgrund einer Pause oder Übersteuerung kein Klimabefehl nötig war. Es bedeutet nicht, dass der Raum seine Solltemperatur erreicht hat. Erfolgreiche Ergebnisse verschwinden nach kurzer Bestätigung automatisch; teilweise und vollständig fehlgeschlagene bleiben bis zum Schließen sichtbar.

Home-Assistant-Automatisierungen können ein Profil mit `velair.activate_profile` aktivieren oder einen konfigurierbaren Wert der nativen Entität `select.velair_mode` auswählen. [Klimaprofile](climate-profiles.de.md) beschreibt Einrichtung, Automatisierung, Neustart, Zusammenspiel und Portabilität.

<a id="external-schedule-execution"></a>
## Externe Zeitplanausführung

Normalerweise speichert Velair den Wochenplan einer Zone und führt ihn über deren Home-Assistant-Entität `climate.*` aus. Erkennt **Einstellungen → Externe Systeme** einen kompatiblen Controller, kann eine geeignete Zone die Ausführung stattdessen an dieses System abgeben. Velair veröffentlicht dann die vollständige wirksame Woche aus Standard, Profil oder Modus. Die Zone muss zuerst einen gespeicherten wirksamen Zeitplan mit mindestens einem Temperaturblock besitzen. Andernfalls bleibt die Ausführung lokal und die Einstellungen erklären diese Voraussetzung.

Eine extern verwaltete Zone bleibt auf Zeitpläne beschränkt. Velair sendet dort keine direkten Klimabefehle für temporäre Anpassung, Pause/Fortsetzen, manuelle Anpassung, Room Assist oder adaptive Vorkonditionierung. Profilverhalten **Pause** ist nicht verfügbar; **Standardzeitplan** und **Profilzeitplan** wählen die veröffentlichte Woche. Controllerspezifische Grenzen erscheinen einmal je verwendetem System in den Einstellungen und werden beim Bearbeiten kompatibler Standard- und Profilzeitpläne geprüft. Benötigt der Controller einen impliziten Kontinuitätsschaltpunkt um Mitternacht, zählt ihn der Editor in der sichtbaren täglichen Schaltpunktbelegung mit.

Die Übersicht meldet nach einem Versuch in der aktuellen Home-Assistant-Laufzeit nur **Wird veröffentlicht**, **Akzeptiert** oder **Fehlgeschlagen**. Akzeptiert bedeutet, dass die externe Integration den Dienstaufruf angenommen hat, nicht dass der physische Controller den Zeitplan angewendet hat. Die Zone behält ihre normale Zeitplanaktivität und ihr nächstes Ereignis. Ein kompaktes **Extern**-Signal zeigt Controller und Veröffentlichungsstatus. Velair fragt nicht regelmäßig ab, liest nicht zurück und wiederholt nicht automatisch. [Externe Zeitplanausführung](external-systems.de.md) beschreibt unterstützte Systeme, Grenzen, Übergabe und aktuellen Validierungsstand.

<a id="clone-schedules"></a>
## Zeitpläne kopieren

Unter dem Editor kann Velair den aktuellen Tag kopieren:

- auf andere Wochentage derselben Klimaentität;
- auf denselben Wochentag anderer verwalteter Klimaentitäten.

Bei Wochentagskopien bieten **Mo–Fr**, **Wochenende**, **Alle Tage** und **Auswahl löschen** eine schnelle Zielauswahl; einzelne Wochentage bleiben auswählbar. Diese Schnellwahlen ändern nur die Zielauswahl. **Kopieren** bleibt eine ausdrückliche Aktion, und der Quelltag wird nie einbezogen.

Kopieraktionen speichern bei Bedarf zuerst ausstehende Änderungen. Sie kopieren die Quellkonfiguration einschließlich Vorlage, Verknüpfungstyp, Zuordnungen bei reinen Zeitverknüpfungen und Presetreferenzen. Kopieren eines unabhängigen Tages entfernt die Zielverknüpfung dieses Tages; andere Tage behalten ihre Verknüpfungen. Inkompatible Ziele weisen die Kopie ab, ohne irgendein gewähltes Ziel zu ändern. Verwende danach **Verknüpfung lösen**, wenn der neue Tag seiner Vorlage nicht länger folgen soll.

<a id="pause-stop-and-resume"></a>
## Pausieren, stoppen und fortsetzen

Velair bietet globale Zeitplanerbedienelemente:

- **Pause** unterbricht die automatische Zeitplanausführung für eine Dauer in Minuten.
- **Stopp** unterbricht sie unbefristet.
- **Fortsetzen** schaltet den Zeitplaner wieder auf Automatik.

Bei aktiver befristeter Pause zeigt die Übersicht Restzeit und Fortschritt. Nach Ablauf wendet Velair für jede automatisch gesteuerte Zone den dann gültigen Block an. Unabhängige Zonenpausen bleiben aktiv.

Pausen- und Anpassungsdauern werden in Minuten angegeben. Die Home-Assistant-Dienstoberfläche erlaubt bis zu 10 080 Minuten, also sieben Tage.

Eine Zonenpause gilt für ein verwaltetes Klimagerät oder dessen [Raumgruppe](room-groups.de.md). Andere Zonen folgen weiter ihren Zeitplänen. In der **Übersicht** findest du die Pause unter **Automatisch / Manuell** oder über den gestreiften Pausenblock im heutigen Zeitverlauf.

Die **Übersicht**, die **Klimakarte** und die **Klimakarte für den Alltag** zeigen, wie sich die Pause auf das Klimagerät auswirkt. Überschneiden sich mehrere Gründe, hat **Ausgeschaltet lassen** Vorrang vor **Externe Anpassungen zulässig** und diese Einstellung wiederum vor **Klimagerät unverändert**. Die Details im Zeitverlauf zeigen dasselbe Verhalten.

- Bei einer einzelnen Pause startet **Fortsetzen** unter **Automatisch / Manuell** direkt den Countdown. Eine Gruppenpause gilt für alle Mitglieder.
- Wählst du eine Zonenpause im Zeitverlauf aus, öffnet sich immer ein Dialog. Bei einem einzelnen Grund behältst du mit **Abbrechen** die Pause bei oder startest mit **Fortsetzen** den Countdown im Dialog. Verhindert eine andere Steuerung die Ausführung des Zeitplans, hebt **Entfernen** nur die Zonenpause auf. Die andere Steuerung bleibt wirksam.
- Wähle bei mehreren aktiven Gründen **Verwalten**. Wähle den zu entfernenden Grund und bestätige. Der Countdown erscheint neben diesem Grund, die übrigen bleiben sichtbar. Sobald nur ein Grund übrig ist, schließt sich der Dialog. Eine Automation kann ihren Grund bei einer späteren Auslösung erneut hinzufügen.

In der Übersicht und im Zeitverlauf hast du während des Countdowns fünf Sekunden Zeit, **Rückgängig** zu wählen. Velair sendet die Anfrage zum Entfernen erst nach Ablauf des Countdowns. Schließt du währenddessen den Pausendialog oder die Karte, von der aus du den Vorgang gestartet hast, wird die Anfrage ebenfalls abgebrochen. Eine bereits abgelaufene Pause lässt sich mit **Rückgängig** nicht wiederherstellen. Auf der Klimakarte und der Klimakarte für den Alltag wird **Fortsetzen** sofort wirksam.

Entfernst du einen Grund, bleiben alle anderen bestehen. Endet der letzte Grund, wendet Velair den aktuellen Block an, sofern ein Block aktiv und die Ausführung des Zeitplans erlaubt ist. Andernfalls bleibt das Klimagerät unverändert. Mit **Automatisch / Manuell** steuerst du die [manuelle Anpassung](manual-control.de.md) separat.

<a id="boost"></a>
## Temporäre Anpassung

Eine temporäre Anpassung gilt je Klimazone. Sie übersteuert vorübergehend den Zeitplan einer Klimaentität; andere Zonen laufen normal weiter.

Beim Start erfasst Velair den wiederherstellbaren Klimazustand dieser Zone: HVAC-Modus sowie einzelnen Sollwert oder vollständigen Bereich, soweit Home Assistant diese meldet. Die Momentaufnahme kann auch unterstützte Geräteoptionen enthalten, etwa das Geräte-Preset, den Lüftermodus, die Schwenkeinstellungen und die Zielluftfeuchtigkeit. Die Momentaufnahme bestimmt ausschließlich das Verhalten am Ende der Anpassung.

Bei der Wiederherstellung des gespeicherten Zustands sendet Velair bereits übereinstimmende HVAC-Modi und Geräteoptionen nicht erneut. Muss eine Option geändert werden, wendet Velair sie vor der abschließenden Temperatur oder dem Temperaturbereich an, damit ein Geräte-Preset den vorgesehenen Rückkehrsollwert nicht durch eine ältere Temperatur ersetzt. Welche Wirkung das Geräte-Preset auf seinen eigenen Zeitplan oder die Dauer der Übersteuerung hat, hängt weiterhin von der Home-Assistant-Integration ab.

Temporäre Anpassungen sind über Home-Assistant-Dienste, Skripte, Automatisierungen und Dashboard-Bedienelemente verfügbar. Der Hauptzeitplaneditor bleibt dadurch übersichtlich, während weitergehende Automatisierungen möglich sind, beispielsweise:

- einen Raum per Button vorübergehend anpassen;
- eine Anpassung nach Bewegungserkennung starten;
- über einen Sprachassistenten starten;
- einen bevorzugten HVAC-Modus verwenden.

Beim Ablauf oder Abbrechen einer temporären Anpassung bestimmt Velair das Verhalten der betroffenen Zone in dieser Reihenfolge:

1. Gibt es einen aktiven Zeitplanblock mit ausdrücklichem HVAC-Modus, wendet es dessen Sollwert an.
2. Schaltet ein aktiver Block die Klimaentität aus, wird sie ausgeschaltet.
3. Ohne aktiven Block wird der vor der Anpassung erfasste Zustand wiederhergestellt.
4. Verwendet der aktive Temperaturblock `Keep`, wendet Velair dessen aktuelle Temperatur oder vollständigen Bereich mit dem vor der temporären Anpassung gespeicherten HVAC-Modus an. Gespeicherte Geräteoptionen werden wiederhergestellt, sofern der aktuelle Block keinen anderen Wert auswählt. War der gespeicherte Modus Aus, verwendet Keep wie üblich den ersten kompatiblen Modus außer Aus. Unvereinbare oder fehlende gespeicherte Modi werden als Übertragungsfehler gemeldet, statt einen Modus zu erraten.

Beispielsweise kann ein Klimagerät in Kühlen bei 24 °C vorübergehend mit Heizen bei 22 °C angepasst werden. Ist beim Ende der Anpassung Keep bei 20 °C aktiv, kehrt Velair zu Kühlen bei 20 °C zurück, ohne zuvor die alten 24 °C zu senden. Reine Temperaturblöcke, Blöcke mit ausdrücklichem Modus, reine Modus- oder Optionsblöcke und Aus-Blöcke behalten ihr normales Verhalten. Diese Rückkehrregel ändert Keep bei der gewöhnlichen Zeitplananwendung nicht.

Velair speichert eine ausstehende Rückkehr, bevor es die temporäre Anpassung entfernt. Startet Home Assistant vor Bestätigung der Übertragung neu, wird die Rückkehr mit dem dann gültigen Block fortgesetzt, auch wenn **Aktiven Zeitplan nach dem Start von Home Assistant anwenden** deaktiviert ist. Damit wird eine bereits begonnene Rückkehr abgeschlossen; die temporäre Anpassung wird weder erneut aktiviert noch werden die Zeitpläne aller Zonen angewendet. Vorübergehend nicht verfügbare Geräte nutzen die bestehende Übertragungswiederherstellung. Neue manuelle Steuerung, eine temporäre Anpassung, eine Pause, ein Profil- oder Velair-Moduswechsel sowie Deaktivieren oder Neuzuordnen der Zone ersetzen die alte Rückkehr.

<a id="startup-behavior"></a>
## Startverhalten

Standardmäßig stellt Velair nach dem Home-Assistant-Start seinen gespeicherten Zeitplanerzustand wieder her, zwingt Geräte aber nicht auf einen Zeitplansollwert.

In den Einstellungen kannst du **Aktiven Zeitplan nach dem Start von Home Assistant anwenden** aktivieren. Dann wendet Velair nach dem Start den derzeit aktiven Block auf verwaltete Klimaentitäten an, sofern der Zeitplaner automatisch läuft. Auch ein an einem früheren Tag gestarteter Block gilt bis zum nächsten Wochenblock als aktiv. Aktive temporäre Anpassungen werden respektiert.

Eine nicht abgeschlossene Rückkehr nach einer temporären Anpassung wird unabhängig von dieser Einstellung wiederhergestellt, wie unter [Temporäre Anpassung](#boost) beschrieben.

<a id="automation-blueprints"></a>
## Automatisierungs-Blueprints

Velair bietet in seiner Dokumentation optionale Home-Assistant-Blueprints:

- anhand einer zusammengefassten Anwesenheitsentität zwischen gewählten Zuhause-/Abwesenheitsaktionen wechseln;
- eine oder mehrere verwaltete Klimaentitäten pausieren, solange ein ausgewähltes Fenster oder eine Tür offen ist;
- saisonale Modi oder andere Aktionen einmal nach Bestätigung eines neuen saisonalen Bereichs wählen und ungültige Messwerte sofort melden.

Sie verwenden Home-Assistant-Zustandsereignisse und konfigurierbare Verzögerungen statt regelmäßiger Abfragen. Der Anwesenheits-Blueprint kann melden, wenn zusammengefasste Gruppe, Templatesensor oder Helfer nicht verfügbar bleibt, ohne Zuhause- oder Abwesenheitsaktionen auszuführen. Der Fenster-Blueprint kennzeichnet seine eigene Pause, damit Fensterschließen keine manuelle oder von einer anderen Automatisierung verwaltete Pause entfernt. Bleibt ein Kontakt unbekannt oder nicht verfügbar, zeigt Home Assistant eine verzögerte Diagnosebenachrichtigung für die Thermostatgruppe und entfernt sie nach Erholung automatisch. Der betroffene Kontakt blockiert das Fortsetzen weiterhin.
[Automatisierungs-Blueprints](blueprints.de.md) erläutert Einrichtung, Beispiele, Startverhalten und die Regel einer Fensterautomatisierung je Zone.

Der [saisonale Blueprint](blueprints/seasonal-climate-selection.de.md) bestätigt einen neuen saisonalen Bereich standardmäßig über 30 Minuten. Änderungen innerhalb dieses Bereichs behalten die ursprüngliche Frist bei; die Aktionen werden pro Eintritt in den Bereich einmal ausgeführt. Startprüfungen prüfen nur Diagnosen. Wähle Velair-Modi im normalen Home-Assistant-Aktionseditor. Konfiguriere einen tatsächlichen Pausen-und-Aus-Modus, wenn mildes Wetter die Klimatisierung stoppen soll. Leere Aktionen lassen den aktuellen Betrieb unverändert.

<a id="portability"></a>
## Portabilität

Die Einstellungen können eine versionierte JSON-Datei exportieren und importieren. Sie kann enthalten:

- Thermostatzeitpläne;
- Vorlagen;
- gemeinsame Block-Presets;
- Paneleinstellungen;
- Lerndaten der adaptiven Vorkonditionierung;
- Klimaprofildefinitionen;
- Modusdefinitionen.

Exporte erhalten beide Vorlagenverknüpfungen, Presetreferenzen, Vorkonditionierungs-Masterbeziehungen, Zielformat- und Referenzrichtlinien sowie Raumgruppenzuständigkeit und gemeinsame Konfiguration. Zoneneinstellungen erhalten auch optionale Room-Assist-Sensorzeitpläne, die gewählte Bremsstufe, die zonenspezifische Schrittzahl für Stark sowie separate Mindestanforderungs- und Mindestrücknahmeabstände und die optionale Zeitplanzielbegrenzung, unabhängig von Temperaturzeitplänen und Profilen. Akzeptierte Master-Ausführungsanker bleiben lokal. Zeitplan- oder Profilexporte enthalten benötigte Vorlagen und Presets als zusätzliche Auswahl. Sind Gruppen beteiligt, werden erforderliche Raumgruppen, Zeitpläne und Profile ebenfalls eingeschlossen, auch bei einem Lernexport. Importe prüfen die Gesamtkonfiguration einschließlich bestehender Nutzer ersetzter gemeinsamer Ressourcen. Presets werden nach stabilem Schlüssel zusammengeführt: passende ersetzt, nicht enthaltene lokale erhalten. Zoneneinstellungen erhalten auch Geräteabschaltung samt Mindestlauf-/Mindeststillstandszeit unabhängig von Temperaturzeitplänen und Profilen.

Exporte mit einem Profil, das **Ausschalten und externe Anpassungen zulassen** verwendet, erfordern das portable Modell 40. Für andere Exporte hängt das erforderliche Modell weiterhin von den ausgewählten Inhalten ab.

Wähle **Einstellungen** und **Thermostatzeitpläne**, um sowohl die IDs der globalen Außensensoren als auch die Verknüpfungen mit diesen Sensoren zu übertragen. Überträgst du nur die Zonen, verwenden die Verknüpfungen die globalen Sensoren des Zielsystems. Exporte mit globalen Außensensoren oder Verweisen darauf erfordern mindestens Modell 39.

Exportiere die **Einstellungen**, um HVAC-Kompatibilitätsgruppen und ihre Benachrichtigungseinstellungen zu übernehmen. Dateien mit diesen Gruppen erfordern mindestens Modell 38. Das Zielsystem muss alle ausgewählten Klimageräte verwalten. Einzelheiten zu Konflikten sind in Sicherungen nicht enthalten.

Andernfalls verwendet ein Export mit einer Zone, in der **Automatisches erneutes Senden** deaktiviert ist, Modell 37. Bei älteren Zonensicherungen ist die Option standardmäßig aktiviert.

Andernfalls verwenden Exporte mit der Rückkehroption **Vorherige Konfiguration wiederherstellen** Modell 36 und erfordern einen Importer, der diese Option unterstützt. Andere Exporte mit einer Zone, deren Temperaturschritte bei **Null** beginnen, verwenden Modell 35 und erfordern einen Importer, der den Ausgangspunkt der Temperaturschritte unterstützt. Für ältere Zonensicherungen gilt **Geräteminimum**. Ansonsten verwenden Exporte Modell 34, wenn sie eine eingestellte Bedarfsquelle für eine gemeinsame Versorgung oder ein Thermostat enthalten. Diese Dateien erfordern Velair 1.9.3-beta.11 oder eine kompatible neuere Version. Exporte ohne eine dieser Einstellungen verwenden Modell 33. Dieses Modell lässt sich ab Velair 1.9.3-beta.9 und mit kompatiblen neueren Versionen importieren. Ältere unterstützte Importe verwenden Hysterese, wenn keine Bedarfsquelle eingestellt ist. Fehlen die Einstellungen für die Geräteabschaltung, bleibt sie deaktiviert und beide Mindestzeiten stehen auf null. Bewahre für ein Downgrade einen Export deiner vorherigen Version auf. Siehe das [Sicherungsbeispiel](linked-schedule-examples.de.md#back-up-the-whole-setup).

Beim Import wählst du die zu überschreibenden Bereiche. Ausgewählte Daten werden ersetzt; exportiere vorher, wenn ein Wiederherstellungspunkt nötig ist. Profil- und Modusdefinitionen sind portabel, ihre aktive Auswahl nicht. Velair behält aktive Profil-IDs, die noch existieren, und kehrt nur dann zu Standardzeitplänen zurück, wenn keine übrig bleiben.

Jeder neue Export zeichnet seine Temperatureinheit auf. Beim Import einer Datei aus dem anderen Einheitensystem rechnet Velair ausgewählte Temperaturwerte in die aktuelle Home-Assistant-Einheit um. An verfügbare Klimaentitäten gebundene Werte werden an deren wirksame Sollwertschrittweite angepasst. Unabhängige Werte verwenden sichere Genauigkeit, wenn keine gemeinsame Geräteschrittweite vorliegt. Der manuelle Zonen-Fallback ist portabel; die zuletzt lokal beobachtete Schrittweite wird bewusst nicht exportiert. Ältere Exporte ohne Einheit werden im Importbildschirm angekündigt und als Celsius interpretiert.

Lernen wird über die genaue Steuereinheits-ID zugeordnet: Home-Assistant-Klimaentitäts-ID für unabhängige Geräte oder stabile interne Gruppen-ID für Raumgruppen. Nicht zuordenbare Daten werden vor dem Import angezeigt und übersprungen. Passende Daten ersetzen die Kalibrierung; nicht enthaltenes lokales Lernen bleibt unverändert. Gruppenverläufe werden nicht auf Mitglieder verteilt. Lies [Raumgruppen](room-groups.de.md#learning-and-membership-changes) vor Entfernen oder Auflösen.

Das Wiederherstellen einer Gruppenlernsicherung stellt auch erforderliche Gruppenzuständigkeit und gemeinsame Konfiguration wieder her. Prüfe diese Abhängigkeiten in der Importvorschau; es ist keine isolierte Kalibrierungswiederherstellung ohne Mitgliedschaftsänderungen.

Vorkonditionierungseinstellungen sind bereits in **Thermostatzeitpläne** enthalten. Der separate Bereich **Vorkonditionierungs-Lerndaten** enthält den aufwendig aufgebauten lokalen Kalibrierungsverlauf.

<a id="maintenance"></a>
## Wartung

Die Einstellungen zeigen technische Versionsinformationen:

- Frontend-Build;
- Version des portablen Exportmodells;
- Speicher-/Modellversion;
- Integrationsversion.

Eine Rücksetzaktion löscht die gespeicherten Zeitplandaten von Velair. Dazu gehören Zeitpläne, Vorlagen, Anzeigeeinstellungen der Zonen, aktive temporäre Anpassungen und Pausen, zonenbezogene Regeln für externe Änderungen und aktive manuelle Anpassungen, Komfort- und Room-Assist-Einstellungen, Einstellungen und Lerndaten der adaptiven Vorkonditionierung sowie das Startverhalten. Anschließend erstellt Velair zur Temperatureinheit passende Standardwerte für die aktuell verwalteten Klimaentitäten. Die Auswahl der Diagnosekategorien und das aktuelle Laufzeitprotokoll bleiben verfügbar. Deine Navigationseinstellungen bleiben im Home-Assistant-Konto gespeichert. Mit **Tabs zurücksetzen** im Menüeditor stellst du die Standard-Tabs wieder her. Velair fragt vor dem Zurücksetzen der Zeitplandaten nach Bestätigung.

<a id="services"></a>
## Dienste

Velair stellt Home-Assistant-Dienste für Automatisierungen und Skripte bereit:

- `velair.set_temperature`
- `velair.set_hvac_mode`
- `velair.apply_schedule`
- `velair.boost`
- `velair.cancel_boost`
- `velair.activate_profile`
- `velair.deactivate_profile`
- `velair.enable_room_sensor_assist`
- `velair.disable_room_sensor_assist`
- `velair.pause`
- `velair.pause_zone`
- `velair.resume`
- `velair.resume_zone`
- `velair.set_external_change_policy`
- `velair.enter_manual_adjustment`
- `velair.resume_automatic_control`
- `velair.set_daily_schedule`
- `velair.copy_day_schedule`
- `velair.clear_schedule`
- `velair.update_block_preset`

Dienste mit Entitätsziel funktionieren nur für bei der Einrichtung ausgewählte Klimaentitäten. Bei einer nicht verwalteten Klimaentität weist Velair den Aufruf vor jeder Änderung ab.

<a id="velairupdate_block_preset"></a>
### `velair.update_block_preset`

Aktualisiert ein gespeichertes gemeinsames Preset über seinen stabilen `preset_key`. Teilaktualisierungen erhalten nicht angegebene Felder; ausdrücklicher Ersatz kann die Aktion ändern. Änderungen betreffen jede Referenz und verwenden die normalen Prüfungen, Übersteuerungsverantwortung und Vorkonditionierungs-Neuberechnung. [Preset-Automatisierungen](preset-automations.de.md) enthält Feldreferenz sowie Beispiele für Außentemperatur, Bereiche, Geräteoptionen und Ausschalten/Wiederherstellen. Der Dienst ändert eine gemeinsame Definition und wählt kein anderes Preset für einen Block.

<a id="velairactivate_profile"></a>
### `velair.activate_profile`

Aktiviert ein gespeichertes Klimaprofil und wendet sofort das wirksame aktuelle Verhalten an. Die gesamte aktive Profilauswahl wird ersetzt; nicht abgedeckte Zonen kehren zu Standardzeitplänen zurück. Verwende die von Velair gezeigte stabile Profil-ID statt des bearbeitbaren Anzeigenamens. Direkte Aktivierung setzt den Moduswähler auf `manual`. Weglassen von `profile_id` kehrt aus Kompatibilitätsgründen weiterhin zu Standardzeitplänen zurück; neue Automatisierungen sollten ausdrücklich `velair.deactivate_profile` verwenden.

```yaml
action: velair.activate_profile
data:
  profile_id: vacation
```

<a id="velairdeactivate_profile"></a>
### `velair.deactivate_profile`

Deaktiviert alle aktiven Profile und setzt jede Zone sofort auf ihren Standardzeitplan zurück.

```yaml
action: velair.deactivate_profile
```

<a id="velairset_temperature"></a>
### `velair.set_temperature`

Setzt eine verwaltete Klimaentität auf eine einzelne Temperatur oder einen unteren und oberen Sollwertbereich. `hvac_mode` ist optional.

Dieser auf Velair beschränkte Hilfsdienst gilt nur innerhalb von Velair und ersetzt nicht Home Assistants `climate.set_temperature`. Unterschiede:

- Er akzeptiert ausschließlich von Velair verwaltete Klimaentitäten.
- Er prüft Sollwerte gegen Velair bekannte Fähigkeiten und Temperaturgrenzen.
- Er verwendet Velairs HVAC-Modus-Fallbackregeln bei angegebenem Modus oder nötigem Einschalten.

Verwende native Home-Assistant-Klimadienste für allgemeine Klimasteuerung und `velair.set_temperature`, wenn eine Automatisierung ausschließlich verwaltete Klimaentitäten ansprechen soll.

Optional sind `fan_mode`, `preset_mode`, `swing_mode`, `swing_horizontal_mode` und `humidity` möglich. Velair wendet nur vom Ziel unterstützte Felder an.

```yaml
action: velair.set_temperature
data:
  entity_id: climate.living_room
  temperature: 21
  hvac_mode: heat
  fan_mode: quiet
```

Für einen Bereich lässt du `temperature` weg und gibst beide Grenzen an:

```yaml
action: velair.set_temperature
data:
  entity_id: climate.living_room
  target_temp_low: 20
  target_temp_high: 24
  hvac_mode: heat_cool
```

`temperature` und Bereichsfelder schließen sich gegenseitig aus. Beide Bereichsgrenzen müssen gemeinsam angegeben werden.

<a id="velairset_hvac_mode"></a>
### `velair.set_hvac_mode`

Setzt einen veröffentlichten HVAC-Modus außer Aus, ohne Solltemperatur zu senden. Velair akzeptiert nur lokal ausgeführte verwaltete Klimaentitäten, prüft den Modus gegen die Entität und erfasst den Befehl als Velair-eigene Aktion, damit er nicht als externe Anpassung gilt.

```yaml
action: velair.set_hvac_mode
data:
  entity_id: climate.living_room
  hvac_mode: auto
```

Verwende diesen Dienst, wenn eine Velair-Automatisierung ausschließlich den HVAC-Modus ändern soll. Es wird weder ein einzelner Sollwert noch ein Bereich mitgesendet. Integration oder Gerät können beim Moduswechsel ihren Zustand intern dennoch ändern. Erfolgreiche Übertragung deaktiviert aktives Room Assist, da Velair für diesen Befehl keinen Temperatursollwert mehr steuert. Fehlgeschlagene Übertragung lässt Room Assist unverändert und erzeugt kein erfolgreiches Sollwertereignis.

Für allgemeine Steuerung außerhalb von Velair verwende Home Assistants natives `climate.set_hvac_mode`. `off` wird bewusst abgewiesen. Verwende für dieses separate Ziel die passende Velair-Pausen-, Zeitplan- oder Klimaaktion.

<a id="velairapply_schedule"></a>
### `velair.apply_schedule`

Wendet den aktuell aktiven Zeitplanblock sofort an. Ohne `entity_id` gilt dies für alle verwalteten Klimaentitäten.

```yaml
action: velair.apply_schedule
data:
  entity_id: climate.living_room
```

<a id="velairboost"></a>
### `velair.boost`

Übersteuert eine Klimaentität vorübergehend. Beim Ablauf wendet Velair einen vorhandenen aktiven ausdrücklichen Zeitplansollwert an oder stellt ohne solchen Sollwert den vor der Anpassung erfassten Klimazustand wieder her.

```yaml
action: velair.boost
data:
  entity_id: climate.living_room
  temperature: 22
  duration_minutes: 45
  hvac_mode: heat
  fan_mode: high
```

Velair erfasst den wiederherstellbaren Zustand vor dem Anwenden. Ist die Klimaentität nicht verfügbar und ihr Zustand nicht sicher erfassbar, wird die Anpassung abgewiesen.

Standardmäßig erfordert der Start einer temporären Anpassung `duration_minutes` und ersetzt eine bestehende temporäre Anpassung. Mit dem optionalen Feld `expected_boost_start` vermeidest du, die Anpassung einer anderen Person zu überschreiben.

- Sende die Zeichenfolge `"none"` und eine Dauer, um nur zu starten, wenn keine temporäre Anpassung aktiv ist.
- Zum Bearbeiten übergib die genaue Zeichenfolge `started_at` aus `active_overrides` in der Zeitplanantwort von Velair. Lass `duration_minutes` weg, um die ursprüngliche Endzeit beizubehalten, oder gib eine neue Dauer an, um sie zu ändern. Nicht angegebene HVAC-Modi und Klimaoptionen bleiben erhalten. Lies vor jeder weiteren Änderung den aktualisierten Wert von `started_at`.

Velair lehnt eine veraltete Änderung ab, wenn die temporäre Anpassung abgelaufen ist, abgebrochen oder ersetzt wurde. Jede temporäre Anpassung hat weiterhin eine feste Endzeit.

Eine Bereichsanpassung verwendet `target_temp_low` und `target_temp_high` statt `temperature`, nach denselben Regeln wie `velair.set_temperature`.

Alternativ kann `temperature_offset` statt `temperature` oder eines Solltemperaturbereichs angegeben werden. Velair liest den aktuell vom Gerät gemeldeten Sollwert, bevor es Korrekturen von Room Assist oder der Vorbereitung aufhebt, addiert die vorzeichenbehaftete Differenz einmal und startet eine gewöhnliche temporäre Anpassung mit festem Sollwert. Der Zeitplansollwert wird weder verwendet noch nachgeführt. Die Differenz verwendet die in Home Assistant konfigurierte Temperatureinheit, auch bei Gruppen mit unterschiedlichen nativen Geräteeinheiten: Negative Werte senken den Sollwert, positive erhöhen ihn, auch beim Kühlen.

Beispielsweise lässt sich der aktuelle Gerätesollwert um drei Grad senken:

```yaml
action: velair.boost
data:
  entity_id: climate.living_room
  temperature_offset: -3
  duration_minutes: 60
```

Um ihn stattdessen um zwei Grad zu erhöhen:

```yaml
action: velair.boost
data:
  entity_id: climate.living_room
  temperature_offset: 2
  duration_minutes: 30
```

Überschreitet der berechnete Sollwert die wirksamen Klimagrenzen von Velair, verwendet die relative temporäre Anpassung den nächstgelegenen unterstützten Sollwert. Eine dauerhafte Home-Assistant-Benachrichtigung nennt den angeforderten Sollwert, den angewandten Sollwert und die erreichte Grenze. Normales Runden auf den Temperaturschritt des Geräts erzeugt diese Warnung nicht. Beispielsweise startet `28 °C + 5 °C` bei einer Obergrenze von `30 °C` eine temporäre Anpassung auf `30 °C`. Bei Bereichen werden beide Grenzen gemeinsam unter Beibehaltung der Breite verschoben: Aus `20–24 °C + 3 °C` wird bei einer Obergrenze von `25 °C` der Bereich `21–25 °C`. Auch wenn eine Grenze die Verschiebung vollständig verhindert, startet eine temporäre Anpassung mit dem unveränderten Sollwert.

Eine relative temporäre Anpassung erfordert einen gültigen gemeldeten Sollwert sowie ein kompatibles Sollwertformat und einen kompatiblen HVAC-Modus. Fehlende, ungültige oder nicht verfügbare Zustände werden abgewiesen; Velair ersetzt sie nicht durch die Raumtemperatur oder einen Zeitplansollwert. Gruppen erfordern einen gemeinsamen gemeldeten Gerätesollwert. Ein neuer Dienstaufruf liest den Sollwert erneut und kann Differenzen aufsummieren; erneute Übertragungsversuche und Neustarts verwenden den gespeicherten absoluten Sollwert. Dauer, Abbruch, Ersetzung und Rückkehrverhalten entsprechen anderen temporären Anpassungen. Formulare im Panel und in der Karte nehmen weiterhin absolute Sollwerte an.

Die Grenzwertbenachrichtigung wird erstellt, nachdem Home Assistant die begrenzte temporäre Anpassung angenommen hat; ein Fehler bei der Benachrichtigung blockiert die Klimasteuerung nicht. Die Warnung endet mit ihrer temporären Anpassung oder einer erfolgreichen Ersetzung. Beim Start entfernt die Integration alte Warnungen, ohne die Differenz neu zu berechnen oder die Warnung erneut zu erstellen. Das Ereignis `boost_started` meldet wie gewohnt den ermittelten absoluten Sollwert.

<a id="velaircancel_boost"></a>
### `velair.cancel_boost`

Beendet eine aktive temporäre Anpassung vorzeitig. Es gilt dasselbe Rückkehrverhalten wie beim normalen Ablauf: Ein Temperaturblock mit `Keep` verbindet seinen aktuellen Sollwert mit dem HVAC-Modus vor der temporären Anpassung; ausdrückliche Blöcke behalten ihr normales Verhalten. Ohne passenden Zeitplanblock stellt Velair den gespeicherten Klimazustand einschließlich unterstützter Geräteoptionen wieder her. Ohne aktive temporäre Anpassung hat der Aufruf keine Wirkung.

```yaml
action: velair.cancel_boost
data:
  entity_id: climate.living_room
```

<a id="velairenable_room_sensor_assist"></a>
### `velair.enable_room_sensor_assist`

Aktiviert Room Sensor Assist für eine verwaltete Klimaentität. Ein Raumtemperatursensor muss bereits im Room-Assist-Tab konfiguriert sein.

```yaml
action: velair.enable_room_sensor_assist
data:
  entity_id: climate.living_room
```

<a id="velairdisable_room_sensor_assist"></a>
### `velair.disable_room_sensor_assist`

Deaktiviert Room Sensor Assist für eine verwaltete Klimaentität. Hat Velair einen korrigierten Sollwert angewendet, stellt es den aktuellen Zeitplansollwert wieder her.

```yaml
action: velair.disable_room_sensor_assist
data:
  entity_id: climate.living_room
```

<a id="velairpause"></a>
### `velair.pause`

Pausiert die automatische Zeitplanausführung. Ohne `duration_minutes` wird sie unbefristet gestoppt.

```yaml
action: velair.pause
data:
  duration_minutes: 60
```

<a id="velairresume"></a>
### `velair.resume`

Setzt die automatische Zeitplanausführung fort und wendet den aktuellen Zeitplan an.

```yaml
action: velair.resume
```

<a id="velairpause_zone"></a>
### `velair.pause_zone`

Pausiert die automatische Zeitplanausführung einer verwalteten Klimaentität, während das übrige Velair weiterläuft. Lasse sowohl `duration_minutes` als auch `until_next_block` weg, um diese Zone unbefristet zu pausieren.

Setze `until_next_block: true`, damit diese Pause beim nächsten Blockbeginn im wirksamen Zeitplan der Zone endet. Es gilt die nominale Blockzeit, kein früherer Vorkonditionierungsstart. Der Ablaufzeitpunkt wird beim Dienstaufruf festgelegt und bleibt über Neustarts erhalten; spätere Zeitplanänderungen verschieben ihn nicht. Die Option ist nicht mit `duration_minutes` kombinierbar. Existiert kein zukünftiger Block, schlägt der Aufruf ohne Änderung der Zone fehl. Andere Pausengründe halten die Zone weiterhin pausiert, bis auch sie enden.

```yaml
action: velair.pause_zone
data:
  entity_id: climate.guest_room
  pause_id: external_control
  action: none
  until_next_block: true
```

Das optionale Feld `action` legt fest, wie das Gerät reagiert.

| Aktion | Zu Beginn der Pause | Wenn jemand das Gerät während der Pause einschaltet |
| --- | --- | --- |
| `none` (Standard des Dienstes) | Zustand unverändert lassen. | Eingeschaltet lassen. |
| `turn_off` | Ausschalten. | Erneut ausschalten. |
| `turn_off_once` | Einmal ausschalten. | Eingeschaltet lassen. |

Mit **Ausschalten und externe Anpassungen zulassen** (`turn_off_once`) lässt sich die Heizung oder Kühlung über Home Assistant oder am Thermostat wieder einschalten, ohne den Zeitplan fortzusetzen. Die Änderung startet keine manuelle Anpassung und ändert den Ablaufzeitpunkt der Pause nicht. Erfordert ein anderer aktiver Grund `turn_off`, bleibt das Gerät ausgeschaltet.

Bei `turn_off_once` fordert Velair das Ausschalten nur einmal an. Ist das Gerät nicht verfügbar, wird der Zeitplan trotzdem pausiert. Velair wiederholt die Anforderung weder nach einer Wiederverbindung noch nach einem Neustart, damit spätere externe Änderungen erhalten bleiben. Auch wenn du dieselbe `turn_off_once`-Pause mit derselben ID verlängerst, bleibt das Gerät unverändert.

Automatisierungen können ein optionales `pause_id` mit 1 bis 128 Buchstaben, Zahlen, Punkten, Unterstrichen, Doppelpunkten oder Bindestrichen senden. Es muss mit Buchstabe oder Zahl beginnen. Eine gekennzeichnete Pause ergänzt einen Grund, ohne Gründe anderer IDs zu ersetzen. Wiederverwenden der ID aktualisiert nur diesen Grund; identische Wiederholung hat keine Wirkung. Aufrufe ohne `pause_id` ersetzen die unabhängigen Zonenpausen durch eine einzige manuelle Pause. Der Grund [Manuelle Anpassung](manual-control.de.md) wird separat verwaltet.

Mit `expected_unpaused: true` wird die Anfrage abgelehnt, wenn in der Zone bereits ein Pausengrund aktiv ist, einschließlich einer manuellen Anpassung. Die Klimakarte und die Klimakarte für den Alltag prüfen dies, damit eine Pause erhalten bleibt, die bei geöffnetem Formular begonnen hat. Die Prüfung gilt mit und ohne `pause_id` und berücksichtigt nur die Gründe dieser Zone. Lasse das Feld weg oder setze es auf `false`, um das oben beschriebene Standardverhalten zu verwenden.

```yaml
action: velair.pause_zone
data:
  entity_id: climate.guest_room
  duration_minutes: 120
  action: turn_off
  pause_id: window_guard
```

<a id="velairresume_zone"></a>
### `velair.resume_zone`

Setzt die automatische Zeitplanausführung einer verwalteten Klimaentität fort. Standardmäßig wendet Velair deren aktuell aktiven Block an, sofern vorhanden. Gilt gerade kein Block, bleibt die Klimaentität unverändert.

Mit `pause_id` entfernt Velair ausschließlich diesen Grund. Andere Gründe halten die Zone pausiert; der Zeitplan wird erst nach Ende des letzten Grunds angewendet. Mit `resume_all: true` entfernst du ausdrücklich alle unabhängigen Zonenpausen. Die manuelle Anpassung bleibt erhalten. Lässt du beide Felder weg, gilt das bisherige Verhalten zum gemeinsamen Fortsetzen. Die Felder sind nicht kombinierbar; `resume_all: false` ohne ID wird abgewiesen.

Gründe laufen unabhängig ab. Verwendet ein verbleibender Grund `turn_off`, bleibt die wirksame Pausenaktion Ausschalten. Temporäre Anpassungen werden bei pausierter Zone abgewiesen.

```yaml
action: velair.resume_zone
data:
  entity_id: climate.guest_room
  apply_current_schedule: true
  pause_id: window_guard
```

<a id="velairset_daily_schedule"></a>
### `velair.set_daily_schedule`

Ersetzt den Zeitplan eines Wochentags einer verwalteten Klimaentität.

```yaml
action: velair.set_daily_schedule
data:
  entity_id: climate.living_room
  weekday: monday
  blocks:
    - start: "06:30"
      action: set_temperature
      temperature: 21
      hvac_mode: heat
      fan_mode: quiet
    - start: "09:00"
      action: turn_off
    - start: "18:00"
      action: set_temperature
      temperature: 20
      hvac_mode: heat
```

Zeitplanblöcke können optionale Werte `fan_mode`, `preset_mode`, `swing_mode`, `swing_horizontal_mode` und `humidity` enthalten. Nicht unterstützte Werte entfallen für die Zielklimaentität vor dem Speichern oder Anwenden.

Verwende `action: set_climate_options` mit mindestens einem dieser Felder und ohne Temperatur oder `hvac_mode`, um nur deren Home-Assistant-Dienste aufzurufen. Beispiel:

```yaml
action: velair.set_daily_schedule
data:
  entity_id: climate.living_room
  weekday: monday
  blocks:
    - start: "06:30"
      action: set_climate_options
      preset_mode: comfort
    - start: "22:00"
      action: set_climate_options
      preset_mode: eco
      fan_mode: quiet
```

<a id="velaircopy_day_schedule"></a>
### `velair.copy_day_schedule`

Kopiert einen gespeicherten Standardtag samt Vorlagenverknüpfung und Presetreferenzen auf gewählte Wochentage. Ohne `target_entity_ids` bleibt die Kopie innerhalb der Quellklimaentität; mit dieser Liste gilt sie für andere verwaltete Klimaentitäten. Alle gewählten Kombinationen aus Klimaentität und Wochentag werden in einer Transaktion geprüft und gespeichert.

```yaml
action: velair.copy_day_schedule
data:
  entity_id: climate.living_room
  source_weekday: monday
  target_weekdays:
    - tuesday
    - wednesday
    - thursday
```

Um dieselbe Montagskonfiguration auf andere Thermostate zu kopieren:

```yaml
action: velair.copy_day_schedule
data:
  entity_id: climate.living_room
  source_weekday: monday
  target_weekdays:
    - monday
  target_entity_ids:
    - climate.study
    - climate.bedroom
```

Der Dienst kopiert die zuletzt gespeicherte Quelle unter Konfigurationssperre. Optionales `expected_revision` weist den Vorgang bei geänderter Konfiguration ab; das Panel sendet seine aktuelle Revision automatisch. Profile werden über ihren eigenen vollständigen Profilablauf bearbeitet und gespeichert. Eine Kopie eines gespeicherten unabhängigen Tages entfernt die Vorlagenverknüpfungen der gewählten Zieltage; andere Tage bleiben erhalten.

<a id="velairclear_schedule"></a>
### `velair.clear_schedule`

Leert den Zeitplan eines Wochentags. Ohne `weekday` werden alle Wochentage dieser verwalteten Klimaentität geleert.

```yaml
action: velair.clear_schedule
data:
  entity_id: climate.living_room
  weekday: sunday
```

<a id="automation-events"></a>
## Automatisierungsereignisse

Velair sendet außerdem Home-Assistant-Ereignisse als mögliche Automatisierungsauslöser. Sie sind kurzlebig, werden nicht als Konfiguration gespeichert und ersetzen keine Diagnoseentitäten.

Alle Laufzeitereignisse verwenden denselben Home-Assistant-Ereignistyp:

```text
velair_event
```

Das Datenfeld `event` identifiziert Änderungen an Profilauswahl oder Zeitplanermodus, angewandte Sollwerte, Vorkonditionierungspläne und -beobachtungen, Komfortänderungen, Room-Assist-Zustands- und Sollwertänderungen, temporäre Anpassungen sowie Zonenpausen.

[Automatisierungsereignisse](automation-events.de.md) beschreibt genaue Ausgaberegeln, Behandlung wiederholter Ereignisse, verfügbare Felder und ein vollständiges Datenbeispiel je Ereignistyp.
