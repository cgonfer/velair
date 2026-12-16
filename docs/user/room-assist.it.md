<a id="room-assist"></a>
# Room Assist

<!-- velair-docs:start -->
Traduzioni: [Originale in inglese](room-assist.md) · [Español](room-assist.es.md) · [Français](room-assist.fr.md) · [Deutsch](room-assist.de.md) · [Italiano](room-assist.it.md) · [Nederlands](room-assist.nl.md) · [Polski](room-assist.pl.md) · [Português (Brasil)](room-assist.pt-br.md) · [Português (Portugal)](room-assist.pt-pt.md) · [Русский](room-assist.ru.md) · [Stato delle traduzioni](../translation-status.md)

<details>
<summary>Stato di questa traduzione</summary>

| Voce | Stato |
| --- | --- |
| Versione di riferimento | 1.9.3-beta.9 |
| Ultima sincronizzazione | 2026-12-06 |
| Revisione linguistica | Traduzione assistita dall’IA |
| Rispetto all’originale | Sincronizzata con l’originale inglese. |

</details>

---
<!-- velair-docs:end -->

Room Assist permette a Velair di usare un sensore separato di temperatura ambiente per un dispositivo gestito, continuando a controllare la vera entità `climate.*`.

Con un blocco **Solo temperatura**, Room Assist è sospeso mentre il dispositivo è spento. Non lo accende né ripristina una modalità HVAC precedente quando rimuove la correzione precedente. Dopo un’accensione esterna può assistere usando la modalità reale compatibile senza richiedere cambi di modalità. L’aggiornamento dell’obiettivo programmato da spento dipende comunque dall’integrazione climatica.

È utile per valvole termostatiche, valvole dei radiatori, termostati a parete o climatizzatori la cui lettura integrata non rappresenta la temperatura reale della stanza. Per esempio, una valvola accanto al radiatore può segnalare `22 °C` mentre il sensore ambiente segnala ancora `20.5 °C`.

Tutti i calcoli usano l’unità nativa Home Assistant dell’entità gestita. Gli esempi usano Celsius per leggibilità, ma gli stessi limiti di isteresi, correzione con segno, protezione dell’obiettivo programmato, ampiezza dell’intervallo, passo e limiti fisici si applicano direttamente in Fahrenheit. Per esempio, un errore ambiente di `4 °F` è una correzione di `4 °F`: non viene trattato come temperatura assoluta e non riceve l’offset Celsius-Fahrenheit.

Room Assist è locale e basato su eventi. Velair non interroga continuamente i sensori e non invia dati fuori da Home Assistant.

<a id="what-it-does"></a>
## Cosa fa

Velair mantiene l’obiettivo programmato come vero obiettivo dell’utente, ma corregge temporaneamente quello inviato all’entità climatica usando il sensore ambiente separato e la lettura del dispositivo.

