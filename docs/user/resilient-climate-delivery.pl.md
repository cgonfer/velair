<a id="resilient-climate-delivery"></a>
# Niezawodne przekazywanie poleceń do urządzeń klimatycznych
<!-- velair-docs:start -->
Tłumaczenia: [Oryginał w języku angielskim](resilient-climate-delivery.md) · [Español](resilient-climate-delivery.es.md) · [Français](resilient-climate-delivery.fr.md) · [Deutsch](resilient-climate-delivery.de.md) · [Italiano](resilient-climate-delivery.it.md) · [Nederlands](resilient-climate-delivery.nl.md) · [Polski](resilient-climate-delivery.pl.md) · [Português (Brasil)](resilient-climate-delivery.pt-br.md) · [Português (Portugal)](resilient-climate-delivery.pt-pt.md) · [Русский](resilient-climate-delivery.ru.md) · [Status tłumaczeń](../translation-status.md)

<details>
<summary>Status tego tłumaczenia</summary>

| Informacja | Status |
| --- | --- |
| Wersja odniesienia | 1.9.3-beta.23 |
| Ostatnia synchronizacja | 2026-12-31 |
| Korekta językowa | Tłumaczenie wspomagane przez AI |
| Zgodność z oryginałem | Zgodne z aktualnym angielskim oryginałem. |

</details>

---
<!-- velair-docs:end -->

Gdy zarządzany termostat chwilowo traci połączenie, Velair pamięta, jakie ustawienia powinny obowiązywać zgodnie z harmonogramem.

Jeśli encja przechodzi w stan `unknown` lub `unavailable`, Velair czeka, aż Home Assistant ponownie zgłosi jej dostępność. Reaguje na zmiany stanu i nie odpytuje urządzenia. Po przywróceniu połączenia sprawdza, co powinno być aktywne *teraz*. Nie odtwarza polecenia, które obowiązywało przed utratą połączenia.

Przykładowo profil nieobecności mógł wymagać 17 °C, gdy termostat był niedostępny. Jeśli przed odzyskaniem połączenia wybierzesz tryb obecności, Velair ustali i przekaże aktualną temperaturę dla tego trybu, zamiast nieaktualnego polecenia 17 °C. Ta sama zasada dotyczy trybów, Wzmocnienia, Pauzy, Room Assist oraz wcześniejszego adaptacyjnego przygotowania temperatury.

<a id="automatic-delivery-retries"></a>
## Automatyczne ponawianie poleceń

W sekcji **Ustawienia → Urządzenia klimatyczne i grupy** rozwiń strefę sterowaną lokalnie. W części **Działanie** znajdziesz domyślnie włączoną opcję **Automatyczne ponawianie poleceń**. Wszystkie urządzenia w grupie pomieszczeń korzystają z jednego ustawienia.

Jeśli centrala sama umieszcza polecenia w kolejce, wyłącz tę opcję. Velair podejmie wtedy tylko jedną próbę dla każdego nowego żądania, nawet jeśli Home Assistant odrzuci wywołanie usługi. Po przyjęciu polecenia Velair czeka do 5 sekund na potwierdzenie i uwzględnia również późniejsze zgłoszenia. Wyłączenie tej opcji anuluje oczekujące ponowienia i pozwala zakończyć trwające wywołanie. Sam zapis ustawienia nie wysyła polecenia do urządzenia.

Jeżeli strefa była niedostępna przed pierwszą próbą, po odzyskaniu połączenia Velair wyśle aktualne polecenie. Gdy ponawianie jest wyłączone, przywrócenie połączenia po pierwszej próbie nie spowoduje ponownego wysłania tego polecenia. W grupie wysyłającej polecenia do wszystkich urządzeń Velair podejmuje próbę, gdy dostępne jest co najmniej jedno z nich. Przy wyłączonym ponawianiu urządzenia niedostępne w tej chwili nie otrzymają tego polecenia.

