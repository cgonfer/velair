<a id="shared-climate-supply"></a>
# Wspólne zasilanie klimatyzacji
<!-- velair-docs:start -->
Tłumaczenia: [Oryginał w języku angielskim](shared-climate-supply.md) · [Español](shared-climate-supply.es.md) · [Français](shared-climate-supply.fr.md) · [Deutsch](shared-climate-supply.de.md) · [Italiano](shared-climate-supply.it.md) · [Nederlands](shared-climate-supply.nl.md) · [Polski](shared-climate-supply.pl.md) · [Português (Brasil)](shared-climate-supply.pt-br.md) · [Português (Portugal)](shared-climate-supply.pt-pt.md) · [Русский](shared-climate-supply.ru.md) · [Status tłumaczeń](../translation-status.md)

<details>
<summary>Status tego tłumaczenia</summary>

| Informacja | Status |
| --- | --- |
| Wersja odniesienia | 1.9.3-beta.19 |
| Ostatnia synchronizacja | 2026-12-24 |
| Korekta językowa | Tłumaczenie wspomagane przez AI |
| Zgodność z oryginałem | Zgodne z aktualnym angielskim oryginałem. |

</details>

---
<!-- velair-docs:end -->

Wspólne zasilanie klimatyzacji steruje jednym wspólnym `switch`, np. przekaźnikiem kotła, według zapotrzebowania powiązanych termostatów. Velair może szacować zapotrzebowanie na podstawie temperatur w pomieszczeniach albo korzystać z aktywności zgłaszanej przez termostaty. Gdy konfiguracja jest gotowa, włącz zasilanie w sekcji **Sterowanie zasilaniem**.

<a id="configure-a-supply"></a>
## Konfiguracja zasilania

Otwórz **Sterowanie zasilaniem** w panelu Velair i wybierz **Dodaj zasilanie**. Wybierz wpis z listy, aby edytować szczegóły obok niej lub pod nią na wąskim ekranie. Pusta lista oferuje tę samą akcję dodawania. **Wspólne zasilania** zawierają sterowane obiegi ogrzewania lub chłodzenia i są oddzielne od ogólnego grupowania termostatów.

