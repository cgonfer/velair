<a id="shared-climate-supply"></a>
# Gedeelde klimaattoevoer
<!-- velair-docs:start -->
Vertalingen: [Engels origineel](shared-climate-supply.md) · [Español](shared-climate-supply.es.md) · [Français](shared-climate-supply.fr.md) · [Deutsch](shared-climate-supply.de.md) · [Italiano](shared-climate-supply.it.md) · [Nederlands](shared-climate-supply.nl.md) · [Polski](shared-climate-supply.pl.md) · [Português (Brasil)](shared-climate-supply.pt-br.md) · [Português (Portugal)](shared-climate-supply.pt-pt.md) · [Русский](shared-climate-supply.ru.md) · [Vertaalstatus](../translation-status.md)

<details>
<summary>Status van deze vertaling</summary>

| Gegeven | Status |
| --- | --- |
| Referentieversie | 1.9.3-beta.19 |
| Laatst gesynchroniseerd | 2026-12-24 |
| Taalcontrole | AI-ondersteunde vertaling |
| Vergeleken met het origineel | Gesynchroniseerd met het Engelse origineel. |

</details>

---
<!-- velair-docs:end -->

Gedeelde klimaattoevoer regelt één gedeelde `switch`, bijvoorbeeld een relais voor ketelvraag, op basis van de vraag van de gekoppelde thermostaten. Velair kan de vraag schatten op basis van de kamertemperatuur of de gemelde thermostaatactiviteit gebruiken. Schakel een toevoer in via **Toevoerregeling** zodra deze is ingesteld.

<a id="configure-a-supply"></a>
## Een toevoer instellen

Open **Toevoerregeling** in het Velair-paneel en kies **Toevoer toevoegen**. Selecteer een toevoer in de lijst om de details ernaast te bewerken, of eronder op een smal scherm. De lege lijst biedt dezelfde toevoegactie. **Gedeelde toevoeren** bevat geregelde verwarmings- of koelcircuits en staat los van algemene thermostaatgroepen.