Gdy ponawianie jest włączone, a Home Assistant odrzuci wywołanie usługi lub urządzenie nadal zgłasza inną wartość docelową, Velair podejmuje najwyżej dwie dodatkowe próby w ramach tego samego żądania. Pierwszą podejmuje po około 2 sekundach, a drugą po kolejnych 10 sekundach. Po ostatnim przyjętym poleceniu Velair czeka 5 sekund na zgłoszenie wartości docelowej. Jeśli urządzenie wcześniej zgłosi żądaną wartość, Velair uzna polecenie za potwierdzone i nie będzie go ponawiać.

Odzyskiwanie jest niezależne dla każdej zarządzanej strefy. Jeśli kilka osobnych urządzeń zmienia blok jednocześnie, ponawiane jest tylko polecenie dla urządzenia, którego cel pozostaje inny. Pozostałe urządzenia nie czekają ani nie otrzymują ponownie swoich poleceń. Sprawdzenia korzystają ze stanów zgłaszanych przez Home Assistant i istniejących nasłuchów zmian stanu, bez okresowego odczytywania urządzenia.

Przed ponowieniem Velair ponownie sprawdza bieżący zamiar sterowania, w tym każdy nowy blok, Wzmocnienie lub pauzę. Nowszy zamiar albo zatrzymanie lub wyładowanie Velair anuluje nieaktualne oczekujące działania dla danego urządzenia. Diagnostyka pokazuje, czy potwierdzenie oczekuje, zostało uzyskane, uzyskano je po ponowieniu, czy nadal go brak. Usunięty cichy błąd pozostaje również w ograniczonej historii przekazywania poleceń.

Gdy ponawianie jest włączone i Velair nadal czeka na potwierdzenie lub kolejną próbę, po odzyskaniu połączenia zachowuje dotychczasowy termin potwierdzenia i liczbę pozostałych prób. W przeciwnym razie rozpoczyna nową serię prób dla bieżącej wartości docelowej. Zwykłe zgłoszenia stanu nie odnawiają limitu prób. Późniejsze zgłoszenie zgodne z żądaniem usuwa rozbieżność bez wysyłania kolejnego polecenia.

Podczas zatrzymywania lub ponownego uruchamiania Home Assistant Velair anuluje oczekujące zadania odzyskiwania i zegary potwierdzeń, nie czekając na niedostępne urządzenia.

Ręczne ustawienie temperatury jest jednorazowe. Velair nie zastosuje dawnej ręcznej temperatury dopiero po odzyskaniu połączenia z urządzeniem.

W przypadku opcji **Wyłącz i zezwól na korekty zewnętrzne** (`turn_off_once`) Velair również podejmuje tylko jedną próbę, nawet przy włączonym ponawianiu. Pauza strefy lub Profilu pozostaje aktywna, jeśli urządzenie było niedostępne. Po odzyskaniu połączenia Velair pomija polecenie wyłączenia, aby nie cofnąć późniejszej zmiany zewnętrznej.

Zdarzenie Velair oznaczające zastosowanie ustawień informuje, że Home Assistant zaakceptował całą sekwencję wywołań, w tym żądany tryb i obsługiwane opcje. Nie potwierdza, że fizyczne urządzenie osiągnęło temperaturę. Działanie urządzenia sprawdzaj w stanie encji klimatu i diagnostyce jego integracji.

Zasada ta obejmuje ogrzewanie, chłodzenie, pojedyncze temperatury docelowe, natywne zakresy `heat_cool`, wyłączanie oraz obsługiwane opcje wentylatora, presetu, kierunku nawiewu i wilgotności. Bloki zawierające wyłącznie opcje korzystają z tego samego mechanizmu przekazywania poleceń, bez ustawiania temperatury ani trybu HVAC. Wywołania wykonują się kolejno: jeśli późniejsze wywołanie zawiedzie, wcześniejsza opcja mogła już zostać zmieniona, ale Velair nie zgłosi zastosowania całego bloku.
