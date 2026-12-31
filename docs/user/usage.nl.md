<a id="usage-guide"></a>
# Gebruikershandleiding
<!-- velair-docs:start -->
Vertalingen: [Engels origineel](usage.md) · [Español](usage.es.md) · [Français](usage.fr.md) · [Deutsch](usage.de.md) · [Italiano](usage.it.md) · [Nederlands](usage.nl.md) · [Polski](usage.pl.md) · [Português (Brasil)](usage.pt-br.md) · [Português (Portugal)](usage.pt-pt.md) · [Русский](usage.ru.md) · [Vertaalstatus](../translation-status.md)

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

Deze handleiding legt Velair uit vanuit het perspectief van een Home Assistant-gebruiker.

Gebruik [Kamergroepen](room-groups.nl.md) als meerdere apparaten dezelfde kamer regelen. De groep bezit één schema, profieltoewijzing en leermodel; Overzicht blijft individuele apparaten tonen. Stel leden in bij Kamergroepen en weergavevolgorde bij Instellingen.

Als meerdere binnenunits een buitenunit delen die niet tegelijk kan verwarmen en koelen, open je **Instellingen → HVAC-compatibiliteit**. Kies **Compatibiliteitsgroep toevoegen**, geef de groep een unieke naam en selecteer minstens twee beheerde klimaatapparaten. Elk apparaat kan bij één compatibiliteitsgroep horen, ook als de bewaking uitstaat. Leden van dezelfde kamergroep kunnen verschillende buitenunits gebruiken. De bewaking laat schema’s, handmatige aanpassingen en apparaatopdrachten ongemoeid.

