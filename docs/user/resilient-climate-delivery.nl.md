<a id="resilient-climate-delivery"></a>
# Betrouwbare overdracht van klimaatopdrachten
<!-- velair-docs:start -->
Vertalingen: [Engels origineel](resilient-climate-delivery.md) · [Español](resilient-climate-delivery.es.md) · [Français](resilient-climate-delivery.fr.md) · [Deutsch](resilient-climate-delivery.de.md) · [Italiano](resilient-climate-delivery.it.md) · [Nederlands](resilient-climate-delivery.nl.md) · [Polski](resilient-climate-delivery.pl.md) · [Português (Brasil)](resilient-climate-delivery.pt-br.md) · [Português (Portugal)](resilient-climate-delivery.pt-pt.md) · [Русский](resilient-climate-delivery.ru.md) · [Vertaalstatus](../translation-status.md)

<details>
<summary>Status van deze vertaling</summary>

| Gegeven | Status |
| --- | --- |
| Referentieversie | 1.9.3-beta.23 |
| Laatst gesynchroniseerd | 2026-12-31 |
| Taalcontrole | AI-ondersteunde vertaling |
| Vergeleken met het origineel | Gesynchroniseerd met het Engelse origineel. |

</details>

---
<!-- velair-docs:end -->

Velair bewaart de actuele opdrachten van de planner wanneer een beheerde thermostaat tijdelijk opnieuw verbinding maakt.

Als een entiteit `unknown` of `unavailable` wordt, wacht Velair totdat Home Assistant meldt dat deze weer beschikbaar is. Dit werkt via statuswijzigingen; Velair vraagt de apparaatstatus niet voortdurend op. Bij het herstellen van de verbinding controleert Velair wat er *nu* actief moet zijn. De opdracht die vóór de onderbreking gold, wordt niet opnieuw afgespeeld.

Stel bijvoorbeeld dat een afwezigheidsprofiel 17 °C vroeg terwijl een thermostaat offline was. Als je de thuismodus kiest voordat de verbinding wordt hersteld, bepaalt en verstuurt Velair de actuele doeltemperatuur van die modus, niet de achterhaalde opdracht voor 17 °C. Dezelfde regel geldt voor modi, tijdelijke aanpassingen, pauzes, Room Assist en vervroegde adaptieve voorconditionering.

<a id="automatic-delivery-retries"></a>
## Automatisch opnieuw verzenden

Klap onder **Instellingen → Klimaatapparaten en groepen** een lokaal aangestuurde zone uit. Onder **Gedrag** staat **Automatisch opnieuw verzenden** standaard aan. Voor alle leden van een kamergroep geldt dezelfde instelling.

Zet deze optie uit als je hub opdrachten al in een wachtrij plaatst. Velair doet dan één poging per nieuwe opdracht, ook als Home Assistant de aanroep weigert. Als Home Assistant de opdracht accepteert, wacht Velair maximaal 5 seconden op bevestiging. Ook een latere melding met de juiste waarde telt als bevestiging. Als je de optie uitzet, vervallen geplande herhaalpogingen. Een lopende aanroep kan worden afgerond. Bij het opslaan van de instelling verstuurt Velair geen klimaatopdracht.

Was de zone vóór de eerste poging offline, dan verstuurt Velair de actuele opdracht zodra de verbinding is hersteld. Is er al een poging gedaan en staat automatisch opnieuw verzenden uit, dan verstuurt Velair die opdracht bij het herstellen van de verbinding niet nogmaals. Bij een groep die opdrachten naar alle leden stuurt, doet Velair de poging zodra minstens één lid beschikbaar is. Als automatisch opnieuw verzenden uitstaat, ontvangen leden die op dat moment nog offline zijn die opdracht ook later niet meer.

Als automatisch opnieuw verzenden aanstaat en Home Assistant een aanroep weigert of het klimaatapparaat een andere doelwaarde blijft melden, probeert Velair het voor die opdracht nog maximaal twee keer. De eerste herhaalpoging volgt na ongeveer 2 seconden en de tweede ongeveer 10 seconden later. Na de laatste geaccepteerde poging wacht Velair 5 seconden op een melding van de doelwaarde. Zodra het apparaat de gevraagde waarde meldt, is deze bevestigd en zijn er geen herhaalpogingen meer nodig.

Herstel is onafhankelijk voor elke beheerde zone. Als meerdere afzonderlijke klimaatapparaten tegelijk van blok veranderen, wordt alleen het apparaat waarvan de doelwaarde blijft afwijken opnieuw aangestuurd. De andere apparaten worden niet vertraagd en ontvangen hun opdrachten niet opnieuw. Deze controles gebruiken de gemelde statussen van Home Assistant en bestaande listeners voor statuswijzigingen, zonder periodieke uitlezing van het apparaat.

Voor elke herhaalpoging controleert Velair de huidige opdracht opnieuw, inclusief een nieuw blok, een tijdelijke aanpassing of pauze. Een nieuwere opdracht, het stoppen van Velair of het ontladen van de integratie annuleert verouderd lopend werk voor dat apparaat. Diagnostiek toont of de bevestiging in afwachting is, ontvangen is, na een herhaalpoging is hersteld of nog ontbreekt. Een herstelde stille fout blijft ook in de begrensde overdrachtsgeschiedenis staan.

Als automatisch opnieuw verzenden aanstaat, blijven bij het herstellen van de verbinding de lopende bevestigingstermijn en de resterende herhaalpogingen behouden. Als er geen bevestiging of herhaalpoging meer openstaat, begint Velair opnieuw met het verzenden van de actuele doelwaarde. Gewone statusmeldingen zetten de teller voor herhaalpogingen nooit terug op nul. Een latere melding met de gevraagde waarde heft de afwijking op zonder dat Velair een nieuwe opdracht verstuurt.

Als Home Assistant stopt of opnieuw opstart, annuleert Velair openstaande hersteltaken en bevestigingstimers zonder te wachten op apparaten die offline zijn.

Handmatige temperatuuracties worden eenmalig uitgevoerd. Velair past een oude handmatige doeltemperatuur niet alsnog toe nadat het apparaat opnieuw verbinding heeft gemaakt.

Ook bij **Uitschakelen en externe aanpassingen toestaan** (`turn_off_once`) doet Velair maar één poging, zelfs als automatisch opnieuw verzenden aanstaat. Was het apparaat offline, dan blijft de zone- of profielpauze actief. Bij het herstellen van de verbinding slaat Velair de uitschakelopdracht over om een latere externe wijziging niet ongedaan te maken.

Een Velair-gebeurtenis die aangeeft dat een opdracht is toegepast, betekent dat Home Assistant de volledige reeks klimaataanroepen heeft geaccepteerd, inclusief de gevraagde modus en ondersteunde opties. Dit bevestigt niet dat het fysieke apparaat de temperatuur heeft bereikt. Bekijk de status van de klimaatentiteit en de diagnosegegevens van de apparaatintegratie om de fysieke werking te volgen.

Dit gedrag geldt voor verwarmen, koelen, afzonderlijke doeltemperaturen, oorspronkelijke `heat_cool`-bereiken, uitschakelen en ondersteunde ventilator-, preset-, zwenk- en vochtigheidsopties. Blokken met alleen opties gebruiken dezelfde controle op de overdracht, zonder een doeltemperatuur of HVAC-modus in te stellen. Hun serviceaanroepen worden achtereenvolgens uitgevoerd: als een latere aanroep mislukt, kan een eerdere optie al zijn gewijzigd, maar Velair meldt het volledige blok dan niet als toegepast.