Lo [Spegnimento dell’apparecchio](#equipment-shutdown) facoltativo consente alla stessa decisione di richiesta di spegnere un apparecchio compatibile e ripristinarne il modo programmato quando torna la richiesta. È disattivato per impostazione predefinita.

Per un obiettivo singolo in `heat` o `cool` fisso, una fascia di tolleranza diversa da zero crea due limiti di commutazione. Con la frenata **Predefinito**, Room Assist ricorda verso quale limite si dirige e cambia direzione solo quando il sensore ambiente separato raggiunge il limite opposto. Questo crea un vero ciclo di isteresi basato sul sensore esterno, anziché lasciare che quello interno avvii un nuovo ciclo vicino all’obiettivo centrale. Il delta massimo di assistenza limita la correzione con segno calcolata dal limite attivo. I livelli facoltativi di frenata riducono la richiesta con maggiore decisione; **Alto** inizia a ridurla all’obiettivo programmato anziché al limite di commutazione più lontano.

Gli obiettivi singoli `auto` e `heat_cool` e gli intervalli nativi `heat_cool` mantengono il comportamento neutro o di margine dell’intervallo. Velair non forza queste modalità ad alternare attivamente riscaldamento e raffrescamento attraverso un ciclo di isteresi a obiettivo singolo.

L’entità climatica resta l’attuatore. Velair non crea un’entità climatica virtuale e non aggira il firmware. Se termostato o valvola permettono il collegamento diretto di un sensore ambiente separato, questa opzione nativa del dispositivo resta normalmente la scelta preferibile.

Per due setpoint in `heat` o `cool` fisso, seleziona prima **Setpoint di riferimento** per dispositivo e modalità in **Impostazioni → Dispositivi e gruppi**. Scegli **Setpoint inferiore** o **Setpoint superiore** secondo il valore realmente usato; Velair non lo deduce dalla capacità di gestire intervalli. Il Precondizionamento adattivo condivide la selezione.

Room Assist usa il limite scelto come obiettivo fisso di riscaldamento o raffrescamento, inclusi il ciclo di isteresi a obiettivo singolo e la protezione dell’obiettivo programmato. Sposta entrambi i setpoint della stessa quantità, conservandone la distanza. Entrambi devono rispettare passo e limiti fisici del dispositivo, quindi l’altro limite può restringere la correzione disponibile. Le informazioni sui limiti fisici restano disponibili nel grafico e in **Dati tecnici**.

Con **Non configurato**, le coppie in modalità fissa vengono inviate invariate senza correzione di Room Assist. Gli intervalli `auto` restano non supportati; le bande native `heat_cool` conservano il loro comportamento. Le impostazioni salvate restano conservate. Cambiare riferimento o modalità elimina l’assistenza obsoleta senza ripristinare un vecchio obiettivo corretto sul nuovo intento.

<a id="setup"></a>
## Configurazione

1. Apri la scheda Room Assist.
2. Espandi il dispositivo da configurare.
3. In **Assistenza tramite sensore ambientale**, scegli **Sensore fisso** o **Per orario**, configura l’opzione scelta e salva ogni cambio di modalità.
4. Abilita l’assistenza con sensore ambiente.
5. Regola la banda morta di Room Assist per definire i limiti inferiore e superiore del riscaldamento o raffrescamento fisso intorno all’obiettivo singolo o al riferimento di intervallo scelto, oppure il margine neutro delle modalità automatiche a obiettivo singolo e delle bande native `heat_cool`.
6. Regola **Delta assistenza massimo** se il valore predefinito è troppo piccolo per la stanza o inferiore alla differenza di obiettivo necessaria al termostato per interrompere riscaldamento o raffrescamento.
7. Scegli facoltativamente **Frenata: Moderato** o **Alto** per ridurre la richiesta con maggiore decisione. Questi livelli richiedono una fascia di tolleranza Room Assist maggiore di zero. **Predefinito** mantiene il comportamento esistente.
8. Imposta facoltativamente **Margine minimo di richiesta** se le piccole correzioni non fanno reagire il termostato. **Margine minimo di ritiro** inizialmente lo segue; inserisci un valore separato oppure scegli **Usa margine di richiesta** per ripristinare l’ereditarietà. Entrambi devono rientrare nel Delta assistenza massimo. Lascia la richiesta a `0` e il ritiro ereditato per mantenere il comportamento esistente.
9. Abilita facoltativamente **Limita la temperatura impostata all’obiettivo programmato** per riscaldamento o raffreddamento fisso. Impedisce alla temperatura assistita finale di scendere sotto l’obiettivo programmato di riscaldamento o superare quello di raffreddamento. È disattivato per impostazione predefinita.
10. Regola **Ritardo aggiornamento** se gli aggiornamenti del sensore sembrano troppo lenti o troppo frequenti.
11. Espandi facoltativamente **Spegnimento dell’apparecchio** e attiva **Spegni l’apparecchio quando termina la richiesta**. Configura **Tempo minimo di accensione** e **Tempo minimo di spegnimento** per i cambi di modo comandati; entrambi valgono `0` secondi per impostazione predefinita.

Viene mostrata solo l’opzione selezionata. Quando **Sensore fisso** è già la modalità salvata, cambiarne il sensore viene salvato immediatamente. Passare da **Sensore fisso** a **Per orario**, o viceversa, modifica una bozza: **Salva** applica la modalità e le relative impostazioni, mentre **Annulla** ripristina la configurazione salvata. Il sensore fisso e la programmazione salvata vengono conservati durante il cambio; non si attivano entrambi contemporaneamente.


<a id="understand-and-try"></a>
### Comprendi e prova

Le impostazioni sono raggruppate per scopo e tutti i gruppi iniziano chiusi: espandi quelli necessari. **Quando richiedere e ritirare** contiene banda e frenata. **Risposta del termostato** contiene entrambi i margini minimi e il Delta assistenza massimo. **Protezione e aggiornamenti** contiene il limite dell’obiettivo programmato e il ritardo di aggiornamento. I gruppi chiusi riepilogano i valori salvati, inclusi ritiro ereditato e limite obiettivo attivo. I controlli normali salvano ancora appena modificati. Le spiegazioni lunghe restano nei pulsanti di aiuto anziché occupare stabilmente la configurazione. **Spegnimento dell’apparecchio** contiene l’azione Spento facoltativa e i relativi tempi minimi di modo.

Scegli **Comprendi e prova**, oppure **Vedi effetto** nell’aiuto di un campo, per aprire una prova indipendente. Il grafico viene prima. Le domande sottostanti spiegano le regolazioni e ne mostrano i controlli; aprire una domanda non sceglie valori. L’accesso generale parte con le domande chiuse; **Vedi effetto** apre quella del campo. Ogni domanda offre un modo per confrontare le modifiche e le descrizioni spiegano i controlli. Un messaggio informativo sopra il grafico segue il passo selezionato senza coprirlo. L’avviso visibile chiarisce che non vengono inviati comandi e che la preparazione temporanea è esclusa. **Stanza**, **Obiettivo**, **Dispositivo** e **Impostata** usano gli stessi nomi del grafico dal vivo. Qui Impostata è una richiesta di esempio calcolata, mai una prova di invio. Il messaggio distingue tale temperatura del dispositivo dalla lettura della stanza alla quale la richiesta si ferma o riprende.

1. Scegli il modo fisso Riscaldamento o Raffreddamento dell’esempio. Sono supportati obiettivi singoli e intervalli fissi con un riferimento configurato. Auto e Caldo/Freddo nativo restano configurabili ma non sono riprodotti qui.
2. Apri una domanda e modifica i valori di prova. I controlli collegati appaiono insieme, per esempio margine di richiesta e correzione massima. Un ritiro pari a zero resta indipendente; **Usa margine di richiesta** ripristina l’ereditarietà. Un confronto compatto accanto ai controlli rende il risultato accessibile su mobile. La spiegazione segue l’impostazione modificata o scelta esplicitamente; passare a un altro campo con Tab non gli attribuisce la modifica precedente. Con più modifiche in sospeso, Attuale/Prova confronta l’intera prova. **Vedi dove cambia** naviga i risultati in cache senza modificare valori né richiedere un’altra anteprima. Un’impostazione non deve cambiare ogni campione: passi, limiti e fase del dispositivo possono assorbirne l’effetto.
3. Alterna **Attuale** e **Prova** allo stesso passo. Riproduci, metti in pausa o avanza/arretra per passi. La riproduzione muove il grafico con fluidità fra campioni calcolati; la pausa blocca l’intera transizione visibile, inclusi indicatori, collegamenti e dimensioni dei cerchi. L’altezza riservata impedisce alle etichette sovrapposte di spostare i controlli. Il grafico indica **Esempio** e **Impostata**: sono richieste calcolate, non comandi inviati. Passi, limiti fisici e protezioni possono assorbire una modifica. In pausa, **Impostata** mantiene il nome e identifica l’ultimo valore calcolato del dispositivo con una spiegazione separata; non è un comando interpolato. L’indicatore Stanza mostra la lettura bloccata. Modificare la regolazione conserva quella lettura e il tratto di andata o ritorno del ciclo. Entrambe le varianti ricalcolano la propria cronologia delle fasi a quella temperatura, senza sostituirla con il vecchio numero del campione. Cambiare banda aggiorna tratteggio e legenda anche se la frenata Alto continua a ritirare all’obiettivo.
4. Espandi **Dati e dettagli dell’esempio** per esaminare o modificare obiettivo e lettura interna. I valori reali disponibili inizializzano l’esempio; quelli forniti sono segnalati se mancava una lettura. Non si applicano mai alla programmazione reale né al modo del dispositivo. I dettagli del grafico, i dati tecnici e le scorciatoie alle fasi del ciclo sono sempre disponibili. Cambiare modo, obiettivo o lettura interna avvia un nuovo ciclo. Gli intervalli devono mantenere un’ampiezza positiva realizzabile con passi e limiti del dispositivo. I valori incompatibili vengono rifiutati senza restringere silenziosamente la banda. Correggili nei dati dell’esempio: restano dopo un errore e il grafico precedente viene indicato come ultimo esempio calcolato.
5. Controlla le colonne allineate **Attuale** e **Prova** in **Modifiche da applicare**, poi scegli **Applica modifiche** oppure scarta la prova. Vengono salvate solo le impostazioni Room Assist modificate. Se cambiano configurazione, titolarità del controllo, capacità o unità, aggiorna e verifica l’esempio prima di applicare. Una richiesta fallita conserva la bozza per correggerla o riprovare.

Fai clic fuori dalla finestra, usa il pulsante di chiusura, Escape o **Scarta** per uscire. Se le impostazioni Room Assist differiscono da quelle salvate, conferma prima di scartarle; annullare mantiene la prova aperta. Modifiche a letture illustrative, modo dell’esempio e riproduzione non richiedono conferma. La finestra resta aperta mentre **Applica modifiche** salva.

Le letture della stanza seguono un percorso illustrativo di andata e ritorno; quella interna resta bloccata se non modificata. L’esempio non prevede evoluzione della stanza, inerzia termica o tempo di riscaldamento/raffreddamento. Mostra regolazione normale senza supplemento temporaneo di preparazione. Alto usa i passi già configurati in Impostazioni; la sua profondità non è una seconda impostazione modificabile nella prova.

Il ritardo di aggiornamento ha una sequenza virtuale separata di eventi. La prima lettura apre la finestra; le successive aggiornano i dati senza prolungarne la scadenza. Velair usa attualmente il ritardo minimo fra i candidati Room Assist attivi. L’esempio mostra ritardo configurato ed effettivo quando un’altra zona lo riduce. I secondi virtuali descrivono quella finestra, non una previsione termica. Visitare gli eventi mantiene la posizione in pausa del ciclo. **Torna al ciclo**, oppure chiudere la domanda del ritardo, ripristina tale posizione e conserva le impostazioni di prova. Il ritardo cambia i tempi di aggiornamento, non la banda spaziale di controllo.

Riproduzione, pausa e ripresa riutilizzano i risultati senza richieste di anteprima. La pausa cattura subito l’illustrazione senza sostituirla con un campione calcolato precedente o successivo. Una modifica valuta la lettura bloccata della stanza tramite l’anteprima in sola lettura. I cerchi completi cambiano dimensione con fluidità quando le temperature coincidono o si separano; il grafico dal vivo conserva gli indicatori esistenti. Il movimento visivo non interpola nuove decisioni: le richieste numeriche restano i valori dei campioni calcolati. La riproduzione si ferma temporaneamente quando la pagina è nascosta e termina alla chiusura; con movimento ridotto puoi navigare senza riproduzione automatica. La navigazione esplicita fra le viste del grafico riporta l’illustrazione bloccata al suo campione calcolato. Esplorare non invia mai comandi climatici, non salva configurazione, non cambia la fase reale e non aggiunge osservazioni di apprendimento.

<a id="optional-braking"></a>

### Frenata facoltativa

La frenata modifica il setpoint inviato al dispositivo mantenendo la temperatura programmata come obiettivo reale della stanza. È disponibile in **Riscaldamento** e **Raffreddamento** fissi, anche per dispositivi a due setpoint con un riferimento configurato. Non modifica le modalità automatiche a obiettivo singolo né le fasce native `heat_cool`.

**T** è l’obiettivo programmato, **H** la fascia di tolleranza Room Assist e **S** il passo effettivo del setpoint del dispositivo:

| Frenata | Riscaldamento: ridurre la richiesta | Riscaldamento: richiedere nuovamente calore | Raffreddamento: ridurre la richiesta | Raffreddamento: richiedere nuovamente freddo |
| --- | --- | --- | --- | --- |
| Predefinito | Comportamento esistente | Comportamento esistente | Comportamento esistente | Comportamento esistente |
| Moderato | A T + H | A T − H | A T − H | A T + H |
| Alto | A T | A T − H | A T | A T + H |

Durante la riduzione della richiesta, **Moderato** limita il setpoint di riscaldamento a un massimo di **T − S**, oppure quello di raffreddamento a un minimo di **T + S**. **Alto** usa **due passi** per impostazione predefinita. Se il calcolo esistente riduce già maggiormente la richiesta, Velair mantiene quel risultato più incisivo. Sono limiti fissi finché la frenata è attiva: ogni aggiornamento del sensore non aggiunge o sottrae un altro passo.

Per modificare l’intensità della frenata Alto in una zona, apri **Impostazioni → Dispositivi e gruppi** e imposta **Passi di frenata Alto** per quel dispositivo o gruppo. L’impostazione accetta numeri interi da `2` a `10` e mostra la differenza di temperatura equivalente usando il passo effettivo del setpoint del dispositivo e la sua unità attuale. Viene salvata indipendentemente per ogni zona e si applica solo quando **Alto** è selezionato in Room Assist. **Predefinito** e **Moderato** non usano questa impostazione.

Per esempio, `3` passi da `0.5 °C` equivalgono a una differenza di `1.5 °C`. Tre passi da `1 °F` equivalgono a `3 °F`. Il numero di passi non è una temperatura e non cambia durante la conversione Celsius/Fahrenheit; la differenza equivalente segue il passo effettivo del dispositivo. Room Assist conserva il selettore esistente e mostra il numero configurato e la differenza equivalente.

Per esempio, con obiettivo di riscaldamento `20.5 °C`, tolleranza `0.5 °C` e passo del dispositivo `0.5 °C`:

- **Moderato** riduce la richiesta a `21 °C`, con un setpoint del dispositivo non superiore a `20 °C`.
- **Alto**, con i due passi predefiniti, riduce la richiesta a `20.5 °C`, con un setpoint non superiore a `19.5 °C`.
- Con **Passi di frenata Alto** impostato su `3`, Alto continua a ridurre la richiesta a `20.5 °C`, ma il setpoint del dispositivo non supera `19 °C`.
- Entrambi richiedono nuovamente calore quando il sensore esterno raggiunge `20 °C`.

Cambiare il numero di passi di Alto modifica il limite del setpoint, non le temperature di riduzione o riattivazione della richiesta. In raffreddamento, il limite corrispondente si trova sopra l’obiettivo programmato anziché sotto. È una regolazione fissa: non aumenta progressivamente mentre la stanza rimane fuori dalla fascia.

Prima della riduzione, il calcolo di assistenza esistente rimane invariato. La frenata resta attiva fino al limite di riattivazione, anche quando la stanza attraversa l’obiettivo centrale. Se l’assistenza si avvia o riparte con la stanza già nella fascia, mantiene l’inizializzazione prudente esistente senza avviare intenzionalmente un ciclo di climatizzazione.

Lo stato in tempo reale mostra le temperature effettive di riduzione e riattivazione. Il grafico mantiene visibile la fascia nominale e distingue le soglie effettive di frenata. La richiesta dell’alimentazione condivisa segue la stessa fase confermata.

Disattiva **Spegnimento dell’apparecchio** prima di impostare la banda morta a zero. Scegli **Predefinito** prima di portare la tolleranza a zero. Il livello salvato viene conservato quando la modalità o il riferimento di temperatura attuali non consentono di usarlo; lo stato spiega perché la frenata aggiuntiva non è attiva. Combinazioni salvate non valide sospendono la frenata aggiuntiva senza modificare silenziosamente la tolleranza.

I setpoint fisici minimo e massimo possono limitare la frenata disponibile. Con due setpoint si sposta l’intera coppia e ciascun limite può restringere lo spostamento. **Dati tecnici** distingue il risultato richiesto da quello applicato e il grafico identifica il limite raggiunto.

La frenata riduce la richiesta di riscaldamento o raffreddamento; non conferma l’arresto di valvola, compressore o termostato. Il controllo del dispositivo, i tempi minimi di funzionamento e l’inerzia termica possono comunque causare un superamento. Questa impostazione non apprende i cicli e non riduce la richiesta prima dell’obiettivo programmato. Verificala con cicli reali prima di affidarti a un livello per una stanza specifica.

<a id="equipment-shutdown"></a>

### Spegnimento dell’apparecchio

**Spegni l’apparecchio quando termina la richiesta** cambia l’azione sulle soglie esistenti di Room Assist. Non crea un’altra isteresi né cambia le soglie Predefinito, Moderato o Alto. Senza l’opzione, il ritiro modifica la temperatura impostata come prima. Attivandola, Room Assist può inviare `off` e poi ripristinare il modo **Riscaldamento** o **Raffreddamento** e l’obiettivo attualmente programmati.

Servono un sensore esterno della stanza valido, una banda morta Room Assist positiva, un blocco esplicito Riscaldamento o Raffreddamento e un apparecchio che dichiari `off`. Gli intervalli a modo fisso usano il **Setpoint di riferimento** configurato. **Solo temperatura**, **Mantieni la modalità corrente**, modi automatici e intervalli bidirezionali nativi conservano il comportamento esistente. I valori salvati restano quando un blocco o dispositivo non può usarli; lo stato ne spiega il motivo.

Per esempio, con Riscaldamento a `21 °C`, banda morta di `1 °C` e frenata Alto, Room Assist ritira la richiesta a `21 °C` e richiede nuovamente calore a `20 °C`. Lo Spegnimento dell’apparecchio usa gli stessi limiti per richiedere Spento e Riscaldamento. L’obiettivo della stanza resta `21 °C` mentre l’apparecchio è spento. In raffreddamento la direzione delle temperature si inverte.

**Tempo minimo di accensione** e **Tempo minimo di spegnimento** accettano secondi interi da `0` a `86400`. Entrambi sono `0` per impostazione predefinita, disattivando l’attesa corrispondente. Il minimo di accensione rinvia soltanto uno spegnimento dovuto alla temperatura; nel frattempo resta attivo il ritiro tramite temperatura impostata. Un blocco esplicito Spento o la presa di controllo manuale hanno sempre priorità. Il minimo di spegnimento protegge un nuovo avvio automatico, inclusi ripristino nativo, Incremento e blocchi successivi. Cambiare un valore ricalcola la protezione residua dalla transizione di modo originale; non ricomincia un conteggio completo a ogni lettura.

Se il sensore della stanza diventa indisponibile, Velair sospende questa regolazione e ripristina modo e obiettivo attualmente programmati quando la protezione all’avvio lo consente. Dopo l’accettazione del ripristino, il [Controllo alimentazione](shared-climate-supply.it.md#equipment-shutdown) può tornare a usare temperatura impostata e lettura native. Se l’apparecchio nasconde la temperatura interna da spento, il sensore esterno può ancora determinare il ritorno della richiesta; l’obiettivo programmato viene ripristinato prima di riprendere la correzione normale con letture valide.

Disattivare l’opzione conserva i tempi salvati e ogni protezione all’avvio già in corso. Riavviare Home Assistant rispetta l’impostazione esistente per applicare la programmazione attiva all’avvio. Velair non conserva un vecchio obiettivo o una fase di isteresi da ripetere. Ricostruisce la protezione del modo dallo stato disponibile e attende l’intero intervallo se l’età della transizione è incerta.

Il grafico mantiene le soglie di arresto e ripresa e aggiunge azione di spegnimento/riattivazione richiesta, modo, motivo dell’attesa e orario consentito. Una temperatura impostata conservata da spento è un contesto, non una richiesta di funzionamento. Gli stati dell’Alimentazione sono separati perché un’altra stanza può mantenere accesa la sorgente condivisa. **Comprendi e prova** mostra la stessa azione e una sequenza temporale illustrativa separata: i campioni del percorso termico non indicano tempo trascorso. Grafico, chiamate accettate e modi riportati non dimostrano funzionamento fisico di compressore o valvola; i tempi minimi proteggono cambi di modo comandati.

Room Assist commuta il `climate` gestito, non un interruttore separato. L’interruttore dell’Alimentazione deve azionare una sorgente condivisa distinta, non una seconda via di spegnimento dello stesso apparecchio. Vedi [Spegnimento dell’apparecchio e alimentazione condivisa](shared-climate-supply.it.md#equipment-shutdown) per la coordinazione dei tempi.

Le esportazioni portabili usano il modello **33** per conservare margini separati di richiesta e ritiro, limite facoltativo dell’obiettivo programmato, passi di frenata Alto, livello di frenata e scostamenti di preparazione. Le importazioni precedenti compatibili senza un numero di passi Alto usano `2`. Conserva un backup della versione precedente se devi tornare indietro; le vecchie versioni di Velair non possono importare esportazioni del modello 33. Conservano anche lo Spegnimento dell’apparecchio e i suoi tempi. Le importazioni precedenti compatibili prive di queste impostazioni lo lasciano disattivato con entrambi i tempi minimi a `0`.

<a id="minimum-control-margin"></a>

### Margine minimo di controllo

Alcuni termostati richiedono uno scarto considerevole tra temperatura interna e temperatura impostata prima di rispondere. Un sensore sul radiatore può leggere diversi gradi più della stanza mentre quello esterno richiede ancora calore. **Margine minimo di richiesta** chiede almeno tale scarto durante la richiesta di riscaldamento o raffreddamento. **Margine minimo di ritiro** rafforza la correzione opposta durante il ritiro. La richiesta vale `0` per impostazione predefinita; il ritiro la segue finché non inserisci un numero separato. Il comportamento predefinito non cambia, inclusi gli aggiornamenti da client precedenti.

Queste impostazioni hanno scopi diversi:

| Impostazione | Scopo |
| --- | --- |
| Banda morta di Room Assist | Determina la fascia di commutazione o neutra del sensore esterno della stanza. |
| Margine minimo di richiesta | Rafforza una richiesta rispetto alla lettura interna del termostato. |
| Margine minimo di ritiro | Rafforza il ritiro; inizialmente segue il margine di richiesta. |
| Delta assistenza massimo | Limita tale correzione; aumentare soltanto il massimo non richiede una correzione maggiore. |
| Frenata | Modifica le soglie di riduzione della richiesta e aggiunge una protezione dell’obiettivo programmato. |

Entrambi i margini ammettono `0–10 °C` (`0–18 °F`) e non possono superare il Delta assistenza massimo. Se le impostazioni non sono compatibili, Velair chiede di aumentare prima il massimo oppure ridurre il margine. Non modifica automaticamente nessuno dei due valori. Gli incrementi del campo seguono il passo effettivo del setpoint del dispositivo.

Room Assist confronta prima la normale temperatura impostata arrotondata con la lettura interna del dispositivo. Se lo scarto raggiunge già il minimo scelto nella direzione richiesta e rispetta il massimo, la mantiene. Il minimo non viene aggiunto a una correzione già sufficiente.

Con un passo effettivo di `0.5 °C`:

| Lettura interna | Temperatura impostata ordinaria | Minimo | Risultato prima delle protezioni successive |
| --- | --- | --- | --- |
| `22 °C` | `23.5 °C` | `0.5 °C` verso l’alto | Mantiene `23.5 °C`: lo scarto è già `1.5 °C`. |
| `22.2 °C` | `22.5 °C` | `0.5 °C` verso l’alto | Usa `23 °C`: `22.5 °C` fornisce solo `0.3 °C`. |
| `22.3 °C` | `22 °C` | `0.5 °C` verso il basso | Usa `21.5 °C`: `22 °C` fornisce solo `0.3 °C`. |

Verso l’alto corrisponde a richiedere calore o ritirare raffreddamento; verso il basso a richiedere raffreddamento o ritirare calore. Il confronto usa la lettura interna comunicata, senza arrotondarla prima al passo della temperatura impostata.

Un minimo positivo mantiene anche la protezione esistente della correzione massima. Per esempio, ritirando calore con lettura interna `21.4 °C`, una normale temperatura impostata di `20.5 °C` dista `0.9 °C`. Con massimo `0.6 °C` e minimo `0.1 °C`, usa `21 °C` per rispettare il massimo. Un minimo zero mantiene calcolo e arrotondamento precedenti. Nessuno dei minimi cambia la banda di commutazione della stanza.

Per esempio, configura un obiettivo di riscaldamento di `19.5 °C`, una banda morta di `±0.3 °C`, la frenata **Predefinito** e sia il margine sia il massimo a `10 °C`. Con una lettura interna di `21.5 °C` e un passo compatibile di `0.5 °C`:

| Sensore esterno della stanza | Fase Room Assist | Setpoint richiesto al dispositivo |
| --- | --- | --- |
| A `19.2 °C` o meno | Richiedere calore verso `19.8 °C` | `31.5 °C`: lettura interna + 10 |
| Sale attraverso la fascia | Continuare a richiedere calore | Lettura interna attuale + 10 |
| Raggiunge `19.8 °C` | Ridurre la richiesta di calore fino a `19.2 °C` | `11.5 °C`: lettura interna − 10 |

La lettura interna può cambiare, quindi le richieste successive usano il suo valore attuale. L’obiettivo della stanza rimane `19.5 °C`; le grandi variazioni del setpoint del dispositivo non ampliano la fascia di comfort della stanza. La frenata Moderato o Alto conserva le proprie soglie di arresto e ripresa e mantiene un risultato esistente che riduce maggiormente la richiesta.

Il raffreddamento fisso funziona in senso opposto. Con un obiettivo di `24 °C`, banda morta di `±0.3 °C`, lettura interna di `26 °C` e margine/massimo di `10 °C`, Room Assist richiede `16 °C` mentre serve raffreddare e `36 °C` quando la stanza raggiunge `23.7 °C`, prima di applicare i limiti del dispositivo. Il raffreddamento riprende a `24.3 °C`. Con banda morta zero e nessuna fase conservata, si rafforzano solo le correzioni non nulle; l’uguaglianza rimane neutra.

Le modalità automatiche a obiettivo singolo e gli intervalli nativi **Riscaldamento/raffreddamento** rafforzano solo le richieste attive di riscaldamento o raffreddamento. All’interno della fascia neutra della stanza mantengono il comportamento di mantenimento esistente. Abbassare molto un setpoint per fermare il riscaldamento potrebbe altrimenti avviare il raffreddamento su un dispositivo bidirezionale. Per gli intervalli nativi, entrambi i limiti si spostano insieme e mantengono la separazione originale. Le coppie in modalità fissa usano il riferimento di setpoint configurato; le configurazioni di intervallo non supportate restano tali.

Il passo e i limiti fisici possono impedire di raggiungere il margine richiesto. Per esempio, con lettura interna di `21.7 °C`, margine/massimo di `10 °C` e una griglia di `0.5 °C`, non esiste un punto valido esattamente a `10 °C` di distanza. Velair sceglie una correzione valida entro il massimo quando possibile e segnala che il passo limita il margine. Con due setpoint, preservare l’ampiezza dell’intervallo può limitare ulteriormente lo spostamento. La spiegazione in tempo reale e i **Dati tecnici** identificano un margine attivo o limitato.

La protezione dell’obiettivo programmato, la frenata e gli scostamenti temporanei di preparazione possono produrre uno spostamento finale superiore al Delta assistenza massimo. Questa impostazione limita la correzione Room Assist, non ogni protezione o incremento temporaneo applicato in seguito. Durante la preparazione, il margine ne segue la direzione attuale prima dell’aggiunta dell’incremento.

Questa funzione richiede una differenza di setpoint. Non conferma l’apertura fisica della valvola, il funzionamento del compressore né un arresto immediato. Usa il margine più basso che funziona con il tuo dispositivo e verifica cicli reali completi di riscaldamento o raffreddamento.

Impostare il ritiro a `0` elimina solo il suo rinforzo minimo. La normale correzione con segno e la frenata scelta restano applicabili. Per esempio, con obiettivo di riscaldamento `20 °C`, stanza `21 °C`, dispositivo `20 °C`, banda zero e frenata Predefinito, Room Assist può ancora richiedere `19 °C`. In raffreddamento, obiettivo `24 °C`, stanza `23 °C` e dispositivo `24 °C` possono richiedere `25 °C`. Scegli **Usa margine di richiesta** per eliminare la personalizzazione anziché copiare il valore corrente: le modifiche future alla richiesta influenzeranno anche il ritiro.

<a id="optional-scheduled-target-limit"></a>
### Limite facoltativo dell’obiettivo programmato

**Limita la temperatura impostata all’obiettivo programmato** aggiunge una protezione finale all’uscita di Room Assist. In riscaldamento non consente una temperatura impostata sotto l’obiettivo nominale programmato; in raffreddamento non ne consente una superiore. Gli esempi precedenti inviano quindi almeno `20 °C` in riscaldamento e al massimo `24 °C` in raffreddamento. Un obiettivo di riscaldamento fuori griglia usa il primo passo valido superiore; in raffreddamento il primo inferiore. Gli intervalli in modo fisso usano il riferimento configurato e spostano insieme entrambi i limiti, mantenendo l’ampiezza realizzabile. Se nessun obiettivo valido rispetta passi e limiti fisici, viene mostrato l’errore di invio esistente anziché oltrepassare il confine.

La protezione interviene dopo correzione normale, margini minimi, frenata e supplementi di preparazione. Può sostituire una temperatura di frenata Moderato o Alto senza cambiare le soglie di arresto/ripresa della stanza. Il Delta assistenza massimo limita ancora la correzione precedente; la protezione finale può superarlo. Grafico e dati tecnici mostrano la richiesta finale e spiegano una richiesta di frenata intercettata. Il supplemento effettivo di preparazione può essere assorbito in parte o completamente; base più supplemento effettivo resta uguale alla richiesta finale.

L’impostazione resta salvata ma inattiva per modi automatici, bande native Caldo/Freddo o quando Room Assist non è applicabile; lo stato ne spiega il motivo. Mantieni e Solo temperatura la usano quando il modo effettivo è riscaldamento o raffreddamento fisso. Nuovi blocchi programmati, Profili e ordini espliciti possono ancora cambiare l’obiettivo nominale. L’alimentazione climatica condivisa continua a usare richiesta e soglie esistenti della stanza, indipendentemente da questa protezione finale della temperatura impostata.

<a id="optional-sensor-schedule-beta"></a>

### Programmazione facoltativa dei sensori (beta)

Room Assist può usare riferimenti di temperatura diversi durante la settimana senza modificare programmazioni di temperatura, profili o modalità. Scegli **Per orario** in **Assistenza tramite sensore ambientale** per configurarli. Scegli **Sensore fisso** per tornare al sensore ambiente fisso.

Scegli un riferimento predefinito e aggiungi fasce con giorni della settimana, orari di inizio e fine e un riferimento. Salva l’intera bozza per applicarla; Annulla scarta le modifiche. I riferimenti possono essere sensori di temperatura disponibili in Home Assistant o la temperatura propria del dispositivo di climatizzazione. Al di fuori delle fasce si applica il riferimento predefinito. Le fasce possono attraversare la mezzanotte e appartengono ai giorni di inizio selezionati; le sovrapposizioni vengono rifiutate. L’ora di inizio è inclusa e quella di fine è esclusa. Gli orari seguono il fuso orario configurato in Home Assistant.

Per esempio, scegli **Nessuna correzione Room Assist** come riferimento predefinito e un sensore dello studio dalle 08:00 alle 17:00, dal lunedì al venerdì. Le tue programmazioni di temperatura estate/inverno continuano a determinare la temperatura desiderata. Durante l’orario di lavoro, Room Assist calcola le correzioni usando il sensore dello studio. Negli altri orari, Velair invia il normale obiettivo programmato e il termostato regola usando il proprio riferimento. Questo non modifica il sensore fisico usato internamente dal firmware del dispositivo.

L’unico interruttore di Room Assist controlla se l’assistenza è attiva. Disattivarlo conserva entrambe le configurazioni salvate. Scegliere **Sensore fisso** e salvare ripristina il sensore ambiente fisso conservato. Se un riferimento esterno non è disponibile, Velair sospende la correzione e usa il normale obiettivo programmato quando detiene il controllo automatico; non sceglie silenziosamente un’altra stanza e non riutilizza una vecchia lettura. L’assistenza riprende quando quel riferimento torna utilizzabile.

I cambi di riferimento non sottraggono il controllo alla regolazione manuale, al Boost o alle pause. Quando riprende il controllo automatico, Velair usa il riferimento valido in quel momento. Nei gruppi stanza, la temperatura propria del dispositivo indica il riferimento di temperatura configurato per il gruppo.

**Limitazione della beta:** un riferimento cambia esattamente all’ora programmata. Il precondizionamento adattivo non avvia un obiettivo anticipato attraverso un cambio di riferimento; ricalcola dopo la transizione. Cambiare stanza non richiede di preparare prima la stanza successiva. Le osservazioni di apprendimento vengono associate alla propria fonte di temperatura, così un salto di lettura tra stanze non viene interpretato come riscaldamento o raffreddamento.

Tutte le letture esterne selezionate devono essere disponibili indipendentemente in Home Assistant. Per Nest, una configurazione che usa l’integrazione ufficiale per il termostato e un’altra integrazione per un sensore remoto richiede prove nell’installazione. Mantieni fisso il riferimento proprio di Nest se vuoi usare la lettura del termostato come riferimento stabile di una stanza. Velair non seleziona il sensore attivo interno di Nest. Un sistema HVAC condiviso continua a influire su tutte le stanze che serve; scegliere un riferimento non crea zone fisiche indipendenti.

<a id="room-groups"></a>
### Gruppi stanza

Scegli il gruppo in Room Assist e usa gli stessi controlli di sensore, abilitazione, banda morta, correzione massima e aggiornamento. La temperatura propria del gruppo proviene dal membro scelto in **Gruppi stanza → Riferimento di temperatura**; il sensore esterno facoltativo si configura qui. Disabilitare o rimuovere Room Assist riporta la misura effettiva a quel membro.

Il gruppo ha una configurazione e una correzione condivise, non un controllore indipendente per membro. Velair conserva l’obiettivo programmato e invia il comando assistito secondo la modalità di invio del gruppo: tutti i membri per impostazione predefinita, oppure il destinatario esplicito quando l’impianto propaga già i comandi. I controlli di capacità, passo e limiti si applicano ai destinatari reali. I membri restano visibili individualmente nella Panoramica.

L’assistenza con sensore ambiente non richiede il precondizionamento adattivo. Può operare sui normali blocchi e su quelli avviati anticipatamente dal precondizionamento adattivo.

Un blocco di temperatura con **Mantieni la modalità corrente** applica comunque il proprio obiettivo. Room Assist usa la modalità realmente attiva; se il dispositivo è spento, Velair lo avvia in una modalità compatibile supportata. **Mantieni la modalità corrente** non significa «mantieni invariato l’obiettivo del termostato» per un blocco di temperatura. Un blocco di sole opzioni non ha obiettivo, quindi Room Assist non interviene.

Il ritardo di aggiornamento è il debounce applicato dopo una variazione del sensore ambiente o della temperatura del dispositivo. Il valore predefinito è `20` secondi. Imposta `0` per il ricalcolo immediato o fino a `300` secondi per raggruppare aggiornamenti frequenti.

La fascia di tolleranza Room Assist è indipendente dal delta minimo del precondizionamento adattivo. Il valore predefinito è `0.3 °C` o `1 °F`, accetta `0` per disabilitarla ed è configurabile a passi di `0.1` gradi fino a `5 °C` o `9 °F`. Salvarla durante l’assistenza aggiorna subito l’obiettivo assistito.

Il grafico in tempo reale disegna la tolleranza nominale come una sottile striscia tratteggiata subito sopra l'asse della temperatura, con una legenda corrispondente sotto. Le soglie effettive di arresto e ripresa provengono dallo stato di controllo confermato: **Alto** può quindi interrompere la richiesta all'obiettivo mentre l'intera striscia nominale resta visibile. Per le modalità automatiche a obiettivo singolo rappresenta il margine neutro. Gli intervalli nativi `heat_cool` tratteggiano solo i margini esterni accanto alla fascia nominale, con la legenda **Margine esterno**. Con tolleranza zero non si disegna un'area tratteggiata; la legenda mostra il margine zero configurato. Questi indicatori descrivono limiti configurati, non l'andamento del sensore. Nascondere `show_room_assist_deadband` in una scheda Lovelace Room Assist nasconde insieme impostazione, striscia e legenda.

Aggiornando da una versione in cui Room Assist condivideva il delta minimo del precondizionamento adattivo, Velair copia una volta il valore esistente nella nuova tolleranza Room Assist. Preserva l’ampiezza già configurata, incluso un valore storico non allineato al nuovo passo di input di 0,1 gradi; `heat` e `cool` fissi usano poi quel valore nel ciclo di isteresi descritto sotto. Dopo la migrazione le impostazioni sono indipendenti: modificarne una non cambia l’altra. Una zona nuova o ripristinata usa il valore predefinito legato all’unità indicato sopra.

<a id="understanding-the-live-status"></a>
## Comprendere lo stato in tempo reale

La scheda Room Assist indica cosa può fare attualmente Velair per ogni dispositivo, anziché richiedere di dedurlo dall’obiettivo del termostato:

| Stato | Significato |
| --- | --- |
| **Non configurato** | Nessun sensore ambiente separato selezionato. |
| **Disabilitato** | È salvato un sensore ambiente, ma Room Assist è spento. |
| **Inattivo** | È abilitato, ma non c’è un blocco di temperatura compatibile attivo o un calcolo utilizzabile. |
| **Pronto** | Velair ha letture e obiettivo necessari, ma non ha ancora applicato un obiettivo assistito. |
| **Assistenza attiva** | Velair ha applicato un obiettivo temporaneo corretto o un intervallo spostato. |
| **Mantenimento** | Room Assist mantiene neutro un obiettivo singolo automatico, mantiene un intervallo nativo `heat_cool` o la protezione mantiene l’obiettivo sul lato sicuro. Un ciclo fisso `heat` o `cool` può restare in **Assistenza attiva** attraversando la fascia di tolleranza. |
| **Bloccato** | Pausa, incremento, stato manuale o altro stato del pianificatore ha la priorità. |
| **Non disponibile** | Il dispositivo o la capacità richiesta dell’obiettivo non è utilizzabile al momento. L’interfaccia mostra il motivo quando noto. |

Quando Room Assist è attivo, la panoramica sintetizza in **Verso il limite inferiore**, **Verso il limite superiore**, **Attivo**, **Mantenimento** o **Protezione programmata**, secondo il caso, mostrando valori programmati e applicati. Il minimo o massimo del termostato è diverso dalla protezione programmata: il grafico indica il limite fisico raggiunto, **Dati tecnici** separa valori richiesti e applicati, e Home Assistant riceve una sola notifica persistente finché quel limite fisico non si risolve.

<a id="fixed-heating-hysteresis-example"></a>
## Esempio di isteresi nel riscaldamento fisso

Scenario con frenata **Predefinito**:

- Blocco programmato: `21 °C`, `heat`
- Tolleranza Room Assist: `±0.3 °C`
- Limite inferiore: `20.7 °C`
- Limite superiore: `21.3 °C`
- Delta massimo di assistenza: `2 °C`
- Passo di temperatura del dispositivo: `0.1 °C`

Il ciclo procede così:

1. Sensore ambiente e dispositivo segnalano entrambi `21.0 °C`. Essendo un nuovo ciclo di riscaldamento fisso dentro la fascia, Velair avvia il ciclo in modo sicuro **verso il limite inferiore**.
2. L’obiettivo attivo dell’isteresi è `20.7 °C`. La correzione viene calcolata da quel limite, non dall’obiettivo centrale programmato di `21 °C`:

   ```text
   correction = 20.7 - 21.0 = -0.3 °C
   climate target = 21.0 + (-0.3) = 20.7 °C
   ```

   È un obiettivo volutamente senza richiesta di riscaldamento, soggetto a passo e limiti fisici del dispositivo.
3. Se la stanza passa per `20.9 °C`, Velair resta nella stessa fase. Non richiede calore solo perché ha attraversato l’obiettivo centrale di `21 °C`.
4. Quando il sensore ambiente rileva `20.7 °C`, Velair passa **verso il limite superiore** a `21.3 °C`.
5. Supponiamo che la stanza sia a `20.7 °C` e il sensore del dispositivo a `20.5 °C`. La nuova correzione richiede calore:

   ```text
   correction = 21.3 - 20.7 = +0.6 °C
   climate target = 20.5 + 0.6 = 21.1 °C
   ```

6. Velair continua a mirare al limite superiore mentre la stanza passa per `21.0 °C`. A `21.3 °C` torna verso `20.7 °C`, applica una correzione negativa e ripete il ciclo.

L’obiettivo visibile della programmazione resta `21 °C`. Quello temporaneo è solo il valore inviato al termostato. Se la correzione supera il delta massimo di assistenza, Velair la limita prima di aggiungerla alla lettura attuale del dispositivo.

La fase della modalità fissa esiste solo in esecuzione. Un nuovo blocco, obiettivo o modalità HVAC, la cancellazione di Room Assist o il ricaricamento di Velair avvia un nuovo ciclo. Un nuovo ciclo `heat` dentro la fascia parte verso il limite inferiore per non richiedere subito calore.

Quando questa protezione cambia il risultato, lo stato Room Assist spiega entrambi i valori. Identifica l’obiettivo calcolato e quello realmente mantenuto da Velair, mentre la panoramica mostra lo stato compatto `Protezione programmata`. È normale protezione, non un errore del termostato, quindi non genera una notifica persistente. I limiti fisici restano identificati nel grafico e in **Dati tecnici**, con una notifica separata.

Il dispositivo resta responsabile di protezione del compressore, tempi minimi di funzionamento e risposta fisica. Il ciclo di isteresi offre una strategia di obiettivi più robusta, ma non garantisce il momento esatto del cambio di stato di relè, valvola o compressore.

<a id="heating-with-a-capped-delta"></a>
## Riscaldamento con delta limitato

Situazione:

- Blocco programmato: `25 °C`, `heat`
- Sensore ambiente: `18 °C`
- Temperatura attuale del dispositivo: `17.1 °C`
- Tolleranza Room Assist: `0 °C` (correzione precedente con segno)
- Delta massimo di assistenza: `5 °C`

La differenza reale della stanza è grande:

```text
25 - 18 = 7 °C
```

Velair limita il delta di assistenza al valore configurato:

```text
assist delta = 5 °C
climate target = 17.1 + 5 = 22.1 °C
```

Con un passo di `0.5 °C`, l’obiettivo di riscaldamento viene arrotondato per difetto a `22 °C`.

Questo impedisce di inviare obiettivi irrealistici mantenendo il termostato sufficientemente attivo per riscaldare la stanza.

<a id="fixed-cooling-hysteresis-example"></a>
## Esempio di isteresi nel raffrescamento fisso

Scenario con frenata **Predefinito**:

- Blocco programmato: `24 °C`, `cool`
- Tolleranza Room Assist: `±0.5 °C`
- Limite inferiore: `23.5 °C`
- Limite superiore: `24.5 °C`
- Delta massimo di assistenza: `2 °C`
- Passo di temperatura del dispositivo: `0.5 °C`

Il raffrescamento è simmetrico, ma un nuovo ciclo dentro la fascia inizia in modo sicuro **verso il limite superiore**, per non richiedere subito raffrescamento:

1. Con entrambi i sensori a `24.0 °C`, il limite attivo è `24.5 °C`:

   ```text
   correction = 24.5 - 24.0 = +0.5 °C
   climate target = 24.0 + 0.5 = 24.5 °C
   ```

   Alzare l’obiettivo del raffrescamento fisso scoraggia il raffrescamento.
2. La fase resta invariata mentre la stanza attraversa la fascia. Quando il sensore ambiente separato raggiunge `24.5 °C`, Velair passa verso `23.5 °C`.
3. Se la stanza è poi a `24.5 °C` e il dispositivo segnala `25.0 °C`:

   ```text
   correction = 23.5 - 24.5 = -1.0 °C
   climate target = 25.0 - 1.0 = 24.0 °C
   ```

   Questo richiede raffrescamento.
4. Velair continua a mirare al limite inferiore mentre la stanza passa per `24.0 °C`. A `23.5 °C` torna verso `24.5 °C` e ripete.

Allineamento al passo e limiti fisici si applicano ancora a ogni obiettivo temporaneo. Il firmware gestisce sempre il ciclo effettivo di raffrescamento.

<a id="how-legacy-inversion-and-scheduled-protection-work-together"></a>
## Come interagiscono l’inversione precedente e la protezione programmata

L’inversione con segno e la protezione dell’obiettivo programmato risolvono due aspetti dello stesso problema. L’inversione cambia la direzione della correzione quando la temperatura ambiente supera l’obiettivo. La protezione programmata è il limite finale di sicurezza quando quella correzione inversa lascia ancora un obiettivo fisso sul lato che richiede attività termica rispetto alla programmazione.

Gli esempi seguenti usano una programmazione di raffrescamento a `22 °C`, tolleranza `0 °C`, passo `0.5 °C` e delta massimo abbastanza grande da non limitare il calcolo. Le colonne «senza inversione» e «prima della protezione» sono valori intermedi esplicativi, non modalità Room Assist selezionabili.

| Sensore ambiente | Lettura del dispositivo | Senza inversione dopo il superamento | Risultato con segno prima della protezione | Obiettivo finale | Motivo |
| --- | --- | --- | --- | --- | --- |
| `24 °C` | `25.1 °C` | Non applicabile | `23.5 °C` | `23.5 °C` | La stanza richiede ancora raffrescamento. |
| `21 °C` | `19 °C` | `19 °C` | `20 °C` | `22 °C` | L’inversione alza l’obiettivo, ma richiederebbe ancora raffrescamento: si applica il limite inferiore programmato. |
| `21 °C` | `25 °C` | `25 °C` | `26 °C` | `26 °C` | L’obiettivo inverso più forte è già in sicurezza sopra la programmazione, quindi viene conservato. |

Il riscaldamento è simmetrico. Con una programmazione a `20 °C`, lettura esterna `21 °C` e interna `24 °C`, il risultato con segno è `23 °C`; la protezione applica invece il limite superiore programmato `20 °C`. Se la temperatura ambiente è a `24 °C` e la lettura interna a `21.5 °C`, il risultato inverso più forte è `17.5 °C`, già sicuro e invariato.

Quando la protezione dell’obiettivo programmato determina la richiesta finale senza modifiche successive, il grafico dal vivo la identifica accanto a **Impostata**. Se un altro limite cambia la richiesta finale, la sua indicazione esistente ha priorità e la protezione precedente resta spiegata nei dettagli. Passa il mouse, usa il focus o tocca l’indicatore per valore calcolato, confine applicabile e risultato finale noto. **Spiegazione** e **Dati tecnici** usano le stesse informazioni. L’indicazione richiede un intervento registrato: coincidere con **Obiettivo** non significa che la protezione abbia cambiato la richiesta.

L’esempio guidato mostra la stessa causa nel grafico, nella spiegazione e nel confronto compatto. Sono richieste calcolate, non comandi inviati. **Attuale** e **Prova** possono avere temperature impostate finali identiche anche se solo una è stata limitata; la spiegazione nomina la variante interessata senza attribuirne la protezione all’altra. Negli intervalli, i valori intermedi identificano il riferimento scelto e la temperatura finale **Impostata** resta la coppia completa. La frenata mantiene il proprio nome e i limiti successivi di passo, intervallo, fisici o obiettivo facoltativo sono segnalati separatamente, senza attribuire tutto il risultato alla protezione precedente.

Questa protezione del ritiro differisce da **Limita la temperatura impostata all’obiettivo programmato**: il normale tetto in riscaldamento/pavimento in raffreddamento impedisce a una richiesta non attiva di oltrepassare il lato che richiede attività. Il limite facoltativo impedisce una temperatura di riscaldamento sotto l’Obiettivo o una di raffreddamento sopra. Nessuna spiegazione conferma che il dispositivo si sia fermato fisicamente.

Per questo l’inversione resta utile insieme alla protezione: può spostarsi più lontano sul lato senza richiesta termica quando la lettura del dispositivo lo permette, mentre la protezione copre i casi in cui la lettura interna si è spostata dal lato sbagliato.

Con tolleranza diversa da zero, `heat` e `cool` fissi usano il ciclo con memoria descritto sopra anziché cambiare direzione sull’obiettivo centrale. Tolleranza `0` conserva il calcolo precedente con segno: la correzione cambia segno attraversando l’obiettivo programmato e non conserva una fase di isteresi.

Anche un obiettivo singolo compatibile `auto` o `heat_cool` conserva il calcolo precedente con segno. Dentro la tolleranza Velair usa l’obiettivo supportato più vicino alla lettura del dispositivo, anziché forzare alternanza attiva di riscaldamento e raffrescamento. Un dispositivo nativo `heat_cool` mantiene entrambi i limiti dell’utente e riceve l’intero intervallo assistito descritto sotto.

<a id="device-hysteresis-and-minimum-run-time"></a>
## Isteresi del dispositivo e tempo minimo di funzionamento

Room Assist controlla l’obiettivo inviato tramite Home Assistant. Non può sostituire isteresi del firmware, protezione del compressore, tempo minimo di funzionamento o decisione su quando un obiettivo uguale venga considerato inattivo.

Per esempio, un ciclo di riscaldamento fisso verso il limite inferiore invia un obiettivo per scoraggiare il riscaldamento finché il sensore ambiente separato raggiunge quel limite. Un dispositivo con ampia isteresi interna o tempo minimo può comunque iniziare o continuare temporaneamente a riscaldare. Velair non deduce un margine di arresto specifico non documentato né esamina `hvac_action` per cambiare fase.

La protezione programmata impedisce a Velair di spostare l’obiettivo oltre la programmazione dell’utente mentre il sensore interno deriva; non promette un arresto HVAC immediato. Collegamento nativo di un sensore ambiente separato o calibrazione restano migliori quando disponibili. Usa un blocco `Off` per un arresto programmato, oppure attiva [Spegnimento dell’apparecchio](#equipment-shutdown) quando una regolazione compatibile a Riscaldamento/Raffreddamento fisso deve inviare Spento esplicitamente alla soglia di ritiro.

Il delta massimo deve essere abbastanza grande da permettere la correzione inversa necessaria al dispositivo. L’editor mantiene questa indicazione visibile sotto il nome dell’impostazione per non perderla durante la configurazione. Per esempio:

```text
Thermostat stopping gap: 2.5 °C
Maximum assist delta:    2.0 °C  -> may be insufficient
Maximum assist delta:    3.0 °C  -> permits enough inverse correction
```

Con Margine minimo di controllo a `0`, impostare `3 °C` non applica subito una correzione di `3 °C`. Permette soltanto a Room Assist di raggiungerla quando la differenza esterna lo richiede.

Questa impostazione limita la correzione proporzionale, non il setpoint finale dopo la protezione dell’obiettivo programmato. La frenata facoltativa rafforza tale protezione con il limite di uno o due passi; non modifica il delta massimo di assistenza né applica tutto il massimo a ogni aggiornamento. Un [Margine minimo di controllo](#minimum-control-margin) diverso da zero può richiedere una correzione maggiore anche quando la differenza di temperatura esterna è piccola.

<a id="why-climate-target-can-differ-from-the-calculation"></a>
### Perché l’obiettivo del dispositivo può differire dal calcolo

**Impostata** è il valore attualmente comunicato dall’entità quando Room Assist è pronto o bloccato. Durante l’assistenza o il mantenimento di un obiettivo singolo applicato, mostra invece il valore temporaneo inviato da Velair. Nessuno dei due è l’obiettivo ambiente programmato o il limite attivo dell’isteresi. Il dispositivo accetta obiettivi su una propria griglia, quindi Velair può allineare il valore finale al passo effettivo pubblicato, ultimo comunicato, manuale o predefinito.

Per esempio, nel raffreddamento fisso Room Assist può calcolare `23.9 °C` per un dispositivo con passi di `0.5 °C`. Velair applica `24.0 °C`: il raffreddamento viene allineato per eccesso per non essere più aggressivo del calcolo. Il riscaldamento fisso si allinea per difetto, le modalità automatiche a obiettivo singolo al passo più vicino. Espandi l'etichetta **Impostata** o apri **Dati tecnici** per esaminare il valore mostrato e le informazioni disponibili su calcolo, passo effettivo e valore applicato. Quando l'allineamento ha cambiato il setpoint confermato, **Dati tecnici** mostra anche il valore prima dell'allineamento al passo. Limiti fisici minimo o massimo e protezione dell'obiettivo programmato sono segnalati separatamente, non come allineamento al passo.

<a id="heatcool-range-example"></a>
## Esempio di intervallo Heat/Cool

Room Assist supporta anche intervalli nativi `heat_cool`. Tratta limiti inferiori e superiori come un’unica fascia di comfort e li sposta sempre insieme, senza cambiarne la distanza.

Situazione:

- Intervallo programmato: `19–24 °C`
- Sensore ambiente: `18 °C`
- Temperatura attuale del dispositivo: `22 °C`
- Delta massimo di assistenza: `2 °C`
- Passo di temperatura del dispositivo: `0.5 °C`

La stanza è `1 °C` sotto il limite di riscaldamento. Velair posiziona il limite inferiore `1 °C` sopra la lettura del dispositivo e sposta di altrettanto il superiore:

```text
applied range = 23–28 °C
```

Il dispositivo legge `22 °C`, quindi è sotto il limite inferiore applicato e può richiedere calore. Se la stanza sale poi sopra `24 °C`, Velair usa allo stesso modo il superiore per richiedere raffrescamento. Quando la stanza entra per la prima volta nella fascia programmata, compresa la tolleranza intorno ai limiti, Velair posiziona la fascia applicata per includere la lettura del dispositivo. Mantiene poi stabile quella fascia finché la temperatura ambiente resta dentro. Non insegue le successive variazioni del sensore interno, che può cambiare quando sono attivi compressore, ventilatore, valvola o radiatore.

L’intervallo applicato è sempre allineato al passo e spostato nel suo insieme quando raggiunge i limiti fisici. Velair non regola mai Min e Max separatamente.

Se un obiettivo singolo o intervallo calcolato supera minimo o massimo supportati, Velair applica il risultato valido più vicino. Il grafico indica il limite raggiunto; **Dati tecnici** mostra obiettivo singolo o intervallo richiesto e applicato. Home Assistant crea inoltre una sola notifica persistente per il limite attivo; aggiornamenti ripetuti non creano duplicati e Velair la rimuove dopo il recupero.

<a id="when-velair-does-nothing"></a>
## Quando Velair non interviene

Room Assist richiede un passo effettivo positivo valido. Usa prima `target_temp_step` pubblicato dal dispositivo gestito. Se manca, l’ultimo passo valido comunicato dall’entità protegge la stessa griglia. Segue il valore alternativo manuale per zona nelle impostazioni, predefinito a `1` se entrambi mancano. Salvare il campo mentre l’attributo manca rende prioritario quel valore esplicito cancellando l’osservazione memorizzata; una segnalazione valida successiva viene ricordata nuovamente. Velair non deduce relazioni con altre entità.

Room Assist non applica un obiettivo assistito quando:

- nessun sensore ambiente è selezionato;
- l’assistenza con sensore ambiente è disabilitata;
- il pianificatore non è automatico;
- il dispositivo è in pausa o con incremento;
- non c’è un blocco di temperatura attivo;
- il blocco è `Off`;
- temperatura del sensore o del dispositivo manca o non è numerica;
- la variazione calcolata è inferiore al passo dell’entità;
- la modalità HVAC non è interpretabile come riscaldamento o raffrescamento.

In questi casi Velair mantiene o ripristina l’obiettivo normale programmato dove è sicuro.

<a id="external-adjustments-and-manual-adjustment"></a>
## Regolazioni esterne e regolazione manuale

Con il criterio predefinito **Mantieni l'automatico**, Room Assist resta prioritario e Velair ricalcola e riapplica l’obiettivo assistito attuale dopo una modifica esterna rilevata di obiettivo o modalità HVAC. Con qualsiasi criterio manuale, Room Assist cede intenzionalmente il controllo quando la modifica porta il dispositivo in **Regolazione manuale**. Velair acquisisce lo stato esterno completo dall’evento Home Assistant, cancella la correzione attiva senza ripristinare l’obiettivo programmato e conserva l’obiettivo esterno singolo o intervallo nativo `heat_cool`. Impedisce così a Room Assist di contrastare subito una regolazione da scheda, telecomando o altra origine non-Velair.

Esempio:

```text
Scheduled cooling target: 24 °C
Room Assist temporary target: 26 °C
External adjustment: 23 °C
Result during Manual adjustment: 23 °C
```

Alla ripresa automatica, Velair risolve l’intento della programmazione o del profilo valido in quel momento. Room Assist può calcolare una nuova correzione dalle letture attuali; non recupera la vecchia correzione `26 °C` o la fase di isteresi. Ricaricare Velair o Home Assistant produce lo stesso azzeramento solo di esecuzione: il blocco attuale viene risolto nuovamente e si sceglie una nuova fase sicura da modalità e lettura ambiente attuali.

Una modifica esterna idonea mantiene il controllo automatico oppure entra/aggiorna la regolazione manuale secondo il criterio salvato del dispositivo. Per criteri, servizi, interazioni con incrementi/profili e limiti di attribuzione, consulta [Modifiche esterne e regolazione manuale](manual-control.it.md).

<a id="planned-return"></a>
## Ritorno programmato

Durante il [Ritorno programmato](planned-return.it.md), Room Assist segue l’obiettivo temporaneo di arrivo di ogni zona appena inizia la preparazione. Non continua a usare la temperatura della modalità Assenza e non vi ritorna quando cambia un suo blocco. Le altre zone seguono Assenza fino all’inizio della propria preparazione.

Per esempio, un obiettivo Assenza di 16 gradi diventa un obiettivo di arrivo di 21 gradi quando quella stanza inizia a prepararsi. Room Assist può regolare la temperatura fisica impostata per raggiungere 21 gradi sul sensore ambiente. Regolazione manuale e pause esplicite sospendono l’intervento nella zona. Una selezione esplicita di modalità/profilo annulla la preparazione anticipata dell’episodio e mantiene la selezione. Anche **Annulla** del rientro rimuove la preparazione; dopo la partenza confermata ripristina modalità e profili precedenti registrati. Consulta gli [esempi di annullamento](planned-return.it.md#cancelling-a-return-examples).

<a id="adaptive-preconditioning"></a>
## Precondizionamento adattivo

Quando il precondizionamento adattivo è abilitato e anticipa un blocco futuro, Room Assist segue quell’obiettivo fino all’orario di comfort programmato.

È importante perché l’ora attuale può ancora appartenere a un blocco precedente. Velair considera il blocco di precondizionamento già avviato come obiettivo gestito attivo, evitando che Room Assist ricalcoli sul vecchio blocco.

Quando l’assistenza con sensore ambiente è abilitata, anche il precondizionamento adattivo usa il sensore selezionato come fonte effettiva per decisioni e apprendimento.

Gli scostamenti facoltativi separati per riscaldamento e raffreddamento si configurano in Precondizionamento. Room Assist calcola l'obiettivo di base dall'obiettivo originale della stanza, poi Velair applica l'incremento di preparazione. I limiti del dispositivo riducono l'incremento; le fasce a due setpoint mantengono la larghezza. Uno scostamento positivo configurato conserva temporaneamente la direzione di preparazione fino alla soglia originale della stanza, anche se l'incremento effettivo è zero o Room Assist ha ereditato una fase senza richiesta. Dopo quella soglia o l'inizio programmato l'incremento termina e riprendono isteresi e frenata ordinarie. Gli intervalli nativi `heat_cool` conservano i limiti esistenti del supporto alla frenata.

Room Assist conferma la richiesta effettiva di riscaldamento o raffreddamento insieme all'obiettivo applicato. Durante la preparazione include la richiesta temporanea, conservando separatamente la fase ordinaria di isteresi. L'alimentazione climatica condivisa segue questa richiesta effettiva tramite l'integrazione Room Assist esistente; non aggiunge altri scostamenti, isteresi o regole di preparazione. Alla fine dell'incremento riprende la richiesta ordinaria di Room Assist. Un comando fallito o sostituito non conferma una nuova richiesta e un ripristino fallito non può lasciare che la preparazione ritirata richieda alimentazione indefinitamente. Consulta [Alimentazione climatica condivisa](shared-climate-supply.it.md#room-assist).

Il grafico distingue l'obiettivo nominale dal setpoint finale di Room Assist più preparazione. Il badge dell'incremento include uno `0` limitato; **Dati tecnici** separa base, incremento richiesto, incremento effettivo e comando finale. Durante la preparazione la soglia **Fine preparazione** ha un pulsante informativo che spiega il margine di arrivo configurato. Un obiettivo di `21 °C` con margine di arrivo `0.1 °C` termina la preparazione di riscaldamento a `20.9 °C`; questo margine è distinto dalla banda di controllo di Room Assist. Consulta [Scostamento temporaneo della temperatura impostata](adaptive-preconditioning.it.md#temporary-setpoint-offset) per esempi di riscaldamento, raffreddamento e limiti fisici.

<a id="automation-events"></a>
## Eventi per le automazioni

Gli eventi di aggiornamento possono includere anche un oggetto `braking` con il livello configurato ed effettivo, la fase attiva, le temperature effettive di frenata e ripresa, il limite del setpoint e l’eventuale motivo di inattività. Questi campi aggiuntivi descrivono la politica di richiesta confermata, non l’attività fisica del dispositivo. Vedi [Aggiornamento di Room Sensor Assist](automation-events.it.md#room-sensor-assist-updated) per un esempio.

Velair emette l’evento standard Home Assistant `velair_event`.

Room Assist emette:

- `room_sensor_assist_state_changed`: Room Assist è stato abilitato o disabilitato.
- `room_sensor_assist_updated`: Velair ha applicato un obiettivo climatico temporaneo assistito.
- `room_sensor_assist_restored`: Velair ha smesso di gestirlo e ha ripristinato dove possibile l’obiettivo programmato normale.

Consulta [Eventi per le automazioni](automation-events.it.md#room-sensor-assist-state-changed) per i dati completi e tutti i motivi di ripristino.

Esempio di dati dell’evento:

```yaml
event: room_sensor_assist_updated
entity_id: climate.living_room
room_temperature_entity_id: sensor.living_room_temperature
target_temperature: 21
applied_temperature: 20
room_temperature: 18
climate_temperature: 17.1
assist_delta: 3.3
applied_offset: 2.9
direction: heat
hvac_mode: heat
hysteresis_phase: towards_upper
hysteresis_target: 21.3
deadband_low: 20.7
deadband_high: 21.3
reason: current_schedule
```

I quattro campi di isteresi sono facoltativi. Negli eventi di automazione compaiono per un ciclo fisso a obiettivo singolo `heat` o `cool` con banda morta non nulla; sono assenti per la correzione precedente con banda morta zero, le modalità automatiche a obiettivo singolo e tutti gli intervalli. Gli intervalli fissi con riferimento configurato mostrano la fase di isteresi nello stato in tempo reale; i loro eventi conservano le coppie complete di limiti e `range_shift`.

Un aggiornamento a intervallo usa le fasce complete programmate e applicate anziché campi di obiettivo singolo:

```yaml
event: room_sensor_assist_updated
entity_id: climate.living_room
room_temperature_entity_id: sensor.living_room_temperature
target_temp_low: 19
target_temp_high: 24
applied_target_temp_low: 23
applied_target_temp_high: 28
room_temperature: 18
climate_temperature: 22
assist_delta: 1
range_shift: 4
direction: heat
hvac_mode: heat_cool
reason: current_schedule
```

Esempio di trigger:

```yaml
trigger:
  - platform: event
    event_type: velair_event
    event_data:
      event: room_sensor_assist_updated
      entity_id: climate.living_room
```

Room Assist può essere controllato dalle automazioni anche con:

- `velair.enable_room_sensor_assist`
- `velair.disable_room_sensor_assist`

<a id="lovelace"></a>
## Lovelace

La vista Room Assist è disponibile come scheda Lovelace:

```yaml
type: custom:velair-card
view: sensors
entities:
  - climate.living_room
```

Lo stesso grafico in tempo reale viene usato nel pannello laterale e nelle schede. Le etichette compatte **Stanza**, **Obiettivo**, **Dispositivo** e **Impostata** si collegano verticalmente alle rispettive posizioni di temperatura. Passa il puntatore, sposta il focus o premi un'etichetta per i dettagli. **Normale** mostra richiesta attuale e prossima soglia; **Dettagliato** aggiunge distanza tra stanza e obiettivo, regolazione totale e l'eventuale incremento di preparazione già incluso nel totale. Le etichette di misura si trovano sulle linee quando c'è spazio, altrimenti sotto.

Una freccia continua rappresenta riscaldamento o raffreddamento richiesto. Una freccia tratteggiata rappresenta l'attesa e punta alla soglia di ripresa. Queste frecce descrivono la richiesta di Room Assist, non un andamento misurato della temperatura o una prova del funzionamento di valvola o compressore. Se la richiesta accettata non è disponibile, il grafico indica l'incertezza anziché inventare una richiesta o uno stato di attesa.

La striscia tratteggiata subito sopra l'asse conserva la banda di controllo nominale e la sua legenda. Un arresto effettivo per frenata viene indicato separatamente; la striscia non implica che la richiesta continui oltre quell'arresto. L'etichetta della temperatura impostata identifica la frenata solo quando la sua protezione ha realmente cambiato il comando applicato. Per un intervallo nativo `heat_cool`, parentesi separate mostrano le fasce complete dell'obiettivo e del valore applicato, con tratteggio ai margini esterni di Room Assist. I limiti fisici sono indicati.

Il grafico mostra la richiesta nel badge di stato, le letture nelle etichette di temperatura e la soglia di arresto o ripresa accanto alla freccia. Se manca la lettura della stanza e non è possibile disegnare questa relazione, la soglia resta nel badge di stato. **Spiegazione** apre un breve contesto sotto il grafico: le differenze tra le letture dei sensori, perché un ciclo continua dopo aver raggiunto l’obiettivo di comfort oppure quale preparazione, frenata o limite del dispositivo influisce sulla regolazione. Aggiunge contesto senza ripetere le temperature mostrate, la richiesta o la guida sulla banda di controllo. Il grafico non ha un riepilogo separato ripetuto sotto di esso.

**Dati tecnici** raggruppa le fasi della temperatura impostata sul dispositivo, i limiti di controllo e l’origine e i tempi nella stessa area di dettaglio. Le letture restano nel grafico anziché comparire di nuovo in una seconda tabella. I valori consecutivi calcolato, richiesto, prima dell’allineamento al passo e applicato condividono una riga quando coincidono, conservando i nomi di tutte le fasi; i valori diversi restano separati. I comandi di intervallo e le informazioni sulla loro temperatura di riferimento singola restano distinti. I valori di arresto e ripresa non vengono ripetuti come prossima soglia o limite nominale identico; la direzione del ciclo viene mostrata senza ripeterne la temperatura. Restano disponibili il passo del dispositivo e le protezioni o i limiti fisici pertinenti. L’incremento di preparazione ha un proprio gruppo, inclusi i valori richiesto e applicato quando differiscono e uno zero limitato. Origine e tempi mostra l’entità del sensore e l’inizio del blocco con la data; in assenza della data usa soltanto l’ora. I gruppi si dispongono in verticale nei pannelli e nelle schede strette. Si può aprire una sola vista di dettaglio alla volta; seleziona di nuovo il pulsante o premi Escape per chiuderla. I pulsanti supportano tastiera e tocco e il dettaglio resta sotto il grafico senza coprire altri controlli. Aprire o chiudere un dettaglio non modifica la richiesta di controllo. Il grafico si adatta alle colonne strette senza cambiare la scala della temperatura o spostare una lettura dalla sua posizione reale.

La scheda Lovelace Room Assist può nascondere singole parti per una vista compatta dedicata alla dashboard:

```yaml
type: custom:velair-card
view: sensors
entities:
  - climate.living_room
show_room_assist_switch: false
show_room_assist_sensor: false
show_room_assist_deadband: false
show_room_assist_max_delta: false
show_room_assist_debounce: false
show_room_assist_live_status: true
```

Le opzioni `show_room_assist_*` omesse sono `true` per impostazione predefinita.

<a id="technical-details"></a>
## Dettagli tecnici

I dettagli per gli sviluppatori su campi di archiviazione, stato di esecuzione, calcolo dell’obiettivo assistito, ripristino ed eventi sono documentati in [Dettagli di Room Assist](../developer/room-assist.md).
