<a id="resilient-climate-delivery"></a>
# Zuverlässige Übermittlung von Klimasteuerbefehlen
<!-- velair-docs:start -->
Übersetzungen: [Englisches Original](resilient-climate-delivery.md) · [Español](resilient-climate-delivery.es.md) · [Français](resilient-climate-delivery.fr.md) · [Deutsch](resilient-climate-delivery.de.md) · [Italiano](resilient-climate-delivery.it.md) · [Nederlands](resilient-climate-delivery.nl.md) · [Polski](resilient-climate-delivery.pl.md) · [Português (Brasil)](resilient-climate-delivery.pt-br.md) · [Português (Portugal)](resilient-climate-delivery.pt-pt.md) · [Русский](resilient-climate-delivery.ru.md) · [Übersetzungsstatus](../translation-status.md)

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

Velair bewahrt die aktuelle Steuerungsabsicht des Zeitplaners, wenn sich ein verwaltetes Thermostat vorübergehend neu verbindet.

Wechselt eine Entität zu `unknown` oder `unavailable`, wartet Velair, bis Home Assistant sie wieder als verfügbar meldet. Zustandsänderungen lösen dieses Verhalten aus; Velair fragt das Gerät nicht regelmäßig ab. Nach der Wiederverbindung prüft Velair, was *jetzt* gelten soll. Der vor dem Ausfall gültige Befehl wird nicht einfach erneut gesendet.

Ein Beispiel: Ein Abwesenheitsprofil hat 17 °C angefordert, während ein Thermostat offline war. Wird vor der Wiederverbindung der Zuhause-Modus gewählt, ermittelt und übermittelt Velair die aktuelle Zuhause-Zieltemperatur statt des veralteten Befehls für 17 °C. Dasselbe gilt für Modi, temporäre Anpassung, Pause, Room Assist und die frühzeitige adaptive Vorkonditionierung.

<a id="automatic-delivery-retries"></a>
## Automatisches erneutes Senden

Klappe unter **Einstellungen → Klimageräte und Gruppen** eine lokal gesteuerte Zone auf. Unter **Verhalten** ist **Automatisches erneutes Senden** standardmäßig aktiviert. In einer Raumgruppe gilt die Einstellung für alle Mitglieder.

Deaktiviere die Option, wenn deine Zentrale Befehle bereits in eine Warteschlange stellt. Velair unternimmt dann pro neuer Anforderung genau einen Versuch, auch wenn Home Assistant den Aufruf ablehnt. Nimmt Home Assistant den Befehl an, wartet Velair bis zu 5 Sekunden auf die Bestätigung und erkennt auch spätere passende Meldungen an. Beim Deaktivieren entfallen ausstehende Wiederholungen. Ein bereits laufender Aufruf kann abgeschlossen werden. Das Speichern der Einstellung sendet keinen Befehl an das Klimagerät.

War die Zone vor dem ersten Versuch offline, übermittelt Velair die aktuelle Anforderung, sobald die Verbindung wiederhergestellt ist. Hat bereits ein Versuch stattgefunden, sendet Velair die Anforderung bei deaktivierten Wiederholungen nach der Wiederverbindung nicht erneut. Bei einer Gruppe, die Befehle an alle Mitglieder sendet, erfolgt der Versuch, sobald mindestens ein Mitglied verfügbar ist. Sind Wiederholungen deaktiviert, erhalten Mitglieder, die dann noch offline sind, diese Anforderung auch später nicht.

Sind Wiederholungen aktiviert und lehnt Home Assistant einen Aufruf ab oder meldet das Klimagerät weiterhin einen anderen Sollwert, unternimmt Velair für diesen Vorgang höchstens zwei weitere Versuche. Der erste erfolgt nach etwa 2 Sekunden, der zweite nach weiteren 10 Sekunden. Nach dem letzten angenommenen Versuch wartet Velair 5 Sekunden auf die Sollwertmeldung. Sobald das Gerät den angeforderten Wert meldet, ist er bestätigt und es sind keine weiteren Versuche nötig.

Die Wiederherstellung erfolgt unabhängig für jede verwaltete Zone. Wechseln mehrere separate Klimageräte gleichzeitig den Block, erhält nur das Gerät mit weiterhin abweichendem Zielwert eine Wiederholung. Die anderen Geräte werden weder aufgehalten noch erneut angesteuert. Die Prüfungen verwenden die von Home Assistant gemeldeten Zustände und vorhandene Listener für Zustandsänderungen, ohne das Gerät regelmäßig abzufragen.

Vor jeder Wiederholung prüft Velair die aktuelle Steuerungsabsicht erneut, einschließlich eines neuen Blocks, einer temporären Anpassung oder Pause. Eine neuere Absicht oder das Stoppen beziehungsweise Entladen von Velair verwirft veraltete ausstehende Aufgaben für dieses Klimagerät. Die Diagnose zeigt, ob die Bestätigung aussteht, vorliegt, nach einer Wiederholung wiederhergestellt wurde oder weiterhin fehlt. Ein behobener stiller Fehler bleibt ebenfalls im begrenzten Übermittlungsverlauf erhalten.

Bei aktivierten Wiederholungen bleiben nach einer Wiederverbindung die laufende Bestätigungsfrist und die verbleibenden Versuche erhalten. Steht weder eine Bestätigung noch ein weiterer Versuch aus, startet Velair einen neuen Übermittlungsvorgang für den aktuellen Sollwert. Normale Zustandsmeldungen setzen den Versuchszähler nicht zurück. Eine verspätete Meldung mit dem angeforderten Sollwert hebt die Abweichung auf, ohne einen weiteren Befehl auszulösen.

Beim Stoppen oder Neustarten von Home Assistant bricht Velair ausstehende Wiederherstellungsaufgaben und Bestätigungstimer ab, ohne auf Geräte zu warten, die offline sind.

Manuelle Temperaturaktionen werden nur einmal ausgeführt. Velair wendet eine alte manuelle Zieltemperatur nach der Wiederverbindung des Geräts nicht nachträglich an.

Auch bei **Ausschalten und externe Anpassungen zulassen** (`turn_off_once`) unternimmt Velair nur einen Versuch, selbst wenn automatisches erneutes Senden aktiviert ist. War das Gerät offline, bleibt die Zonen- oder Profilpause aktiv. Bei der Wiederverbindung sendet Velair keinen Ausschaltbefehl, damit eine spätere externe Änderung erhalten bleibt.

Ein Velair-Ereignis über eine angewendete Aktion bedeutet, dass Home Assistant die vollständige Folge der Klimasteueraufrufe einschließlich des angeforderten Modus und der unterstützten Optionen angenommen hat. Es bestätigt nicht, dass das physische Gerät die Temperatur erreicht hat. Den tatsächlichen Betrieb kannst du über den Zustand der Klimaentität und die Diagnose der Geräteintegration beobachten.

Dieses Verhalten unterstützt Heizen, Kühlen, einzelne Zieltemperaturen, native `heat_cool`-Bereiche, Ausschaltaktionen sowie unterstützte Optionen für Lüfter, Voreinstellung, Schwenkfunktion und Luftfeuchtigkeit. Blöcke, die nur Optionen ändern, verwenden dieselbe Übermittlungsgrenze, ohne eine Zieltemperatur oder einen HVAC-Modus zu setzen. Ihre Dienstaufrufe werden nacheinander ausgeführt: Scheitert ein späterer Aufruf, kann eine frühere Option bereits geändert worden sein. Velair meldet den vollständigen Block dann jedoch nicht als angewendet.