Gebruik **Omhoog verplaatsen** en **Omlaag verplaatsen** naast opgeslagen toevoeren om deze lijst te ordenen. De toevoerkiezer in de kaarteditor gebruikt dezelfde volgorde. Een verplaatsing slaat de weergavepositie op, onafhankelijk van openstaande toevoerwijzigingen, en behoudt de opgeslagen automatische regeling. Zie [Bibliotheekvolgorde](usage.nl.md#library-order).

Vul de **Toevoernaam** in, kies een bestaande **Toevoerschakelaar**, het **Doel van de toevoer** (Verwarmen of Koelen) en de beheerde thermostaten van dat circuit. Elke schakelaar mag bij slechts één toevoer horen. Velairs eigen bedieningsschakelaars mogen geen toevoeruitgangen zijn.

Het doel beschrijft wat de gedeelde apparatuur levert; het wijzigt geen HVAC-modi van thermostaten. Warmtetoevoer reageert alleen op warmtevraag, koeltoevoer alleen op koelvraag.

Elk lijstitem toont het doel, het aantal thermostaten, de schakelaar en de opgeslagen automatische regeling. Naam, schakelaar en doel bewerk je rechtstreeks in het bovenste overzicht, naast de inschakelknop. Elke instelling staat er één keer; er is geen afzonderlijke sectie Toevoerinstellingen. **Schakelaarstatus** is de waargenomen entiteitsstatus; de regeling in de lijst beschrijft de opgeslagen instelling. Inschakelen wijzigt een concept totdat je opslaat: een niet-opgeslagen ingeschakelde knop kan daarom naast een opgeslagen Uitgeschakeld-status staan. Vraag wordt niet beoordeeld terwijl de regeling uitgeschakeld of onderbroken is. Infoknoppen verklaren deze verschillen, schakelaarbeheer, doel en timing zonder het formulier uit te breiden.

**Toevoer verwijderen** is de prullenbak in het lijstitem. Ook verwijderen blijft een concept totdat je opslaat. Open **Tijdinstellingen**, **Vraag en hysterese** of **Gekoppelde thermostaten** voor de betreffende instellingen. Het hulppictogram naast de functietitel opent een samenvatting en deze gids. Wisselen tussen toevoeren bewaart concepten. **Toevoeren opslaan** onderaan de editor past de volledige bewerkte lijst inclusief verwijderingen toe. Tijdens het bewerken van een concept blijft de actie zichtbaar als de onderkant buiten beeld is. De actie blijft ook in de lege lijst beschikbaar nadat je de laatste toevoer verwijdert. Net als bij Sjablonen en Presets is er geen afzonderlijke verwerpknop. Bij het verlaten met wijzigingen vraagt Velair of je die wilt verwerpen; terugkeren herstelt dan de opgeslagen lijst. Navigatie wacht tijdens opslaan of hervatten.

Alle waarden terugzetten op hun opgeslagen waarde wist het concept. Live configuratie-updates en **Automatische regeling hervatten** zijn dan weer beschikbaar. Opgeslagen wijzigingen bereiken andere verbonden panelen, ook als de vraag gelijk blijft.

Stel de **Bron van de vraag** voor de toevoer in onder **Vraag en hysterese**.

- **Hysterese** is de standaard. Velair vergelijkt de kamertemperatuur met de doeltemperatuur om te bepalen wanneer verwarming of koeling nodig is.
- **Thermostaatactiviteit** volgt de gemelde verwarmings- of koelactiviteit. Kies deze optie pas als je hebt gecontroleerd dat de thermostaat **Verwarmen** of **Koelen** meldt terwijl de gedeelde toevoer nog uitstaat.

Voor elke gekoppelde thermostaat is **Vraagbron van de toevoer gebruiken** de standaard. Onder **Gekoppelde thermostaten** kun je per thermostaat een andere bron instellen. Kan een thermostaat pas na het starten van de toevoer vraag aangeven, kies dan voor die thermostaat **Hysterese gebruiken**.

Voor thermostaten met **Hysterese** stel je het gedrag en de afstanden van de toevoer in. Elke thermostaat erft het gedrag en kan eigen numerieke waarden gebruiken. Bij elke geselecteerde thermostaat kies je onder **Thermostaathysterese** tussen **Toevoerhysterese gebruiken** en **Aangepaste hysteresewaarden**. Afwijkende waarden en effectieve grenzen staan onder de vraagbron van de thermostaat. Bij aangepaste hysterese zijn beide waarden afzonderlijk over te nemen. Het zijn temperatuurverschillen in de eenheid van het paneel. Bij een andere eenheid worden ze als verschillen omgerekend. Schakel je over op **Thermostaatactiviteit**, dan bewaart Velair de hysteresewaarden voor later gebruik.

Numerieke velden melden fouten tijdens het typen. Hysteresewaarden moeten eindig en niet-negatief zijn. Een lege thermostaatuitzondering erft de toevoerwaarde. Opslaan is niet beschikbaar zolang een toevoer ongeldige getallen bevat; de lijst markeert de toevoer die aandacht vraagt.

Sla uitdrukkelijk op om de configuratie toe te passen. Een ingeschakelde toevoer geeft Velair exclusieve automatische controle over de schakelaar. Vermijd een andere automatisering die dezelfde uitgang voortdurend regelt.

Opslagfouten staan naast de opslagactie. Configuratiefouten noemen toevoer, veld en correctie. Velair selecteert de toevoer, opent de juiste sectie, markeert het veld en geeft het focus. Home Assistant- en verbindingsfouten behouden hun oorspronkelijke uitleg zonder verwijzing naar een ongerelateerd veld. Concepten blijven bewaard voor correctie en opnieuw proberen, ook na het verwijderen van de laatste toevoer.

<a id="live-status"></a>
## Live status

Kies **Live status** in de detailkop van een opgeslagen toevoer om de alleen-lezenmonitor te openen. Deze gebruikt de opgeslagen configuratie, ook bij niet-opgeslagen wijzigingen. Nieuwe toevoeren moeten eerst worden opgeslagen.

De samenvatting toont de door Home Assistant gemelde schakelaarstatus, het aantal vragende thermostaten en de automatische besturingsstatus inclusief minimale-uit- en uitschakelwachttijden. Vraag en een Aan-schakelaar bevestigen geen fysieke verwarming, koeling, klepopening of stroming.

Als de vraag op temperatuur is gebaseerd en de metingen beschikbaar zijn, toont de temperatuurlijn de actuele meting, effectieve doeltemperatuur en start- en stopgrenzen. Een gearceerde band in dezelfde themakleur als Room Assist markeert het interval, onafhankelijk van vraag. Bij vraag loopt een dunne pijl over de temperatuurlijn van huidige waarde naar stopgrens: oranje bij verwarmen, blauw bij koelen. Dit toont gevraagde temperatuurrichting, geen fysieke warmtestroom of bevestigde werking. Zonder vraag verdwijnt de pijl, wordt de actuele markering neutraal en blijft de statische band. Temperatuur stijgt voor verwarmen en koelen naar rechts. Waarden en grenslabels blijven zichtbaar zonder aanwijzen, ook mobiel. Huidige en doelwaarden staan gecentreerd boven hun echte posities; nabije labels krijgen aparte rijen. Elke start-/stopmarkering groepeert grenstemperatuur met getekende afstand tot doel, zonder aparte grenstabel.

Labels benadrukken de volgende relevante grens. Bij vraag geeft **Stopt bij** de stopgrens aan. Voordat de meting de startdrempel passeert, heet deze **Ondergrens** bij verwarmen of **Bovengrens** bij koelen. Na passeren naar de vastgehouden band duidt **Herstart bij** de volgende cyclusgrens aan. Zonder vraag wordt **Start bij** benadrukt en blijft de andere grens neutraal. Samenvallende grenzen delen één markering. Onbekende vraag blijft neutraal zonder vraag aan te nemen.

Bij **Thermostaatactiviteit** toont de temperatuurlijn de huidige meting en, indien beschikbaar, het door de thermostaat gemelde setpoint of bereik. Oranje golven duiden op warmtevraag, blauwe op koelvraag. Komt er een nieuwe vraag terwijl de monitor openstaat, dan pulseren de golven één keer en blijven ze daarna stilstaan tot de vraag eindigt. Met verminderde beweging staan ze altijd stil. Het toevoeroverzicht toont de gemelde schakelaarstatus en eventuele wachttijd afzonderlijk. Ontbrekende activiteit wordt als onbekend weergegeven.

Als Room Assist de vraag bepaalt, benoemt de monitor die bron en gebruikt zijn kamersensor en vastgelegde regelgrenzen in plaats van een gecorrigeerd thermostaatinstelpunt als kamerdoel. **Waarom wordt mijn toevoerhysterese niet gebruikt?** opent uitleg over voorrang en inactieve toevoerinstellingen. De uitleg blijft dicht tot selectie en behoudt zijn open toestand bij updates. Normale start-/stopinstructies worden niet onder de grafiek herhaald; ontbrekende of niet-beoordeelde data krijgt wel uitleg. Bijvoorbeeld: comfortdoel 17 °C en Room Assist-grenzen 16/18 °C betekenen startafstand 1 °C onder en stopafstand 1 °C boven doel, ook als de ongebruikte toevoerstartafstand 0.2 °C is. Oorspronkelijke bereiken kunnen één schakelgrens gebruiken: gedeelde start-/stopmarkeringen betekenen niet nul afstand tot comfortdoel. Ontbrekende metingen en niet-beoordeelde vraag worden expliciet getoond in plaats van oude vraag als live te behouden. Uitgeschakelde thermostaten en uitgeschakelde/opgeschorte toevoeren tonen beschikbare huidige waarden zonder niet-beoordeelde doelen of regelgrenzen.

De monitor ontvangt updates terwijl hij open is en stopt zijn abonnement bij sluiten. Hij toont de laatste Home Assistant-metingen, verhoogt de meldfrequentie niet, simuleert geen temperaturen en bewaart geen geschiedenis.

<a id="how-estimated-demand-works"></a>
## Hoe geschatte vraag werkt

Nieuwe toevoeren gebruiken **Stoppen bij doeltemperatuur**, met **Inschakelhysterese** van **0,3 °C** of **0,54 °F** en nul **Uitschakelhysterese**. Dit zijn gelijkwaardige temperatuurverschillen. Thermostaatuitzonderingen erven de toevoerwaarden tenzij je aangepaste kiest. De voorbeelden hieronder gebruiken andere waarden om elke modus te verduidelijken.

Is **Hysterese** de bron van de vraag, dan bepaalt die een start- en stopgrens. Daartussen blijft de vorige vraag behouden. Alle vergelijkingen omvatten de grens zelf. Voorbeelden met een doel van 22 °C:

Hysteresewaarden zijn temperatuurverschillen ten opzichte van de doeltemperatuur. De inschakelhysterese bepaalt wanneer de vraag begint. De uitschakelhysterese bepaalt hoe ver de temperatuur voorbij het doel moet komen, in de verwarmings- of koelrichting, om de vraag te beëindigen. Stoppen bij doeltemperatuur gebruikt nul voor de uitschakelhysterese. Symmetrisch gebruikt aan beide zijden dezelfde waarde; Aangepaste hysterese stelt beide waarden afzonderlijk in.

| Gedrag | Waarden | Verwarmen: start / stop | Koelen: start / stop |
| --- | --- | --- | --- |
| Stoppen bij doeltemperatuur (standaard) | Inschakelhysterese 0.5 °C | ≤21.5 / ≥22 °C | ≥22.5 / ≤22 °C |
| Symmetrisch | Symmetrische hysterese 0.5 °C per zijde | ≤21.5 / ≥22.5 °C | ≥22.5 / ≤21.5 °C |
| Aangepaste hysterese | Inschakelhysterese 0.5 °C; uitschakelhysterese 0.2 °C | ≤21.5 / ≥22.2 °C | ≥22.5 / ≤21.8 °C |

Het diagram in **Vraag en hysterese** volgt wijzigingen in doel, gedrag en afstanden. Het gebruikt een benoemd voorbeelddoel in plaats van een actuele thermostaatwaarde. Temperaturen staan bij start- en stopmarkeringen; haakjes verbinden elke hystereseafstand met het doel. De benoemde kamertemperatuuras loopt naar rechts op. De uitleg eronder zegt dat tussen start en stop alleen een bestaande vraag doorgaat. Verwarming vraagt toevoer aan de koudere kant, koeling aan de warmere kant. Het diagram verklaart de schatting en simuleert geen apparatuur of vertragingen. Het voorbeelddoel is 22 °C of 72 °F. Tijdens een lege, onvolledige of ongeldige invoer houdt een grijs diagram zonder temperaturen dezelfde hoogte totdat de invoer geldig is.

**Inschakelhysterese** is het temperatuurverschil vanaf het doel voordat verwarming of koeling wordt gevraagd. **Uitschakelhysterese** is het verschil voorbij het doel waar de vraag eindigt. **Symmetrische hysterese** geldt aan elke kant en is niet de totale bandbreedte. **Aangepaste hysterese** stelt beide apart in. Beide mogen nul zijn; bij beide nul betekent precies op doel geen vraag. Binnen de band wordt na herstart of doel-/hysteresewijziging geen nieuwe vraag aangenomen. Moduswissels bewaren eigen stopwaarden die weer gelden bij **Aangepaste hysterese**.

**Stoppen bij doeltemperatuur** is het aanbevolen beginpunt voor gewone thermostaten. **Symmetrisch** en **Aangepaste hysterese** zijn geavanceerd: een thermostaat kan de klep sluiten of de compressor stoppen bij het doel voordat de kamer de stopgrens voorbij het doel bereikt. De gedeelde bron kan dan gevraagd blijven. Deze instellingen schatten vraag, wijzigen geen eigen schakelgrenzen van de thermostaat en forceren geen warmtestroom.

Houd grenzen van afzonderlijke warmte- en koeltoevoeren uit elkaar wanneer ze een bereikthermostaat delen. Grote stopafstanden kunnen warmtevraag vasthouden terwijl koeling start, of andersom. Toevoeren combineren vraag onafhankelijk en vergrendelen tegengestelde uitgangen niet. Gebruik waar nodig geschikte apparatuurvergrendelingen.

De bron wordt gevraagd zodra minstens één gekoppelde thermostaat geldige vraag heeft. Een uitgeschakelde thermostaat of onverenigbare HVAC-richting vraagt niets, behalve een geldige wachtende aanvraag van [Apparaat uitschakelen](#equipment-shutdown) die Room Assist beheert. Ontbrekende of niet-beschikbare temperatuurgegevens geven onbekende vraag en behouden een eerdere vraag niet onbeperkt. Andere geldige kamers kunnen nog vraag leveren. Zonder geldig vragende kamer schakelt de toevoer na de ingestelde vertraging uit.

Actuele thermostaatdoelen gelden, inclusief handmatige wijzigingen en doelen van voorconditionering of Geplande terugkeer. Een schema pauzeren schakelt automatische toevoer niet uit. Geldige bereiken gebruiken standaard de ondergrens bij verwarmen en bovengrens bij koelen. Met een **Referentie-instelpunt** voor vaste Verwarmen of Koelen bij **Instellingen → Klimaatapparaten en groepen** gebruikt de toevoer dezelfde grens en de vaste modusrichting. Een dubbelzinnig doel kan geen vraag leveren.

<a id="how-thermostat-activity-works"></a>
## Hoe thermostaatactiviteit werkt

Open in Home Assistant **Ontwikkelaarshulpmiddelen → Statussen** en zoek de `climate`-entiteit van de thermostaat. Controleer of het kenmerk `hvac_action` verandert in `heating` of `cooling` terwijl de gedeelde toevoer nog uitstaat. Controleer dit voordat je **Thermostaatactiviteit** kiest. Een thermostaat die activiteit pas meldt nadat de toevoer is ingeschakeld, heeft een andere bron nodig om de toevoer te starten.

Een beschikbare thermostaat in een geschikte HVAC-modus vraagt toevoer zodra de activiteit overeenkomt met het doel van de toevoer. Een inactieve thermostaat vraagt geen toevoer. Ontbrekende of onbekende activiteit geeft onbekende vraag en schakelt de toevoer niet in. Velair blijft de gekozen bron gebruiken. Kies **Hysterese gebruiken** bij de thermostaat als je voor die thermostaat op temperatuur wilt regelen. Andere thermostaten met geldige vraag kunnen de toevoer blijven aanvragen.

Gebruikt een kamergroep **Thermostaatactiviteit**, dan controleert Velair, afhankelijk van de uitvoeringsmodus, de geselecteerde bedieningsthermostaat of alle uitvoerende thermostaten. Elk actief lid met een passende activiteit kan toevoer aanvragen. Vraagt geen enkel lid om toevoer en is minstens één van de gecontroleerde activiteiten onbekend, dan is de vraag van de kamergroep onbekend.

<a id="room-assist"></a>
## Room Assist

Een blauw informatiepaneel bovenaan **Vraag en hysterese**, vóór de gedragskeuze, verklaart de voorrang van Room Assist en wanneer toevoerhysterese geldt.

Wanneer Room Assist het actieve kamerdoel beheert, volgt de gedeelde toevoer de bevestigde effectieve vraag, ongeacht de ingestelde vraagbron. Bij gewone regeling vraagt de fase `towards_upper` warmte bij vaste verwarming en `towards_lower` koeling bij vaste koeling. Oorspronkelijke bereikregeling volgt de bevestigde richting. De schakelgrenzen van Room Assist blijven leidend; toevoerhysterese en kameroverrides worden niet nogmaals toegepast.

Tijdens vroege voorbereiding met een positief ingestelde instelpuntverschuiving neemt Room Assist ook de tijdelijke verwarmings- of koelvraag van die voorbereiding op in de effectieve vraag. De gewone hysteresefase blijft apart behouden. Een verwarmingsdoel `21 °C` met voorbereidingsmarge `0.1 °C` kan bijvoorbeeld warmte vragen tot `20.9 °C`, ook als de gewone fase rustte. Koelen naar `24 °C` werkt spiegelbeeldig bij `24.1 °C`. Het tijdelijke apparaatinstelpunt is geen nieuw kamerdoel. Na de extra hervat Room Assist de gewone vraag; die kan de aanvraag stoppen of voortzetten. De toevoer blijft bestaande vertragingen, minimumtijden en samenvoeging van kamervragen toepassen, zonder aparte voorbereidingsregel.

Alleen bevestigde actuele regelintentie wordt gebruikt. Een ongeldig of nog niet bevestigd ondersteund doel blijft onbekend totdat een geldige bevestiging beschikbaar is. Als voorbereiding vervalt, wordt ook de oude tijdelijke vraag ongeldig wanneer herstel van het gewone doel mislukt.

Het gecorrigeerde thermostaatdoel wordt niet vergeleken met een externe kamersensor. Room Assist kan stoppen toevoer te vragen terwijl de thermostaat nog hetzelfde aangepaste doel meldt.

Zonder Room Assist gebruikt de toevoer de ingestelde vraagbron. Bij **Hysterese** kan een voorbereidingsverschuiving de doeltemperatuur veranderen waarmee Velair de vraag inschat. Bij **Thermostaatactiviteit** volgt de vraag tijdens de voorbereiding de activiteit die de thermostaat meldt.

<a id="equipment-shutdown"></a>

### Apparaat uitschakelen

De optionele functie [Apparaat uitschakelen](room-assist.nl.md#equipment-shutdown) van Room Assist kan een klimaatapparaat uit houden met behoud van het huidige kamerdoel en de hysteresis. De Toevoerregeling volgt dezelfde thermische vraag; ze past geen eigen hysteresis op het gecorrigeerde instelpunt toe en behandelt een beveiligde wachtende start niet als een nieuw kamerdoel.

Bij nieuwe kamervraag begint de **Inschakelvertraging** van de Toevoer meteen, ook tijdens de **Minimale uitschakelduur** van het klimaatapparaat. Deze wachttijden lopen samen met de resterende minimale uitschakelbeveiliging van de toevoer zelf. De bron mag alleen starten zolang de vraag geldig blijft en minstens één gekoppeld eindapparaat een beschikbare, geaccepteerde geschikte Aan-modus en doel heeft. Het klimaatapparaat wacht niet op het inschakelen van de bron voordat het zijn eigen startaanvraag accepteert.

Bijvoorbeeld: met `60` seconden resterende apparaatbeveiliging en `20` seconden vereiste doorlopende toevoervraag beginnen beide aftellingen bij de vraag. De bron kan na `60` seconden starten, afhankelijk van opdrachtaflevering en eigen beveiliging; er volgen dan geen extra `20` seconden. Doorlopende vraag van een andere kamer zet de gedeelde bevestigingsklok niet terug.

Als de gezamenlijke thermische vraag stopt, begint de **Uitschakelvertraging** terwijl een **Minimale inschakelduur** van een klimaatapparaat nog loopt. Een al ingeschakelde bron blijft aan tot het laatste toegestane tijdstip, zonder daarna een volledige nieuwe uitschakelvertraging te starten. Een minimale inschakelduur alleen kan een uitgeschakelde bron niet starten. Andere kamers kunnen de bron blijven aanvragen; een niet-beschikbaar eindapparaat of mislukte Uit-opdracht houdt bronvraag niet onbeperkt vast.

De uitgangen beschermen verschillende apparaten. Hun minimale uitschakelintervallen beginnen bij hun eigen modus- of schakelovergangen; gecoördineerde wachttijden zijn dus niet altijd één universeel maximum. Automatische regeling verkort geen geldige beveiliging van een fysieke uitgang omdat een andere al klaar is met wachten.

Bij verlies van de kamersensor herstelt Room Assist de momenteel geplande modus en het doel zodra startbeveiliging dit toestaat. Na aanvaarding van het herstel keert de toevoer terug naar de gekozen vraagbron. Zijn de bijbehorende metingen onbruikbaar, dan is de vraag onbekend. Een handmatig onderbroken Toevoer blijft gedurende het hele proces onderbroken.

Gebruik de schakelaar voor een **afzonderlijke gedeelde bron**, zoals een ketelvraagrelais. Een schakelaar die hetzelfde beheerde klimaatapparaat indirect uitschakelt, maakt twee opdrachtpaden voor één apparaat en wordt niet ondersteund als tweede uitschakelactuator. Velair kan geen willekeurige fysieke relaties tussen schakelaar en apparaat afleiden. De Room Assist-grafiek scheidt klimaataanvragen van toestanden van gekoppelde bronnen; een geaccepteerde opdracht of gemeld Aan bewijst geen warmtestroom, klepopening of fysieke compressorwerking.

<a id="timing-and-manual-control"></a>
## Timing en handmatige regeling

**Inschakelvertraging** vereist voortdurende vraag vóór de start. Bij verdwenen of onbekende vraag begint de bevestiging opnieuw. De timer hoort bij de toevoer: wisselen van vragende kamer terwijl er vraag blijft, herstart deze niet. **Minimale uittijd** beschermt na uitschakelen. Bij vraag geldt de langste tijd: **resterende minimale uittijd** of **volledige inschakelvertraging**. Ze worden niet opgeteld.

Voorbeeld met 60 seconden minimale uittijd en 20 seconden inschakelvertraging:

- Na een dag Uit is de bescherming voorbij: wacht alleen 20 seconden vanaf vraag.
- Bij vraag direct na uitschakelen wacht je 60 seconden, de langste ingestelde tijd.
- Bij vraag 50 seconden na uitschakelen resteren 10 seconden bescherming. Wacht 20 seconden vanaf vraag; starten kan 70 seconden na uitschakelen.

Vraag moet voortdurend aanwezig blijven. Live status toont resterende tijd en of bevestiging of minimale uittijd blokkeert. Nul schakelt alleen die wachttijd uit; de andere blijft gelden.

**Uitschakelvertraging** vereist voortdurend geen vraag; terugkerende vraag annuleert deze. Alle drie tijden accepteren gehele seconden van 0 tot 86.400, standaard nul. Er is geen afgedwongen minimale aantijd die de bron na mogelijk sluiten van kranen actief houdt.

Een toevoer hernoemen of een ongebruikte stopafstand wijzigen herstart de vraagcyclus of uitschakelvertraging niet. Opnieuw inschakelen gebruikt de laatst gemelde uitschakelovergang voor de minimale uitduur.

De schakelaar van een ingeschakelde toevoer buiten Velair uitzetten pauzeert de automatiek. Een blijvende Home Assistant-melding en Activiteit-item verklaren de oorzaak en dat hervatten nodig is. De reden staat ook bij **Automatisch hervatten** en Live status. Beschikbare kamertemperaturen blijven zichtbaar. Hervatten beoordeelt actuele vraag opnieuw en schakelt niet noodzakelijk in. Bij bevestigde vraag begint een nieuwe inschakelvertraging; minimale uittijd blijft gelden. De pauze blijft na herstarts en andere opgeslagen wijzigingen bestaan. Uitschakelen of verwijderen vraagt Uit aan voor de eerder bestuurde uitgang.

Een nieuwere handmatige uitschakeling gaat vóór een reeds lopend opslag- of hervatverzoek. Hervat daarna opnieuw uitdrukkelijk als je automatische regeling wilt. Handmatige onderbreking blijft ook tijdens eenheidsmigratie en herstart opgeslagen.

Een niet-beschikbare schakelaar of mislukte opdracht staat bij de toevoer. Afleverpogingen zijn begrensd en worden niet bij elke sensorupdate herhaald. Home Assistants acceptatie van een opdracht bewijst geen fysieke werking.

Geïmporteerde toevoeren zijn uitgeschakeld en onderbroken. Controleer de uitgang, kamers en vraagbronnen, schakel de toevoer in, sla op en hervat de automatische regeling uitdrukkelijk wanneer passend. Back-ups met ingestelde vraagbronnen vereisen minimaal overdraagbaar model 34. **Nul** als beginpunt van de temperatuurstappen vereist model 35 en **Vorige configuratie herstellen** als terugkeerbestemming vereist model 36. De [geëxporteerde onderdelen](usage.nl.md#portability) bepalen welk model Velair gebruikt.

<a id="supply-correction-notices"></a>
## Meldingen over toevoercorrecties

Als de automatische regeling actief is, Home Assistant meldt dat de schakelaar aan staat en er geen vraag is, vraagt Velair na de ingestelde uitschakelvertraging om de schakelaar uit te zetten. Als bij de melding dat de schakelaar aan staat geen bijbehorende Velair-opdracht is gevonden en Home Assistant een passende overgang naar uit meldt, stuurt Velair een individuele correctiemelding. Een correctie telt alleen als de context van Home Assistant de uitmelding aan de opdracht koppelt en vaststaat dat er geen vraag is.

Drie correcties voor dezelfde toevoer en schakelaar binnen tien minuten leveren een melding over herhaalde correcties op. Individuele correcties, herhaalde correcties en pauzes hebben elk een eigen melding en een eigen limiet van één per 15 minuten per toevoer en schakelaar. Bij het toewijzen van een andere schakelaar begint de telling van herhaalde correcties opnieuw. Velair plaatst een blijvende Home Assistant-melding. Als de Activiteit-integratie beschikbaar is, voegt Velair ook een vermelding voor de schakelaar toe aan **Activiteit**.

Open in **Activiteit** de inschakelgebeurtenis om te zien of Home Assistant een actie of automatisering als aanleiding toont. Als alleen een statuswijziging is geregistreerd, zoek dan in de logboeken van de apparaatintegratie naar een opdracht of statusverversing. Een integratie kan bijvoorbeeld meteen na de opdracht uit melden en later weer aan, terwijl het fysieke relais aan is gebleven. De meldingen beschrijven de gemelde statussen en de uitschakelverzoeken van Velair. Gebruik de terugmelding van het apparaat om te controleren of het relais echt heeft geschakeld.

<a id="preconditioning-master-and-performance"></a>
## Master voor voorconditionering en prestaties

De [Master voor voorconditionering](adaptive-preconditioning.nl.md#preconditioning-master) begrenst de voorbereidingsstart van afhankelijke kamers. Gedeelde toevoer volgt juist de kamervraag. Een ketelinstallatie met radiatorventielen heeft niet automatisch een master nodig; Velair maakt geen afhankelijkheden tussen deze instellingen.

De regeling luistert naar ingestelde entiteiten en gebruikt één bundelende worker en maximaal één timer per toevoer. Er is geen polling, geen opslag van temperatuurmonsters en geen open browser nodig. Gewone temperatuurveranderingen zonder relevante wijziging van de regelstatus versturen geen nieuwe volledige paneelsnapshot.
