<a id="shared-climate-supply"></a>
# Alimentazione climatica condivisa
<!-- velair-docs:start -->
Traduzioni: [Originale in inglese](shared-climate-supply.md) · [Español](shared-climate-supply.es.md) · [Français](shared-climate-supply.fr.md) · [Deutsch](shared-climate-supply.de.md) · [Italiano](shared-climate-supply.it.md) · [Nederlands](shared-climate-supply.nl.md) · [Polski](shared-climate-supply.pl.md) · [Português (Brasil)](shared-climate-supply.pt-br.md) · [Português (Portugal)](shared-climate-supply.pt-pt.md) · [Русский](shared-climate-supply.ru.md) · [Stato delle traduzioni](../translation-status.md)

<details>
<summary>Stato di questa traduzione</summary>

| Voce | Stato |
| --- | --- |
| Versione di riferimento | 1.9.3-beta.19 |
| Ultima sincronizzazione | 2026-12-24 |
| Revisione linguistica | Traduzione assistita dall’IA |
| Rispetto all’originale | Sincronizzata con l’originale inglese. |

</details>

---
<!-- velair-docs:end -->

L’alimentazione climatica condivisa controlla uno `switch` comune, come un relè di richiesta della caldaia, in base alla richiesta dei termostati associati. Velair può stimare la richiesta in base alla temperatura delle stanze o usare l’attività segnalata dai termostati. Abilita l’alimentazione in **Controllo alimentazione** quando la configurazione è pronta.

<a id="configure-a-supply"></a>
## Configurare un’alimentazione

Apri **Controllo alimentazione** nel pannello Velair e scegli **Aggiungi alimentazione**. Seleziona una voce per modificarne i dettagli accanto all’elenco, oppure sotto su schermi stretti. Se non esistono alimentazioni, lo stato vuoto propone **Aggiungi alimentazione**. L’elenco **Alimentazioni condivise** contiene circuiti controllati di riscaldamento o raffrescamento; è separato dal raggruppamento generale dei termostati.