Bij elke nieuwe groep staan **Bewaking inschakelen** en **Blijvende meldingen** aan. Schakel meldingen uit als je zelf automatiseringen wilt maken met de [binaire sensor voor HVAC-modusconflicten](sensors.nl.md#hvac-mode-conflict). Velair kan de modi melden die Home Assistant ziet, maar kan niet voorkomen dat de installatie blokkeert.

De kop **HVAC-compatibiliteit** toont **Conflict** zodra een bewaakte groep tegengestelde modi heeft. Anders zie je **Niet beschikbaar** als een sensor ontbreekt of niet beschikbaar is, **Onbekend** bij onvolledige metingen of **OK** als alle bewaakte groepen vrij van conflicten zijn. Uitgeschakelde groepen tellen niet mee. Zonder actieve groepen toont de kop geen status.

Klap de sectie uit om de status per groep te zien. Selecteer een rij om de groep te bewerken of gebruik het prullenbakpictogram om de groep en de sensor na bevestiging te verwijderen. Eerdere meldingen blijven in Home Assistant staan.

<a id="outdoor-sensors"></a>
## Buitensensoren

Gebruiken meerdere kamers hetzelfde weerstation? Kies dan onder **Instellingen → Buitensensoren** de temperatuursensor, de luchtvochtigheidssensor of beide. Bij het opslaan blijven bestaande sensorkeuzes intact, ook als ze naar dezelfde entiteit verwijzen.

Kies **Globale sensor gebruiken** voor elke buitenmeting afzonderlijk in [Comfort](comfort.nl.md#indoor-vs-outdoor) of voor de buitentemperatuur in [Voorconditionering](adaptive-preconditioning.nl.md#outdoor-temperature-sensor). Een wijziging van de globale sensor geldt alleen voor deze koppelingen. Als je de sensor wist, blijft de meting onbeschikbaar totdat je een nieuwe bron kiest. Kies voor een uitzondering een specifieke sensor in de betreffende functie. De buitenweergave van de thermostaatkaart behoudt haar eigen sensorkeuze.

Kies **Toepassen op zones** om meerdere kamers tegelijk in te stellen. Wissel tussen **Comfort** en **Voorconditionering** om per kamer de metingen te kiezen. **Alles selecteren** omvat alle beschikbare metingen in de huidige lijst, ook die met een andere lokale sensor. Vink metingen uit die je lokaal wilt houden. Metingen die al een globale sensor gebruiken, blijven gekoppeld en tellen niet als wijzigingen. Controleer het totaal en het aantal vervangingen en kies **Toepassen** om beide lijsten samen op te slaan.

In een kamergroep geldt Comfort voor elk lid. Als slechts enkele leden afwijkende lokale sensoren hebben, verschijnt bij het selecteren van een meting een aparte optie om deze te **vervangen**. **Alles selecteren** vinkt ook die optie aan. Vink deze uit om de lokale sensoren van die leden te behouden. Voorconditionering geldt voor de groep en slaat extern bestuurde zones over. Alle aan-uitschakelaars behouden hun huidige stand.

<a id="library-order"></a>
## Bibliotheekvolgorde

Gebruik **Omhoog verplaatsen** en **Omlaag verplaatsen** naast opgeslagen items om Profielen, eigen Modi, Sjablonen, Klimaatpresets, Kamergroepen en gedeelde toevoeren te ordenen. De knoppen verschijnen pas bij minstens twee zichtbare opgeslagen items; nieuwe concepten tellen niet mee en krijgen geen pijlen. De bediening werkt op mobiel, tablet en desktop. Elke verplaatsing wordt direct opgeslagen, onafhankelijk van openstaande wijzigingen in de resource-editor. Een concept verwerpen behoudt de opgeslagen volgorde.

Keuzelijsten gebruiken de bijbehorende bibliotheekvolgorde, waaronder Actieve instelling, Profielen binnen Modi, schemasjablonen en presets, doelen voor Geplande terugkeer en de toevoerkiezer in de kaarteditor. Ingebouwde keuzes behouden hun positie. Nieuwe Profielen, eigen Modi, Sjablonen, presets en toevoeren komen achteraan; hernoemen behoudt de positie.

Kamergroepen delen de eenheidsvolgorde uit Instellingen. Een groep in de bibliotheek verplaatsen wijzigt de onderlinge groepsvolgorde in andere eenheidsweergaven, terwijl onafhankelijke klimaatapparaten hun positie behouden. Een nieuwe groep neemt eerst de positie van het vroegste lid. De ledenvolgorde binnen een groep blijft een aparte instelling.

Velair slaat de volgorde op en deelt die tussen browsers. Neem **Instellingen** op bij export en import van een back-up om de bibliotheekvoorkeuren mee te nemen. Alleen resources importeren behoudt compatibele lokale volgordevoorkeuren.

<a id="climate-name-display"></a>

## Weergave van klimaatnamen

In **Instellingen** van het zijbalkpaneel bepaalt **Weergave van klimaatnamen** hoe beheerde klimaatapparaten in heel Velair worden benoemd. **Huidige namen (standaard)** behoudt de namen die Velair al weergeeft, inclusief gecombineerde apparaat- en entiteitsnamen. Bestaande installaties behouden dit formaat automatisch.

**Huidige namen met ruimtecontext** behoudt die namen en voegt de effectieve Home Assistant-ruimte afzonderlijk toe wanneer beheerde klimaatapparaten dezelfde naam hebben. **Entiteitsnamen met context** gebruikt de eigen naam van de entiteit, of de apparaatnaam als dit de hoofdentiteit van het apparaat is, met afzonderlijke Home Assistant-context bij herhaalde namen. Bij een apparaat met de naam `Test` en een entiteit met de naam `Test 2` is het huidige formaat `Test Test 2`; het entiteitsformaat is `Test 2`, waar nodig met ruimte- of apparaatcontext. De eigen ruimte van een entiteit heeft voorrang op de ruimte van het apparaat.

Als ruimte- of apparaatcontext herhaalde namen niet kan onderscheiden, blijft de entiteits-ID beschikbaar als referentie. Opties in native keuzelijsten tonen de context op dezelfde regel. Aangepaste kaartnamen en namen van Kamergroepen behouden hun voorrang. Velair slaat de voorkeur op en deelt deze tussen browsers en kaarten; wijzig deze via Instellingen van het zijbalkpaneel. De voorkeur hernoemt geen Home Assistant-entiteiten en verandert hun ID's, schema's of klimaatopdrachten niet. Oudere Home Assistant-versies behouden hun bestaande namen wanneer gestructureerde naammetadata niet beschikbaar zijn.

<a id="sensor-entity-ids"></a>

## Entiteits-ID’s van sensoren

Nieuwe Velair-sensoren gebruiken de entiteits-ID van het bronklimaatapparaat en de functie van de sensor als basis voor hun oorspronkelijke ID’s. Home Assistant past zijn naamgevingsregels toe en handelt reeds bezette ID’s af. Klimaatapparaten met dezelfde zichtbare naam kunnen daardoor onderscheidbare sensor-ID’s krijgen. Sensornamen blijven zoals voorheen vertaald.

Bestaande sensoren behouden hun geregistreerde ID’s, inclusief aangepaste ID’s. Het wijzigen van **Weergave van klimaatnamen**, het importeren van Instellingen of een herstart hernoemt ze niet.

Beheerders kunnen **Instellingen → Onderhoud → Entiteits-ID’s van sensoren controleren** openen om bestaande sensoren te bekijken. Het overzicht toont elk bronklimaatapparaat, de huidige ID en de voorgestelde ID, ook voor sensoren zonder numeriek achtervoegsel en uitgeschakelde diagnostische sensoren. Er wordt niets automatisch geselecteerd. Selecteer de gewenste wijzigingen en bevestig het hernoemen; je kunt het overzicht ook sluiten zonder wijzigingen aan te brengen. Het vernieuwen van het overzicht wist de selecties. Een gewijzigd of verouderd voorstel moet opnieuw worden gecontroleerd voordat het kan worden toegepast.

Het wijzigen van een entiteits-ID kan aanpassingen vereisen aan automatiseringen, dashboards, sjablonen en externe verwijzingen. Controleer die verwijzingen voordat je bevestigt; Velair garandeert niet dat ze worden herschreven. Deze bewerking verandert geen sensornamen, interne identiteiten, instellingen of klimaatopdrachten. Als een reeks wijzigingen mislukt, probeert Velair de vorige ID’s te herstellen en meldt het welke wijzigingen overblijven.

<a id="panel-navigation-and-direct-links"></a>
## Paneelnavigatie en rechtstreekse links

**Overzicht** is altijd beschikbaar als tabblad. Als de tabbladen niet allemaal op het scherm passen, veeg of scrol dan horizontaal over de tabbladbalk. **Meer** blijft in de kopbalk van Velair staan en opent een venster boven de huidige sectie. Kies een snelkoppeling om de sectie te openen en het venster te sluiten. In browsers zonder ondersteuning voor modale vensters opent **Meer** direct de volledige menu-editor.

Kies **Menu aanpassen** in het venster om alle secties te bekijken en te kiezen wat er op de tabbladbalk en in **Meer** verschijnt. Kies het lege raster naast een sectie zonder tabblad om een snelkoppeling toe te voegen. Een gevuld raster betekent dat de snelkoppeling is toegevoegd. Kies het opnieuw om de snelkoppeling te verwijderen. De punaise biedt **Als tabblad weergeven** of **Tabblad verbergen**. Een gevulde punaise geeft aan dat de sectie een tabblad heeft. Bij je eerste bezoek aan de editor op een telefoon legt een korte tip uit hoe de punaises werken. Als een nieuw tabblad buiten beeld staat, bevestigt Velair dat het is toegevoegd.

Bij **Schema's en Profielen** en **Sjablonen en presets** opent de punaise met een pijl een menu. Daar kun je één sectie, beide samen of geen van beide weergeven. Een vinkje geeft aan welke secties via de tabbladen toegankelijk zijn. Als beide secties één tabblad delen, kies je bij **Bij het openen van het tabblad** welke sectie als eerste opent. Via de menu-editor kun je beide secties ook rechtstreeks openen.

Je navigatievoorkeuren worden opgeslagen voor je Home Assistant-account op die installatie. Bij een update blijven je tabbladen, hun volgorde en weergave behouden. Bij de eerste update naar aanpasbare tabbladen begint Velair met **Schema's** en voegt het tabbladen toe voor functies die je al hebt ingesteld. Voor nieuwe accounts is **Schema's** het enige optionele tabblad dat aanvankelijk zichtbaar is. Je kunt alle optionele tabbladen verbergen.

**Meer** bevat aanvankelijk elke sectie zonder tabblad. Korte lijsten tonen de snelkoppelingen direct. Langere lijsten gebruiken dezelfde categorieën als de catalogus. Toon je bijvoorbeeld alleen **Standaardplanningen** op de tabbladbalk, dan vind je **Profielplanningen** in **Meer**. Een gecombineerd tabblad **Schema's en Profielen** omvat beide. Velair bewaart je gewijzigde selectie voor **Meer**, ook als die leeg is. **Menu aanpassen** blijft altijd beschikbaar in het venster. Een geselecteerde snelkoppeling die je vastmaakt als tabblad verdwijnt uit **Meer** totdat je het tabblad weer losmaakt.

Kies **Meer aanpassen…** in de menu-editor om de snelkoppelingen te ordenen of de knop in de kopbalk te wijzigen. **Automatisch** volgt de volgorde van de catalogus en groepeert langere lijsten per categorie. Kies **Aangepast** en orden de lijst zonder groepen met de pijlen. Als je teruggaat naar **Automatisch**, blijft je eigen volgorde bewaard voor later. Vergelijk bij **Knopweergave** de opties **Pictogram en tekst** en **Alleen pictogram** in het voorbeeld van de kopbalk. Elke wijziging wordt direct in je account opgeslagen. Je gekozen snelkoppelingen blijven behouden.

Kies **Tabbladen aanpassen…** in de menu-editor. Kies **Pictogram en tekst**, **Alleen pictogram** of **Alleen tekst** voor elk zichtbaar tabblad, ook voor **Overzicht**. Gebruik **Omhoog verplaatsen** of **Omlaag verplaatsen** om de tabbladen te ordenen. Elke wijziging wordt direct opgeslagen. Een nieuw zichtbaar tabblad komt achteraan. Als je een tabblad verbergt, blijven de andere in dezelfde volgorde staan. De positie blijft gelijk als je tussen één sectie en beide secties van een groep wisselt.

Gebruik **Tabbladen herstellen** in hetzelfde venster om de standaardinstellingen voor je account te bekijken en terug te zetten. Dit herstelt de tabbladen **Overzicht** en **Schema's** en zet de volgorde, weergave en startsectie van elke tabbladgroep terug. Je gekozen snelkoppelingen voor **Meer** blijven behouden. Daarna kun je terug naar een geopende editor om verder te werken aan je concept.

Als Velair na het bijwerken een korte introductie aanbiedt, kun je die sluiten en later opnieuw openen via **Menuwijzigingen**. **Tabbladen bekijken** opent de menu-editor en rondt de introductie af. Vink **Niet meer weergeven** aan voordat je **Overslaan** kiest om de introductie voor je account te verbergen.

Het zijbalkpaneel werkt zijn URL bij wanneer je een sectie opent, van subsectie wisselt of de menu-editor opent. Bij het openen en sluiten van **Meer** blijft de URL gelijk. Vernieuwen of een gekopieerde URL openen herstelt de betreffende sectie. Ook de browserknoppen Vorige en Volgende volgen deze navigatie.

| Onderdeel | Pad |
| --- | --- |
| Overzicht | `/velair` |
| Menu-editor | `/velair/more` |
| Schema's: standaard | `/velair/schedules/default` |
| Schema's: profielen | `/velair/schedules/profiles` |
| Modi | `/velair/modes` |
| Sjablonen: sjablonen | `/velair/templates/templates` |
| Sjablonen: klimaatpresets | `/velair/templates/presets` |
| [Toevoerregeling](shared-climate-supply.nl.md) | `/velair/supply-control` |
| [Kamergroepen](room-groups.nl.md) | `/velair/room-groups` |
| Sensoren | `/velair/sensors` |
| Comfort | `/velair/comfort` |
| Voorconditionering | `/velair/preconditioning` |
| Geplande terugkeer | `/velair/planned-return` |
| Diagnostiek | `/velair/diagnostics` |
| Instellingen | `/velair/settings` |

Gebruik deze paden in navigatieacties van Home Assistant-dashboards of voeg ze toe aan je Home Assistant-adres voor een volledige link. Een link openen selecteert een onderdeel; het activeert geen modus en verandert geen apparaatinstellingen.

Een dashboardknop kan bijvoorbeeld de bibliotheek met klimaatpresets openen:

```yaml
type: button
name: Velair climate presets
icon: mdi:thermometer-lines
tap_action:
  action: navigate
  navigation_path: /velair/templates/presets
```

Vervang `navigation_path` door een pad uit de tabel. Dit gebruikt de standaard [dashboardnavigatieactie](https://www.home-assistant.io/dashboards/actions/) van Home Assistant. Gebruik voor een bladwijzer of link uit een andere toepassing je eigen Home Assistant-adres gevolgd door het pad, bijvoorbeeld `https://your-home-assistant.example/velair/schedules/profiles`.

`/velair/schedules` opent Standaard en `/velair/templates` opent Sjablonen. `/velair/preconditioning` opent adaptieve voorconditionering en `/velair/planned-return` opent het aparte tabblad Geplande terugkeer. Eerdere koppelingen naar onderdelen van Voorconditionering openen nog het bijbehorende tabblad. `/velair/overview` opent Overzicht en het oude pad `/velair/profiles` opent Modi. Een onbekend onderdeel opent het standaardonderdeel van zijn tabblad; een onbekend tabblad opent Overzicht. Deze paden worden zonder extra geschiedenisvermelding genormaliseerd.

Links bewaren geen selectie van een klimaatentiteit, weekdag, profiel, sjabloon of preset. Niet-opgeslagen wijzigingen keren na vernieuwen niet terug. Bestaande bevestigingen voor het weggooien van wijzigingen blijven gelden: annuleren behoudt het huidige onderdeel en de URL. Optionele Lovelace-kaarten behouden hun dashboard-URL.

Zolang het zijbalkpaneel open is, delen de tabbladen de laatst bevestigde backendgegevens. Na de eerste laadbeurt herhaalt tabbladwisseling die laadbeurt niet. Updates gaan tijdens navigatie door; bevestigingen bij niet-opgeslagen wijzigingen blijven gelden. De pagina vernieuwen laadt de gegevens opnieuw zonder concepten te herstellen.

Optionele Lovelace-kaarten gebruiken een aparte sessie. Kaarten op dezelfde Home Assistant-verbinding delen hun eerste laadbeurt en actuele updates, maar houden hun eigen bediening en niet-opgeslagen wijzigingen. Lovelace kan kaarten actief houden wanneer je naar een andere dashboardweergave gaat, zodat terugkeren geen nieuwe laadbeurt vraagt. De gedeelde sessie sluit wanneer de laatste kaart wordt verwijderd; vernieuwen start een nieuwe laadbeurt. Hiervoor hoef je YAML niet te wijzigen.

<a id="help-and-documentation"></a>
## Hulp en documentatie

Open **Instellingen → Hulp en community** voor documentatie, om een probleem in GitHub Issues te melden of om vragen en suggesties in Discussions te delen. Het hulpicoon naast een kop of rechts in een onderdeelknop opent een korte uitleg met **Handleiding openen**. Hulp bij een onderdeel openen selecteert dat onderdeel niet en verandert je bewerkingen niet. De uitleg en handleiding horen bij die keuze, ook als die niet actief is. In Instellingen biedt het hulpicoon bij **Externe aanpassingen** ook de bijbehorende handleiding. Hulpiconen gebruiken hetzelfde vraagteken en lichten op wanneer je erover beweegt; informatie-iconen geven korte uitleg bij velden.

Sluit de hulp met de sluitknop, Escape of een klik buiten het dialoogvenster. De toetsenbordfocus keert terug naar het hulpicoon.

De korte uitleg blijft in alle ondersteunde interfacetalen beschikbaar, ook zonder internetverbinding. Handleidingen gebruiken je Home Assistant-taal wanneer een vertaling beschikbaar is; anders valt elke handleiding afzonderlijk terug op Engels. Alleen bij die terugval verschijnt **In het Engels**. Vertaalde handleidingen tonen hun synchronisatie met de bron en taalreviewstatus, met een link naar het Engelse origineel als wijzigingen ontbreken. Gepubliceerde releasebuilds openen documentatie van de bijbehorende versietag; ontwikkelbuilds openen de huidige documentatie op `main`. Documentatie- en communitylinks openen GitHub in een nieuw tabblad. Internet is alleen nodig wanneer je ze opent; diagnostiek of lokale configuratie wordt niet automatisch geüpload.

<a id="concepts"></a>
## Begrippen

Velair beheert schema's voor de `climate.*`-entiteiten die je bij het instellen selecteert. Elke geselecteerde entiteit is een beheerde klimaatzone.

Een schema bestaat uit blokken per weekdag. Een blok begint op een bepaald tijdstip en kan:

- een doeltemperatuur instellen, eventueel met een HVAC-modus en ondersteunde opties zoals ventilatorstand, apparaatpreset, oscillatie, horizontale oscillatie of doelluchtvochtigheid;
- één of meer ondersteunde opties instellen zonder doeltemperatuur of HVAC-modus te veranderen;
- alleen de HVAC-modus wijzigen en de doeltemperatuur aan het apparaat overlaten;
- de klimaatentiteit uitschakelen.

Een blok blijft actief tot het volgende blok in het weekschema begint. Dit geldt ook over middernacht en lege weekdagen heen: vóór het eerste blok van een dag behoudt Velair het laatste blok van een eerdere dag. De tijdlijn toont die overgenomen periode afzonderlijk, zodat je ziet waar het blok oorspronkelijk is ingesteld.

<a id="external-adjustments-and-manual-adjustment"></a>
## Externe en handmatige aanpassingen

Per zone bepaal je wat Velair doet als een HVAC-modus of doeltemperatuur buiten Velair verandert, bijvoorbeeld via een Home Assistant-klimaatkaart, infraroodafstandsbediening of andere automatisering. Stel **Externe aanpassingen** in bij elke beheerde klimaatentiteit in **Instellingen**:

- **Automatisch behouden** is de standaard en past de huidige Velair-instelling opnieuw toe.
- **Tot volgend blok** respecteert de aanpassing tot het volgende effectieve blok begint.
- **Voor een bepaalde tijd** hervat na het ingestelde aantal minuten.
- **Tot hervatten** wacht op een expliciete actie.

Zolang Velair de regeling afstaat, selecteert Overzicht **Handmatige aanpassing** in de vaste Automatisch/Handmatig-bediening. Dit staat los van de Velair-modus **Handmatig**: die beschrijft hoe profielen zijn geselecteerd; een handmatige aanpassing beschrijft wie één klimaatentiteit bestuurt. Hervatten past het actieve profielschema, standaardschema of andere huidige planningsinstelling opnieuw toe. Andere onafhankelijke pauzeredenen blijven gelden.

Overzicht selecteert **Automatische planning** wanneer Velair de klimaatentiteit bestuurt. Selecteer **Handmatige aanpassing** om de huidige instellingen vast te houden zonder eerst het apparaat te wijzigen. Dit gebruikt het handmatige beleid uit Instellingen. Met **Automatisch behouden** blijft een expliciete handmatige actie toch actief tot hervatten, zonder die instelling te veranderen. Roep `velair.enter_manual_adjustment` aan met alleen de entiteits-ID van het klimaatapparaat om de huidige toestand voor verwarmen, koelen, uit of een oorspronkelijk temperatuurbereik vast te leggen volgens het opgeslagen beleid.

Bij **Automatisch behouden** herberekent Room Assist zijn geldende doeltemperatuur en past deze opnieuw toe. Bij een handmatig beleid geeft het de regeling af zonder zijn geplande correctie te herstellen. Eén doeltemperatuur en oorspronkelijke temperatuurintervallen worden beide ondersteund.

De volledige handleiding beschrijft detectiegrenzen, alle beleidskeuzes, herhaalde aanpassingen, profielen en modi, prioriteit van tijdelijke aanpassingen en pauzes, herstartgedrag, exacte YAML voor services en gebeurtenissen en praktische tijdlijnen. Zie [Externe wijzigingen en handmatige aanpassingen](manual-control.nl.md).

Velair berekent komende gebeurtenissen in de backend en plant nauwkeurige eenmalige callbacks via Home Assistant. De frontend ontvangt backendupdates via WebSocket en heeft geen voortdurende peilingen nodig.

Tijdens Geplande terugkeer toont Overzicht een compacte huishoudsamenvatting met wekelijkse/eenmalige herkomst, huidig proces en zo nodig bevestigings- of aankomsttijd. Ze gebruikt de gewone thema-kaartachtergrond met subtiele paarse rand en hoofdterugkeerpictogram; andere pictogrammen behouden hun tekstkleur. Geaccepteerde toekomstige terugkeer voegt voorbereidingstellers toe met hulp bij aanwijzen, toetsenbord en aanraken. Bevestigd vertrek toont een compacte alleen-lezen tijdlijn met tijden en modi, naast de samenvatting bij voldoende ruimte of eronder. De navigatieknop opent het tabblad Geplande terugkeer; vertrekbediening wordt niet herhaald. Een probleem kan zichtbaar blijven zonder actief vertrek.

Elke betrokken klimaatentiteit krijgt een violet signaal voor geplande terugkeer wanneer de backend aangeeft dat Afwezig of aankomstvoorbereiding de huidige regeling bepaalt. De normale bedrijfstoestand, profiel- en Room Assist-informatie blijven zichtbaar. Toekomstige voorbereidingstijden zijn een vooruitblik, geen teken van actieve regeling. Handmatige regeling, tijdelijke aanpassingen, onafhankelijke pauzes, gestopte planning en externe uitvoering behouden hun prioriteit. Een zone die onder een aangepaste afwezigheidsmodus gewoon haar standaardschema volgt, krijgt geen afwezigheidssignaal. Het signaal beschrijft de bedoelde regeling, niet dat een opdracht succesvol is afgeleverd of de kamer haar doel al heeft bereikt.

Terugkeervoorbereidingsinformatie staat los van de aansturingsindicator: elk apparaat kan Wachtend, Voorbereiden, Doel bereikt, Onderbroken, Niet beschikbaar of Alleen bij aankomst tonen, met geschatte start, aankomstdoel en reden, ook als het nog Afwezig volgt. Ontbrekende schattingen worden niet door verzonnen tijden vervangen. Inactieve terugkeer behoudt geen toekomstig voorbereidingsvoorbeeld.

Onder **Instellingen → Klimaatapparaten en groepen** zijn de rijen eerst ingeklapt. Selecteer meerdere namen om de instellingen tegelijk te bekijken of gebruik **Alles uitklappen** en **Alles inklappen**. **Afremstappen voor Hoog** verschijnt als Room Assist voor die zone is ingeschakeld. Kies **Volgorde wijzigen** om rijen aan de greep te verslepen of met de pijlen te verplaatsen. Velair slaat elke verplaatsing op. Met **Klaar** klap je de eerder geopende rijen weer uit.

Plaatst je hub opdrachten in een wachtrij? Klap de zone uit en zet onder **Gedrag** de optie **Automatisch opnieuw verzenden** uit. Deze optie staat standaard aan voor lokaal aangestuurde zones. Alle leden van een kamergroep delen één instelling. Velair blijft controleren of de opdracht is bevestigd en toont het resultaat in [Diagnostiek](diagnostics.nl.md). Lees in [Betrouwbare overdracht van klimaatopdrachten](resilient-climate-delivery.nl.md) wat er gebeurt als de verbinding wordt hersteld.

Wanneer een klimaatentiteit geen `target_temp_step` publiceert, toont haar rij in **Instellingen** **Temperatuurstap**. Velair gebruikt standaard `1`; je kunt de werkelijke positieve stap instellen. Velair onthoudt de laatst geldige gerapporteerde stap, zodat decimalen geldig blijven als het attribuut verdwijnt. Een momenteel gerapporteerde stap heeft altijd voorrang. Een handmatige waarde opslaan terwijl het attribuut ontbreekt vervangt de onthouden terugvalwaarde. Als het apparaat later weer een stap publiceert, onthoudt Velair dat nieuwe raster, ook als de handmatige terugvalwaarde opgeslagen blijft.

Accepteert de thermostaat 68 °F maar maakt Velair er 68,1 °F van? Kies **Voorbeelden vergelijken** bij **Beginpunt van temperatuurstappen** onder **Instellingen → Klimaatapparaten en groepen**. **Apparaatminimum** behoudt de bestaande werking. **Nul** gebruikt veelvouden van dezelfde stapgrootte. De keuzelijst verschijnt alleen als de uitkomsten verschillen. Zie [Beginpunt van temperatuurstappen](temperature-units.nl.md#temperature-step-alignment).

**Diagnostics** biedt een alleen-lezen momentopname van planning en zones, een begrensde geschiedenis voor de huidige uitvoering en een opgeschoond JSON-rapport voor probleembijlagen. Dit voegt geen peilingen toe en vereist Recorder niet. Op desktop kun je logboekkolommen voor de huidige sessie in breedte aanpassen; herladen herstelt de breedtes en ze worden nooit opgeslagen. Op mobiel verschijnt dezelfde informatie in een compacte responsieve indeling.

Diagnostiek toont ook de geplande terugkeer van het huishouden en de effectieve deelname, voorbereidingsschatting en eventuele opschortingsreden van de geselecteerde zone. Een uitgeschakelde wekelijkse routine staat los van de beschikbaarheid van eenmalige terugkeer. De geschiedeniscategorie **Geplande terugkeer** registreert geaccepteerde planning, bevestiging, vertrek, aankomstwijzigingen, voorbereidingsstarts, voltooiing, annulering en fouten. Ze deelt de bestaande limiet van 100 gebeurtenissen en wordt bij herstart gewist; categorievoorkeuren blijven opgeslagen. Vernieuwen voegt geen geschiedenis toe. Rapporten bevatten deze context zonder modus- en profielidentificaties, ook als entiteits-ID's expliciet zijn opgenomen.

<a id="home-assistant-entities"></a>
## Home Assistant-entiteiten

Velair maakt blijvende Home Assistant-entiteiten die de tijdelijke automatiseringsgebeurtenissen aanvullen:

- **Volgende geplande gebeurtenis** is een tijdstempelsensor voor de eerstvolgende Velair-actie. Attributen bevatten alle gebeurtenissen op dat tijdstip, de berekende uitvoeringstijd en de oorspronkelijke doeltijd bij vervroegde voorbereiding.
- **Plannerstatus** beschrijft of Velair inactief, gepland, tijdelijk aangepast of gepauzeerd is. Attributen bevatten algemene modus en pauze-eindtijd. Komende gebeurtenissen en zoneaanpassingen blijven in hun eigen sensoren, om dubbele Recorder-geschiedenis te vermijden.
- **Diagnosestatus** is een diagnostische enum-sensor met toestanden `ok`, `warning` en `error`. Compacte attributen bevatten plannerstatus, aantallen gezonde zones en zones met waarschuwingen of fouten, probleemaantallen en actieve probleemcodes. Dashboards en toestandstriggers kunnen de gezondheid zo gebruiken zonder onbewerkte fouttekst.
- **Actieve doeltemperatuur** bestaat per zone. Ze toont de doeltemperatuur die Velair momenteel beheert, inclusief tijdelijke aanpassingen en vervroegd gestarte blokken. De eenheid volgt de klimaatentiteit. Bij een oorspronkelijk bereik is één sensorwaarde niet beschikbaar, omdat er niet één juiste temperatuur is; gebruik `target_temp_low` en `target_temp_high`.
- **Zoneschema** volgt het weekschema tijdens pauzes, handmatige wijzigingen en tijdelijke aanpassingen. Gebruik [het huidige blok en de volgende wijziging](sensors.nl.md#zone-schedule) voor een dashboard of een aparte regelaar.
- **Omgevingsconditie** bestaat per zone en biedt leesbare toestanden zoals comfortabel, koud, vochtig of warm en vochtig. Compacte attributen tonen gegevenskwaliteit en bronentiteiten, zonder de oorspronkelijke temperatuur- en vochtigheidsmetingen te kopiëren.
- **Ventilatiemogelijkheid** bestaat per zone en beschrijft voorzichtig of buitenlucht de kamer naar de ingestelde comfortzone kan brengen. Ze opent geen ramen en bestuurt het apparaat niet.
- **Luchtkwaliteit** bestaat per zone en houdt de afzonderlijke CO2-beoordeling bij: goed, verhoogd, slecht, niet beschikbaar of niet bewaakt.
- **Tijdelijke aanpassing** toont of de zone geen aanpassing, een tijdelijke temperatuurinstelling of een zonepauze heeft.
- **Bediening** bestaat per zone en toont of lokale regeling `automatic` is, een handmatige aanpassing actief is of een externe schemaprovider de fysieke uitvoering beheert. Attributen bieden de huidige planner-, profiel-, modus- en handmatige context. Een expliciete profieluitzondering voegt `profile_override: true` toe.
- **Leveringsdiagnose** bestaat per zone als standaard uitgeschakelde diagnostische sensor. Ze toont de laatste uitvoeringsuitkomst en de laatste doelinstellingen waarvoor Home Assistant de volledige servicereeks heeft geaccepteerd, zonder onbewerkte fouttekst of uitspraak over het fysieke apparaat.
- **Start voorconditionering** is een tijdstempelsensor met de berekende start van het volgende of actieve vervroegde blok. Attributen bevatten doeltijd, voorsprong, richting, modelbron, doeltemperatuur en HVAC-modus.
- **Room Assist** toont de actuele uitvoeringstoestand en compacte doelcontext zonder de oorspronkelijke kamer- en apparaatmetingen te herhalen.
- **Automatische planning** en **Modus** zijn bestuurbare entiteiten. Automatische planning uitschakelen stopt onbeperkt; inschakelen hervat het actieve schema. Een aangepaste modus selecteren activeert de gekoppelde profielen; **Standaard** wist de actieve combinatie. **Handmatig** betekent dat geen aangepaste modus de volledige effectieve profielkeuze beschrijft. Bij zone-uitzonderingen blijft de basismodus beschikbaar in `base_mode_id` en `base_mode_name`. De live-attributen tonen ook de ID’s van de basisprofielen en effectieve profielen en eventuele uitzonderingen. Velair toont deze toestand, maar biedt haar niet als actie. Gebruik `velair.pause` voor een tijdelijke pauze met duur.

Deze entiteiten hergebruiken backendmomentopnamen, ontvangen dispatcherupdates en peilen Home Assistant niet. Gebeurtenissen zijn geschikt om op overgangen te reageren; entiteiten om de huidige toestand te raadplegen. Room Assist kan de verzonden doeltemperatuur na de geaccepteerde regelwaarde aanpassen; gebruik de eigen **Room Assist**-sensor voor die correctiecontext. Zie [Sensorreferentie](sensors.nl.md) voor sensoren, attributen en voorbeelden en [Sensoren voor zonebediening en opdrachtuitvoering](zone-sensors.nl.md) voor diepere afspraken over regeling, comfort, ventilatie en uitvoering.

Als je een klimaatentiteit uit de integratieopties verwijdert, verwijdert Velair bij herladen haar gegenereerde zonesensoren uit het entiteitsregister. Algemene Velair-entiteiten en die van andere integraties blijven intact. Opnieuw toevoegen maakt de sensoren weer aan met deterministische unieke ID's.

Home Assistant kiest vertaalde entiteitsnamen op basis van de backendtaal bij het aanmaken. Alleen de interfacetaal van een gebruiker wijzigen hernoemt bestaande registervermeldingen niet. Je kunt bestaande entiteiten in Home Assistant hernoemen zonder hun gedrag te wijzigen.

<a id="open-velair"></a>
## Velair openen

Na het instellen verschijnt Velair in de Home Assistant-zijbalk. Het zijbalkpaneel is de aanbevolen interface. Optionele Lovelace-kaarten zijn handig om afzonderlijke Velair-onderdelen in een bestaand dashboard op te nemen.

In dashboards van het type Secties gebruiken Velair-kaarten een automatische hoogte, zodat uitgeklapte bediening, extra zones en tekst over meerdere regels ruimte boven de volgende kaart krijgen. Overlapt een bestaande kaart na het bijwerken nog steeds een andere kaart, controleer dan de dashboard-YAML: verwijder een numerieke waarde voor `grid_options.rows` of wijzig deze in `auto`. Opgeslagen indelingsopties hebben voorrang op de standaardwaarden van de kaart:

```yaml
grid_options:
  columns: 12
  rows: auto
```

De lijst met komende gebeurtenissen in Overzicht en dashboardkaarten toont de volgende verwachte aansturingswijziging per klimaatapparaat, inclusief geschatte voorbereiding en aankomst bij bevestigde Geplande terugkeer. Alle rijen gebruiken naam/bron/tijd/actie/HVAC zonder statusondertitel onder de naam. De hulp aan het einde verklaart fase en bij terugkeervoorrang aankomstmodus, onderbrekingsdetails en huidige weekreferentie. Ze opent bij aanwijzen, toetsenbordfocus of tikken. Onderbrekingen verklaren blokkeringen met hogere prioriteit in plaats van een geblokkeerde start te beloven. Bestaande gebeurtenissensoren en speciale weekvoorbereidingsweergaven behouden hun weekbetekenis. De voorspelling is voor weergave; ze wijzigt de planneruitvoering niet en bevestigt geen apparaatuitvoering.

Het zoneoverzicht gebruikt compacte responsieve kaarten om te tonen wat Velair en het apparaat nu doen. Als de klimaatentiteit `hvac_action` rapporteert, gebruikt de samenvatting haar actuele waarde voor verwarmen, koelen, drogen, ventileren, inactief, uit, voorverwarmen of ontdooien. Vervolgens vermeldt dezelfde samenvatting Velairs planning, handmatige regeling, tijdelijke aanpassing, pauze, voorbereiding of uitgeschakelde automatisering, de gerapporteerde HVAC-modus en relevante tijden, zonder de activiteit elders te herhalen. Ontbreekt `hvac_action` of is de waarde ongeldig, dan wordt een ingeschakelde verwarmings- of koelmodus als gevraagd weergegeven met de melding **Geen activiteit gemeld**. Een gemelde uitstand gaat vóór verouderde activiteitsgegevens. Als de reden bekend is, staat er **Uit · Room Assist**, **Uit · Handmatige bediening** of **Uit · Schema**. Anders toont Velair **Uit** met onbekende reden. Bij door Room Assist uitgeschakelde apparatuur toont Velair waar mogelijk de drempel voor hervatten. Bij bescherming van de minimale aan- of uitduur toont het **Wacht op uitschakelen** of **Wacht op herstart**, met de resterende tijd tot de eerstvolgende mogelijke regelactie. Ook tijdens het wachten blijft de gemelde verwarmings- of koelactiviteit zichtbaar. De wachttijd hoort bij de bescherming van moduswisselingen en zegt niets over compressorbedrijf of een gegarandeerde start.

Elke kaart begint met naam en entiteits-ID, daarna het actieve profiel en geordende signalen voor Room Assist, comfort, lucht en gegevenskwaliteit. Op zeer brede kaarten staan deze signalen en de compacte samenvatting samen in de kop. Op smalle kaarten, ook mobiel en compacte Lovelace-indelingen, blijven identiteit en status naast elkaar zolang er ruimte is. Op heel smalle kaarten staat de status onder de identiteit. Profiel- en comfortsignalen gebruiken daaronder de volle breedte. Profiel-, terugkeer-, Room Assist-, comfort-, lucht- en gegevenschips delen compacte typografie met aparte pictogram-/label- en waardedelen. Terugkeer gebruikt ingetogen paars; comfortkleuren onderscheiden normaal, informatie, waarschuwing en fout. Lange waarden kunnen visueel ingekort worden voor compacte hoogte maar blijven volledig beschikbaar via aanwijzen, toetsenbordfocus of tikken. De samenvatting gebruikt een consistent icoon, evenwichtige tekst en terughoudend activiteitsaccent, zonder vaste kop of versierende buitenrand. Bij actieve of vasthoudende Room Assist zijn details gegroepeerd in Temperatuur (apparaat, dan sensor), Doeltemperatuur (apparaat, dan gepland) en richtingsafhankelijke Correctie. Ontbrekende waarden worden weggelaten. Neutrale signalen blijven rustig; waarschuwingskleur is voor situaties die aandacht vragen.

Als een opgeslagen Velair-preset het huidige doel bepaalt, toont Overzicht ernaast een ingetogen thermometerpictogram. Dit duidt een preset uit de bibliotheek aan en staat los van de ingebouwde presetmodus van het apparaat. In Diagnostiek staan de naam en de selecteerbare automatiseringssleutel onder **Velair-preset** bij **Actieve instelling**. Bij rechtstreekse blokinstellingen ontbreekt het pictogram, ook als de temperatuur overeenkomt met die van een opgeslagen preset. Bij tijdelijke of handmatige aanpassingen, pauzes en externe uitvoering blijft de vorige geplande preset niet zichtbaar.

**Volgende gebeurtenissen** en **Geplande terugkeer** gebruiken hetzelfde pictogram bij elk toekomstig doel of elke toekomstige actie. De bijbehorende preset kan afwijken van de huidige preset. Een bereik heeft één pictogram voor beide grenzen. De klimaatkaart toont geen Velair-presetpictogram.

Wijs het pictogram aan, tik erop of geef het toetsenbordfocus om **Preset: volledige naam** in de contexthulp te zien. Het pictogram schaalt mee met het doel ernaast. De naam verschijnt in de hulp en bij aanwijzen verschijnt er geen onderstreping. Sluit de hulp met Escape of door erbuiten te drukken. Als het aangepaste instelpunt van een gegroepeerde kamer afwijkt van het nominale doel van de preset, toont de hulp ook dat nominale doel. Bij **Uit**, alleen een moduswijziging of alleen apparaatopties staat de actie naast het pictogram. Diagnostiek kort de naam in tot maximaal 24 zichtbare tekens, inclusief het beletselteken. Daaronder blijft de volledige automatiseringssleutel selecteerbaar. De hulp toont de volledige naam. De weergave verandert de opgeslagen naam en automatiseringssleutel niet.

De Lovelace-kaart ondersteunt de volgende waarden van `view`:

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
### Kaart voor live toevoerstatus

Kies in de visuele editor de weergave `supply-live` en selecteer een geconfigureerde toevoer op naam. De kaart bevat dezelfde alleen-lezen livemonitor als het zijpaneel: backendmetingen, doelen, hysterese en verwarmings- of koelvraag, met één climate per rij en een hoogte die zich aanpast aan de inhoud. Zolang de kaart is gemonteerd ontvangt deze live updates, ook buiten het zichtbare gebied; bij verwijderen wordt het abonnement beëindigd. De kaart wijzigt de toevoer of regels niet.

De editor slaat de stabiele interne toevoer-ID op in `supply_id`. Vervang in dit voorbeeld `boiler` door de ID die de editor opslaat; dit is geen `switch.*`-entiteits-ID of kamergroep-ID. Er wordt niet automatisch een toevoer geselecteerd. Als de geselecteerde toevoer wordt verwijderd, vraagt de kaart om een andere te kiezen in plaats van naar de eerste beschikbare over te schakelen.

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

Alle zes weergaveopties staan standaard op `true`. Zet een optie op `false` om die gewone informatie te verbergen. Het optionele veld `title` vervangt de standaardtitel wanneer de kop zichtbaar is.

| YAML | Informatie |
| --- | --- |
| `supply_show_header` | Kop |
| `supply_show_connection` | Indicator voor live verbinding |
| `supply_show_switch_state` | Schakelaarstatus |
| `supply_show_room_count` | Aantal kamers dat toevoer vraagt |
| `supply_show_legend` | Grafieklegenda |
| `supply_show_demand_description` | Gewone vraagbeschrijving, zoals Geschatte vraag |

Laden, fouten, verbroken verbinding, opschorting, onbekende schakelaarstatus of vraag en lopende wachttijden blijven zichtbaar als alle opties zijn uitgeschakeld. Het verbergen van gewone informatie verbergt geen omstandigheden die de interpretatie van de metingen beïnvloeden.

<a id="planned-return-card"></a>
### Kaart voor geplande terugkeer

Voeg de huishoudbediening voor terugkeer uit het zijbalkpaneel toe aan een dashboard:

```yaml
type: custom:velair-card
view: planned-return
```

Bij een normaal wachtend vertrek legt een timerregel de leegtecontrole uit en toont de backendtermijn in lokale Home Assistant-tijd. De afwezigheidsconfiguratie wordt pas na bevestiging actief als alle bronnen nog afwezigheid melden. Er is vóór bevestiging geen liveaftelling of vertrektijdlijn. Met **Afwezigheidsconfiguratie nu toepassen** beginnen Afwezig en de tijdlijn meteen; vertrekbevestiging geeft apart automatische terugkeer door aanwezigheid vrij, terwijl geplande voorbereiding en aankomst actief blijven.

De visuele editor noemt deze weergave **Geplande terugkeer**. Ze toont alleen de compacte bediening voor **Eenmalige terugkeer**, met rechtsboven aantallen aanwezige, afwezige en onbekende bronnen. De opgeslagen bevestigingsvertraging staat daar alleen vóór bevestigde actieve afwezigheid. Zonder aanwezigheidsbronnen ontbreken deze signalen: **Terugkeer plannen** bevestigt vertrek expliciet en activeert Afwezig onmiddellijk. De aankomsttijd bepaalt nog steeds voorbereiding en activering van de doelconfiguratie, maar zonder bronnen kan Velair fysieke aankomst niet herkennen. Onbekende of onbeschikbare ingestelde bronnen behouden hun normale wachtgedrag tenzij **Afwezigheidsconfiguratie nu toepassen** is geselecteerd; de wekelijkse routine vereist bronnen.

Stel vóór vertrek of tijdens afwezigheid een toekomstige datum en tijd in. Een actieve episode biedt alleen **Annuleren** en **Terugkomst wijzigen**. Annuleren stopt de terugkeerautomatisering en herstelt na bevestigd vertrek of direct handmatig Afwezig de vorige modus en profielen, ook vóór bevestiging van het gemonitorde vertrek; bij een normaal wachtende bevestiging blijft de selectie gelijk. Start bijvoorbeeld vanuit Comfort met vijf minuten vertraging: annuleren na twee minuten laat Comfort actief; annuleren nadat Afwezig is toegepast herstelt Comfort en zijn oorspronkelijke profielen. Zie de [annuleringsvoorbeelden](planned-return.nl.md#cancelling-a-return-examples), ook voor starten zonder sensoren, aankomstwijzigingen en expliciete modusselecties.

Na voltooiing of annulering verschijnt een nieuw datum-/tijdformulier, ook als de aanwezigheidsbronnen iedereen nog afwezig melden. **Terugkeer plannen** blijft zichtbaar maar is uitgeschakeld wanneer configuratie of planner niet beschikbaar is. Het zijbalkpaneel gebruikt dezelfde knoppen en het nieuwe formulier. Alleen de afsluitende aanwezigheids- en vertragingssignalen zijn kaartspecifiek; de zijbalk houdt de volledige wekelijkse, aanwezigheids- en voorbereidingsconfiguratie.

Beide tonen een compacte fasesubtitel bij de titel, met contexthulp die de fase uitlegt. Tijdens bevestiging geeft de proceskop deze context. Vóór bevestigd vertrek markeren een toegankelijk aankomsticoon en **Verwachte aankomst** de opgeslagen terugkeer, uitgelijnd met titel en toestand. De waarde is een compacte klikbare chip zonder potlood of onderstreping. De bevestigde grafiek gebruikt een donker veldachtig aankomstvlak met dezelfde typografie als vertrek, zonder potlood of onderstreping. Beide openen dezelfde aankomsteditor.

De blauwe knop **Terug** met pijl links in de actierij gooit de aankomstbewerking weg en sluit lokaal, waarna de laatst opgeslagen aankomst verschijnt. De waarschuwing en navigatiebeveiliging verdwijnen; onafhankelijke niet-opgeslagen routinewijzigingen blijven beschermd. Opnieuw openen begint met de opgeslagen waarde. Een geslaagde opslag sluit de editor; mislukte opslag en actuele updates behouden het concept.

Vertrek en aankomst gebruiken dezelfde typografie. Annuleren is een compacte rode gevulde knop met witte tekst linksonder de episodegegevens, alleen zichtbaar als een actieve terugkeer annuleerbaar is en de editor gesloten is. Tijdens bewerken sluit **Terug** links en blijft **Terugkomst wijzigen** rechts met een compacte groene achtergrond. Beide hebben 32-pixel zichtbare knoppen binnen 44-pixel aanraakvlakken. Aanwezigheidssignalen blijven rechtsboven; vertraging verdwijnt na bevestigd vertrek.

Stel bronnen, modi, afwezigheidsbevestiging en wekelijkse routine in op het tabblad **Geplande terugkeer** in de zijbalk. De kaart gebruikt deze opgeslagen huishoudconfiguratie, zonder configuratievelden of schakelaar voor de wekelijkse routine. Thermostaatfilters beperken deze huishoudkaart niet. Dashboard en zijbalk wijzigen dezelfde backendepisode; aankomstconcepten blijven lokaal per kaart tot verzending.

Tijdens bevestigde afwezigheid staan opgeslagen vertrek en bewerkbare aankomst boven de tijdlijn; afwezigheids-/terugkeermodi eronder. Hulp bij vertrektijd, aankomstpictogram en modi verklaart ze via aanwijzen, toetsenbordfocus of tikken. Aankomst blijft een aparte bewerkknop. Een neutrale verticale Nu-streep toont verstreken UTC-tijd aan het einde van de gekleurde balk. Datums verschijnen bij verschillende Home Assistant-kalenderdagen. Aankomstconcepten bewegen het eindpunt pas na acceptatie. Wachtende/eindtoestanden of ontbrekend bevestigd vertrek hebben geen bewegende tijdlijn. Een actieve foutperiode met geldig vertrek behoudt tijdlijn en annuleren. De lokale klok vernieuwt alleen zichtbaar en actief eenmaal per minuut zonder Home Assistant te peilen.

Geschikte adaptieve apparaten hebben individuele gekleurde voorbereidingspunten met passende legenda van namen en zichtbare geschatte starttijden plus volledige hulp. Overlappende punten delen een gesegmenteerde cirkel. Onderbroken, al op doel zijnde, onbeschikbare en alleen bij aankomst actieve kamers krijgen geen punten. De huishoudlegenda begint op één regel; +N toont extra kamers binnen de kaart, Minder tonen klapt dicht. Gewone updates behouden uitbreiding; gewijzigde opgeslagen aankomst, bestemming of periode reset die. Huishoudlabels behouden aantallen en aankomst-/vroegstestartdetails in contexthulp. Aanwezigheidstellers, bevestigingstijd en fase hebben ook toetsenbord-/mobiele hulp. Weekconfiguratie, bronnen en volledige kamerdetails blijven in de zijbalk. Schatting en verstreken tijd bevestigen geen fysieke HVAC-werking of thermische voortgang.

<a id="everyday-climate-card"></a>
### Thermostaatkaart voor dagelijks gebruik

Kies in de Velair-kaarteditor **Thermostaat: dagelijks gebruik**. Elk van de vijf secties vat je keuzes samen. Als je een sectie opent, sluit de vorige. Open eerst **Thermostaten op deze kaart** om te kiezen welke thermostaten je wilt tonen en in welke volgorde. Stel bij **Bediening en gedrag** de rechten, temperatuurknoppen en acties in. Kies onder **Informatie en indicatoren** wat je wilt zien en orden de pictogrammen onderaan de sectie. Onder **Schema** en **Uiterlijk** vind je de tijdlijn, de volgende gebeurtenis, de achtergrond en de voettekst. Zie voor lettertypen en kleuren [De kaart voor dagelijks gebruik opmaken met card-mod](#styling-everyday-with-card-mod).

Standaard opent de eerste thermostaat in de gekozen volgorde. Bij twee of meer thermostaten staat de lijst standaard op één schuifbare regel. Als de namen niet naast elkaar passen, staat de actieve thermostaat midden op de kaart. Veeg of sleep om te scrollen. Zodra de lijst stilstaat, wordt de thermostaat geselecteerd die het dichtst bij het midden staat. Met de pijlen ga je één thermostaat vooruit of terug. In de indeling met meerdere regels selecteer je een thermostaat door op de naam te drukken.

Veeg op de kaart zijwaarts of sleep met de linkermuisknop ingedrukt. Dit kan overal op de kaart, ook op de tijdlijn, de bedieningselementen, de randen en het logo. Zodra je loslaat, ga je één thermostaat vooruit of terug. Tik of klik op een blok in de tijdlijn om de details te bekijken. Verticaal vegen scrolt nog steeds door het dashboard. De thermostaatkiezer, het uitgeklapte paneel **Snelle aanpassing**, pop-ups, geopende menu’s en dialoogvensters behouden hun eigen gebaren.

Bij één thermostaat staat de naam standaard midden boven de doeltemperatuur. Staat de kamernaam al op je dashboard? Schakel dan **Naam van thermostaat tonen** uit onder **Thermostaten op deze kaart** (`everyday_show_name: false`). De kaart bewaart je aangepaste naam en toont altijd de keuzelijst zodra je een tweede thermostaat toevoegt.

Bij traag opstarten toont de kaart **Verbinding maken met Velair…**. Na het laden van het schema wacht de kaart maximaal acht seconden op een statusmelding van de eerste thermostaat op de kaart. Ook een uitgeschakelde thermostaat geldt als gereed.

Is een thermostaat niet beschikbaar, dan kun je nog steeds een andere kamer kiezen. De kaart verbergt de bediening en metingen voor de onbeschikbare kamer. De tijdlijn en volgende gebeurtenis blijven zichtbaar voor zover bekend. De bediening komt automatisch terug zodra de thermostaat weer verbinding maakt. Is Velair zelf onbereikbaar of duurt de eerste aanvraag langer dan tien seconden, kies dan **Opnieuw proberen** om het schema opnieuw op te vragen.

Met twee of meer thermostaten kun je **Activiteit naast thermostaatnamen tonen** inschakelen om de activiteit per thermostaat te zien zonder die te selecteren. De stippen gebruiken dezelfde gerapporteerde activiteit als de gloed rond de doeltemperatuur. Standaard zijn verwarmen en voorverwarmen oranje, koelen is blauw en inactief is grijs. Een open stip duidt op uit of niet beschikbaar.

Met twee of meer thermostaten vind je **Overgang tussen thermostaten** naast **Indeling van de thermostaatlijst**. Bij **Met de sleepbeweging mee** (standaard) volgt de naastgelegen thermostaat je veeg- of sleepbeweging. Beweeg over minstens 24% van de breedte van de kaartinhoud voor je loslaat om te wisselen. Kies je een naam, dan schuift de weergave helemaal door. Bij **Schuiven en vervagen** schuiven beide thermostaten in tegengestelde richting met een geleidelijke overgang. Bij **Geleidelijk schalen** verschijnt de geselecteerde thermostaat met een kleine verandering in grootte.

Bij al deze animaties wordt de naam van de nieuwe kamer gemarkeerd zodra de overgang is voltooid. In een schuifbare lijst komt de gekozen naam in het midden te staan. De schemablokken en de volgende gebeurtenis verschijnen geleidelijk, terwijl de tijdschaal op zijn plaats blijft. Met **Zonder animatie** wissel je direct, net als wanneer je apparaat beweging vermindert. Kaarten die eerder waren opgeslagen met **Subtiel** of **Meer zichtbaar** gebruiken nu **Met de sleepbeweging mee**. Kaarten met **Direct** gebruiken **Zonder animatie**.

Onder **Thermostaatnamen op deze kaart** kun je elke thermostaat een kortere naam geven.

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

Het grote getal toont de doeltemperatuur. De kleinere waarden tonen de temperatuur die de gekozen thermostaat meldt en de luchtvochtigheid. Open **Vochtigheidssensoren** onder **Temperatuur, luchtvochtigheid en Comfort**. Daar staat **Vochtigheidsbron** voor elke thermostaat standaard op **Automatisch**. Als Comfort de luchtvochtigheid voor een thermostaat volgt, gebruikt de kaart de meting van Comfort, ook als daar een reservebron actief is. Anders gebruikt de kaart de luchtvochtigheid van de thermostaat. **Automatisch** vermeldt de naam en entiteits-ID van de bron. De gekozen ID staat als **Bron** boven de keuzelijst, naast de thermostaatnaam als de kaart meerdere thermostaten toont. De informatieknop naast **Vochtigheidsbron** legt uit hoe deze wordt gekozen.

Selecteer een Home Assistant-sensor als je deze op de kaart wilt gebruiken. Een eerder gekozen sensor houdt voorrang totdat je weer **Automatisch** kiest. De kaart toont een streepje wanneer de bron geen bruikbare meting heeft.

Als Comfort voor die thermostaat aanstaat, verschijnt naast de metingen een gekleurd bankpictogram. Wijs het aan of tik erop voor de huidige comfortstatus. Onder **Temperatuur, luchtvochtigheid en Comfort** kies je welke metingen en of het Comfort-pictogram te zien zijn. Onder **Statusindicatoren** bepaal je of Room Assist, voorconditionering, fouten en actieve afwijkingen van het schema zichtbaar zijn. Wijs een indicator aan of tik erop voor details. Een functiepictogram verschijnt als de functie voor de gekozen thermostaat aanstaat en er een status beschikbaar is.

Open **Ramen en deuren** en kies bij **Vensterweergave** voor **Geen**, **Open ramen**, **Gesloten ramen** of **Open en gesloten ramen**. Open **Contacten instellen** om de raam- of deurcontacten per thermostaat te kiezen. **Geen** verbergt de lijst en bewaart je keuzes. Contacten in het Home Assistant-gebied van de thermostaat staan bovenaan, met hun naam, gebied en entiteits-ID. De kaart toont een pictogram en een aantal voor elke ingeschakelde groep met passende contacten. Wijs het pictogram aan of tik erop om de namen te zien. Onbeschikbare contacten tellen in geen van beide groepen mee. De indicatoren zijn informatief. Een aparte automatisering of de [blauwdruk voor pauzeren bij open ramen](blueprints/pause-zone-for-open-windows.nl.md) kan de thermostaat pauzeren.

Gebruik **Indeling van informatie** onder **Informatie en indicatoren** om de metingen en indicatoren voor alle thermostaten op deze kaart in rijen te zetten. Standaard staan temperatuur, luchtvochtigheid, Comfort en de ingeschakelde raamtellingen op de eerste rij. Andere indicatoren staan eronder. De thermostaatmodus blijft naast **Bediening** staan totdat je een andere **Modusweergave** kiest.

De editor toont voorbeelden van ingeschakelde items. Zo kun je ook een inactieve waarschuwing of tijdelijke aanpassing plaatsen. Sleep een item of selecteer het om de pijlen onder het voorbeeld te tonen. Je kunt ook de pijltoetsen gebruiken. Druk op Esc of kies de sluitknop om het verplaatsen te beëindigen.

**Rij toevoegen** maakt een lege rij. Verwijder deze met de sluitknop van de rij. Selecteer een item en kies **Rijen samenvoegen** om de rij met de vorige te combineren. De eerste rij wordt samengevoegd met de tweede. **Herstellen** herstelt de volgorde zonder de zichtbaarheid van items of de modusweergave te wijzigen. Verborgen items behouden hun plaats wanneer je ze weer inschakelt. Op het dashboard lopen items bij ruimtegebrek door op de volgende regel en verdwijnen lege rijen.

De gloed achter de doeltemperatuur volgt de gemelde activiteit van de geselecteerde thermostaat. De verwarmings- of koelkleur verdwijnt wanneer de thermostaat inactief is of geen activiteit meldt. Bij een tijdelijke aanpassing blijven de indicator en eindtijd ook zichtbaar wanneer de thermostaat inactief is.

Schakel onder **Uiterlijk** de optie **Achtergrond animeren** in om trage warmtegolven te tonen tijdens verwarmen en zwevende sneeuwvlokken tijdens koelen. Animatie staat standaard uit en volgt de apparaatvoorkeur voor minder beweging. De amberkleurige gloed bij een pauze blijft stil.

**Bediening** biedt standaard **Handmatig**, **Tijdelijke aanpassing** en **Pauzeren**. Onder **Bediening en gedrag** → **Bedieningsmenu** kies je de opdrachten, voeg je Home Assistant-scripts toe en stel je de menuvolgorde in. Voor een scriptactie kun je een naam, pictogram, kleur en optionele bevestiging instellen. Als één actie is ingeschakeld, vervangt de bijbehorende knop **Bediening**. Bij meerdere acties opent **Bediening** het menu. Het eenkleurige Velair-logo staat midden onderaan de kaart. Schakel onder **Uiterlijk** de optie **Velair-paneel openen via het logo onderaan de kaart** in om van het logo een snelkoppeling naar het paneel te maken. Deze optie staat standaard uit.

Handmatige bediening, tijdelijke aanpassing en pauze openen een dialoogvenster boven het dashboard, ook wanneer de kaart in een Bubble Card-pop-up staat. Op een laag scherm scrollen de velden binnen het venster terwijl de titel en actieknoppen in beeld blijven. Keuzelijsten openen boven het formulier en hun opties kunnen onafhankelijk scrollen.

Bij een tijdelijke aanpassing of een pauze met tijdslimiet geef je de duur op in uren of minuten. Kies **Vaste doeltemperatuur** om een doel in te voeren of **Relatieve aanpassing** om de huidige doeltemperatuur van het apparaat te verhogen of verlagen. Bij een thermostaat met een temperatuurbereik verschuift een relatieve aanpassing beide grenzen samen.

Bij **Pauzeren** kies je onder **Tijdens pauze** wat er met het apparaat gebeurt. **Uitschakelen en externe aanpassingen toestaan** schakelt het één keer uit. Je kunt het daarna weer inschakelen zonder de pauze te beëindigen. Beide uitschakelopties zijn alleen beschikbaar bij **Volledige bediening** als de kaart **Uit** toestaat.

Gebruik onder **Bediening en gedrag** de **Temperatuurknoppen (+ en −)** om in te stellen wat deze knoppen op de kaart doen. Je kunt Tijdelijke aanpassing of Snelle aanpassing ook openen als de actie Tijdelijke aanpassing in het **Bedieningsmenu** verborgen is. **Thermostaatbeleid volgen** is de standaard. In Automatisch volgen de knoppen het beleid voor [Externe aanpassingen](#external-adjustments-and-manual-adjustment). Bij beleid dat aanpassingen toestaat, start handmatige bediening. Met **Automatisch behouden** leggen de gedimde knoppen uit waar je het beleid kunt wijzigen.

Als een nieuwe tijdelijke aanpassing mogelijk is, opent **Tijdelijke aanpassing openen** het venster met de voorgestelde doeltemperatuur, ongeacht het beleid voor externe aanpassingen. Kies een duur en selecteer **Toepassen**.

**Snelle aanpassing in de kaart openen** toont de voorgestelde temperatuur en de bewerkbare duur onder de thermostaatbediening. Kies bij **Wijzigingen toepassen** hoe je wilt bevestigen.

- **Handmatig** is de standaard. Tik op **+** en **−** om de voorgestelde temperatuur aan te passen. Kies **Toepassen** om te bevestigen of **Verwerpen** om terug te keren naar de huidige doeltemperatuur.
- **Automatisch** verstuurt standaard zes seconden na de laatste aanpassing één wijziging. Stel **Wachttijd voor toepassen (seconden)** in op een geheel getal van minstens 3. Houd het dashboard open tot het aftellen klaar is. Het aftellen pauzeert terwijl je de schuifregelaar sleept of een duurveld bewerkt. De cirkel op **Toepassen** toont de resterende tijd. Tik op **Toepassen** om direct te bevestigen of op **Ongedaan maken** om te annuleren. Beide knoppen blijven beschikbaar als het paneel is ingeklapt. Tik op de doeltemperatuur of druk op **Esc** om het paneel in te klappen zonder het aftellen te onderbreken. De voorgestelde temperatuur blijft zichtbaar met de voorgestelde eindtijd of **Handmatig ∞**. Tik op de samenvatting om het paneel te openen zonder het aftellen opnieuw te starten. Als je beide waarden terugzet, annuleer je de openstaande wijziging ook. Alleen het paneel openen start nooit een tijdelijke aanpassing.

Elke thermostaat bewaart zijn eigen openstaande wijziging zolang de kaart open is. Het aftellen gaat door als je van kamer wisselt of een andere bediening opent. Bij nul past Velair de wijziging toe op de oorspronkelijke thermostaat. Ga bij handmatige bevestiging terug naar die thermostaat en kies **Toepassen** of **Verwerpen**. Als de thermostaat lid wordt van een kamergroep, de groep verlaat of de samenstelling van de groep verandert, vervalt de wijziging. Verandert alleen de volgorde van de leden, dan blijven de wijziging en het aftellen behouden.

**Bediening → Tijdelijke aanpassing** neemt waar mogelijk de voorgestelde temperatuur en timer over. Sluit je het venster, dan blijft de snelle aanpassing behouden. Bevestig je voor dezelfde thermostaat een andere actie, dan vervangt die de openstaande wijziging.

Na een geslaagde automatische wijziging toont het open paneel kort **Toegepast** en klapt het in tot de actieve indicator. Was het al ingeklapt, dan verschijnt de indicator direct. Bij een fout opent het paneel met de melding en kun je **Opnieuw proberen** of **Ongedaan maken** kiezen.

Bij **Duuropties** behoudt **Alleen met timer** de oorspronkelijke schuifregelaar. Kies **Standaard met timer, ∞ toestaan** of **Standaard ∞, timer toestaan** om beide keuzes aan te bieden. De eerste gemarkeerde stop rechts is de maximale timerduur. Sleep verder of tik op **∞** voor een handmatige aanpassing voor onbepaalde tijd. Tik tijdens het bewerken opnieuw op **∞** om de vorige timer te herstellen of sleep terug naar een tijdsduur. De timer en de wachttijd voor toepassen staan los van elkaar.

**Handmatig ∞** houdt de gekozen temperatuur of het bereik vast totdat je de automatische bediening hervat, ook bij **Automatisch behouden**. Het beleid voor externe aanpassingen van de thermostaat blijft ongewijzigd. Tik op de indicator om de aanpassing te bewerken of op de vierkante stopknop om het huidige schema te hervatten. Met ∞ ingeschakeld kun je direct wisselen tussen een tijdelijke aanpassing en een expliciete handmatige aanpassing voor onbepaalde tijd. Andere handmatige aanpassingen behouden hun gebruikelijke rechtstreekse bediening.

Met **Automatisch** of ∞ ingeschakeld kun je tijdens een tijdelijke aanpassing op **+** en **−** blijven tikken. Wijzig je alleen de temperatuur, dan blijft de eindtijd exact gelijk. Een andere duur begint zodra Velair de wijziging accepteert. Eindigt een tijdelijke aanpassing om 21:30, dan blijft de eindtijd na een verhoging om 21:15 dus 21:30. Tik op de vierkante stopknop om de tijdelijke aanpassing te annuleren. Tijdens het bewerken tonen de tijdlijn en **Huidige tijdelijke aanpassing eindigt** de bevestigde aanpassing totdat Velair de wijziging accepteert.

Bij **Weergave** bedekt **Overlay** zoals voorheen tijdelijk de metingen en tijdlijn. Kies **Uitklapbaar** om ze zichtbaar te houden. Tik op de doeltemperatuur om Snelle aanpassing te openen zonder de doeltemperatuur te wijzigen. Tik opnieuw of druk op **Esc** om het paneel in te klappen. Bij **Handmatig** en niet-opgeslagen wijzigingen blijft de huidige doeltemperatuur boven de knop **Openstaand** staan. De knop toont de voorgestelde temperatuur en duur of ∞. Bij een actieve tijdelijke aanpassing waarvan je alleen de temperatuur wijzigt, is de duur de resterende tijd. Bij een ongeldige duur verschijnt **Openstaande wijzigingen**. Tik op de knop om de wijziging te bekijken en toe te passen of te verwerpen.

Vul bij **Uitklapbaar** of **Automatisch** onder **Sluiten bij inactiviteit** een geheel aantal seconden van 1 tot en met 300 in. De standaard is 10 seconden. Kies **Nooit** om de timer uit te schakelen. Als je **Nooit** uitvinkt, geldt weer 10 seconden. De timer loopt bij een geldig voorstel zonder openstaande wijzigingen en pauzeert tijdens het typen of slepen van de schuifregelaar. Ook bij **Nooit** klapt het paneel na een geslaagde automatische wijziging in. Een toegepaste tijdelijke aanpassing loopt na het sluiten door.

Stel de **Beginduur** voor deze kaart in uren en minuten in. Is ∞ de standaard, dan bepaalt **Standaardduur van de timer** de voorgestelde duur bij terugkeer naar de timer. Elke nieuwe timer begint met de ingestelde duur, standaard één uur. De kaart houdt de beginwaarde binnen de grenzen van de schuifregelaar zonder deze af te ronden op een stap. Zo kun je met stappen van 10 minuten beginnen bij 45 minuten.

Stel het minimum, het maximum en de stapgrootte voor Snelle aanpassing in hele minuten in. Laat het minimum leeg voor **Automatisch**. De schuifregelaar begint bij één stap of bij het maximum als dat kleiner is. Standaard loopt hij van 10 tot 240 minuten in stappen van 10. Je kunt nog steeds een duur vanaf 1 minuut typen. Bestaande kaarten met een minimum van nul gebruiken **Automatisch**.

Een positief minimum geldt voor zowel de schuifregelaar als getypte waarden. Bij een minimum van 5, een stap van 10 en een maximum van 32 biedt de schuifregelaar 5, 15, 25 en 32 minuten. Gelijke grenzen geven een vaste duur en schakelen de velden voor de beginduur uit. Tik op een van de getallen om het te selecteren en voer een exacte duur in, bijvoorbeeld **1 h 25 min**. Met **↑** en **↓** wijzig je het actieve veld met een uur of minuut. Met **Volgende** of **Enter** ga je van uren naar minuten. Een ingevoerde duur mag tussen twee stappen liggen. Een duur van nul of buiten het bereik verhindert zowel handmatig als automatisch toepassen.

Bij een doel van 21 °C en een stap van 0,5 °C stelt **+** bijvoorbeeld 21,5 °C voor. Gebruikt de thermostaat een bereik van 20–24 °C, dan stelt **+** naast de ondergrens 20,5–24 °C voor. Elke knop volgt de stap en de grenzen van de thermostaat. Gebruik de indicator van een actieve tijdelijke aanpassing om die te bewerken. Met het vierkante stopknopje op dezelfde indicator beëindig je die direct.

Selecteer de naam of eindtijd van een actieve pauze van de dagelijkse kaart om het venster te openen. Het rode vierkant beëindigt de eigen pauze van de kaart of hervat de automatische bediening na een handmatige aanpassing. Pauzes van andere automatiseringen blijven actief. Zolang een andere pauze actief is, blijft de indicator zichtbaar.

Open onder **Bediening en gedrag** de **Thermostaatmodus** en kies **Modusweergave**.

- **Naast de bediening** houdt de huidige modus naast **Bediening**. Dit is de standaard voor nieuwe en bestaande kaarten. Een pijltje geeft aan wanneer je de keuzelijst kunt openen.
- **Als indicator** plaatst het moduspictogram naast de metingen. Tik erop of wijs het aan voor de modus en de gemelde activiteit. Verplaats het onder **Indeling van informatie**. De kaart onthoudt de positie bij een andere weergave.
- **Verborgen** verwijdert de modus uit de hoofdweergave. De kaart meldt nog steeds wanneer de thermostaat uitstaat, niet beschikbaar is of extern wordt bediend.

Zonder moduskeuze centreert de kaart de resterende knop. Zijn er geen acties, dan verdwijnt de hele bedieningsrij. De weergave verandert je rechten niet. Kies direct eronder **Bedieningsrechten**.

- **Alleen bekijken** (`everyday_mode_control: view`) toont metingen en status. De kaart kan geen temperatuur of modus wijzigen en geen aanpassing starten of stoppen.
- **Alleen temperatuur** (`everyday_mode_control: temperature`) laat je de doeltemperatuur in de actieve modus wijzigen via de ingestelde temperatuurknoppen, inclusief Snelle aanpassing en ∞. Het aanpassingsbeleid van de thermostaat blijft gelden. Tik bij een uitgeschakelde thermostaat op een vergrendelde temperatuurknop voor hulp. In een kamergroep moeten alle leden aanstaan en dezelfde modus gebruiken. De kaart verbergt moduswijzigingen, Pauzeren en eigen scripts. Na beëindiging van een temperatuuraanpassing neemt het schema de bediening weer over en kan de modus veranderen.
- **Volledige bediening** (standaard, `everyday_mode_control: change`) biedt **Toegestane modi per thermostaat**. Vink de uit te sluiten modi uit. Thermostaten in een kamergroep delen deze instellingen. Bij een ander toegangsniveau blijven de uitsluitingen bewaard voor je terugkeer naar volledige bediening.

Bestaande kaarten met `everyday_mode_control: show` behouden hun eerdere gedrag. **Alleen tonen (oude instelling)** blokkeert moduswijzigingen en nieuwe tijdelijke aanpassingen. Rechtstreekse temperatuurwijzigingen kunnen nog beschikbaar zijn. Kies **Alleen bekijken** om ook die uit te schakelen. De instellingen gelden alleen voor deze kaart. Andere bedieningselementen van Home Assistant blijven onafhankelijk.

Bij volledige bediening geldt dezelfde keuze voor Tijdelijke aanpassing en de snelkoppeling met **+** en **−**. Als je de keuze beperkt, vereist de aanpassing een toegestane modus. Is de huidige modus uitgesloten, dan blijft de kaart die tonen. Kies een toegestane modus in het venster voor de tijdelijke aanpassing. Is **Uit** uitgesloten, dan laat Pauze de thermostaat ongemoeid. Aangepaste scripts zijn verborgen op kaarten met modusbeperkingen, omdat ze zelf de modus kunnen wijzigen. Na het beëindigen van een pauze of aanpassing of bij terugkeer naar Automatisch kan het actieve schema nog steeds worden hersteld.

Met **Automatisch behouden** legt het kiezen van een andere modus in de hoofdkeuze uit hoe je **Handmatige aanpassing** start of de regel bij **Externe aanpassingen** wijzigt. De huidige modus blijft actief. Open voor een tijdelijke moduswijziging **Tijdelijke aanpassing** en kies daar een ondersteunde modus en een duur. Als de regel aanpassingen toestaat, opent de keuze voor verwarmen of koelen in de stand **Automatisch** een tijdelijke wijziging met de gekozen modus in de titel en een voorbeeld van het tijdstip waarop het schema wordt hervat. Bij een thermostaat in een kamergroep verlopen handmatige aanpassingen via de groepsbediening. De metingen blijven die van de geselecteerde thermostaat.

De tijdlijn toont het effectieve schema van vandaag. Een hand op een effen goudkleurig blok markeert een handmatige aanpassing. Een gestreept blok met een pauzepictogram betekent dat het schema is gepauzeerd. Een wijziging voor onbepaalde tijd gaat in bij activering en loopt na middernacht door tot hervatting. **∞** en het bijschrift **Tot hervatting** onderscheiden deze van een wijziging met een timer. Selecteer een blok om de begin- en eindtijd te zien. Smalle blokken behouden hun pictogram.

Open **Schema** om de tijdlijn en de volgende gebeurtenis afzonderlijk in te stellen. Schakel **Huidige tijd tonen** uit om de tijdmarkering en het bijschrift te verbergen. De markering staat standaard aan. Onder **Labels op tijdlijnblokken** kies je **Temperatuur**, **Modus** of **Temperatuur en modus**. Bij de gecombineerde weergave krijgt het setpoint in smalle blokken voorrang. Blokken zonder setpoint tonen hun actie. Selecteer een blok om het tijdsbereik, de actie, de eventueel ingestelde HVAC-modus en het eventuele setpoint te bekijken. Past de temperatuur niet volledig, dan verdwijnt het label. Tik op het blok om de volledige waarde te zien.

Kies onder **Tijdlijnkleuren** voor deze kaart **Op preset** of **Op temperatuur**. **Op preset** is de standaard voor nieuwe kaarten. Een blok gebruikt de [kleur van zijn klimaatpreset](linked-schedules.nl.md#block-presets) als die is ingesteld en anders de gebruikelijke Velair-kleuren. **Op temperatuur** gebruikt de kleuren van de temperatuurbereiken op deze kaart. Kaarten waarvoor temperatuurbereiken al waren ingeschakeld blijven ze gebruiken. Als je terugschakelt naar **Op preset** blijven je opgeslagen bereiken beschikbaar.

Open bij **Op temperatuur** de optie **Temperatuurbereiken** om kleuren toe te wijzen aan maximaal 12 bereiken. Aangrenzende bereiken delen een grens. Een setpoint precies op de grens valt in het lagere bereik. Met een grens van 17 °C krijgt bijvoorbeeld 17 °C de lagere kleur en 17,5 °C de volgende kleur. **Bereik toevoegen** splitst een bestaand bereik bij een nieuwe grens. Verwijder je een bereik, dan zie je vóór bevestiging welk bereik en welke kleur de samenvoeging oplevert. Kies per bereik één kleur. Het voorbeeld naast de kleurkiezer toont de rand en vulling in het actieve thema. Geplande blokken en tijdelijke aanpassingen gebruiken dezelfde temperatuurbereiken. Een paar doeltemperaturen gebruikt de bereikkleur als beide waarden daarin vallen. De bliksemschicht geeft een tijdelijke aanpassing aan. Handmatige aanpassingen en pauzes behouden hun gewone kleuren.

De samenvatting toont wanneer een tijdelijke afwijking van het schema eindigt en, als Velair dat kan bepalen, wat daarna wordt toegepast.

<a id="styling-everyday-with-card-mod"></a>
#### De kaart voor dagelijks gebruik opmaken met card-mod

Je kunt de typografie en kleuren van één kaart voor dagelijks gebruik aanpassen zonder het dashboardthema te wijzigen. Installeer en laad [card-mod](https://github.com/thomasloven/lovelace-card-mod) in Home Assistant voor deze voorbeelden. Velair zelf werkt ook zonder deze uitbreiding.

**Metingen beter leesbaar maken op een telefoon.** Open de code-editor van de kaart. Kopieer bij een bestaande kaart alleen het gedeelte `card_mod` en laat het even ver inspringen als `view`. Vervang bij een nieuwe kaart `climate.living_room` door je thermostaat.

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

Hiermee maak je de huidige metingen groter en de cijfers van de doeltemperatuur dunner. `10cqi` komt overeen met 10% van de binnenbreedte van de kaart. `clamp()` houdt het resultaat tussen 28 en 42 pixels. Laat bij een thermostaat met twee doeltemperaturen eerst `target-size` weg zodat Velair de compactere bereikweergave behoudt.

**Kleuren afstemmen op het dashboard.** Gebruik een vaste kleur per activiteit en laat Home Assistant de actiekleur kiezen wanneer je van thema wisselt.

```yaml
card_mod:
  style: |
    ha-card {
      --velair-everyday-heat-color: #df7139;
      --velair-everyday-cool-color: #378bd5;
      --velair-everyday-accent-color: var(--primary-color);
    }
```

Plak de kleurregels in het eerste blok `ha-card { ... }` om de voorbeelden te combineren. Gebruik per kaart maar één sleutel `card_mod`. Voeg onderstaande variabelen op dezelfde manier toe en sluit elke regel af met een puntkomma. Verwijder een regel om de standaardwaarde te herstellen. Controleer na het wijzigen van tekstgroottes of kleuren de smalste dashboardkolom en zowel lichte als donkere thema’s.

| Variabele | Effect |
| --- | --- |
| `--velair-everyday-name-size` | Lettergrootte van de kamernaam bovenaan of de namen in de thermostaatkeuzelijst |
| `--velair-everyday-name-weight` | Letterdikte van die namen |
| `--velair-everyday-target-size` | Grootte van de doeltemperatuur, inclusief beide waarden van een bereik. De eenheid schaalt mee |
| `--velair-everyday-target-weight` | Letterdikte van de doeltemperatuur en de eenheid |
| `--velair-everyday-target-color` | Normale tekstkleur van de doeltemperatuur. Het voorbeeld van Snelle aanpassing gebruikt de kleur van de tijdelijke aanpassing |
| `--velair-everyday-reading-size` | Grootte van de huidige temperatuur, luchtvochtigheid en indicatoren in de informatieregels |
| `--velair-everyday-heat-color` | Gloed bij verwarmen, activiteitsstippen en pictogrammen voor verwarming en temperatuur |
| `--velair-everyday-cool-color` | Gloed bij koelen, activiteitsstippen en pictogrammen voor koeling en luchtvochtigheid |
| `--velair-everyday-boost-color` | Indicatoren voor tijdelijke aanpassingen, voorbeeld van Snelle aanpassing, schuifregelaar, aftellen en standaardkleur van tijdelijke aanpassingen op de tijdlijn |
| `--velair-everyday-accent-color` | Accenten voor acties zoals de tint van de knop **Toepassen** en het pictogram voor de volgende gebeurtenis |

Gebruik CSS-lengtes zoals `18px` of `1.125rem` voor groottes, getallen zonder eenheid zoals `400` of `700` voor letterdiktes en CSS-kleuren of themavariabelen voor kleuren. Velair mengt de gloed en de knopachtergronden met de kaartachtergrond. De tijdlijn behoudt kleuren die per preset of temperatuurbereik zijn toegewezen.

<a id="climate-status-and-control-card"></a>
### Kaart voor apparaatstatus en bediening

Kies **Thermostaat: technische weergave** in de kaarteditor of gebruik `view: climate` voor een compacte kaart voor één beheerde `climate.*`-entiteit. Ze volgt het actieve Home Assistant-thema via kleur- en oppervlakvariabelen en past zich aan lichte, donkere, mobiele, tablet- en desktopindelingen aan.

De kaart combineert apparaattemperatuur, luchtvochtigheid, HVAC-modus en `hvac_action` met Velairs huidige regeling en uitvoeringsgegevens. Ze gebruikt dezelfde effectieve dagtijdlijn, profielkleur en profielicoon als Overzicht. Modus, profiel, comfort, Room Assist en voorbereiding verschijnen alleen als ze ingesteld en relevant zijn. Bij externe uitvoering toont de kaart provider en publicatiestatus in plaats van lokale functies of apparaatacties. De optionele eenmalige terugkeer bestuurt het huishouden en staat los van wie de geselecteerde zone beheert.

Bij een groepslid behoudt de kaart de eigen metingen en het individuele Comfort van de thermostaat en gebruikt ze de gedeelde bediening en het gedeelde schema. De temperatuurbediening houdt rekening met de gemeenschappelijke groepsgrenzen. Een derde kopregel toont het groepspictogram, de naam en de informatieknop onder de bestaande status, zonder de uitlijning van het moduspictogram te veranderen. De hulp legt gedeelde acties uit en vermeldt de leden. **Groep tonen** staat standaard aan (`climate_show_group: true`), onafhankelijk van het tonen van de thermostaatnaam. Uitschakelen verbergt alleen deze informatie. Thermostaten zonder groep tonen geen groepsregel, ook als de optie aanstaat.

De kaarten Overzicht, Tijdlijn van vandaag en Zoneoverzicht beperken een filter voor één lid tot die thermostaat. Een groep selecteren omvat alle leden.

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

De bediening combineert geordende snelle acties met een onafhankelijk instelbare Automatisch/Handmatig-keuze, volgens hetzelfde model als Overzicht. Het onderste vlak groepeert HVAC-modus, huidige doeltemperatuur wanneer het apparaat aanstaat en een snelkoppeling naar het oorspronkelijke Home Assistant-dialoogvenster. Elke aangeboden HVAC-modus heeft een icoon. Rechtstreeks wijzigen blijft alleen-lezen zolang Velair het actieve schema beheert: kies eerst **Handmatig**, wacht tot de handmatige aanpassing is bevestigd en gebruik daarna temperatuur- en modusbediening. **Automatisch** hervat planning. Tijdelijke aanpassingen, onafhankelijke pauzes, stoppen en onbeschikbaarheid blokkeren bewerken met uitleg. De interne pauze voor handmatige aanpassing zelf blokkeert deze bediening niet. Externe zones behouden de Home Assistant-snelkoppeling; een ingeschakelde eenmalige terugkeer kan de huishoudbediening openen.

Eén doeltemperatuur en geschikte oorspronkelijke bereiken worden ondersteund, ook in Verwarmen, Koelen en Auto op entiteiten die alleen twee instelpunten accepteren. Bereikwijzigingen sturen beide grenzen samen. Velair gebruikt gepubliceerde `min_temp`, `max_temp` en `hvac_modes`. Temperatuuraanpassingen volgen gepubliceerde `target_temp_step`; verdwijnt dat attribuut, dan blijft de laatst geldige stap gelden zodat decimalen geldig blijven. Daarna volgt de handmatige zoneterugval uit Instellingen, vervolgens `1` als nooit een stap is gerapporteerd of ingesteld. Velair verzint geen HVAC-modi.

Oudere kaarten gebruikten `climate_show_boost_action`, `climate_show_pause_action` en `climate_custom_actions`. Velair blijft deze lezen; de visuele editor schrijft `climate_actions` wanneer de actielijst verandert.

**Eenmalige terugkeer** is een andere ingebouwde actie. Ze ondersteunt dezelfde zichtbaarheid, verborgen naam en automatische/Meer-plaatsing als Tijdelijke aanpassing en Pauze. De editor zet ingebouwde acties eerst: tijdelijke aanpassing, pauze, daarna eenmalige terugkeer, ook verborgen acties. Terugkeer gebruikt violet om zich van Pauze te onderscheiden. Openen vervangt het onderste regelvlak door het compacte vertrekformulier of de huidige tijdlijn en bediening. Sluit met X om terug te gaan; sluiten annuleert een actief vertrek niet. Niet-opgeslagen aankomstwijzigingen vragen bevestiging; een lopende actie moet eerst eindigen. Instellingen en effecten gelden voor het hele huishouden, niet alleen de gekozen zone.

Deze drie actiepanelen sluiten aan bij de rand en achtergrond van de werkbalk, zoals de normale thermostaatbediening. Rechtstreekse acties zonder tekst behouden hun compacte breedte en centreren het icoon; een open paneel geeft ruimte aan de sluitknop.

Bestaande kaarten houden terugkeer verborgen tot je haar inschakelt. Nieuwe kaarten uit de Home Assistant-kaartkiezer hebben haar in de eerste actielijst ingeschakeld, ook wanneer je de nieuwe kaart op `climate` zet. Een YAML-kaart zonder `planned-return`-actie houdt haar verborgen. Schakel haar in via de editor of voeg bovenstaande actie toe. Kies **Alleen temperatuur** in de moduskeuze van het blok om het doel bij te werken zonder Velair te vragen het apparaat in te schakelen of de HVAC-modus te wijzigen. Een uitgeschakeld apparaat blijft uit als zijn integratie doelwijzigingen in uitgeschakelde toestand accepteert; een draaiend apparaat behoudt zijn werkelijke modus. Dit is een aparte keuze: **Huidige modus behouden**, expliciete modi en bestaande schema’s behouden hun gedrag. Zulke blokken mogen geen extra klimaatopties zoals presets bevatten omdat die opdrachten de bedrijfstoestand kunnen veranderen.

De keuze geldt gedurende het hele actieve blok, ook bij handmatige HVAC-moduswijzigingen, opstarten, hervatten en uitvoeringsherstel. Alleen de HVAC-modus wijzigen start geen Handmatige aanpassing; temperatuurwijzigingen volgen nog het externe-wijzigingsbeleid. Room Assist en voorbereiding vooraf werken niet bij een uitgeschakeld Alleen-temperatuurapparaat. Na extern inschakelen kunnen ze hervatten met de werkelijke compatibele modus. Een expliciete Tijdelijke aanpassing blijft een apart verzoek dat mag inschakelen.

Ondersteuning hangt af van de klimaatintegratie. Sommige verbergen of weigeren doelen terwijl het apparaat uitstaat of schakelen intern in bij ontvangst. Velair stuurt geen moduswijziging of inschakeling als terugval voor Alleen-temperatuurblokken. Mislukte updates worden gemeld; het schakelt niet kort in om een doel te zetten. Native bereiken vereisen de bijbehorende bereikmogelijkheid. Externe schemaproviders moeten dit blokbeleid expliciet ondersteunen.

De editor houdt ingebouwde acties in hun vaste sectie en biedt volgordeaanpassing voor eigen acties. De editor openen herschikt de opgeslagen dashboardlijst niet.

Huidige luchtvochtigheid en geschiedenis gebruiken standaard de attributen van de gekozen klimaatentiteit. Stel `climate_humidity_entity` in voor de actuele waarde en oorspronkelijke Home Assistant-geschiedenis van een eigen vochtigheidssensor. Velair raadt dit verband niet, omdat integraties het niet consequent publiceren.

Buitentemperatuur en raamcontacten zijn optionele dashboardcontext. Velair ontdekt, beheert of automatiseert ze niet via deze kaart. Raamtoestanden zijn alleen informatie, ook als een aparte automatisering of de [raamblueprint](blueprints/pause-zone-for-open-windows.nl.md) dezelfde entiteiten gebruikt. Stel `climate_window_display` op `grouped` of `individual`. De editor heeft aparte vinkjes voor buitenmeting en ramen en toont deze onderdelen pas na entiteitsselectie.

De volledige kop Huidige status klapt het geopende paneel dicht. Metingen en context gebruiken chips die naar een volgende regel lopen in plaats van horizontaal te schuiven; alle ingeschakelde sensoren blijven op smalle kaarten zichtbaar. Een beschikbare comfortbeoordeling krijgt onder de ingeklapte kop een aparte beschrijvende rij met toestand, contextueel inzicht, icoon en kleuraccent. De editor kan ingeschakelde afgeleide comfortmetingen ook in die rij tonen; anders blijven ze in de uitgeklapte rij. Bij onbeschikbare beoordeling ontbreekt de comfortrij.

De uitklapknop blijft vast terwijl chips zoveel compacte rijen gebruiken als nodig. De presentatietoestand geldt alleen voor de huidige kaartsessie. Huidige status begint standaard ingeklapt; de editor kan uitgeklapt als standaard kiezen, zonder handmatig in- of uitklappen te verhinderen.

De editor volgt dezelfde volgorde van boven naar beneden. Je kunt onafhankelijk statusbalk, apparaatnaam, bedrijfstoestand, losse bediening en acties, huidige temperatuur, luchtvochtigheid, buitenmeting, ramen, comfort, optionele ingeklapte comfortmetingen, tijdlijn, Room Assist en voorbereiding verbergen. De apparaatnaam kan een eigen lokale kaartnaam worden, ook leeg, en worden hersteld naar de actuele vriendelijke entiteitsnaam. Zijn alle onderdelen van Huidige status uitgeschakeld, dan ontbreekt de hele container. Ontbrekende zichtbaarheidswaarden betekenen zichtbaar, zodat oude kaarten hetzelfde blijven.

Elke zichtbare temperatuur- of vochtigheidsmeting heeft een compacte snelkoppeling naar de oorspronkelijke geschiedenis van de ingestelde bron; met de meting verdwijnt ook de snelkoppeling. Configuratiecategorieën kunnen dichtklappen; eigen scriptacties blijven dicht tot bewerking nodig is, voor bruikbaarheid op smalle schermen. Een ander script kiezen ververst de naam uit die scriptentiteit; daarna kun je die weer aanpassen. De Velair-snelkoppeling in de kop blijft altijd aanwezig voor herkenbaarheid en terugkeer naar de integratie. Elke rechtstreekse actie kan haar naam verbergen en een icoonknop worden; het toegankelijke label en de volledige naam in Meer blijven intact.

Snelle acties delen de bovenste regel met Automatisch/Handmatig, maar blijven in een zelfstandige groep aan de tegenoverliggende kant, bij elke kaartbreedte. Zijn labels te breed, dan behoudt elk zijn natuurlijke breedte en schuift de groep horizontaal in plaats van af te breken of af te kappen. Tijdelijke aanpassing of Pauze openen vervangt de gewone bediening ter plaatse; Annuleren of opnieuw op dezelfde actie drukken herstelt de bediening.

De oorspronkelijke schuifbalk blijft verborgen. Bij overloop gebruiken richtingsknoppen vaste buitenste vakken en verschijnen ze alleen als acties buiten beeld staan, zonder de actierij te bedekken of te verkleinen. Past alles, dan verdwijnen die vakken. De rij ondersteunt aanraken, muis- en penslepen zonder de actie waarmee het slepen begon uit te voeren. Scriptacties bevestigen kort geaccepteerde uitvoering of mislukking op hun knop; een open tijdelijke aanpassing of pauze toont een sluiticoon.

De apparaatkop gebruikt de huidige bedrijfsactie als belangrijkste signaal en groepeert actie, uitvoeringsbron en HVAC-modus onder de naam. Een compacte Velair-signatuur blijft de snelkoppeling naar het hoofdpaneel, met projectnaam en auteur op twee regels bij elke breedte.

Tijdlijn en Room Assist hergebruiken de Velair-grafieken, met horizontaal schuiven op smalle schermen. `climate_room_assist_display` kiest `text`, `chart` of `both` voor uitleg, temperatuurgrafiek of beide. De toestand blijft naast de titel; ingeschakelde uitleg gebruikt een tweede regel. Alleen weergaven met grafiek kunnen inklappen; tekst blijft zichtbaar zonder misleidende uitklapknop.

Geaccepteerde terugkeervoorbereiding wordt apart van weekvoorbereiding getoond met kamerstatus, geschatte start, aankomstdoel en reden. Deze details beschrijven opgeslagen terugkeer en huidige aansturingsintentie, geen bevestigde apparaatwerking. Ingebedde Eenmalige-terugkeeracties tonen alleen het geschikte punt van het gekozen apparaat, zonder voorbereidingslabels, maar behouden naam en geschatte start in de legenda. Zonder actueel punt vervangt een korte status-/redenuitleg de tijdlijn. Opgeslagen aankomst blijft bewerkbaar en annuleren beschikbaar; deze acties werken nog steeds op het huishouden. De tijdlijn meet tijd tot aankomst, geen thermische voortgang.

`climate_preconditioning_display` volgt hetzelfde model. De kop houdt geplande of actieve toestand zichtbaar; de optionele tweede regel toont doel en berekende start. Alleen een grafiek houdt uitsluitend de toestand boven de uitklapbare vooruitblik. Beide grafische onderdelen beginnen ingeklapt tenzij anders ingesteld; de editor toont die beginoptie alleen bij een grafiek. Tijdlijntitel, actief profiel en actieve modus hebben elk zichtbaarheid; modus- en profielchips gebruiken een lagere kaarthoogte. Handmatig uitklappen blijft lokaal voor de sessie.

Tijdelijke aanpassing opent een kaartformulier voor een absolute doeltemperatuur of een bereik en de opties die het apparaat ondersteunt: duur, HVAC-modus, ventilator, preset, oscillatie, horizontale oscillatie en vochtigheid. Bij **Pauzeren** kies je een bepaalde of onbepaalde duur en een [actie voor de zonepauze](#velairpause_zone). Je kunt het apparaat ongewijzigd laten, uitgeschakeld houden of één keer uitschakelen en externe aanpassingen toestaan. De kaart toont geen `pause_id` voor het identificeren van pauzeredenen van automatiseringen. Als een pauze een andere eigenaar of reden kan hebben, opent de kaart Velair in plaats van redenen stilzwijgend te wissen. Via de kaart kun je na handmatige bediening terugkeren naar automatische bediening. Deze lokale acties verschijnen niet voor extern uitgevoerde zones. Tijdelijke aanpassing en Pauze/Hervatten kunnen onafhankelijk verborgen of verplaatst worden in dezelfde geordende lijst als scripts. Hun gedrag, labels, iconen en formulieren komen van Velair en zijn niet aanpasbaar.

De actielijst kan ook gekozen Home Assistant-`script.*`-entiteiten bevatten. Elke snelkoppeling heeft een lokale kaartnaam, MDI-icoon, kleur en optionele bevestiging. Velair bewaart alleen deze presentatie in Lovelace en voert het script uit via `script.turn_on`; scriptinhoud, rechten en acties blijven bij Home Assistant. De kaart accepteert geen vrije JavaScript, sjablonen, servicegegevens of ingebedde actiereeksen. Scripts moeten zonder verplichte invoervelden kunnen starten: definieer benodigde waarden in het script of geef daar standaardwaarden.

Elke actie gebruikt `placement: auto` of `placement: more`. Automatische acties gebruiken de eerste drie beschikbare rechtstreekse plaatsen en schuiven daarna naar **Meer**. `more` blijft altijd in dat menu, ongeacht de plaats in de lijst. De limiet van drie is vast en geen extra instelling. Meer ontbreekt zonder acties; **Velair openen** is het vaste laatste menu-item en laat het menu op zichzelf niet verschijnen. Scripts blijven bij externe zones beschikbaar als zelfstandige Home Assistant-acties; Velair-acties behouden hun normale beperkingen voor regeling en beschikbaarheid.

De dunne bovenlijn geeft bedrijfstoestand aan, geen voortgang. Verwarmen en voorverwarmen hebben een warm accent, koelen een koel accent; drogen en ventileren blijven rustig. Inactief is een gedempte versie van de actieve modus, uit neutraal en niet beschikbaar een onderbroken foutweergave. Beweging is alleen een kort overgangssignaal en wordt bij beperkte beweging uitgeschakeld. HVAC-modus `off` heeft voorrang op een verouderde `idle`-actie: de kaart toont **Uit** met aan/uit-icoon. Inactief met een gekozen actieve modus gebruikt een neutraal thermostaaticoon en lijkt niet op een Velair-pauze.

Zonekaarten kunnen zichtbare thermostaten beperken. Dit is alleen een dashboardfilter en verandert opgeslagen schema's of planning niet. Algemene kaarten zoals `overview-status` en `active-setup` tonen geen thermostaat- of weekdagkeuze, omdat ze niet bij één thermostaat of schema-editor horen.

Voeg `view: active-setup` afzonderlijk van de plannerstatuskaart toe. Kies via editor of `active_setup_controls` of de actieve configuratie `modes`, `profiles` of `both` kan wijzigen:

```yaml
type: custom:velair-card
view: active-setup
active_setup_controls: profiles
```

Standaard is <code>both</code>; elke variant toont **Basis** en **Uitzonderingen** met werkelijke modus-/profiel-/Standaard-identiteit en kamertellingen per uitzonderingsgroep. Basis en type staan boven de naam; lange namen lopen door op telefoons en smalle kaarten. De basis toont ook hoeveel opgenomen zones haar nog erven; uitzonderingen en Standaard-zones buiten een profielbasis tellen niet mee. Een Standaard-basis omvat alle zones. Dit beschrijft selectiebereik, geen apparaatwerking.

**Verdeling in het huishouden** onder de basis begint gesloten. Het label opent balk en legenda; opnieuw selecteren of Escape sluit met behoud van de koppositie. De balk omvat alle beheerde zones en vermeldt hun totaal. De compacte legenda gebruikt profielkleuren, kleine pictogrammen en rechts uitgelijnde aantallen. Uitzonderingen komen overeen met de lijst, ook buiten de basis. Niet-opgenomen zones zonder uitzondering vormen een neutraal Standaard-segment. Huishoudtotaal en basisbereik blijven gescheiden. Zonder zones is er geen balk. Basisprofielen staan in de uitgebreide legenda zonder aparte moduscomponentenlijst. Brede indelingen geven uitzonderingen meer ruimte; smalle behouden de gestapelde samenvatting.

De volledige uitzonderingsrij opent de kamers eronder terwijl alle uitzonderingen zichtbaar blijven. Opnieuw selecteren of Escape sluit; rij en aantal blijven staan terwijl details naar beneden groeien. Een andere groep openen sluit de vorige. Kamernamen ontbreken in de compacte samenvatting; lange lijsten schuiven intern. De details zijn in alle varianten alleen-lezen; Actieve instelling heeft geen apart zonemenu. De profielbediening behoudt Standaardplanningen als actie. Directe profielselectie vervangt alle basisprofielen en zet de oorspronkelijke modus op Handmatig. Niet meer opgenomen zones keren terug naar Standaard in plaats van vorige modusinstellingen te behouden. Gebruik voor meerdere niet-overlappende basisprofielen een modus. Het lagenpictogram past een profiel alleen op zijn ingestelde zones als uitzonderingen toe en behoudt andere kamers. Zie [basis en zone-uitzonderingen](climate-profiles.nl.md#a-base-with-independent-zone-exceptions).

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

Zonder `entities` tonen zonekaarten elke beheerde thermostaat. Bij `view: sensors` kan de editor schakelaar, kamersensorkeuze, dode zone, maximale correctie, vernieuwingsvertraging of actuele status verbergen voor een kleinere of alleen-lezen kaart.

Bij `view: comfort` kan de editor thermostaten selecteren en configuratie, temperatuur-, vochtigheids- en CO2-grafieken onafhankelijk verbergen. Dit zijn alleen dashboardkeuzes; comfortinstellingen, sensoren, drempels, gebeurtenissen en gegenereerde entiteiten veranderen niet.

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
## Een dagschema maken

Als je **Schema's** opent, selecteert Velair de huidige lokale weekdag. Daarna blijft je keuze bewaard wanneer je van thermostaat, standaard- naar profielplanning of bijgewerkte backendgegevens wisselt.

1. Selecteer de klimaatentiteit.
2. Selecteer de weekdag.
3. Kies **Eigen schema** voor onafhankelijke blokken of een sjabloon met **Alleen tijden** of **Tijden en instellingen**. Ga voor onafhankelijke blokken hieronder verder.
4. Voeg een blok toe.
5. Kies de starttijd.
6. Kies een HVAC-modus of behoud `Huidige modus behouden`.
7. Vul een doeltemperatuur of bereik in, of kies apparaatopties zonder doeltemperatuur.
8. Sla op.

Onder Aanvullende instellingen kan een **Velair-preset** de apparaatconfiguratie leveren terwijl de tijd onafhankelijk blijft. Gekoppelde dagen volgen de gekozen reikwijdte. Lees [de volledige regels](linked-schedules.nl.md) en [praktische huishoudvoorbeelden](linked-schedule-examples.nl.md) voordat je tussen kopiëren en koppelen kiest.

Na selectie van een expliciete HVAC-modus anders dan uit kun je de compacte thermometerknop in de doeltemperatuurcel gebruiken om temperatuurinvoer uit te schakelen. Het grijze veld toont dan een streep; het blok roept alleen `climate.set_hvac_mode` aan, zonder enkele temperatuur of bereik. Dit is handig voor bijvoorbeeld `auto`, waarbij het apparaat zijn eigen programma kan hervatten, maar beschikbaar voor elke gepubliceerde modus anders dan uit. Dezelfde knop schakelt invoer weer in en herstelt het eerdere conceptdoel, dat geldig moet zijn vóór opslaan. Bestaande blokken behouden hun doelgedrag.

Modusblokken zonder temperatuur voeren geen voorbereiding of Room Assist uit: er is geen doel om te bereiken of corrigeren. Optionele apparaatinstellingen zijn ook niet beschikbaar, zodat de opgeslagen actie één ondubbelzinnige moduswijziging blijft. Externe providers moeten expliciet ondersteuning voor deze actie aangeven; Velair zet haar nooit om in een temperatuurblok.

Kies om een preset of andere optie zonder temperatuur te plannen de optie in de aanvullende bediening en schakel het doelveld uit. Je kunt preset, ventilator, oscillatie, horizontale oscillatie en doelluchtvochtigheid combineren. Het blok roept alleen de bijbehorende Home Assistant-services aan, zonder `climate.set_temperature`, HVAC-moduswijziging of inschakeling van een uitgeschakeld apparaat. Minstens één ondersteunde optie is vereist. Rechtstreekse optiewijzigingen tussen geplande gebeurtenissen worden niet onmiddellijk hersteld. Ook deze blokken voeren geen voorbereiding of Room Assist uit. Meerdere opties worden in afzonderlijke opeenvolgende aanroepen verstuurd. Als een latere aanroep mislukt, kunnen eerdere opties al veranderd zijn; Velair meldt de mislukte uitvoering.

Bij toepassing op een ander apparaat behoudt Velair ondersteunde opties. Blijft bij een optieblok niets over, dan wordt het doelschema afgewezen in plaats van een lege actie op te slaan. De editor gebruikt de mogelijkheden van de geselecteerde klimaatentiteit: niet-ondersteunde modi ontbreken en temperaturen blijven binnen haar grenzen.

In een temperatuurblok verstuurt `Huidige modus behouden` doeltemperatuur en opties zonder moduswijziging zolang het apparaat aanstaat. Staat het uit, dan start Velair de eerste ondersteunde modus die bij het doel past. Een dergelijk blok kan worden opgeslagen als minstens één compatibele modus anders dan uit beschikbaar is. Dat garandeert niet dat de actieve modus bij uitvoering compatibel is. Kan die modus het doel niet accepteren, dan mislukt de uitvoering zonder andere modus te kiezen.

Sommige integraties publiceren hun ondersteuning voor één doeltemperatuur pas na het starten van een modus. Velair start dan de compatibele modus vóór de temperatuur en laat de Home Assistant-service een apparaatspecifieke fout melden. Oorspronkelijke bereiken vereisen nog steeds expliciete bereikondersteuning; één temperatuur wordt nooit een bereik of andersom.

De editor houdt gekozen opties zichtbaar in een compacte regel. Open bij zo'n blok de optiebediening om te zien wat wordt verstuurd: doeltemperatuur indien aanwezig, verwerking van HVAC-modus en opties. De uitleg verduidelijkt ook dat één temperatuur niet naar een bereik wordt omgezet. Dit werkt in schema's, profielen en sjablonen. De editor waarschuwt zonder opslaan te blokkeren als een eerder blok van die dag een mogelijk ongeschikte modus kiest. Als geen eerdere expliciete modus of uitschakeling de modus bepaalt, gebruikt de hint de huidige apparaatmodus. Die kan vóór uitvoering veranderen; de waarschuwing is daarom voorwaardelijk.

Temperatuurblokken bevatten één doeltemperatuur of een volledig onder-/bovenbereik. De editor gebruikt gepubliceerde mogelijkheden en maakt nieuwe `heat_cool`-blokken standaard als bereik wanneer ondersteund, bijvoorbeeld `20–24 °C`. Velair verzint geen bereik uit één temperatuur en weigert onvolledige, omgekeerde of onverenigbare doelen vóór verzending. Entiteiten met alleen bereik gebruiken beide grenzen in gepubliceerde `heat`, `cool`, `auto` en `heat_cool`. De editor bewaart ze bij wisselen tussen geschikte modi, **Huidige modus behouden** en **Alleen temperatuur**. Beide grenzen mogen gelijk zijn. Bij beide formaten volgt het formaat het modusbeleid per apparaat in Instellingen. Bij alleen bereik blijven Drogen en Alleen ventilator modusblokken zonder temperatuur; bij gemengde formaten bepaalt het beleid het formaat, maar de integratie kan een ongeschikte bewerking weigeren.

Behouden start een uitgeschakelde entiteit met alleen bereik in de eerste gepubliceerde geschikte modus. Het omzeilt geen ongeschikte actieve modus door die te wijzigen. Bij beide formaten blijft een bereikblok met Behouden vanuit Uit `heat_cool` verkiezen. Alleen temperatuur mag beide grenzen schrijven terwijl het apparaat uitstaat als bereikondersteuning en een geschikte klimaatmodus zijn gepubliceerd, zonder inschakelen of moduswijziging. Een bekende entiteit met alleen bereik accepteert ook uitgeschakeld geen enkelvoudig doel.

De bereikeditor gebruikt een onder- en bovendoel voor deze entiteiten. Dit zijn de twee geaccepteerde waarden; Velair neemt niet aan dat Auto de automatische verwarmings-/koelband van `heat_cool` heeft. Dezelfde controles gelden voor profielen, presets, tijdelijke aanpassing en gekopieerde of gekoppelde sjablonen. Sjablonen en Presets gebruiken formaten van hun mogelijke bestemmingen; Velair controleert elke echte bestemming bij toepassen. Zonder bruikbare huidige grenzen voor een tijdelijke aanpassing moet je beide waarden invoeren.

Room Assist en adaptieve voorconditionering ondersteunen oorspronkelijke `heat_cool`-bereiken en vaste verwarmings- of koelbereiken met een referentie-instelpunt bij **Instellingen → Klimaatapparaten en groepen**. Zonder selectie geldt het nominale vaste paar op geplande tijd zonder Room Assist-verschuiving, vroeg starten of thermisch leren; Geplande terugkeer past het bij aankomst toe. Auto-bereiken behouden die beperking.

Als het apparaat extra bediening aanbiedt, toont de editor deze, bijvoorbeeld ventilatorstand, apparaatpreset, oscillatie, horizontale oscillatie of vochtigheid bij airconditioning. Alleen ondersteunde opties worden opgeslagen en verstuurd. Bij **Uit** worden temperatuurvelden niet gebruikt, omdat het blok de klimaatentiteit uitschakelt.

**Dagindelingen en meerdere dagen bewerken**

Elk Standaardschema en elk klimaatschema binnen een profiel onthoudt een eigen **Dagindeling**. Kies **Afzonderlijke dagen**, **Weekdagen / Weekend** of **Alle dagen** vóór de dagselectie. Bestaande schema’s beginnen met Afzonderlijke dagen.

Alle indelingen behouden dezelfde zeven cellen in je weekvolgorde. Afzonderlijke dagen selecteert één cel; Weekdagen / Weekend maandag–vrijdag of zaterdag–zondag samen. Bij zondag eerst selecteert zaterdag aanklikken ook zondag aan het andere uiteinde. Alle dagen selecteert de hele week ongeacht de aangeklikte cel. Aangrenzende geselecteerde cellen verbinden visueel; gescheiden cellen behouden hun positie. Een klik op de al geselecteerde groep behoudt het concept.

Een indeling kiezen behoudt bestaande blokken. Sla op met het Standaardschema of **Profiel opslaan**. Elke zone kan een andere indeling gebruiken; dagsjablonen blijven dagelijkse bloklijsten.

Bij identieke opgeslagen configuraties bewerk je direct het gedeelde schema. Anders laat **Verschillende schema’s** alternatieven bekijken en expliciet een basis kiezen. Gelijke blokken en sjabloonkoppelingen vormen één alternatief met dagnamen. Elk alternatief gebruikt compacte Overzicht-tijdlijnbalken met doel-/moduslabels in de gekleurde segmenten, zonder permanente bloklijst eronder. Het informatiepictogram opent alle tijden, instellingen en verwijzingen bij aanwijzen, toetsenbordfocus of tikken; deze controle kiest geen alternatief. Klik of tik om een basis te kiezen; achtergrond en rand markeren precies één keuze. Pijltjestoetsen, Spatie en Enter werken ook. Alle alternatieven blijven beschikbaar om vóór opslaan een andere basis te kiezen.

Kies bij **Alle dagen** of **Weekdagen / Weekend** eerst een alternatief en sla het voor de groep op: zeven dagen, vijf weekdagen of twee weekenddagen. **Opslaan** past direct toe zonder extra vervangingsbevestiging. Pas na succes opent de gedeelde blokeditor voor verdere bewerking. Mislukking behoudt selectie en vergelijking om opnieuw te proberen. Lege alternatieven tonen **Geen eigen blokken** zonder extra nultelling. De hulp verklaart: toepassen verwijdert eigen blokken van de geselecteerde dagen; een lege dag schakelt niet uit en weekcontinuïteit kan blijven gelden. De indeling past ook mobiel.

Een basis kiezen slaat nog niets op. **Opslaan** blijft zonder basis uitgeschakeld en staat rechts onder de inhoud. Een samenvatting ernaast noemt brondag en doeldagen. Opslaan vervangt de geselecteerde dagen door die configuratie; andere blijven intact. Gelijke zichtbare temperaturen betekenen geen gelijke configuratie bij verschillende sjabloon-/presetverwijzingen. Compacte afhankelijkheidslabels noemen bij gelijk uitziende alternatieven sjabloon en bereik, presetnamen of onafhankelijke configuratie. Volledige verwijzingen staan in de informatiehulp.

Blokken toevoegen, verwijderen of verplaatsen, een sjabloon toepassen, koppelbereik veranderen en ontkoppelen geldt bij opslaan voor alle geselecteerde dagen. Andere blijven ongewijzigd. **Opslaan als sjabloon** bewaart één herbruikbare daglijst. Kopiëren naar andere apparaten richt zich op dezelfde weekdagen en behoudt hun eigen indeling. Schakel voor dagen onderling klonen terug naar Afzonderlijke dagen.

De groepstijdlijn toont gedeelde bewerkte blokken zonder aparte dagvooruitblik of dagspecifiek overgenomen segment. Afzonderlijke dagen toont nog continuïteit uit de vorige dag. De weekcontinuïteit van de planner verandert niet; overgenomen blokken worden nooit naar opgeslagen blokken gekopieerd. Apparaatgrenzen worden voor elke betrokken dag vóór volledige opslag gevalideerd.

Indelingen overleven Home Assistant-herstarts en overdraagbare exports. Oudere exports zonder indeling en eerdere aangepaste indelingsverwijzingen openen als Afzonderlijke dagen en behouden alle dagblokken en sjabloonkoppelingen.

<a id="target-format-by-climate-and-mode"></a>
## Doelformaat per klimaatentiteit en modus

Home Assistant meldt ondersteuning voor één temperatuur en bereiken, maar geen compatibiliteitstabel per HVAC-modus. Onder **Instellingen → Klimaatapparaten en groepen** krijgt elke entiteit met beide formaten **Modi met twee instelpunten**. Gesloten toont de keuzelijst geselecteerde modi; open selecteer of wis je afzonderlijke modi. Alleen gepubliceerde modi behalve Uit verschijnen. Verwarmen/koelen is aanvankelijk gekozen indien beschikbaar; andere modi niet automatisch. Een lege keuze is geldig. Apparaten met één formaat gebruiken dat zonder kiezer. De labelhulp verklaart de grenzen. Wijzigingen doorlopen eerst de compatibiliteitscontrole.

Dit bepaalt hoe Velair doelen stuurt en bewijst niet dat het fysieke apparaat beide waarden accepteert of gebruikt. De integratie kan een parameter weigeren of negeren. Velair meldt bekende onverenigbaarheid vóór opslaan en ontvangen afleverfouten. Er is geen automatische apparaattest of proefwisseling van modi.

Voor modi met twee instelpunten verschijnt **Referentie-instelpunt** bij Verwarmen en Koelen, ook op apparaten met alleen bereikondersteuning. Kies **Onderste instelpunt** of **Bovenste instelpunt** volgens het apparaat. **Niet ingesteld** behoudt schemaverzending maar schakelt Room Assist en adaptieve voorconditionering voor dat vaste bereik uit. Configureer eenmaal per apparaat en modus; beide functies delen de backendkeuze, inclusief export en import. Wijzigen beëindigt oude hulp en leerwaarnemingen zonder schematemperaturen of doelformaat te veranderen.

Room Assist berekent vaste-modushysterese rond de gekozen grens en verschuift beide instelpunten samen binnen apparaatgrenzen, met behoud van hun afstand. Voorconditionering voorspelt en leert vanaf die grens in de modusrichting en verstuurt vroeg het volledige oorspronkelijke paar. `heat_cool` behoudt zijn bandregeling zonder deze keuze; `auto`-bereiken blijven ongeschikt voor deze functies.

**Standaard**, zones in **Profielen**, **Tijdelijke aanpassing** en klimaatbediening gebruiken dit beleid voor één of twee velden bij een expliciete modus. Moduswisselingen bewaren afzonderlijke tijdelijke concepten per formaat. Terugkeren herstelt de tijdens deze bewerking ingevoerde waarden; ontbrekende waarden vul je in. Velair verzint geen bereik en maakt van twee grenzen geen enkel doel. Alternatieve concepten worden niet opgeslagen en verdwijnen bij vernieuwen.

**Huidige modus behouden** en **Alleen temperatuur** noemen geen expliciete modus. Kan het apparaat beide formaten over zijn modi gebruiken, kies dan het bedoelde formaat in **Aanvullende instellingen** van het blok. De werkelijke modus wordt bij uitvoering opnieuw gecontroleerd. Alleen temperatuur schakelt de HVAC-modus niet in en wijzigt die niet.

<a id="formats-in-templates-and-presets"></a>
### Formaten in Sjablonen en Presets

Voor een expliciete modus kijkt Velair naar beheerde apparaten die die aanbieden:

- Gebruiken alle één temperatuur, dan toont de editor één veld.
- Gebruiken alle twee instelpunten, dan toont hij twee velden.
- Bij beide formaten wisselt de eerste actie in **Aanvullende instellingen** tussen **Twee instelpunten gebruiken** en **Eén temperatuur gebruiken**. Nieuwe blokken beginnen met één temperatuur, behalve Verwarmen/koelen met twee.
- Zonder geschikte apparaten of bij onzekere mogelijkheden blijft de keuze open.

Behouden en Alleen temperatuur combineren mogelijke effectieve modi. Ook Verwarmen/koelen laat wisselen toe bij verschillende bestemmingsformaten. De actie gebruikt de bestaande instellingenknop op desktop en mobiel en voegt geen kolom naast temperatuurvelden toe. Gekoppelde presetwaarden blijven alleen-lezen tot ontkoppeling.

Bestaande Sjablonen en Presets bewaren waarden bij gewijzigde apparaatinstellingen. Een onverenigbaar geworden formaat krijgt een uitdrukkelijke correctieactie; een editor openen zet niets om en verwijdert niets. Toewijzen en kopiëren controleren elke bestemming.

<a id="reviewing-changes-to-the-mode-policy"></a>
### Wijzigingen in het modusbeleid controleren

Een gewijzigde keuze toont eerst gevolgen voor Standaard-schema’s, alle Profielen en gebruik van gedeelde Sjablonen en Presets. Correcties gelden lokaal voor de betrokken dag en entiteit binnen Standaard of het profiel. Vul ontbrekende doelen in; Velair kiest geen vervangende temperaturen. Is een actieve Room Assist-correctie onverenigbaar, dan verklaart de controle dat opslaan die automatisch beëindigt. Instellingen blijven voor geschikte modi behouden. Andere onverenigbare tijdelijke doelen moeten eerst worden aangepast of beëindigd.

De controle groepeert dagen onder Standaard of hun Profiel. Na **Wijzigingen controleren** zijn groepen en dagen ingeklapt zodat aantallen overzichtelijk blijven. Open een dag om blokken te bewerken; slechts één dageditor staat tegelijk open. Grote lijsten hebben pagina’s. **Volgend te controleren item** brengt je naar de volgende correctie, ook op een andere pagina. Inklappen of pagina wisselen bewaart invoer. Voor de eerste controle staat naast Annuleren alleen Wijzigingen controleren; daarna vervangt **Opslaan** die actie. Vul vereiste waarden in en sla op: de backend valideert actuele correcties en blokkades en slaat alleen bij succes op. Een aparte tweede controle is niet nodig. Validatie-, verbindings- en opslagfouten bewaren invoer.

Een modus met twee instelpunten toevoegen of verwijderen keert terug naar Wijzigingen controleren en verbergt Opslaan tot de nieuwe keuze gecontroleerd is. Temperatuurconcepten blijven bewaard, ook alternatieve enkele/bereikwaarden bij terugkeren. Alleen blokken die de huidige keuze raakt worden gecorrigeerd; weer geschikte blokken houden hun oorspronkelijke verwijzingen.

Er is geen keuze voor correctiebereik. Reparatie van een presetblok maakt een lokale ingebedde waarde. Reparatie van een sjabloondag verwijdert de dagkoppeling; overige blokken houden waarden en onaangetaste presetverwijzingen. Andere dagen behouden koppelingen. De controle toont de gevolgen vóór opslaan. Sjablonen, Presets en andere bestemmingen veranderen niet, dus elke betrokken dag vereist eigen volledige correcties. Latere wijzigingen van de oorspronkelijke bron bereiken ontkoppelde blokken of dagen niet.

De configuratie blijft intact totdat beleid en correcties samen kunnen worden opgeslagen. Een gelijktijdige wijziging vereist een nieuwe controle. Opslagfouten laten de oude configuratie staan. Meldt een apparaat een opgeslagen modus niet meer, dan bewaart en meldt Velair die instelling in plaats van stil te wissen. Room Assist eindigt pas na geslaagd opslaan, zonder zijn oude doel te herstellen. Vervolgens past Velair het actuele nominale schemadoel toe; afleverfouten volgen normaal herstel. Een mislukte opslag bewaart de eerdere correctie en configuratie.

Twee instelpunten voor Verwarmen, Koelen of Auto schakelen Room Assist en adaptieve voorconditionering niet in. Thermische bereikondersteuning blijft beperkt tot Verwarmen/koelen; Geplande terugkeer past het nominale doel bij aankomst toe.

<a id="repairing-saved-temperatures"></a>
## Opgeslagen temperaturen corrigeren

Als het toegestane bereik verandert, kies dan **Bekijken in Diagnostiek** onder **Schema's**. Bij [Problemen met schema's](diagnostics.nl.md) zie je waar elke opgeslagen doeltemperatuur vandaan komt en welk bereik de thermostaat accepteert. Ook na het opslaan kan Velair nog aangeven hoeveel blokken elders aandacht nodig hebben.

Pas bij een standaardschema de geselecteerde dag of groep dagen aan. Corrigeer bij een profiel alle betreffende blokken in dat profiel voordat je het opslaat. Gedeelde presets moeten geschikt zijn voor alle thermostaten die ze gebruiken. Externe regelaars ontvangen steeds een hele week. Daarom moet de volledige week geldig zijn voordat je het schema publiceert. Bij het opstarten slaat Velair lokale doeltemperaturen buiten het toegestane bereik over en stuurt ze niet door.

<a id="timeline-editing"></a>
## De tijdlijn bewerken

De tijdlijn toont de gekozen dag over 24 uur.

- Versleep een blok om de starttijd te wijzigen.
- Versleep een blokrand om de periode tussen aangrenzende blokken te veranderen.
- Gebruik de blokkenlijst voor exacte tijden, modi en temperaturen.

<a id="preconditioning"></a>
## Voorconditionering

Zie [Geplande terugkeer](planned-return.nl.md) voor aanwezigheidsgestuurde afwezigheid met wekelijkse of eenmalige aankomst. Stel de routine in op het tabblad Geplande terugkeer; gebruik actuele status voor bronnen en eenmalige aankomstwijzigingen zonder de week aan te passen. **Terugkeer plannen** kan met een eenmalige tijd op bevestigd vertrek wachten terwijl de wekelijkse routine uitstaat. Zonder opgeslagen bronnen activeert expliciet starten Afwezig meteen; normale voorbereiding en aankomst blijven werken.

Kies [Vorige configuratie herstellen](planned-return.nl.md#restore-previous-setup) voor je terugkeer om de schema’s van vóór vertrek voor te bereiden, inclusief kameruitzonderingen. **Standaard** heft de selectie van actieve Profielen op en gebruikt het Standaardschema van elke kamer. Kamerpauzes en tijdelijke aanpassingen met een eindtijd behouden in beide gevallen hun oorspronkelijke eindtijd.

Voorconditionering laat Velair een gepland comfortdoel voor één zone vóór de zichtbare bloktijd starten. Met deze functie ingeschakeld betekent de bloktijd het gewenste comforttijdstip. Velair kan eerder starten met een adaptieve voorspelling en houdt de oorspronkelijke tijd zichtbaar bij komende gebeurtenissen. Herberekent het terwijl het al binnen de voorbereidingsperiode zit, dan wordt het doel onmiddellijk toegepast als verwarmen of koelen nog nodig is.

Voorconditionering toont zones in de volgorde uit Instellingen. Per zone kun je:

- voorbereiding in- of uitschakelen;
- maximale voorsprong instellen, tot 1440 minuten;
- modelparameters en minimumtemperatuurverschil instellen;
- verwarmings- en koelleren afzonderlijk bekijken;
- de standaardwaarden van de afstelparameters herstellen;
- één leerrichting herstellen zonder de andere te beïnvloeden.

Configuratie is gegroepeerd in timing en grenzen, leermodel, geschiedenis en optionele buitencontext. Zonder buitencontext is de sensorkeuze uitgeschakeld. Onbeschikbare apparaten kunnen voorbereiding niet inschakelen; de reden wordt getoond. Elke afsteloptie heeft compacte contexthulp. Beweeg over, focus op of tik het informatie-icoon voor het effect van verhogen, verlagen of inschakelen.

De voorspelling is adaptief en gebruikt het huidige temperatuurverschil, eerst met een lokaal beginmodel en later met vergelijkbare lokale geschiedenis zodra voldoende volledige waarnemingen bestaan. Historische voorspellingen leren thermische respons per graad: kleine eerdere veranderingen kunnen naar grotere verschillen opschalen en grote veranderingen naar kleinere afschalen. Recentere en meer vergelijkbare waarnemingen wegen zwaarder.

Velair start **Uit**-blokken niet vroeg. Is de temperatuur al dichtbij genoeg, dan blijft de normale bloktijd gelden. Bij oorspronkelijke `heat_cool`-bereiken gebruikt het de ondergrens voor verwarmen en bovengrens voor koelen. Het volledige bereik wordt vervroegd toegepast; de leerwaarneming onthoudt welke grens de sessie bepaalde. Zie [Adaptieve voorconditionering](adaptive-preconditioning.nl.md) voor instellen, verwarmen, koelen, buitenmeting, automatiseringen en Lovelace.

Vóór een vroege start luistert Velair naar relevante temperatuurwijzigingen op beheerde apparaten met voorbereiding ingeschakeld. Standaard gebruikt het `current_temperature`. Met Ondersteuning via kamersensor ingeschakeld wordt de gekozen kamersensor de effectieve temperatuur voor beslissingen en leren. Een relevante wijziging wordt vertraagd samengevoegd en de volgende planneractie lokaal herberekend. Open panelen groeperen relevante binnen- en ingestelde buitenwijzigingen ook in één vernieuwing, zonder voortdurend te peilen. Verandert de vervroegde start voor dezelfde zichtbare gebeurtenis, dan licht de rij kort op, zonder dialoogvenster of algemene melding.

<a id="room-assist"></a>
## Room Assist

Room Assist toont beheerde apparaten in de volgorde uit Instellingen en biedt per apparaat **Ondersteuning via kamersensor**. Een kamersensor is nuttig bij radiatorknoppen of thermostaten waarvan de ingebouwde sensor te dicht bij radiator, luchtuitlaat of andere warmtebron zit. Alleen een sensor kiezen verandert de regeling niet. Pas na inschakeling wordt hij de effectieve kamertemperatuur, omdat Velair dan ook de apparaatdoeltemperatuur corrigeert zodat het apparaat naar de externe meting blijft verwarmen of koelen. Zie [Room Assist](room-assist.nl.md) voor verwarmings-, koel-, automatiserings- en Lovelace-voorbeelden.

Dit is een geavanceerde optie met een vereiste kamersensor, maar zonder vereiste adaptieve voorbereiding. Bij een vast `heat`- of `cool`-blok met dode zone groter dan nul gebruikt Velair onder- en bovengrens als schakelgrenzen. Eén uitvoeringsfase blijft gelden tot de externe sensor de tegenovergestelde grens bereikt; dan keert ze om. Vaste verwarming begint veilig richting ondergrens, vaste koeling richting bovengrens. **Maximale correctie** begrenst de correctie met teken vanaf de actieve grens.

Een dode zone van `0` behoudt de eerdere correctie rond het middendoel. Enkele doelen in `auto` en `heat_cool` houden neutraal gedrag; oorspronkelijke `heat_cool`-bereiken behouden hun stabiele vasthoudband. Velair dwingt een automatisch apparaat dus niet actief tussen verwarmen en koelen te wisselen.

De dode zone is standaard `0.3 °C` of `1 °F`, instelbaar in stappen van `0.1` graad van `0` tot `5 °C` of `9 °F`, en geldt meteen na opslaan. Maximale correctie is standaard `2 °C` of `4 °F`, instelbaar per `0.1` graad tot `10 °C` of `18 °F`. Het zichtbare schemadoel blijft intact; stapuitlijning, geplande bescherming en fysieke grenzen blijven gelden. De fase bestaat alleen tijdens uitvoering en begint opnieuw na een blok-, doel- of moduswijziging, het wissen van Room Assist of herladen van de integratie. Gewone Room Assist werkt via het instelpunt en kan apparaatfirmware niet omzeilen. Gebruik een `Off`-blok voor gepland stoppen of activeer Apparaat uitschakelen voor een expliciete Uit-aanvraag bij de bestaande terugnamedrempel.

Room Assist-instellingen staan onder **Wanneer aanvragen en terugnemen**, **Thermostaatrespons**, **Bescherming en updates** en **Apparaat uitschakelen**, met samenvattingen van opgeslagen waarden. Gewone bediening slaat direct op. **Begrijpen en uitproberen** opent een apart concept met een begrensde illustratieve verwarmings-/koelcyclus van dezelfde berekening. Er wordt niets verzonden of opgeslagen tot **Wijzigingen toepassen**; het voorbeeld voorspelt geen fysieke verwarmings-/koeltijd. Zie [het begeleide voorbeeld](room-assist.nl.md#understand-and-try) voor vergelijking, overerving, effectieve updatevertraging en ondersteunde referenties van vaste bereiken.

Optioneel [Apparaat uitschakelen](room-assist.nl.md#equipment-shutdown) gebruikt dezelfde hysteresedrempels om bij vraagbeëindiging `off` te sturen en bij terugkeer de momenteel geplande verwarmings-/koelmodus en het doel te herstellen. Standaard staat het uit en zijn beide minimum-modustijden nul seconden. Een positieve dode zone, geldige externe referentie, expliciet verwarmings-/koelblok en gemelde Uit-ondersteuning zijn vereist. De grafiek scheidt de aangevraagde actie en wachtende beveiliging van de [Toevoerregeling](shared-climate-supply.nl.md#equipment-shutdown), waarvan wachttijden tegelijk lopen zonder tweede thermische cyclus.

Velair volgt de Home Assistant-temperatuureenheid, zonder aparte Celsius-/Fahrenheitkeuze. Instellingen toont die alleen-lezen; verander haar in Home Assistant. Nieuwe schema's, ingebouwde sjablonen, comfortgrenzen, Room Assist-limieten en voorbereidingsstandaarden zijn fysiek gelijkwaardig. Externe temperatuursensoren worden vóór vergelijking omgerekend.

Thermische waarden worden onbewerkt opgeslagen in de vastgelegde eenheid. Bij een Home Assistant-eenheidswijziging stopt Velair planning en thermisch schrijven, maakt een blijvende melding en biedt één expliciete migratie in Instellingen naar de nieuwe eenheid. Ga alleen verder als alle opgeslagen waarden nog de getoonde broneenheid gebruiken; al omgerekende waarden zouden verkeerd worden geconverteerd. Schema's, sjablonen, actieve en eerdere tijdelijke doelen, comfortlimieten, Room Assist-waarden, voorbereidingsinstellingen, snelheden en leerwaarnemingen worden atomair gemigreerd.

De eenmalige upgrade van gepubliceerde gegevens die alleen Celsius ondersteunden is anders. Gebruikt Home Assistant al Fahrenheit, dan neemt Velair zonder vraag aan dat oude gegevens Celsius zijn, houdt planning gestopt en verwijst naar **Velair resetten**. Reset wist de oude configuratie en maakt atomair nieuwe Fahrenheit-standaarden. Latere eenheidswijzigingen gebruiken daarna de volledige expliciete conversie met gegevensbehoud.

Huidige draagbare exports in model v33 behouden onbewerkte waarden en vermelden hun eenheid. Oudere Velair-versies kunnen v33 niet importeren; gebruik een ondersteunende versie. Eerdere ondersteunde bestanden, waaronder v4, v5, v8 en v9, blijven importeerbaar. Bij verschil met Home Assistant worden gekozen thermische gegevens omgerekend. Oudere bestanden zonder eenheid gelden als Celsius, omdat alle gepubliceerde versies die ze maakten Celsius opsloegen. Export blijft beschikbaar tijdens een eenheidsstop, zodat je vóór reset een referentie bewaart en daarna importeert.

Was een apparaat tijdens migratie of import niet beschikbaar, dan controleert Velair later grenzen en effectieve temperatuurstap. Een actuele geldige `target_temp_step` heeft voorrang op de laatst gemelde stap en handmatige zoneterugval. Het paneel waarschuwt bij onverenigbare opgeslagen doelen, zodat je vóór gebruik kunt corrigeren. Zie [Temperatuureenheden en migratie](temperature-units.nl.md) voor volledige upgrade-, migratie-, back-up- en herstelregels.

Bij ingeschakelde kamersensorondersteuning scheidt de actuele grafiek **Kamer**, **Doel**, **Apparaat** en **Instelpunt** in compacte chips die loodrecht verbonden zijn met hun temperatuurpositie. Vouw een chip uit voor details. **Normaal** toont de huidige vraag, volgende effectieve drempel en eventuele voorbereidingsextra; **Gedetailleerd** voegt het kamerverschil, de totale aanpassing en de al daarin opgenomen extra toe. Labels staan bij voldoende ruimte op hun meetlijnen en anders eronder. Een doorgetrokken pijl stelt vraag voor; een gestreepte pijl wijst tijdens wachten naar hervatting. Geen van beide stelt een gemeten sensortrend of fysieke HVAC-werking voor.

Een dunne gearceerde strook boven de as toont de nominale regelband met de legenda eronder. Effectieve afremdrempels blijven apart. Een oorspronkelijk `heat_cool`-bereik arceert alleen de buitenste Room Assist-marges. Bij een vast verwarmings- of koelbereik ligt de strook in plaats daarvan rond het geselecteerde referentie-instelpunt. Aparte haakjes tonen de volledige nominale en toegepaste banden; **Gedetailleerd** meet hun gezamenlijke verschuiving met teken wanneer die niet nul is. Een dode zone van nul tekent geen arcering en de legenda toont nul. Het verbergen van `show_room_assist_deadband` verbergt instelling, strook en legenda.

De grafiek toont de vraag één keer in de statusbadge en de stop- of hervattingsdrempel naast de pijl. **Uitleg** opent beknopte context onder de grafiek zonder die labels of temperatuurmetingen te herhalen; **Technische gegevens** groeperen instelpunten van het apparaat, regelgrenzen en bron/tijdgegevens in hetzelfde gebied. Er staat slechts één detailweergave tegelijk open. Selecteer de knop opnieuw of druk op Escape om deze te sluiten; deze presentatiebediening verandert de vraag niet. Overeenkomende berekenings-, vraag- en toepassingsfasen delen één waarde met behoud van alle faselabels. Gewijzigde waarden, bewijs voor de bereikreferentie en voorbereidingsgrenzen blijven apart. Metingen blijven in de grafiek; groepen voor voorbereidingsextra of beveiliging verschijnen alleen als ze relevant zijn.

Onbekende vraag blijft onbekend. Waarden komen uit Home Assistant en de actuele Velair-toestand, zonder nieuwe geschiedenis. Zonder actief beheerd temperatuurblok toont het tabblad een wachtstatus. Een gekozen sensor blijft bij uitgeschakelde ondersteuning opgeslagen en wordt als inactief weergegeven.

Room Assist reageert op gebeurtenissen en peilt temperaturen niet. Het luistert alleen naar gekozen sensor en klimaatentiteit zolang ondersteuning actief is, voegt wijzigingen samen via **Vernieuwingsvertraging**, lijnt tijdelijke doelen uit op actuele, laatst gemelde of ingestelde stap, negeert beweging kleiner dan die stap en herstelt het echte geplande doel bij algemene of zonepauze, tijdelijke aanpassing, uitschakelblok, onbruikbare sensor of uitgeschakelde functie. Het wissen van de uitvoeringstoestand wist ook de vaste hysterese. Heeft voorbereiding al een toekomstig blok gestart, dan volgt Room Assist dat doel tot comforttijd in plaats van terug te vallen op het vorige blok.

Bij uitgeschakelde voorbereiding registreert Velair daarvoor geen temperatuurluisteraars of herberekeningen, start geen leersessies en slaat geen nieuwe waarnemingen op. Eerdere leergegevens blijven bewaard voor later hergebruik.

Velair houdt een compacte lokale leergeschiedenis van voorbereidingspogingen bij. Een vroege comfortstart opent een sessie; het bereiken van de doeldrempel of comforttijd slaat een waarneming op. Onderbreking door tijdelijke aanpassing, pauze, stop of schemawijziging verwerpt de sessie. De tab toont per apparaat afzonderlijk verwarmen en koelen; niet-ondersteunde richtingen zijn onbeschikbaar. Met voldoende volledige waarnemingen gebruikt Velair vergelijkbare geschiedenis in plaats van het beginmodel.

Elke ondersteunde richting heeft een compacte kaart met leerbereidheid, actieve modelbron en aantallen volledige, gedeeltelijke en ongeldige waarnemingen. Per richting kun je leren vanaf nul herstellen, met behoud van schema's, instellingen en andere richting.

**Standaardinstellingen herstellen** zet de verwarmingsverschuiving en de koelverschuiving op nul en herstelt de overige instellingen voor voorconditionering. De in- of uitgeschakelde toestand en de instellingen van de kamersensor blijven behouden. Velair wist de leermetingen alleen voor de standen waarvan de verschuiving verandert. Bij een verschuiving van +2 °C voor verwarming en 0 °C voor koeling worden bijvoorbeeld alleen de leermetingen voor verwarming gewist.

Een onvoltooide poging kan een toekomstige start vervroegen. Op mildere dagen kan de marge kleiner zijn, terwijl moeilijkere dagen beschermd blijven. Velair beoordeelt het comfort op het geplande tijdstip los van de waarneming voor het leerproces. [Voorbeelden](adaptive-preconditioning.nl.md#partial-and-invalid-observations).

Aparte verwarmings- en koelgeschiedenissen voorkomen dat seizoensgebruik de andere richting verdringt.

Alle berekeningen en instellingen blijven lokaal in Home Assistant; klimaatgeschiedenis en schema's gaan niet naar externe diensten. Technische uitleg over leerstatus, API en voorspelregels staat in [Adaptive preconditioning internals](../developer/adaptive-preconditioning.md).

<a id="environmental-comfort"></a>
## Omgevingscomfort

Comfort toont zones in de volgorde uit Instellingen en kan kamertemperatuur, luchtvochtigheid en CO2 bewaken. Optioneel toont het dauwpunt, absolute luchtvochtigheid en Humidex, lokaal berekend uit effectieve temperatuur en vochtigheid of geleverd door een bestaande Home Assistant-sensor.

Comfort bewaakt alleen: het verandert geen schemablokken, doelen, ventilatorstanden, presets of pauzes. Het beschrijft de ruimte met begrijpelijke toestanden zoals `Koud en vochtig`, houdt CO2-luchtkwaliteit apart, meldt of gegevens volledig zijn en publiceert gebeurtenissen als de beoordeling verandert.

Temperatuur kan een eigen comfortsensor, de ingestelde Room Assist-sensor of `current_temperature` gebruiken. Vochtigheid kan een eigen sensor of beschikbare `current_humidity` gebruiken. CO2 wordt alleen met een geselecteerde sensor beoordeeld.

Het standaardmodel **Eenvoudige bereiken** heeft één rechthoekig temperatuur-/vochtigheidsgebied. Het begeleide model zet één vochtigheidsreferentie in het midden om naar een temperatuurafhankelijke psychrometrische curve. Het aangepaste temperatuurafhankelijke model laat vochtigheidsgrenzen bij koudere en warmere uiteinden verschillen; Velair interpoleert het effectieve bereik en toont een schuin doelgebied zonder universeel comfort te claimen. Bestaande zones behouden het eenvoudige model tot expliciete wijziging.

Extra metingen staan standaard uit en blijven informatie: ze veranderen beoordeling of regeling niet. Bij uitgeschakeld Comfort registreert Velair geen comfortluisteraars voor de zone; ingeschakeld luistert het alleen naar relevante gekozen sensoren en apparaat. Er zijn geen voortdurende peilingen.

Comfort kan ook met expliciete buitentemperatuur- en optionele vochtigheidssensoren vergelijken. **Indoor vs outdoor** toont temperatuurverschil, absolute luchtvochtigheid binnen/buiten en de relatieve vochtigheid die buitenlucht op binnentemperatuur zou hebben. Als de backend een nuttige richting of conflict vindt, verschijnt één voorzichtig ventilatieadvies, nooit een opdracht. Configuratie zit in het ingeklapte instelpaneel; uitschakelen behoudt sensor-ID's. Met **Ventilation guidance** per zone kun je grotere of kleinere temperatuur-, verwachte vochtigheids- en luchtvochtverschillen vereisen; de oorspronkelijke voorzichtige marges blijven standaard. Zie [Omgevingscomfort](comfort.nl.md) voor inrichting, verwarmen, koelen, CO2, automatiseringen en privacy.

<a id="templates"></a>
## Sjablonen

Sjablonen zijn herbruikbare dagverzamelingen van blokken met handmatige instellingen of gedeelde Velair-presets. Het tabblad bevat ook de bibliotheek **Klimaatpresets**: een Velair-preset deelt apparaatinstellingen zonder bloktijden.

In Sjablonen kun je een sjabloon maken, hernoemen, blokken bewerken, toepassen op apparaten en weekdagen en verwijderen wanneer geen dagen gekoppeld zijn. In Schema's koppel je een sjabloon als dagbron met alleen tijden of volledige configuratie. Kopiëren blijft een afzonderlijke handeling. Je kunt ook de huidige dag als nieuw sjabloon opslaan.

Bij kopiëren of koppelen valideert Velair HVAC-modi, doeltypen, temperatuurgrenzen en providerbeperkingen. Doelen buiten grenzen en ongeschikte modi worden afgewezen. Handmatige instellingen worden aan ondersteunde stappen aangepast; gedeelde presetwaarden per bestemming zonder de bibliotheek te wijzigen. Niet-ondersteunde opties worden verwijderd zolang een geldige actie overblijft.

Blokken kopiëren maakt tijden onafhankelijk, maar behoudt actieve presetverwijzingen. **Alleen tijden** deelt tijden met onafhankelijke apparaatinstellingen; **Tijden en instellingen** deelt alles met alleen-lezen bediening op de bestemming. Sjabloonwijzigingen valideren elke gekoppelde dag, ook in niet-actieve profielen. Bewerken behoudt de bibliotheekpositie. Zie [Blokpresets en gekoppelde sjablonen](linked-schedules.nl.md) voor alle regels en [Praktische voorbeelden](linked-schedule-examples.nl.md) voor inrichting, nieuwe blokken, koppelconversies, gebruiksaantallen en problemen.

Sjablonen kunnen alle opties bevatten die in de beheerde apparaten beschikbaar zijn, voor gemengde installaties. Bij toepassing behoudt Velair alleen ondersteunde opties: `fan_mode: quiet` voor een airco verdwijnt bijvoorbeeld bij een radiatorknop zonder ventilatorstanden.

<a id="climate-profiles"></a>
## Klimaatprofielen

Met klimaatprofielen schakel je meerdere zones tussen op elkaar afgestemde weekschema’s zonder hun standaardschema’s te overschrijven. Een profiel kan een zone een alternatief weekschema geven, de zone pauzeren of het standaardschema behouden. Zones die niet in het profiel staan, volgen hun standaardschema. Kies bij **Pauzeren** de actie **Uitschakelen en externe aanpassingen toestaan** om het apparaat alleen uit te schakelen wanneer de zone op dit gedrag overgaat. Daarna kun je het apparaat bedienen zonder het profiel te verlaten. Zie [Klimaatprofielen](climate-profiles.nl.md) voor alle pauzeopties.

Een modus kan meerdere profielen tegelijk activeren als hun zones niet overlappen. Rechtstreekse activering vervangt de actieve combinatie door één profiel en selecteert Handmatig. Zones die het nieuwe profiel niet meer dekt, keren terug naar standaard. Activering past huidige blokken toe, ook van een eerdere dag, en annuleert tijdelijke aanpassingen in betrokken zones. Algemene en zonepauzes houden voorrang.

**Schema's** is de volledige planningswerkruimte. Kies **Standaardplanningen** voor de normale week of **Profielplanningen** om een profiel te maken en per thermostaat **Standaardplanning**, **Profielplanning** of **Pauzeren** te kiezen. Beide bronnen hebben dezelfde tijdlijn, opties, sjablonen en kloneerhulpmiddelen. Opslaan verschilt bewust: een standaarddag wordt rechtstreeks opgeslagen; profielmetadata en thermostaatgedrag atomair als één profiel. Een profiel kan nog rechtstreeks vanuit zijn rij worden geactiveerd. **Modi** combineert profielen tot herbruikbare configuraties zonder de schema-editor te herhalen.

Terwijl Velair zones verwerkt, toont een algemene voortgangsbalk over tabbladen heen huidige zone, aantal verwerkte zones en uiteindelijke geslaagde of gedeeltelijk mislukte uitkomst. In Lovelace staat deze alleen in de kaart voor actieve configuratie, waar activering gebeurt. Verwerkt betekent dat Home Assistant en Velair de zone hebben afgehandeld, ook als een pauze of tijdelijke aanpassing geen apparaatopdracht vraagt. Het betekent niet dat de kamer haar doel bereikt heeft. Succes verdwijnt na een korte bevestiging; gedeeltelijke en mislukte uitkomsten blijven tot je ze sluit.

Automatiseringen kunnen één profiel activeren via `velair.activate_profile` of een instelbare waarde kiezen uit `select.velair_mode`. Zie [Klimaatprofielen](climate-profiles.nl.md) voor inrichting, automatiseringen, herstart, interacties en overdraagbaarheid.

<a id="external-schedule-execution"></a>
## Externe schema-uitvoering

Normaal slaat Velair het weekschema op en voert het uit via `climate.*`. Detecteert **Instellingen → Externe systemen** een compatibele regelaar, dan kan een geschikte zone uitvoering daaraan overlaten. Velair publiceert de volledige effectieve week uit standaard, profiel of modus. Er moet eerst een effectief schema met minstens één temperatuurblok opgeslagen zijn; anders blijft lokale uitvoering actief met uitleg in Instellingen.

Een externe zone blijft beperkt tot schema's. Velair stuurt geen directe opdrachten voor tijdelijke aanpassingen, pauze/hervatten, handmatige aanpassing, Room Assist of adaptieve voorbereiding. Profielgedrag **Pauzeren** ontbreekt; **Standaardplanning** en **Profielplanning** kiezen de te publiceren week. Beperkingen verschijnen eenmaal per gebruikt systeem in Instellingen en gelden ook in compatibele standaard- en profielplanningen. Vereist een regelaar een impliciet continuïteitspunt om middernacht, dan telt de editor dit mee in zichtbaar dagelijks schakelpuntgebruik.

Overzicht toont alleen **Bezig met publiceren**, **Geaccepteerd** of **Mislukt** na een poging in de huidige Home Assistant-uitvoering. Gepubliceerd betekent dat de externe integratie de serviceaanroep accepteerde, niet dat de fysieke regelaar het schema heeft toegepast. De zone behoudt normale schema-activiteit en komende gebeurtenis; een compact extern signaal toont regelaar en publicatiestatus. Velair peilt niet, leest niet terug en probeert niet automatisch opnieuw. Zie [Externe schema-uitvoering](external-systems.nl.md) voor systemen, grenzen, overdracht en validatiestatus.

<a id="clone-schedules"></a>
## Schema's klonen

Onder de editor kun je de huidige dag klonen naar andere dagen van hetzelfde apparaat of dezelfde weekdag van andere apparaten. **Ma–Vr**, **Weekend**, **Alle dagen** en **Selectie wissen** kiezen snel doelen, naast afzonderlijke weekdagen. Ze veranderen alleen de selectie; **Kopiëren** blijft expliciet en de brondag wordt nooit meegenomen.

Klonen slaat indien nodig wijzigingen eerst op. Het kopieert bronconfiguratie met sjabloon, koppeltype, instellingen bij alleen-tijden en presetverwijzingen. Een onafhankelijke dag klonen verwijdert de koppeling voor die bestemmingsdag; overige dagen blijven intact. Een ongeschikte bestemming weigert de hele handeling zonder een gekozen bestemming te wijzigen. Gebruik **Ontkoppelen** als een nieuwe dag het sjabloon niet langer moet volgen.

<a id="pause-stop-and-resume"></a>
## Pauzeren, stoppen en hervatten

Algemene bediening:

- **Pauzeren** onderbreekt uitvoering voor een aantal minuten.
- **Stoppen** onderbreekt onbeperkt.
- **Hervatten** brengt de planner terug naar automatisch.

Bij tijdelijke pauze toont Overzicht resterende tijd en voortgang. Zodra de pauze afloopt, past Velair voor elke automatisch geregelde zone het blok toe dat op dat moment geldt. Afzonderlijke zonepauzes blijven van kracht. Pauze- en aanpassingsduur zijn in minuten. De Home Assistant-service-interface accepteert maximaal 10 080 minuten, oftewel zeven dagen.

Een zonepauze geldt voor één beheerd klimaatapparaat of de bijbehorende [kamergroep](room-groups.nl.md). Andere zones blijven hun schema volgen. Kijk in **Overzicht** onder **Automatisch / Handmatig** of selecteer het gestreepte pauzeblok in de tijdlijn van vandaag.

**Overzicht**, de **Thermostaatkaart** en de **Thermostaatkaart voor dagelijks gebruik** laten zien wat de pauze voor het apparaat betekent. Als meerdere redenen overlappen, heeft **Uitgeschakeld houden** voorrang op **Externe aanpassingen toegestaan**. Die optie heeft weer voorrang op **Klimaatentiteit ongewijzigd**. De details in de tijdlijn tonen hetzelfde gedrag.

- Bij één pauze start je met **Hervatten** onder **Automatisch / Handmatig** direct het aftellen. Een groepspauze geldt voor alle leden.
- Als je in de tijdlijn een zonepauze selecteert, opent er altijd een dialoogvenster. Bij één reden kies je **Annuleren** om de pauze te behouden of **Hervatten** om in het venster te beginnen met aftellen. Als een andere regeling de uitvoering van het schema tegenhoudt, wist **Verwijderen** alleen de zonepauze. De andere regeling blijft van kracht.
- Kies **Beheren** als er meerdere redenen actief zijn. Selecteer de reden die je wilt verwijderen en bevestig je keuze. De teller verschijnt naast die reden. De andere redenen blijven zichtbaar. Zodra er nog maar één reden over is, sluit het venster. Een automatisering kan haar reden opnieuw toevoegen bij een volgende trigger.

In Overzicht en de bijbehorende tijdlijn heb je tijdens het aftellen vijf seconden om **Ongedaan maken** te kiezen. Velair stuurt het verzoek om de pauze te verwijderen pas na het aftellen. Sluit je intussen het pauzevenster of de kaart waarop je de actie hebt gestart, dan annuleer je het verzoek ook. Met **Ongedaan maken** kun je een al verlopen pauze niet herstellen. Op de thermostaatkaart en de thermostaatkaart voor dagelijks gebruik werkt **Hervatten** direct.

Verwijder je één reden, dan blijven alle andere redenen van kracht. Zodra de laatste reden vervalt, past Velair het huidige blok toe als er een blok actief is en de planning mag worden uitgevoerd. Anders blijft het apparaat ongewijzigd. Met **Automatisch / Handmatig** regel je de [handmatige aanpassing](manual-control.nl.md) afzonderlijk.

<a id="boost"></a>
## Tijdelijke aanpassing

Een tijdelijke aanpassing overschrijft het schema van één zone; andere zones gaan normaal door. Bij starten legt Velair herstelbare toestand vast, met HVAC-modus en enkele temperatuur of volledig bereik indien Home Assistant die aanbiedt. De momentopname kan ook ondersteunde apparaatopties bevatten, zoals de apparaatpreset, ventilatormodus, zwenkinstellingen en doelluchtvochtigheid. Deze momentopname bepaalt alleen het gedrag bij einde.

Bij het herstellen van de opgeslagen toestand stuurt Velair HVAC-modi en apparaatopties die al overeenkomen niet opnieuw. Als een optie moet veranderen, past Velair die toe vóór de uiteindelijke temperatuur of het bereik, zodat een apparaatpreset het bedoelde terugkeerdoel niet kan vervangen door een oudere temperatuur. Het effect van de apparaatpreset op het eigen schema of de duur van een tijdelijke overschrijving blijft afhankelijk van de Home Assistant-integratie.

De functie is beschikbaar via services, scripts, automatiseringen en dashboards, zodat de schema-editor overzichtelijk blijft. Je kunt bijvoorbeeld via een knop, beweging of spraak een kamer tijdelijk aanpassen, eventueel met gewenste HVAC-modus.

Bij verlopen of annuleren van een tijdelijke aanpassing bepaalt Velair de uitkomst in deze volgorde:

1. Een actief blok met expliciete HVAC-modus past zijn geplande doel toe.
2. Een actief uitschakelblok schakelt uit.
3. Zonder actief blok herstelt Velair de toestand van vóór de aanpassing.
4. Als het actieve temperatuurblok `Huidige modus behouden` gebruikt, past Velair de huidige temperatuur of het volledige bereik van dat blok toe met de HVAC-modus die vóór de tijdelijke aanpassing is opgeslagen. Opgeslagen apparaatopties worden hersteld, tenzij het huidige blok een andere waarde kiest. Was de opgeslagen modus uit, dan kiest Behouden zoals gebruikelijk de eerste compatibele modus behalve Uit. Onverenigbare of ontbrekende opgeslagen modi worden als overdrachtsfouten gemeld; Velair raadt geen modus.

Een apparaat in Koelen op 24 °C kan bijvoorbeeld tijdelijk in Verwarmen op 22 °C werken. Als bij het einde Huidige modus behouden op 20 °C actief is, keert Velair terug naar Koelen op 20 °C, zonder eerst de oude 24 °C te sturen. Blokken met alleen temperatuur, expliciete modus, alleen modus, alleen opties en Uit behouden hun normale gedrag. Deze terugkeerregel verandert Behouden bij gewone schematoepassing niet.

Velair slaat een wachtende terugkeer op voordat het de tijdelijke aanpassing verwijdert. Als Home Assistant opnieuw start voordat de overdracht is bevestigd, wordt de terugkeer hervat met het dan geldende blok, ook als **Actief schema toepassen na opstarten** uitgeschakeld is. Dit voltooit een al begonnen terugkeer; het activeert de tijdelijke aanpassing niet opnieuw en past niet alle zoneschema’s toe. Tijdelijke onbeschikbaarheid van het apparaat gebruikt het bestaande overdrachtsherstel. Nieuwe handmatige bediening, een tijdelijke aanpassing, pauze, profiel- of Velair-moduswijziging, of uitschakelen/opnieuw toewijzen van de zone vervangt de oude terugkeer.

<a id="startup-behavior"></a>
## Gedrag bij opstarten

Standaard herstelt Velair na Home Assistant-start de opgeslagen plannerstatus, zonder apparaten naar schemadoelen te dwingen. Schakel in Instellingen **Actief schema toepassen na opstarten** in om huidige actieve blokken na opstarten toe te passen, mits automatische planning actief is. Een blok van een eerdere dag blijft actief tot het volgende weekblok. Actieve tijdelijke aanpassingen worden gerespecteerd.

Een onvoltooide terugkeer na een tijdelijke aanpassing wordt onafhankelijk van deze instelling hersteld, zoals beschreven onder [Tijdelijke aanpassing](#boost).

<a id="automation-blueprints"></a>
## Automatiseringsblueprints

Optionele Home Assistant-blueprints uit de documentatie kunnen:

- gekozen thuis-/afwezig-acties uitvoeren via één samengestelde aanwezigheidsentiteit;
- zones pauzeren zolang een gekozen raam of deur open is;
- seizoensmodi of andere acties eenmaal kiezen nadat een nieuw seizoensbereik is bevestigd, met onmiddellijke meldingen bij ongeldige metingen.

Ze gebruiken toestandsgebeurtenissen en instelbare vertraging, geen peilingen. De aanwezigheidsblueprint kan blijvende onbeschikbaarheid van groep, sjabloonsensor of helper melden zonder thuis- of afwezig-acties. De raamblueprint identificeert haar pauze, zodat sluiten geen handmatige of andere automatiseringspauze verwijdert. Bij onbekend of onbeschikbaar contact toont Home Assistant één vertraagde diagnostische melding voor de thermostaatgroep en verwijdert die na herstel; het contact blijft hervatten blokkeren. Zie [Automatiseringsblueprints](blueprints.nl.md) voor inrichting, voorbeelden, opstartgedrag en één-automatisering-per-zone voor raamcontacten.

De [seizoensblueprint](blueprints/seasonal-climate-selection.nl.md) bevestigt standaard een nieuw seizoensbereik gedurende 30 minuten. Wijzigingen binnen dat bereik behouden de oorspronkelijke eindtijd; acties worden eenmaal per binnenkomst in het bereik uitgevoerd. Opstarten controleert alleen diagnostiek. Kies modi in de normale Home Assistant-actie-editor. Configureer een echte pauze-en-uit-modus als mild weer klimaatregeling moet stoppen; lege acties laten de huidige werking intact.

<a id="portability"></a>
## Overdraagbaarheid

Instellingen kan een JSON-bestand met versie exporteren en importeren. Het kan thermostaatschema's, sjablonen, gedeelde blokpresets, paneelinstellingen, leergegevens voor adaptieve voorconditionering, klimaatprofielen en modussen bevatten.

Exports behouden beide sjabloonkoppelingen, presetverwijzingen, voorconditioneringsmasterrelaties, doel- en referentiebeleid, kamergroepeigenaarschap en gedeelde configuratie. Zone-instellingen behouden ook optionele Room Assist-sensorschema’s en het gekozen afremniveau, het aantal afremstappen voor Hoog per zone en afzonderlijke minimale aanvraag-/terugnamemarges en de optionele schemadoelbegrenzing, onafhankelijk van temperatuurschema’s en profielen. Geaccepteerde masteruitvoeringsankers blijven lokaal. Schema- en profielexports nemen benodigde sjablonen en presets automatisch op als extra geselecteerde onderdelen. Bij groepsgegevens worden vereiste kamergroepen, schema's en profielen ook opgenomen, zelfs vanuit een leerexport. Imports valideren de gecombineerde configuratie inclusief bestaande gebruikers van vervangen gedeelde bronnen. Presets worden op stabiele sleutel samengevoegd: overeenkomsten vervangen, ontbrekende lokale behouden. Zone-instellingen bewaren ook Apparaat uitschakelen en de minimale aan-/uitduur, onafhankelijk van temperatuurschema’s en profielen.

Exports met een profiel dat **Uitschakelen en externe aanpassingen toestaan** gebruikt, vereisen overdraagbaar model 40. Bij andere exports blijft de vereiste modelversie afhankelijk van de geselecteerde inhoud.

Selecteer **Instellingen** en **Thermostaatschema's** om zowel de ID’s van de globale buitensensoren als de koppelingen naar die sensoren over te zetten. Als je alleen de zones overzet, verwijzen de koppelingen naar de globale sensoren van het doelsysteem. Exports met globale buitensensoren of verwijzingen ernaar vereisen minimaal model 39.

Exporteer **Instellingen** om HVAC-compatibiliteitsgroepen en hun meldingsvoorkeuren mee te nemen. Bestanden met deze groepen vereisen minstens model 38. Het doelsysteem moet alle geselecteerde klimaatapparaten beheren. Back-ups bevatten geen details over conflicten.

In andere gevallen gebruiken exports met een zone waarvoor **Automatisch opnieuw verzenden** uitstaat model 37. Bij oudere back-ups van zones staat deze optie standaard aan.

In andere gevallen gebruiken exports met **Vorige configuratie herstellen** voor Geplande terugkeer model 36 en vereisen een importfunctie die deze bestemming ondersteunt. Andere exports met een zone met **Nul** als beginpunt van de temperatuurstappen gebruiken model 35. De importfunctie moet dit beginpunt ondersteunen. Oudere back-ups van zones gebruiken **Apparaatminimum**. Anders gebruiken exports model 34 als ze een ingestelde vraagbron voor een gedeelde toevoer of thermostaat bevatten. Voor die bestanden is Velair 1.9.3-beta.11 of een compatibele latere versie nodig. Exports zonder een van deze instellingen gebruiken model 33, dat Velair 1.9.3-beta.9 en compatibele latere versies kunnen importeren. Oudere ondersteunde imports gebruiken hysterese als geen vraagbron is ingesteld. Als de instellingen voor Apparaat uitschakelen ontbreken, blijft die functie uit en staan beide minimumtijden op nul. Bewaar bij een mogelijke downgrade een export van je vorige versie. Zie [het back-upvoorbeeld](linked-schedule-examples.nl.md#back-up-the-whole-setup).

Bij import kies je te overschrijven secties. Import vervangt gekozen gegevens; exporteer eerst voor een herstelpunt. Profiel- en modusdefinities zijn overdraagbaar, de actieve selectie niet. Velair behoudt actieve profiel-ID's die nog bestaan en keert pas naar standaard terug als geen meer overblijven.

Elke nieuwe export vermeldt de temperatuureenheid. Vanuit een ander eenhedenstelsel worden gekozen thermische waarden omgerekend naar Home Assistant. Waarden bij beschikbare apparaten volgen hun effectieve stap; zelfstandige waarden gebruiken veilige precisie zonder gemeenschappelijke stap. Handmatige zoneterugval is overdraagbaar, de lokaal waargenomen laatste apparaatstap bewust niet. Oude exports zonder eenheid worden in het importscherm aangekondigd en als Celsius behandeld.

Leren wordt gekoppeld op de exacte besturingseenheid-ID: een Home Assistant-klimaatentiteits-ID voor een onafhankelijk apparaat of de stabiele interne groeps-ID voor een kamergroep. Niet-passende data wordt vóór import getoond en overgeslagen. Passend leren vervangt de kalibratie; lokale data die niet in het bestand staat blijft ongewijzigd. Groepsgeschiedenis wordt niet over leden verdeeld. Lees [Kamergroepen](room-groups.nl.md#learning-and-membership-changes) vóór verwijderen of opheffen.

Een groepsleerback-up herstellen herstelt ook het vereiste groepeigenaarschap en de gedeelde configuratie. Controleer deze afhankelijkheden in de importvoorvertoning; het is geen geïsoleerd kalibratieherstel waarbij lidmaatschap ongemoeid blijft.

<a id="maintenance"></a>
## Onderhoud

Instellingen toont de frontendbuild, de versie van het draagbare exportmodel, de opslag-/modelversie en de integratieversie. De reset verwijdert opgeslagen planningsgegevens van Velair. Hieronder vallen schema's, sjablonen, weergave-instellingen per zone, actieve tijdelijke aanpassingen en pauzes, beleid voor externe aanpassingen per klimaatapparaat en actieve handmatige aanpassingen, instellingen voor Comfort en Room Assist, instellingen en leergegevens voor adaptieve voorconditionering en het opstartgedrag. Daarna maakt Velair standaardwaarden met de juiste eenheid voor de momenteel beheerde klimaatapparaten. De geselecteerde diagnostiekcategorieën en het huidige uitvoeringslogboek blijven beschikbaar. Je navigatievoorkeuren blijven bewaard in je Home Assistant-account. Gebruik **Tabbladen herstellen** in de menu-editor om de standaardtabbladen terug te zetten. Velair vraagt om bevestiging voordat de planningsgegevens worden gewist.

<a id="services"></a>
## Services

Velair biedt services voor automatiseringen en scripts:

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

Services met een entiteitsdoel werken alleen voor apparaten gekozen bij setup. Een niet-beheerde klimaatentiteit wordt vóór elke wijziging afgewezen.

<a id="velairupdate_block_preset"></a>
### `velair.update_block_preset`

Werk een opgeslagen gedeelde preset bij met vaste `preset_key`. Gedeeltelijke updates behouden weggelaten velden; expliciete vervanging kan de actie veranderen. Wijzigingen gelden voor elke verwijzing en gebruiken normale validatie, regelprioriteit en voorbereidingsherberekening. Zie [Presetautomatiseringen](preset-automations.nl.md) voor velden en voorbeelden met buitenmeting, bereiken, opties en uit/herstel. De service verandert een gedeelde definitie, niet welke preset een blok kiest.

<a id="velairactivate_profile"></a>
### `velair.activate_profile`

Activeer één opgeslagen profiel en pas onmiddellijk het huidige effectieve gedrag toe. Dit vervangt de volledige actieve combinatie; ongedekte zones vallen terug op standaard. Gebruik het vaste getoonde profiel-ID, niet de bewerkbare naam. Rechtstreekse activering zet de moduskeuze op `manual`. Zonder `profile_id` keert de service voor compatibiliteit nog terug naar standaard; nieuwe automatiseringen moeten expliciet `velair.deactivate_profile` gebruiken.

```yaml
action: velair.activate_profile
data:
  profile_id: vacation
```

<a id="velairdeactivate_profile"></a>
### `velair.deactivate_profile`

Deactiveer alle actieve profielen en breng elke zone onmiddellijk terug naar standaard.

```yaml
action: velair.deactivate_profile
```

<a id="velairset_temperature"></a>
### `velair.set_temperature`

Stel één beheerde klimaatentiteit in op één temperatuur of volledig onder-/bovenbereik. `hvac_mode` is optioneel. Dit is een gemakservice voor Velair, geen vervanging voor `climate.set_temperature`:

- alleen beheerde entiteiten worden geaccepteerd;
- doelen worden tegen bekende mogelijkheden en grenzen gevalideerd;
- Velairs modusregels gelden bij expliciete modus of benodigde inschakeling.

Gebruik oorspronkelijke Home Assistant-services voor algemene klimaatbediening en deze service als een automatisering alleen beheerde apparaten mag aansturen. Optioneel zijn `fan_mode`, `preset_mode`, `swing_mode`, `swing_horizontal_mode` en `humidity`; alleen ondersteunde velden worden toegepast.

```yaml
action: velair.set_temperature
data:
  entity_id: climate.living_room
  temperature: 21
  hvac_mode: heat
  fan_mode: quiet
```

Laat voor een bereik `temperature` weg en geef beide grenzen:

```yaml
action: velair.set_temperature
data:
  entity_id: climate.living_room
  target_temp_low: 20
  target_temp_high: 24
  hvac_mode: heat_cool
```

`temperature` en bereikvelden sluiten elkaar uit; beide grenzen zijn samen vereist.

<a id="velairset_hvac_mode"></a>
### `velair.set_hvac_mode`

Kies een aangeboden modus anders dan uit zonder doeltemperatuur. Alleen lokaal beheerde apparaten zijn toegestaan. Velair valideert de modus en registreert de opdracht als eigen actie, zodat die geen externe aanpassing lijkt.

```yaml
action: velair.set_hvac_mode
data:
  entity_id: climate.living_room
  hvac_mode: auto
```

Gebruik dit om alleen de modus te wijzigen. De aanroep bevat geen temperatuur of bereik; apparaat of integratie kan intern toch zijn toestand aanpassen. Geslaagde uitvoering schakelt actieve Room Assist uit, omdat Velair voor deze opdracht geen temperatuurdoel beheert. Mislukken laat Room Assist intact en veroorzaakt geen succesvolle doelgebeurtenis. Gebruik `climate.set_hvac_mode` voor algemene bediening buiten Velair. `off` wordt bewust geweigerd; gebruik een passende Velair-pauze, schema- of apparaatactie.

<a id="velairapply_schedule"></a>
### `velair.apply_schedule`

Pas het huidige actieve blok onmiddellijk toe. Zonder `entity_id` gebeurt dit voor alle beheerde apparaten.

```yaml
action: velair.apply_schedule
data:
  entity_id: climate.living_room
```

<a id="velairboost"></a>
### `velair.boost`

Pas één apparaat tijdelijk aan. Bij verlopen wordt een actief expliciet schemadoel toegepast of, zonder zo'n doel, de vooraf vastgelegde toestand hersteld.

```yaml
action: velair.boost
data:
  entity_id: climate.living_room
  temperature: 22
  duration_minutes: 45
  hvac_mode: heat
  fan_mode: high
```

Velair legt herstelbare toestand vóór toepassing vast. Is het apparaat niet beschikbaar en kan dit niet veilig, dan wordt starten afgewezen.

Standaard vereist het starten van een tijdelijke aanpassing `duration_minutes` en vervangt het een bestaande tijdelijke aanpassing. Gebruik het optionele veld `expected_boost_start` om te voorkomen dat je de aanpassing van iemand anders overschrijft.

- Stuur de tekenreeks `"none"` en een duur om alleen te starten als er geen tijdelijke aanpassing actief is.
- Geef bij het bewerken de exacte tekenreeks `started_at` uit `active_overrides` in het antwoord van Velair op de schema-aanvraag mee. Laat `duration_minutes` weg om de oorspronkelijke eindtijd te behouden of geef een nieuwe duur op om die te wijzigen. De HVAC-modus en klimaatopties blijven behouden als je ze weglaat. Lees vóór elke volgende wijziging de bijgewerkte `started_at`.

Velair weigert een verouderde wijziging als de tijdelijke aanpassing is verlopen, geannuleerd of vervangen. Elke tijdelijke aanpassing heeft nog steeds een eindtijd.

Een bereik gebruikt `target_temp_low` en `target_temp_high` in plaats van `temperature`, volgens dezelfde regels als `velair.set_temperature`.

Je kunt ook `temperature_offset` opgeven in plaats van `temperature` of een doeltemperatuurbereik. Velair leest de huidige door het apparaat gemelde doeltemperatuur voordat de correcties van Room Assist of voorbereiding worden verwijderd, telt het verschil met teken er één keer bij op en start een gewone tijdelijke aanpassing met een vaste doeltemperatuur. Het geplande doel wordt niet gebruikt of gevolgd. Het verschil gebruikt de temperatuureenheid die in Home Assistant is ingesteld, ook bij groepen met apparaten die verschillende eigen temperatuureenheden gebruiken: een negatieve waarde verlaagt het doel en een positieve waarde verhoogt het, ook bij koeling.

Bijvoorbeeld, om de huidige doeltemperatuur van het apparaat met drie graden te verlagen:

```yaml
action: velair.boost
data:
  entity_id: climate.living_room
  temperature_offset: -3
  duration_minutes: 60
```

Om deze in plaats daarvan met twee graden te verhogen:

```yaml
action: velair.boost
data:
  entity_id: climate.living_room
  temperature_offset: 2
  duration_minutes: 30
```

Als het berekende doel buiten de effectieve apparaatgrenzen in Velair valt, gebruikt de relatieve tijdelijke aanpassing het dichtstbijzijnde ondersteunde doel. Eén blijvende Home Assistant-melding vermeldt het gevraagde doel, het toegepaste doel en de bereikte grens. Gewone afronding op de temperatuurstap van het apparaat veroorzaakt deze waarschuwing niet. Bijvoorbeeld, `28 °C + 5 °C` met een maximum van `30 °C` start een tijdelijke aanpassing op `30 °C`. Bij bereiken verschuiven beide grenzen samen en blijft de breedte gelijk: `20–24 °C + 3 °C` met een maximum van `25 °C` wordt `21–25 °C`. Een verschil dat volledig door een grens wordt tegengehouden, start toch een tijdelijke aanpassing met een ongewijzigd doel.

Een relatieve tijdelijke aanpassing vereist een geldig gemeld doel en een compatibel doelformaat en compatibele HVAC-modus. Een ontbrekende, ongeldige of onbeschikbare toestand wordt geweigerd; Velair gebruikt geen kamertemperatuur of gepland doel als vervanging. Groepen vereisen een gemeenschappelijk door de apparaten gemeld doel. Elke nieuwe serviceaanroep leest het doel opnieuw en kan verschillen laten optellen; nieuwe afleverpogingen en herstarts gebruiken het opgeslagen absolute doel opnieuw. Duur, annuleren, vervangen en terugkeergedrag zijn hetzelfde als bij andere tijdelijke aanpassingen. De formulieren in het paneel en de kaarten blijven absolute doelen accepteren.

De grensmelding wordt gemaakt nadat Home Assistant de begrensde tijdelijke aanpassing accepteert; een mislukte melding blokkeert de klimaatregeling niet. De waarschuwing eindigt samen met de bijbehorende tijdelijke aanpassing of na een geslaagde vervanging. Bij het starten van de integratie worden oude waarschuwingen gewist zonder het verschil opnieuw te berekenen of de waarschuwing opnieuw te maken. De gebeurtenis `boost_started` meldt zoals gebruikelijk het berekende absolute doel.

<a id="velaircancel_boost"></a>
### `velair.cancel_boost`

Beëindig een actieve tijdelijke aanpassing vroeg. Dit gebruikt hetzelfde terugkeergedrag als verlopen: een temperatuurblok met `Huidige modus behouden` combineert zijn huidige doel met de HVAC-modus van vóór de tijdelijke aanpassing; expliciete blokken behouden hun normale gedrag. Zonder toepasselijk schemablok herstelt Velair de opgeslagen klimaattoestand, inclusief ondersteunde apparaatopties. Zonder actieve aanpassing doet de aanroep niets.

```yaml
action: velair.cancel_boost
data:
  entity_id: climate.living_room
```

<a id="velairenable_room_sensor_assist"></a>
### `velair.enable_room_sensor_assist`

Schakel kamersensorondersteuning in voor één beheerd apparaat. Een kamersensor moet al in Room Assist zijn ingesteld.

```yaml
action: velair.enable_room_sensor_assist
data:
  entity_id: climate.living_room
```

<a id="velairdisable_room_sensor_assist"></a>
### `velair.disable_room_sensor_assist`

Schakel ondersteuning uit. Als Velair een gecorrigeerd doel toepaste, herstelt het het huidige geplande doel.

```yaml
action: velair.disable_room_sensor_assist
data:
  entity_id: climate.living_room
```

<a id="velairpause"></a>
### `velair.pause`

Pauzeer automatische uitvoering. Laat `duration_minutes` weg voor onbeperkt stoppen.

```yaml
action: velair.pause
data:
  duration_minutes: 60
```

<a id="velairresume"></a>
### `velair.resume`

Hervat automatische uitvoering en pas het huidige schema toe.

```yaml
action: velair.resume
```

<a id="velairpause_zone"></a>
### `velair.pause_zone`

Pauzeer de automatische schema-uitvoering voor één beheerde thermostaat terwijl de rest van Velair doorgaat. Laat zowel `duration_minutes` als `until_next_block` weg voor een onbeperkte pauze.

Stel `until_next_block: true` in om deze pauze bij de start van het volgende blok in het effectieve zoneschema te laten eindigen. Dit gebruikt de nominale bloktijd, niet een eerdere start voor adaptieve voorconditionering. De eindtijd wordt bij de aanroep vastgelegd en overleeft herstarts; latere schemawijzigingen verschuiven deze niet. Dit kan niet met `duration_minutes` worden gecombineerd. Zonder toekomstig blok mislukt de aanroep zonder de zone te wijzigen. Andere pauzeredenen houden de zone gepauzeerd totdat ze ook eindigen.

```yaml
action: velair.pause_zone
data:
  entity_id: climate.guest_room
  pause_id: external_control
  action: none
  until_next_block: true
```

Het optionele veld `action` bepaalt hoe het apparaat reageert.

| Actie | Bij het begin van de pauze | Als iemand het apparaat tijdens de pauze inschakelt |
| --- | --- | --- |
| `none` (standaard voor de service) | Ongewijzigd laten. | Ingeschakeld laten. |
| `turn_off` | Uitschakelen. | Opnieuw uitschakelen. |
| `turn_off_once` | Eén keer uitschakelen. | Ingeschakeld laten. |

Met **Uitschakelen en externe aanpassingen toestaan** (`turn_off_once`) kun je de verwarming of koeling via Home Assistant of de thermostaat weer aanzetten zonder het schema te hervatten. De wijziging start geen handmatige aanpassing en verandert de eindtijd van de pauze niet. Als een andere actieve reden `turn_off` vereist, blijft het apparaat uitgeschakeld.

Bij `turn_off_once` vraagt Velair maar één keer om uitschakeling. Is het apparaat niet beschikbaar, dan wordt het schema toch gepauzeerd. Velair herhaalt het verzoek niet na verbindingsherstel of een herstart, zodat een latere externe wijziging behouden blijft. Ook bij het verlengen van dezelfde `turn_off_once`-pauze met dezelfde ID laat Velair het apparaat ongemoeid.

Automatiseringen kunnen `pause_id` sturen met 1 tot 128 letters, cijfers, punten, underscores, dubbele punten of koppeltekens, beginnend met letter of cijfer. Een geïdentificeerde pauze voegt een reden toe zonder andere ID's te vervangen. Hetzelfde ID werkt alleen die reden bij; identieke herhaling doet niets. Aanroepen zonder `pause_id` vervangen de onafhankelijke zonepauzes door één handmatige pauze. De reden [Handmatige aanpassing](manual-control.nl.md) wordt afzonderlijk beheerd.

Gebruik `expected_unpaused: true` om het verzoek te weigeren als er al een pauzereden voor deze zone actief is, inclusief een handmatige aanpassing. De thermostaatkaart en de thermostaatkaart voor dagelijks gebruik voeren deze controle uit zodat een pauze die begon terwijl het formulier openstond, behouden blijft. De controle werkt met en zonder `pause_id` en geldt alleen voor de redenen van deze zone. Laat het veld weg of gebruik `false` voor het hierboven beschreven standaardgedrag.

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

Hervat één zone. Standaard wordt het huidige actieve blok toegepast indien aanwezig; zonder blok blijft het apparaat intact. Met `pause_id` verdwijnt alleen die reden. Andere redenen houden de pauze actief; pas na de laatste wordt het schema toegepast. Met `resume_all: true` verwijder je expliciet alle onafhankelijke zonepauzes. De handmatige aanpassing blijft behouden. Laat je beide velden weg, dan blijft het bestaande gedrag voor het hervatten van alle pauzes gelden. De velden kunnen niet samen; `resume_all: false` zonder ID wordt geweigerd.

Redenen verlopen onafhankelijk. Zolang één reden `turn_off` gebruikt, blijft de effectieve actie uit. Tijdelijke aanpassingen worden bij zonepauze geweigerd.

```yaml
action: velair.resume_zone
data:
  entity_id: climate.guest_room
  apply_current_schedule: true
  pause_id: window_guard
```

<a id="velairset_daily_schedule"></a>
### `velair.set_daily_schedule`

Vervang één weekdag van één beheerd apparaat.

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

Blokken kunnen `fan_mode`, `preset_mode`, `swing_mode`, `swing_horizontal_mode` en `humidity` bevatten. Niet-ondersteunde waarden worden vóór opslaan of toepassen verwijderd. Gebruik `action: set_climate_options` met minstens één optie, zonder temperatuur of `hvac_mode`, om alleen die services aan te roepen:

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

Kopieer een opgeslagen standaarddag, inclusief koppeling en presetverwijzingen, naar gekozen dagen. Zonder `target_entity_ids` gebeurt dit binnen hetzelfde apparaat; met de lijst naar andere beheerde apparaten. Alle apparaat-/dagcombinaties worden in één transactie gevalideerd en opgeslagen.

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

Kopieer dezelfde maandagconfiguratie naar andere thermostaten:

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

De service kopieert de laatst opgeslagen bron onder configuratievergrendeling. Optioneel `expected_revision` weigert de operatie als configuratie veranderd is; het paneel geeft zijn revisie automatisch mee. Profielen gebruiken hun eigen volledige-profielworkflow. Een onafhankelijke dag kopiëren verwijdert de koppelingen van gekozen doeldagen; andere dagen blijven behouden.

<a id="velairclear_schedule"></a>
### `velair.clear_schedule`

Wis één weekdag. Laat `weekday` weg om alle dagen van het apparaat te wissen.

```yaml
action: velair.clear_schedule
data:
  entity_id: climate.living_room
  weekday: sunday
```

<a id="automation-events"></a>
## Automatiseringsgebeurtenissen

Velair publiceert Home Assistant-gebeurtenissen voor automatiseringstriggers. Ze zijn tijdelijk, niet als configuratie opgeslagen en vervangen diagnostische entiteiten niet. Alle uitvoeringsgebeurtenissen gebruiken hetzelfde type:

```text
velair_event
```

Het veld `event` identificeert profielcombinatie- en plannerwijzigingen, toegepaste doelen, voorbereidingsplannen en waarnemingen, comfortwijzigingen, Room Assist-toestand en doelen, tijdelijke aanpassingen en zonepauzes. Zie [Automatiseringsgebeurtenissen](automation-events.nl.md) voor exacte publicatieregels, ontdubbeling, velden en een volledig voorbeeld per type.