Użyj **Przesuń w górę** i **Przesuń w dół** obok zapisanych źródeł zasilania, aby uporządkować listę. Selektor zasilania w edytorze karty używa tej samej kolejności. Przesunięcie zapisuje pozycję wyświetlania niezależnie od oczekujących zmian źródła i zachowuje zapisaną konfigurację automatycznego sterowania. Zobacz [Kolejność w bibliotekach](usage.pl.md#library-order).

Podaj **Nazwę zasilania**, wybierz istniejący **Przełącznik zasilania**, **Przeznaczenie zasilania** (Ogrzewanie lub Chłodzenie) i zarządzane termostaty tego obiegu. Przełącznik może należeć tylko do jednego zasilania. Własne przełączniki sterowania Velair nie mogą być wyjściami zasilania.

Przeznaczenie opisuje, co zapewnia wspólne urządzenie. Nie zmienia trybów HVAC termostatów: źródło ogrzewania reaguje wyłącznie na zapotrzebowanie na ciepło, a źródło chłodzenia wyłącznie na chłód.

Wpis listy pokazuje przeznaczenie, liczbę termostatów, przełącznik i zapisany stan sterowania automatycznego. Nazwę, przełącznik i przeznaczenie edytujesz bezpośrednio w górnym podsumowaniu obok przełącznika włączania. Każde ustawienie występuje raz; nie ma osobnej sekcji Ustawienia zasilania. **Stan przełącznika** to obserwowany stan encji, a podsumowanie sterowania na liście opisuje zapisaną konfigurację. Przełącznik włączenia edytuje wersję roboczą do czasu zapisu, więc niezapisane włączenie może współistnieć z zapisanym stanem Wyłączone. Przy wyłączonym lub zawieszonym sterowaniu zapotrzebowanie nie jest oceniane. Przyciski informacji objaśniają te różnice, własność przełącznika, przeznaczenie i ustawienia czasowe bez rozbudowy głównego formularza.

**Usuń zasilanie** to przycisk kosza we wpisie listy. Usunięcie również pozostaje robocze do zapisu. Otwórz **Ustawienia czasowe**, **Zapotrzebowanie i histereza** lub **Powiązane termostaty**, aby zmienić daną część. Ikona pomocy obok tytułu funkcji otwiera podsumowanie i ten poradnik. Przełączanie między zasilaniami zachowuje niezapisane zmiany. Opcja **Zapisz zasilania** u dołu edytora stosuje całą edytowaną listę wraz z usunięciami. Podczas edycji wersji roboczej opcja pozostaje widoczna, gdy dolna część edytora znajduje się poza ekranem. Jest dostępna również na pustej liście po usunięciu ostatniego zasilania. Tak jak w Szablonach i Presetach, nie ma osobnego przycisku odrzucenia. Opuszczenie karty z niezapisanymi zmianami wymaga decyzji o ich odrzuceniu; powrót wczytuje wtedy zapisaną listę. Nawigacja czeka podczas zapisu lub wznowienia.

Przywrócenie wszystkich edytowanych wartości do zapisanych usuwa wersję roboczą. Ponownie dostępne są aktualizacje konfiguracji na żywo i **Wznów sterowanie automatyczne**. Zapisane zmiany docierają do innych połączonych paneli także bez zmiany zapotrzebowania.

Ustaw **Źródło zapotrzebowania** zasilania w sekcji **Zapotrzebowanie i histereza**.

- **Histereza** jest ustawieniem domyślnym. Velair porównuje temperaturę pomieszczenia z docelową, aby ustalić, kiedy potrzebne jest ogrzewanie lub chłodzenie i kiedy je zakończyć.
- **Aktywność termostatu** odpowiada zgłaszanemu ogrzewaniu lub chłodzeniu. Wybierz tę opcję po sprawdzeniu, że termostat zgłasza **Ogrzewanie** lub **Chłodzenie**, gdy wspólne zasilanie jest jeszcze wyłączone.

Domyślnie każdy powiązany termostat ma ustawienie **Użyj źródła zapotrzebowania zasilania**. Inne źródło możesz ustawić w sekcji **Powiązane termostaty**. Jeśli termostat zgłasza zapotrzebowanie dopiero po uruchomieniu zasilania, wybierz dla niego **Użyj histerezy**.

Dla termostatów używających **Histerezy** wybierz tryb i wartości histerezy zasilania. Każdy termostat dziedziczy tryb i może mieć własne wartości liczbowe. **Histereza termostatu** w wybranym wierszu oferuje **Użyj histerezy zasilania** lub **Własne wartości histerezy**. Wyjątki i obowiązujące progi znajdują się pod źródłem zapotrzebowania termostatu. Dla niestandardowej histerezy każda wartość może osobno dziedziczyć ustawienie. Są to różnice temperatur w bieżącej jednostce panelu. Zmiana jednostki przelicza je jako różnice. Po przełączeniu na **Aktywność termostatu** zapisane wartości histerezy zostają zachowane.

Pola liczbowe zgłaszają błędy podczas edycji. Histereza musi być skończona i nieujemna; pusty wyjątek termostatu dziedziczy wartość zasilania. Zapis jest niedostępny, dopóki którekolwiek zasilanie ma nieprawidłowe liczby, a lista oznacza wpis wymagający uwagi.

Zapisz jawnie, aby zastosować konfigurację. Włączenie zasilania daje Velair wyłączne automatyczne sterowanie wybranym przełącznikiem. Unikaj innej automatyzacji stale sterującej tym samym wyjściem.

Błędy zapisu pojawiają się obok akcji zapisu. Błąd konfiguracji wskazuje zasilanie, pole i poprawkę. Velair wybiera zasilanie, otwiera odpowiednią sekcję, oznacza pole i przenosi do niego fokus. Błędy Home Assistant lub połączenia zachowują oryginalne wyjaśnienie bez przypisywania do przypadkowego pola. Wersje robocze pozostają do poprawy i ponowienia, także po usunięciu ostatniego zasilania.

<a id="live-status"></a>
## Stan na żywo

Wybierz **Stan na żywo** w nagłówku zapisanego zasilania, aby otworzyć monitor tylko do odczytu. Używa zapisanej konfiguracji także przy niezapisanych zmianach edytora. Nowe zasilania trzeba najpierw zapisać.

Podsumowanie pokazuje stan przełącznika raportowany przez Home Assistant, liczbę zgłaszających termostatów i stan automatyki wraz z oczekiwaniem minimalnego wyłączenia lub opóźnienia wyłączenia. Żądanie i włączony przełącznik nie potwierdzają fizycznego ogrzewania, chłodzenia, otwarcia zaworu ani przepływu.

Gdy zapotrzebowanie jest oceniane na podstawie temperatury, a odczyty są dostępne, linia temperatury pokazuje bieżący odczyt, obowiązującą temperaturę docelową oraz progi włączenia i wyłączenia. Kreskowane pasmo w tym samym kolorze motywu co Room Assist oznacza odstęp między granicami niezależnie od żądania. Przy zapotrzebowaniu cienka strzałka biegnie po linii temperatury od bieżącego odczytu do granicy zatrzymania: pomarańczowa dla ogrzewania, niebieska dla chłodzenia. Pokazuje żądany kierunek temperatury, nie przepływ ciepła ani potwierdzoną pracę. Bez zapotrzebowania znika, znacznik odczytu jest neutralny, a pasmo pozostaje. Temperatura rośnie w prawo dla obu kierunków. Wartości i opisy są widoczne bez najeżdżania, także mobilnie. Odczyt i cel są wyśrodkowane nad rzeczywistą pozycją; bliskie opisy mają osobne wiersze. Znacznik każdej granicy łączy temperaturę progu i odległość ze znakiem od celu, bez osobnej tabeli limitów.

Opisy wyróżniają następną istotną granicę. Przy żądaniu **Wyłącza się przy** oznacza zatrzymanie. Zanim odczyt przejdzie próg włączenia, jest to **Dolna granica** ogrzewania lub **Górna granica** chłodzenia. Po przejściu do pasma podtrzymania **Uruchamia się ponownie przy** oznacza granicę następnego cyklu. Bez żądania wyróżnia się **Włącza się przy**, a druga granica jest neutralna. Zbieżne granice dzielą znacznik. Nieznane zapotrzebowanie pozostaje neutralne bez zakładania żądania.

Przy **Aktywności termostatu** linia temperatury pokazuje bieżący odczyt oraz, jeśli jest dostępny, zgłaszany przez termostat cel lub zakres. Pomarańczowe fale oznaczają zapotrzebowanie na ogrzewanie, a niebieskie na chłodzenie. Nowe żądanie przy otwartym monitorze powoduje pojedynczy impuls. Potem fale pozostają nieruchome aż do ustania żądania. Po włączeniu ograniczenia ruchu fale przez cały czas są nieruchome. Podsumowanie zasilania pokazuje oddzielnie zgłoszony stan przełącznika i ewentualne opóźnienie. Brak danych o aktywności jest oznaczany jako stan nieznany.

Gdy Room Assist określa zapotrzebowanie, monitor wskazuje źródło i używa jego czujnika pokojowego oraz zatwierdzonych granic zamiast traktować skorygowany cel termostatu jako cel pokoju. **Dlaczego histereza zasilania nie jest używana?** otwiera wyjaśnienie priorytetu Room Assist i nieaktywnych ustawień zasilania. Pozostaje zamknięte do wybrania i zachowuje stan podczas aktualizacji. Zwykłe instrukcje startu/stopu nie są powtarzane pod wykresem; dane niedostępne lub nieocenione nadal mają opis. Przykład: cel 17 °C i granice Room Assist 16/18 °C oznaczają odległość włączenia 1 °C poniżej i wyłączenia 1 °C powyżej celu, nawet gdy nieużywana odległość zasilania to 0.2 °C. Natywne zakresy mogą używać jednej granicy: zbieżne znaczniki nie oznaczają zerowej odległości od celu komfortu. Brakujące odczyty i nieocenione zapotrzebowanie są jawne, zamiast pokazywać dawne żądanie jako aktualne. Wyłączone termostaty oraz wyłączone/zawieszone zasilania zachowują dostępne odczyty, bez nieocenionych celów i granic.

Monitor otrzymuje aktualizacje, gdy jest otwarty, i kończy subskrypcję przy zamknięciu. Pokazuje najnowsze dane Home Assistant; nie zwiększa częstotliwości raportowania, nie symuluje temperatur i nie zapisuje historii.

<a id="how-estimated-demand-works"></a>
## Działanie szacowanego zapotrzebowania

Nowe zasilania używają **Zatrzymania przy celu**, z **Histerezą włączenia** **0,3 °C** lub **0,54 °F** i zerową **Histerezą wyłączenia**. To równoważne różnice temperatur. Wyjątki termostatów dziedziczą wartości zasilania, chyba że wybierzesz własne. Poniższe przykłady używają innych wartości dla pokazania trybów.

Gdy źródłem zapotrzebowania jest **Histereza**, wyznacza ona progi włączenia i wyłączenia. Między nimi pozostaje poprzednie zapotrzebowanie. Wszystkie porównania uwzględniają sam próg. Przykłady dla celu 22 °C:

Wartości histerezy to różnice temperatur względem celu. Histereza włączenia określa początek zapotrzebowania. Histereza wyłączenia określa, o ile temperatura ma przekroczyć cel w kierunku ogrzewania lub chłodzenia, aby zakończyć zapotrzebowanie. Zatrzymanie przy celu używa zerowej histerezy wyłączenia. Tryb symetryczny stosuje tę samą wartość po obu stronach; Niestandardowa histereza pozwala ustawić obie osobno.

| Tryb | Wartości | Ogrzewanie: start / stop | Chłodzenie: start / stop |
| --- | --- | --- | --- |
| Zatrzymanie przy celu (domyślnie) | Histereza włączenia 0.5 °C | ≤21.5 / ≥22 °C | ≥22.5 / ≤22 °C |
| Symetryczny | Histereza symetryczna 0.5 °C po każdej stronie | ≤21.5 / ≥22.5 °C | ≥22.5 / ≤21.5 °C |
| Niestandardowa histereza | Histereza włączenia 0.5 °C; wyłączenia 0.2 °C | ≤21.5 / ≥22.2 °C | ≥22.5 / ≤21.8 °C |

Wykres w **Zapotrzebowaniu i histerezie** zmienia się wraz z przeznaczeniem, sposobem działania i odległościami. Używa opisanego przykładowego celu zamiast bieżącego celu termostatu. Temperatury stoją przy znacznikach startu i zatrzymania, a nawiasy łączą odległości histerezy z celem. Podpisana oś temperatury pomieszczenia rośnie w prawo. Opis poniżej wyjaśnia, że między startem i zatrzymaniem trwa tylko istniejące zapotrzebowanie. Ogrzewanie wymaga zasilania po zimniejszej stronie, chłodzenie po cieplejszej. Wykres objaśnia szacunek i nie symuluje pracy urządzeń ani opóźnień. Przykładowy cel to 22 °C lub 72 °F. Przy pustej, niepełnej lub nieprawidłowej liczbie szary wykres bez temperatur zachowuje wysokość podglądu, dopóki wpis nie będzie prawidłowy.

**Histereza włączenia** to różnica temperatur od celu przed żądaniem ogrzewania lub chłodzenia. **Histereza wyłączenia** to różnica za celem do zakończenia żądania. **Histereza symetryczna** stosuje tę samą różnicę po obu stronach, nie jako łączną szerokość pasma. **Niestandardowa histereza** ustawia obie oddzielnie. Obie mogą być zerowe; wtedy dokładnie przy celu nie ma zapotrzebowania. Po restarcie lub zmianie celu/histerezy wewnątrz pasma nie zakłada się nowego żądania. Zmiany trybu zachowują własne wartości zatrzymania, ponownie używane po powrocie do **Niestandardowej histerezy**.

**Zatrzymanie przy celu** to zalecany punkt wyjścia dla zwykłych termostatów. **Symetryczna** i **Niestandardowa histereza** są opcjami zaawansowanymi: termostat może zamknąć zawór lub zatrzymać sprężarkę przy celu, zanim pomieszczenie osiągnie próg zatrzymania za celem. Wspólne źródło mogłoby pozostać wymagane. Te ustawienia szacują zapotrzebowanie, nie zmieniają progów samego termostatu ani nie wymuszają przepływu ciepła.

Rozdziel progi osobnych zasilań ogrzewania i chłodzenia współdzielących termostat zakresowy. Duże odległości zatrzymania mogą utrzymywać zapotrzebowanie na ciepło, gdy zaczyna się chłodzenie, lub odwrotnie. Zasilania agregują zapotrzebowanie niezależnie i nie blokują wzajemnie przeciwstawnych wyjść. W razie potrzeby zastosuj odpowiednie blokady urządzeń.

Źródło jest wymagane, gdy choć jeden powiązany termostat ma prawidłowe zapotrzebowanie. Wyłączony termostat lub niezgodny kierunek HVAC nie zgłasza zapotrzebowania, poza prawidłowym oczekującym żądaniem [Wyłączania urządzenia](#equipment-shutdown) należącym do Room Assist. Brakujące lub niedostępne dane temperatury oznaczają nieznane zapotrzebowanie i nie zachowują wcześniejszego bez końca. Inne poprawne pomieszczenia nadal mogą zgłaszać potrzebę. Bez pomieszczenia z prawidłowym zapotrzebowaniem zasilanie wyłącza się po ustawionym opóźnieniu.

Obowiązują aktualne cele termostatów, także ręczne i zastosowane przez przygotowanie lub Planowany powrót. Pauza harmonogramu nie wyłącza automatyki zasilania. Prawidłowy zakres używa domyślnie dolnej granicy dla ogrzewania i górnej dla chłodzenia. Dla stałego trybu z **Wartością zadaną odniesienia** w **Ustawienia → Urządzenia klimatyczne i grupy** zasilanie używa tej samej granicy i kierunku trybu. Niejednoznaczny cel nie może zgłaszać zapotrzebowania.

<a id="how-thermostat-activity-works"></a>
## Jak działa aktywność termostatu

W Home Assistant otwórz **Narzędzia deweloperskie → Stany** i znajdź encję `climate` termostatu. Sprawdź, czy atrybut `hvac_action` zmienia się na `heating` albo `cooling`, gdy wspólne zasilanie jest jeszcze wyłączone. Zrób to przed wybraniem opcji **Aktywność termostatu**. Urządzenie, które zgłasza aktywność dopiero po włączeniu zasilania, potrzebuje innego źródła zapotrzebowania, aby je uruchomić.

Dostępny termostat w zgodnym trybie HVAC zgłasza zapotrzebowanie, gdy jego aktywność odpowiada przeznaczeniu zasilania. Termostat w stanie bezczynności nie zgłasza zapotrzebowania. Brak aktywności lub nierozpoznana wartość oznacza nieznane zapotrzebowanie i nie wywołuje żądania. Velair dalej korzysta z wybranego źródła. Aby oprzeć działanie tego termostatu na temperaturze, wybierz **Użyj histerezy** w jego wierszu. Inne termostaty z prawidłowym zapotrzebowaniem nadal mogą je zgłaszać.

Jeśli grupa pomieszczeń używa **Aktywności termostatu**, Velair sprawdza wybrany termostat wykonawczy albo wszystkie termostaty wykonawcze, zależnie od trybu sterowania grupą. Każdy aktywny członek o zgodnym działaniu może zgłosić zapotrzebowanie. Jeśli żaden go nie zgłasza i aktywność przynajmniej jednego sprawdzanego termostatu jest nieznana, zapotrzebowanie grupy pozostaje nieznane.

<a id="room-assist"></a>
## Room Assist

Niebieski panel informacji na początku **Zapotrzebowania i histerezy**, przed wyborem sposobu działania, wyjaśnia pierwszeństwo Room Assist i to, kiedy obowiązuje histereza zasilania.

Gdy Room Assist steruje aktywnym celem pomieszczenia, wspólne zasilanie podąża za jego potwierdzonym efektywnym zapotrzebowaniem, niezależnie od skonfigurowanego źródła. Podczas zwykłej regulacji faza `towards_upper` żąda ciepła przy stałym ogrzewaniu, a `towards_lower` — chłodzenia przy stałym chłodzeniu. Natywna regulacja zakresu podąża za zatwierdzonym kierunkiem. Progi przełączania Room Assist pozostają nadrzędne; histereza zasilania i wyjątki pomieszczeń nie są stosowane drugi raz.

Podczas przygotowania z wyprzedzeniem z dodatnio ustawionym przesunięciem nastawy Room Assist uwzględnia również tymczasowe żądanie ogrzewania lub chłodzenia w efektywnym zapotrzebowaniu. Zwykła faza histerezy jest zachowywana osobno. Na przykład cel ogrzewania `21 °C` z marginesem przygotowania `0.1 °C` może żądać ciepła do `20.9 °C`, nawet gdy zwykła faza odpoczywała. Chłodzenie do `24 °C` działa symetrycznie przy `24.1 °C`. Tymczasowa nastawa urządzenia nie jest nowym celem pokoju. Po zakończeniu dodatku Room Assist wraca do zwykłego zapotrzebowania, które może zakończyć lub podtrzymać żądanie. Zasilanie nadal stosuje dotychczasowe opóźnienia, minimalne czasy i agregację pomieszczeń, bez osobnej reguły przygotowania.

Używany jest wyłącznie potwierdzony, bieżący zamiar sterowania. Nieprawidłowy lub oczekujący cel wspomagania pozostaje nieznany do poprawnego zatwierdzenia. Zakończenie przygotowania unieważnia też jego stare tymczasowe żądanie, jeśli przywrócenie zwykłego celu się nie powiedzie.

Skorygowany cel termostatu nie jest porównywany z osobnym czujnikiem pokojowym. Room Assist może zakończyć zapotrzebowanie na zasilanie, mimo że termostat nadal zgłasza tę samą skorygowaną nastawę.

Bez Room Assist zasilanie korzysta ze skonfigurowanego źródła zapotrzebowania. Przy **Histerezie** przesunięcie przygotowania może zmienić temperaturę docelową używaną do szacowania zapotrzebowania. Przy **Aktywności termostatu** zapotrzebowanie podczas przygotowania wynika z aktywności zgłoszonej przez termostat.

<a id="equipment-shutdown"></a>

### Wyłączanie urządzenia

Opcjonalne [Wyłączanie urządzenia](room-assist.pl.md#equipment-shutdown) w Room Assist może utrzymywać urządzenie wyłączone, zachowując aktualny cel pomieszczenia i histerezę. Sterowanie zasilaniem podąża za tym samym zapotrzebowaniem termicznym; nie stosuje własnej histerezy do skorygowanej nastawy ani nie traktuje chronionego oczekującego rozruchu jako nowego celu.

Gdy pojawia się zapotrzebowanie, **Opóźnienie włączenia** Zasilania zaczyna się natychmiast, także podczas **Minimalnego czasu postoju** urządzenia. Te oczekiwania biegną równolegle z pozostałą ochroną minimalnego postoju samego zasilania. Źródło może ruszyć tylko przy nadal prawidłowym zapotrzebowaniu i co najmniej jednym powiązanym odbiorniku z dostępnym, zaakceptowanym zgodnym trybem włączenia i celem. Urządzenie nie czeka na włączenie źródła, zanim zaakceptuje własne żądanie rozruchu.

Na przykład jeśli pozostaje `60` sekund ochrony urządzenia, a Zasilanie wymaga `20` sekund ciągłego zapotrzebowania, oba odliczania zaczynają się z zapotrzebowaniem. Źródło może ruszyć po `60` sekundach, zależnie od dostarczenia poleceń i własnej ochrony; nie dodaje wtedy kolejnych `20` sekund. Ciągłe zapotrzebowanie innego pomieszczenia nie zeruje wspólnego zegara potwierdzenia.

Gdy ustaje łączne zapotrzebowanie termiczne, **Opóźnienie wyłączenia** zaczyna się, gdy nadal trwa **Minimalny czas pracy** któregoś urządzenia. Już włączone źródło jest utrzymywane do późniejszego dopuszczalnego terminu, bez nowego pełnego opóźnienia po podtrzymaniu urządzenia. Samo podtrzymanie minimalnego czasu pracy nie uruchamia wyłączonego źródła. Inne pomieszczenia mogą nadal go żądać; niedostępny odbiornik lub nieudane wyłączenie nie może podtrzymywać zapotrzebowania bez końca.

Wyjścia chronią różne urządzenia. Minimalne okresy postoju liczą od własnych zmian trybu lub przełącznika, więc skoordynowane oczekiwania nie zawsze są jednym uniwersalnym maksimum. Automatyczne sterowanie nie skraca prawidłowej ochrony fizycznego wyjścia tylko dlatego, że inne skończyło czekać.

Przy utracie czujnika pomieszczenia Room Assist przywraca aktualnie zaplanowany tryb i cel, gdy pozwala ochrona rozruchu. Zasilanie wraca do wybranego źródła zapotrzebowania dopiero po zaakceptowaniu przywrócenia. Jeśli odczyty z tego źródła są nieprzydatne, zapotrzebowanie jest nieznane. Ręczne wstrzymanie Zasilania pozostaje aktywne przez cały ten proces.

Używaj przełącznika dla **odrębnego wspólnego źródła**, np. przekaźnika żądania kotła. Przełącznik pośrednio wyłączający to samo zarządzane urządzenie tworzy dwie drogi poleceń do jednego urządzenia i nie jest obsługiwany jako drugi element wykonawczy wyłączenia. Velair nie może wywnioskować dowolnych fizycznych powiązań przełącznika i urządzenia. Wykres Room Assist oddziela żądania urządzeń od stanów powiązanych źródeł; zaakceptowane polecenie lub zgłoszony stan włączenia nie dowodzi przepływu ciepła, otwarcia zaworu ani fizycznej pracy sprężarki.

<a id="timing-and-manual-control"></a>
## Czas i sterowanie ręczne

**Opóźnienie włączenia** wymaga ciągłego zapotrzebowania przed startem. Gdy znika lub jest nieznane, odliczanie zeruje się. Należy do zasilania: zmiana pokoju zgłaszającego przy ciągłym zapotrzebowaniu nie zeruje go. **Minimalny czas wyłączenia** chroni po wyłączeniu. Przy zapotrzebowaniu obowiązuje dłuższy czas: **pozostały minimalny czas wyłączenia** lub **pełne opóźnienie włączenia**. Nie są sumowane.

Przykład dla 60 sekund minimalnego wyłączenia i 20 sekund opóźnienia:

- Po dobie wyłączenia ochrona minęła: czekaj tylko 20 sekund od zapotrzebowania.
- Przy zapotrzebowaniu tuż po wyłączeniu czekaj 60 sekund, czyli dłuższy ustawiony czas.
- Przy zapotrzebowaniu 50 sekund po wyłączeniu pozostaje 10 sekund ochrony. Czekaj 20 sekund od zapotrzebowania, co pozwala wystartować 70 sekund po wyłączeniu.

Zapotrzebowanie musi trwać przez całe oczekiwanie. Stan na żywo pokazuje pozostały czas oraz blokadę potwierdzania lub minimalnego wyłączenia. Zero wyłącza tylko dany czas; drugi nadal obowiązuje.

**Opóźnienie wyłączenia** wymaga ciągłego braku zapotrzebowania; powrót je anuluje. Wszystkie trzy ustawienia przyjmują całe sekundy od 0 do 86 400, domyślnie zero. Nie ma wymuszonego minimalnego czasu włączenia utrzymującego źródło po możliwym zamknięciu zaworów.

Zmiana nazwy lub aktualnie nieużywanej odległości zatrzymania nie uruchamia ponownie cyklu zapotrzebowania ani opóźnienia wyłączenia. Ponowne włączenie korzysta z ostatniego zgłoszonego przejścia do wyłączenia do wyznaczenia minimalnego czasu wyłączenia.

Wyłączenie aktywnego zasilania poza Velair wstrzymuje automatykę. Trwałe powiadomienie Home Assistant i wpis Aktywności wyjaśniają przyczynę i potrzebę wznowienia. Powód jest też obok **Wznów automatyczne sterowanie** i w stanie na żywo. Dostępne temperatury pozostają widoczne. Wznowienie ponownie ocenia aktualne zapotrzebowanie, nie musi włączać źródła. Potwierdzone zapotrzebowanie rozpoczyna nowe opóźnienie włączenia; minimalny czas wyłączenia nadal obowiązuje. Pauza zachowuje się po restarcie i innych zapisach. Wyłączenie funkcji lub usunięcie żąda wyłączenia wcześniej sterowanego wyjścia.

Nowsze ręczne wyłączenie ma pierwszeństwo przed trwającym zapisem lub wznowieniem. Jeśli chcesz dalej używać automatyki, wznów ją ponownie jawnie. Ręczne zawieszenie pozostaje zapisane również podczas migracji jednostek i restartu.

Niedostępny przełącznik lub nieudane polecenie są pokazane przy zasilaniu. Próby dostarczenia są ograniczone i nie powtarzają się po każdej aktualizacji czujnika. Przyjęcie polecenia przez Home Assistant nie dowodzi fizycznej pracy urządzenia.

Importowane zasilania są wyłączone i zawieszone. Sprawdź wyjście, pomieszczenia i źródła zapotrzebowania, włącz zasilanie, zapisz i jawnie wznów sterowanie automatyczne, gdy będzie to właściwe. Kopie zapasowe zawierające skonfigurowane źródła zapotrzebowania wymagają co najmniej przenośnego modelu 34. Opcja **Zero** jako punkt odniesienia kroku temperatury wymaga modelu 35, a opcja **Przywróć poprzednią konfigurację** na powrót wymaga modelu 36. O wyborze modelu decydują [eksportowane sekcje](usage.pl.md#portability).

<a id="supply-correction-notices"></a>
## Powiadomienia o korektach zasilania

Gdy sterowanie automatyczne jest aktywne, Home Assistant zgłasza włączenie przełącznika i nie ma zapotrzebowania, Velair żąda wyłączenia po uwzględnieniu ustawionego opóźnienia. Jeśli zgłoszeniu włączenia nie odpowiada polecenie Velair, a Home Assistant zgłosi przejście do stanu wyłączonego powiązane z żądaniem, Velair wysyła pojedyncze powiadomienie o korekcie. Korekta jest liczona tylko wtedy, gdy kontekst Home Assistant wiąże zgłoszenie wyłączenia z żądaniem i wiadomo, że nie ma zapotrzebowania.

Trzy korekty dotyczące tego samego zasilania i przełącznika w ciągu dziesięciu minut wywołują powiadomienie o powtarzających się korektach. Korekty pojedyncze, powtarzające się korekty i wstrzymania mają osobne powiadomienia i osobne limity jednego powiadomienia na 15 minut dla danego zasilania i przełącznika. Przypisanie innego przełącznika zeruje licznik powtarzających się korekt. Velair tworzy trwałe powiadomienie Home Assistant. Gdy integracja Aktywność jest dostępna, Velair dodaje też wpis przełącznika w sekcji **Aktywność**.

Otwórz zdarzenie włączenia przełącznika w sekcji **Aktywność**, aby sprawdzić, czy Home Assistant wskazuje działanie lub automatyzację, która je spowodowała. Jeśli zarejestrowano tylko zmianę stanu, poszukaj polecenia lub odświeżenia stanu w dziennikach integracji urządzenia. Integracja może na przykład natychmiast po żądaniu zgłosić stan wyłączony, a później ponownie zgłosić stan włączony, choć fizyczny przekaźnik cały czas pozostawał włączony. Powiadomienia opisują zgłoszone stany i żądania wyłączenia Velair. Aby potwierdzić fizyczne przełączenie, sprawdź odpowiedź urządzenia.

<a id="preconditioning-master-and-performance"></a>
## Nadrzędny termostat przygotowania i wydajność

[Nadrzędny termostat przygotowania](adaptive-preconditioning.pl.md#preconditioning-master) ogranicza początek przygotowania zależnych pomieszczeń. Wspólne zasilanie podąża natomiast za ich zapotrzebowaniem. Instalacja kotła z zaworami grzejnikowymi nie wymaga automatycznie nadrzędnego termostatu; Velair nie tworzy zależności między tymi ustawieniami.

Sterownik nasłuchuje skonfigurowanych encji i używa jednego zadania łączącego aktualizacje oraz najwyżej jednego timera na zasilanie. Nie odpytuje, nie zapisuje próbek temperatur i nie wymaga otwartej przeglądarki. Zwykłe zmiany temperatury bez istotnej zmiany sterowania nie wysyłają nowego pełnego obrazu panelu.