Usa **Sposta su** e **Sposta giù** accanto alle alimentazioni salvate per ordinare l’elenco. Il selettore di alimentazione nell’editor delle schede usa lo stesso ordine. Spostare un’alimentazione ne salva la posizione indipendentemente dalle modifiche in sospeso e conserva la configurazione di controllo automatico. Vedi [Ordine delle librerie](usage.it.md#library-order).

Imposta il **Nome dell’alimentazione**, scegli un interruttore esistente, seleziona la **Funzione dell’alimentazione** (Riscaldamento o Raffrescamento) e i termostati gestiti serviti dal circuito. Ogni interruttore può appartenere a una sola alimentazione. Gli interruttori di controllo propri di Velair non possono essere usati come uscite.

La funzione descrive cosa fornisce l’apparecchio condiviso. Non cambia le modalità HVAC dei termostati: una fonte di riscaldamento risponde solo alla richiesta di calore, una di raffrescamento solo alla richiesta di freddo.

Ogni voce mostra funzione, numero di termostati, interruttore selezionato e stato salvato del controllo automatico. Modifica nome, interruttore e funzione direttamente nel riepilogo superiore, accanto al controllo di abilitazione. Ogni impostazione compare una sola volta; non esiste una sezione separata delle impostazioni dell’alimentazione. **Stato dell’interruttore** è lo stato osservato dell’entità; il riepilogo del controllo nell’elenco descrive la configurazione salvata. L’abilitazione modifica una bozza fino al salvataggio: può quindi essere attiva senza salvataggio mentre lo stato salvato indica Disabilitato. La richiesta non viene valutata quando il controllo è disabilitato o sospeso. I pulsanti informativi spiegano queste differenze, il controllo esclusivo, la funzione e la temporizzazione senza ampliare il modulo principale.

Usa **Elimina alimentazione** (il cestino) nella sua voce dell’elenco; la rimozione resta una bozza finché non salvi le alimentazioni. Espandi **Opzioni di temporizzazione**, **Richiesta e isteresi** o **Termostati associati** per modificare quella parte. L’aiuto accanto al titolo apre un riepilogo e questa guida. Passare tra alimentazioni conserva le modifiche non salvate. **Salva alimentazioni**, nella parte inferiore dell’editor, applica l’intero elenco modificato, incluse le rimozioni. Durante la modifica di una bozza l’azione resta visibile quando il fondo dell’editor è fuori dallo schermo. Resta disponibile nello stato vuoto dopo aver rimosso l’ultima alimentazione. Come in Modelli e Preimpostazioni, non c’è un pulsante separato per scartare le modifiche. Uscire dalla scheda con modifiche richiede se scartarle; tornando si ripristina l’elenco salvato. La navigazione attende la conclusione di salvataggi o richieste di ripresa.

Riportare tutti i valori modificati ai valori salvati elimina la bozza, rendendo nuovamente disponibili gli aggiornamenti di configurazione in tempo reale e **Riprendi controllo automatico**. Le modifiche salvate raggiungono gli altri pannelli connessi anche se la richiesta non cambia.

Imposta la **Fonte della richiesta** dell’alimentazione in **Richiesta e isteresi**.

- **Isteresi** è l’opzione predefinita. Velair confronta la temperatura della stanza con quella impostata per stabilire quando richiedere o interrompere il riscaldamento o il raffrescamento.
- **Attività del termostato** segue l’attività di riscaldamento o raffrescamento segnalata. Scegli questa opzione solo dopo aver verificato che il termostato segnali il riscaldamento o il raffrescamento quando l’alimentazione condivisa è ancora spenta.

Per ogni termostato associato è selezionato inizialmente **Usa la fonte della richiesta dell’alimentazione**. Puoi scegliere una fonte diversa in **Termostati associati**. Per un termostato che non può segnalare la richiesta prima dell’avvio dell’alimentazione, seleziona **Usa l’isteresi** nella sua riga.

Per i termostati che usano **Isteresi**, scegli il comportamento e gli scarti di isteresi dell’alimentazione. Ogni termostato eredita il comportamento e può usare valori numerici diversi. Nella riga di ogni termostato selezionato, **Isteresi del termostato** permette di scegliere **Usa isteresi dell’alimentazione** o **Valori di isteresi personalizzati**. I valori personalizzati e i limiti effettivi compaiono sotto la fonte della richiesta del termostato. Con **Isteresi personalizzata** puoi ereditare separatamente i due valori. Sono differenze di temperatura espresse nell’unità corrente del pannello. Un cambio di unità le converte come differenze. Passando ad **Attività del termostato**, i valori di isteresi vengono conservati per un eventuale uso successivo.

I campi numerici segnalano i valori non validi durante la modifica. L’isteresi deve essere finita e non negativa; un’eccezione vuota eredita il valore dell’alimentazione. Il salvataggio non è disponibile finché un’alimentazione contiene numeri non validi e l’elenco indica quella da correggere.

Salva esplicitamente per applicare la configurazione. Abilitare l’alimentazione dà a Velair il controllo automatico esclusivo dell’interruttore scelto. Evita che un’altra automazione controlli continuamente la stessa uscita.

Gli errori di salvataggio compaiono accanto all’azione di salvataggio. Gli errori di configurazione identificano alimentazione, campo e correzione; Velair seleziona l’alimentazione, apre la sezione interessata, evidenzia il campo e gli assegna il focus. Gli errori di Home Assistant o connessione mantengono la spiegazione originale senza attribuirla a un campo estraneo. Le bozze restano disponibili per correggere e riprovare, anche dopo la rimozione dell’ultima alimentazione.

<a id="live-status"></a>
## Stato in tempo reale

Scegli **Stato in tempo reale** nell’intestazione del dettaglio di un’alimentazione salvata per aprire il monitor in sola lettura. Usa la configurazione salvata anche se l’editor contiene modifiche non salvate. Le nuove alimentazioni devono essere salvate prima di avere un monitor.

Il riepilogo mostra lo stato dell’interruttore riportato da Home Assistant, quanti termostati richiedono alimentazione e lo stato del controllo automatico, incluse le attese per tempo minimo di spegnimento o ritardo di spegnimento. Una richiesta e un interruttore acceso non confermano riscaldamento, raffrescamento, apertura delle valvole o flusso fisici.

Quando la richiesta è valutata in base alla temperatura e le letture sono disponibili, il termostato mostra una linea di temperatura con la lettura attuale, la temperatura impostata effettiva e le soglie di avvio e arresto. Una banda tratteggiata con lo stesso colore del tema di Room Assist indica l’intervallo tra i limiti, indipendentemente dalla richiesta. Se la stanza richiede alimentazione, una freccia sottile colorata va sulla linea dalla lettura attuale al limite di arresto: arancione per riscaldamento, blu per raffrescamento. Indica la direzione di temperatura richiesta, non flusso di calore o funzionamento fisico confermato. Senza richiesta la freccia scompare e il marcatore attuale è neutro; la banda statica resta visibile. La temperatura aumenta da sinistra a destra in entrambe le direzioni. Valori e soglie restano visibili senza passare il cursore, anche su mobile. Valori attuale e obiettivo sono centrati sulle posizioni reali; le etichette vicine usano righe separate. Ogni marcatore riunisce temperatura della soglia e distanza con segno dall’obiettivo, senza una tabella separata dei limiti.

Le etichette evidenziano il prossimo limite rilevante. Durante la richiesta, **Arresto a** identifica l’arresto. Prima che la lettura superi la soglia di avvio, questa è semplicemente il **Limite inferiore** per il riscaldamento o **Limite superiore** per il raffrescamento. Dopo averla superata entrando nella banda mantenuta, **Riavvio a** identifica il confine del ciclo seguente. Senza richiesta si evidenzia **Avvio a** e l’altro limite usa un’etichetta neutra. Limiti coincidenti condividono un marcatore. Una richiesta sconosciuta resta neutra senza presumere una richiesta.

Per i termostati che usano **Attività del termostato**, la linea di temperatura mostra la lettura attuale e la temperatura impostata o l’intervallo segnalato dal termostato, quando sono disponibili. Le onde arancioni indicano una richiesta di riscaldamento, quelle blu una richiesta di raffrescamento. Se arriva una nuova richiesta mentre stai consultando il monitor, le onde si animano una volta e rimangono ferme fino al termine della richiesta. Con la riduzione del movimento attiva, restano sempre ferme. Il riepilogo dell’alimentazione mostra separatamente lo stato osservato dell’interruttore e l’eventuale ritardo. Se l’attività non è disponibile, la richiesta è indicata come sconosciuta.

Quando Room Assist controlla la richiesta, il monitor identifica la fonte e usa il sensore ambiente e i limiti confermati, senza trattare il setpoint corretto del termostato come obiettivo ambiente. La domanda **Perché non viene usata l’isteresi dell’alimentazione?** apre una spiegazione della priorità e delle impostazioni salvate inattive. Resta chiusa fino alla selezione e conserva lo stato scelto durante gli aggiornamenti. Le normali istruzioni di avvio/arresto non si ripetono sotto il grafico; dati indisponibili o non valutati mantengono una spiegazione. Ad esempio, un obiettivo di 17 °C con limiti Room Assist di 16 e 18 °C implica una distanza di avvio di 1 °C sotto e di arresto di 1 °C sopra l’obiettivo, anche se la distanza di avvio dell’alimentazione non usata è 0.2 °C. Gli intervalli nativi di Room Assist possono usare una sola soglia: marcatori coincidenti non significano distanza nulla dall’obiettivo. Letture mancanti o richiesta non valutata sono esplicite, senza conservare una vecchia richiesta come dato attuale. Termostati spenti e alimentazioni disabilitate o sospese mantengono visibili le letture attuali disponibili senza presentare obiettivi o limiti non valutati.

Il monitor riceve aggiornamenti mentre è aperto e interrompe la sottoscrizione alla chiusura. Mostra le ultime letture riportate a Home Assistant; non aumenta la frequenza dei dispositivi, non simula temperature e non salva uno storico.

<a id="how-estimated-demand-works"></a>
## Come funziona la richiesta stimata

Le nuove alimentazioni del pannello usano **Arresto all’obiettivo**, con **Isteresi di attivazione** di **0.3 °C** o **0.54 °F** e **Isteresi di disattivazione** zero. Sono differenze equivalenti; le eccezioni ereditano i valori dell’alimentazione salvo scelta personalizzata. Gli esempi seguenti usano altri valori per spiegare ogni comportamento.

Quando la fonte della richiesta è **Isteresi**, questa definisce una soglia di avvio e una di arresto. Tra le due si conserva la richiesta precedente. Tutti i confronti includono la soglia stessa. Questi esempi usano un obiettivo di 22 °C:

I valori di isteresi sono differenze di temperatura rispetto all’obiettivo. L’isteresi di attivazione determina l’inizio della richiesta. Quella di disattivazione indica di quanto superare l’obiettivo, nella direzione del riscaldamento o del raffreddamento, per terminare la richiesta. Arresto all’obiettivo usa un’isteresi di disattivazione pari a zero. Simmetrica applica lo stesso valore su entrambi i lati; Isteresi personalizzata permette di regolarli separatamente.

| Comportamento | Valori | Riscaldamento: avvio / arresto | Raffrescamento: avvio / arresto |
| --- | --- | --- | --- |
| Arresto all’obiettivo (predefinito) | Isteresi di attivazione 0.5 °C | ≤21.5 / ≥22 °C | ≥22.5 / ≤22 °C |
| Simmetrica | Isteresi simmetrica 0.5 °C per lato | ≤21.5 / ≥22.5 °C | ≥22.5 / ≤21.5 °C |
| Isteresi personalizzata | Isteresi di attivazione 0.5 °C; Isteresi di disattivazione 0.2 °C | ≤21.5 / ≥22.2 °C | ≥22.5 / ≤21.8 °C |

Il diagramma in **Richiesta e isteresi** si aggiorna modificando funzione, comportamento o distanze. Usa un obiettivo di esempio identificato, non quello attuale di un termostato. Le temperature sono accanto ai marcatori di avvio e arresto; le quote collegano ogni distanza all’obiettivo di esempio. L’asse identificato della temperatura ambiente cresce verso destra. La nota inferiore spiega che tra avvio e arresto una richiesta esistente continua; altrimenti non ne inizia alcuna. Entro i limiti si mantiene la richiesta precedente. Il riscaldamento richiede l’alimentazione sul lato freddo, il raffrescamento su quello caldo. Il diagramma spiega la richiesta stimata senza simulare apparecchi o ritardi. L’obiettivo di esempio è 22 °C o 72 °F. Se un numero è vuoto, incompleto o non valido durante la modifica, un diagramma grigio senza temperature conserva l’altezza dell’anteprima finché il valore non torna valido.

L’**Isteresi di attivazione** è la differenza dall’obiettivo prima di richiedere riscaldamento o raffrescamento. L’**Isteresi di disattivazione** è la differenza oltre l’obiettivo prima di terminare la richiesta. L’**Isteresi simmetrica** applica la stessa differenza su ogni lato; non è la larghezza totale della banda. L’**Isteresi personalizzata** regola attivazione e disattivazione separatamente. Entrambe accettano zero; con entrambe a zero, esattamente all’obiettivo non c’è richiesta. Nella banda dopo un riavvio o un cambio di obiettivo o isteresi non si presume una nuova richiesta. Cambiare comportamento conserva i valori di arresto personalizzati, riutilizzati tornando a **Isteresi personalizzata**.

**Arresto all’obiettivo** è il punto di partenza consigliato per termostati ordinari. **Simmetrica** e **Isteresi personalizzata** sono scelte avanzate: il termostato può chiudere la valvola o fermare il compressore all’obiettivo prima che la stanza raggiunga la soglia di arresto oltre l’obiettivo. La fonte condivisa potrebbe restare richiesta. Queste impostazioni stimano la richiesta; non cambiano i limiti propri del termostato e non forzano il flusso di calore.

Mantieni separate le soglie di alimentazioni di riscaldamento e raffrescamento che condividono un termostato a intervallo. Distanze di arresto grandi possono mantenere la richiesta di calore mentre inizia quella di freddo, o viceversa. Le alimentazioni aggregano le richieste indipendentemente; non offrono un interblocco tra uscite opposte. Usa interblocchi dell’apparecchio adeguati quando necessario.

La fonte viene richiesta quando almeno un termostato associato ha una richiesta valida. Un termostato spento o una direzione HVAC incompatibile non richiede alimentazione, tranne una richiesta valida in attesa di [Spegnimento dell’apparecchio](#equipment-shutdown) controllata da Room Assist. Dati di temperatura assenti o non disponibili generano richiesta sconosciuta; non mantengono una vecchia richiesta indefinitamente. Le altre stanze valide possono ancora richiedere alimentazione. Senza stanze con richiesta valida, viene richiesto lo spegnimento dopo il ritardo configurato.

Si usano gli obiettivi attuali, incluse modifiche manuali e obiettivi di Precondizionamento adattivo o Ritorno programmato. Mettere in pausa una programmazione non disabilita il controllo alimentazione. Un intervallo valido usa per impostazione predefinita il limite inferiore per riscaldare e superiore per raffrescare. Per un intervallo fisso Caldo o Freddo con **Setpoint di riferimento** in **Impostazioni → Dispositivi e gruppi**, il controllo usa quel limite e la direzione della modalità fissa. Un obiettivo ambiguo non richiede alimentazione.

<a id="how-thermostat-activity-works"></a>
## Come funziona la richiesta basata sull’attività del termostato

In Home Assistant, apri **Strumenti per sviluppatori → Stati** e cerca l’entità `climate` del termostato. Verifica che il suo attributo `hvac_action` passi a `heating` o `cooling`, a seconda dei casi, mentre l’alimentazione condivisa è ancora spenta. Verificalo prima di scegliere **Attività del termostato**. Un termostato che segnala l’attività solo dopo l’avvio dell’alimentazione ha bisogno di una fonte della richiesta diversa per avviarla.

Un termostato disponibile e in modalità HVAC compatibile richiede l’alimentazione quando la sua attività corrisponde alla funzione dell’alimentazione. Un termostato inattivo non la richiede. Se l’attività è assente o non riconosciuta, la richiesta è sconosciuta e non può avviare l’alimentazione. Velair continua a usare la fonte selezionata. Per usare la temperatura del termostato, seleziona **Usa l’isteresi** nella sua riga. Gli altri termostati con una richiesta valida possono comunque richiedere l’alimentazione.

Se un gruppo stanza usa **Attività del termostato**, Velair controlla il termostato selezionato come destinatario o tutti i termostati del gruppo, secondo l’impostazione **Invio dei comandi**. Qualunque membro attivo con attività compatibile può richiedere l’alimentazione. Se nessuno la richiede e l’attività di uno di essi è sconosciuta, la richiesta del gruppo è sconosciuta.

<a id="room-assist"></a>
## Room Assist

Un pannello informativo blu all’inizio di **Richiesta e isteresi**, prima del selettore, spiega la priorità di Room Assist e quando si applica l’isteresi dell’alimentazione.

Quando Room Assist controlla l'obiettivo attivo di una stanza, l'alimentazione condivisa segue la sua richiesta effettiva confermata indipendentemente dalla fonte configurata. Durante la regolazione ordinaria, la fase `towards_upper` del riscaldamento fisso richiede calore e `towards_lower` del raffreddamento fisso richiede freddo. Il controllo nativo a intervallo segue la direzione confermata. I limiti di commutazione di Room Assist restano autorevoli; isteresi dell'alimentazione ed eccezioni della stanza non si applicano una seconda volta.

Durante la preparazione anticipata con uno scostamento positivo configurato, Room Assist include nella propria richiesta effettiva anche la richiesta temporanea di riscaldamento o raffreddamento della preparazione. La fase ordinaria di isteresi resta conservata separatamente. Per esempio, un obiettivo di riscaldamento di `21 °C` con margine di preparazione `0.1 °C` può richiedere calore fino a `20.9 °C`, anche se la fase ordinaria era a riposo. Il raffreddamento verso `24 °C` segue la stessa logica a `24.1 °C`. Il setpoint temporaneo del dispositivo non è un nuovo obiettivo della stanza. Alla fine dell'incremento Room Assist riprende la richiesta ordinaria, che può interrompere o continuare la richiesta. L'alimentazione applica ancora i ritardi, i tempi minimi e l'aggregazione tra stanze esistenti, senza una regola di preparazione separata.

Si usa solo l'intento di controllo attuale e confermato. Un obiettivo assistito non valido o in attesa resta sconosciuto fino a una conferma valida. Ritirare la preparazione invalida anche la vecchia richiesta temporanea se il ripristino dell'obiettivo normale fallisce.

L'obiettivo corretto del termostato non viene confrontato con un sensore ambiente esterno. Room Assist può smettere di richiedere alimentazione mentre il termostato segnala ancora lo stesso obiettivo corretto.

Senza Room Assist, l’alimentazione usa la fonte della richiesta configurata. Con **Isteresi**, uno scostamento di preparazione può cambiare la temperatura impostata del termostato che Velair usa per stimare la richiesta. Con **Attività del termostato**, la richiesta segue l’attività segnalata dal termostato durante la preparazione.

<a id="equipment-shutdown"></a>

### Spegnimento dell’apparecchio

Lo [Spegnimento dell’apparecchio](room-assist.it.md#equipment-shutdown) facoltativo di Room Assist può mantenere spento un apparecchio conservando obiettivo e isteresi attuali della stanza. Il Controllo alimentazione segue la stessa richiesta termica; non applica una propria isteresi alla temperatura impostata corretta né considera un avvio protetto in attesa come un nuovo obiettivo della stanza.

Quando appare la richiesta, il **Ritardo di accensione** dell’Alimentazione parte subito, anche mentre l’apparecchio attende il **Tempo minimo di spegnimento**. Le attese scorrono insieme alla protezione minima di spegnimento residua dell’alimentazione. La sorgente può avviarsi solo se la richiesta resta valida e almeno un terminale associato ha modo acceso compatibile e obiettivo disponibili e accettati. L’apparecchio non aspetta la sorgente accesa per accettare la propria richiesta di avvio.

Per esempio, con `60` secondi di protezione residua dell’apparecchio e `20` secondi di richiesta continua necessari per l’Alimentazione, i due conteggi partono con la richiesta. La sorgente può partire dopo `60` secondi, salvo esito dei comandi e propria protezione; non si aggiungono altri `20` secondi. La richiesta continua di un’altra stanza non azzera questo orologio condiviso di conferma.

Quando termina la richiesta termica aggregata, il **Ritardo di spegnimento** parte mentre è ancora in corso il **Tempo minimo di accensione** di un apparecchio. Una sorgente già accesa viene mantenuta fino alla scadenza più tarda, senza iniziare un nuovo ritardo completo dopo il mantenimento dell’apparecchio. Il solo mantenimento minimo di accensione non può avviare una sorgente spenta. Altre stanze possono continuare a richiederla; un terminale indisponibile o un comando Spento fallito non mantengono la richiesta indefinitamente.

Le uscite proteggono apparecchi diversi. I loro intervalli minimi di spegnimento iniziano dalle rispettive transizioni di modo o interruttore: le attese coordinate non sono quindi sempre un unico massimo universale. Il controllo automatico non accorcia la protezione valida di un’uscita fisica perché un’altra ha finito di aspettare.

Se si perde il sensore della stanza, Room Assist ripristina la modalità e la temperatura allora programmate quando la protezione all’avvio lo consente. L’alimentazione torna alla fonte della richiesta configurata dopo che il ripristino è stato accettato. Se i dati di quella fonte non sono utilizzabili, la richiesta è sconosciuta. Un’alimentazione sospesa manualmente resta sospesa durante l’intera operazione.

Usa l’interruttore per una **sorgente condivisa distinta**, come un relè di richiesta della caldaia. Un interruttore che spegne indirettamente lo stesso apparecchio gestito crea due vie di comando per un solo dispositivo e non è supportato come secondo attuatore di spegnimento. Velair non può dedurre relazioni fisiche arbitrarie fra interruttore e apparecchio. Il grafico Room Assist separa richieste degli apparecchi e stati delle sorgenti associate; un comando accettato o uno stato acceso non prova flusso termico, apertura della valvola o funzionamento fisico del compressore.

<a id="timing-and-manual-control"></a>
## Temporizzazione e controllo manuale

Il **Ritardo di accensione** richiede una richiesta continua prima dell’avvio. Se scompare o diventa sconosciuta, il conto riparte da zero. Appartiene all’alimentazione: una stanza può smettere di richiedere mentre un’altra continua senza azzerarlo. Il **Tempo minimo di spegnimento** ritarda il nuovo avvio dallo spegnimento dell’interruttore. Quando compare la richiesta, si attende il maggiore tra il **tempo minimo di spegnimento residuo** e l’**intero ritardo di accensione**. Non si sommano.

Ad esempio, con 60 secondi di tempo minimo di spegnimento e 20 di ritardo di accensione:

- Dopo un giorno da spento, la protezione è finita: attendi solo 20 secondi dalla richiesta.
- Se compare subito dopo lo spegnimento, attendi 60 secondi, il maggiore dei due tempi.
- Se compare 50 secondi dopo, restano 10 secondi di protezione: attendi 20 secondi dalla richiesta, per avviare 70 secondi dopo lo spegnimento.

La richiesta deve persistere per tutta l’attesa. Stato in tempo reale mostra il tempo residuo e se l’avvio è bloccato dalla conferma della richiesta o dal tempo minimo di spegnimento. Mettere un’opzione a zero disabilita solo quell’attesa; l’altra resta valida.

Il **Ritardo di spegnimento** richiede un periodo continuo senza richiesta prima di spegnere; il suo ritorno annulla il ritardo. Tutte e tre le impostazioni accettano secondi interi da 0 a 86.400 e valgono zero per impostazione predefinita. Non c’è un tempo minimo di accensione forzato che mantenga la fonte attiva quando le valvole potrebbero essere chiuse.

Rinominare un’alimentazione o modificare una distanza di arresto attualmente inutilizzata non riavvia il ciclo di richiesta o il ritardo di spegnimento. Riabilitare un’alimentazione usa l’ultima transizione di spegnimento segnalata per rispettare il tempo minimo di spegnimento.

Spegnere fuori da Velair l’interruttore di un’alimentazione abilitata sospende il controllo automatico. Una notifica persistente di Home Assistant e una voce Attività spiegano lo spegnimento esterno e la pausa fino alla ripresa. Il motivo compare anche accanto a **Riprendi controllo automatico** e in Stato in tempo reale. Le temperature disponibili restano visibili durante la pausa. Riprendi per rivalutare la richiesta; riprendere non accende necessariamente l’alimentazione. Parte un nuovo ritardo di accensione quando la richiesta è confermata e resta valido il tempo minimo di spegnimento. La sospensione viene salvata tra i riavvii. Salvare altre modifiche non la elimina. Disabilitare o rimuovere richiede lo spegnimento della precedente uscita.

Uno spegnimento manuale più recente ha la precedenza su un salvataggio o una ripresa già in corso. Riprendi di nuovo esplicitamente se vuoi il controllo automatico dopo quello spegnimento. La sospensione manuale resta salvata anche durante la migrazione delle unità di temperatura e il riavvio.

Un interruttore non disponibile o un comando fallito viene mostrato nell’alimentazione. I tentativi di invio sono limitati e non si ripetono a ogni aggiornamento del sensore. L’accettazione di un comando da parte di Home Assistant non dimostra il funzionamento fisico dell’apparecchio.

Le alimentazioni importate sono disabilitate e sospese. Verifica l’uscita, le stanze e le fonti della richiesta, abilita l’alimentazione, salva e riprendi esplicitamente il controllo automatico quando opportuno. I backup che includono fonti della richiesta configurate richiedono almeno il modello portatile 34. L’allineamento degli incrementi di temperatura su **Zero** richiede il modello 35 e la destinazione **Ripristina la configurazione precedente** richiede il modello 36. Le [sezioni esportate](usage.it.md#portability) determinano il modello usato da Velair.

<a id="supply-correction-notices"></a>
## Avvisi di correzione dell’alimentazione

Se il controllo automatico è attivo, Home Assistant segnala che l’interruttore è acceso e non c’è una richiesta, Velair richiede lo spegnimento dopo aver applicato il ritardo configurato. Se all’accensione segnalata non corrisponde un comando di Velair e Home Assistant segnala un passaggio a spento che corrisponde alla richiesta, Velair pubblica un avviso di correzione individuale. Una correzione conta solo se il contesto di Home Assistant collega lo spegnimento segnalato alla richiesta e l’assenza di domanda è accertata.

Tre correzioni per la stessa alimentazione e lo stesso interruttore in dieci minuti generano un avviso di correzioni ripetute. Le correzioni individuali, le correzioni ripetute e le sospensioni hanno ciascuna una notifica distinta e un limite di una ogni 15 minuti per alimentazione e interruttore. L’assegnazione di un altro interruttore azzera il conteggio delle correzioni ripetute. Velair pubblica una notifica persistente in Home Assistant. Se è disponibile l’integrazione Attività, Velair aggiunge anche una voce per l’interruttore in **Attività**.

Apri l’evento di accensione dell’interruttore in **Attività** per vedere se Home Assistant indica l’azione o l’automazione che lo ha causato. Se è registrato solo un cambio di stato, cerca un comando o un aggiornamento di stato nei registri dell’integrazione del dispositivo. Ad esempio, un’integrazione può segnalare lo spegnimento appena riceve la richiesta e in seguito riportare lo stato acceso, mentre il relè fisico è rimasto sempre acceso. Gli avvisi descrivono gli stati segnalati e le richieste di spegnimento di Velair. Consulta il riscontro del dispositivo per verificare la commutazione fisica.

<a id="preconditioning-master-and-performance"></a>
## Master del precondizionamento e prestazioni

Il [Master del precondizionamento](adaptive-preconditioning.it.md#preconditioning-master) vincola l’inizio della preparazione delle stanze dipendenti. L’alimentazione condivisa segue invece la richiesta delle stanze. Una caldaia controllata da TRV non richiede automaticamente un master; Velair non crea dipendenze tra queste impostazioni.

Il controllore ascolta le entità configurate e usa un solo processo che raggruppa gli aggiornamenti e al massimo un timer per alimentazione. Non esegue polling, non salva campioni di temperatura e non richiede un browser aperto. I normali cambiamenti di temperatura senza un cambiamento significativo dello stato di controllo non diffondono una nuova istantanea completa del pannello.
