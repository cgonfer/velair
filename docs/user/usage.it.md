<a id="usage-guide"></a>
# Guida all’uso

<!-- velair-docs:start -->
Traduzioni: [Originale in inglese](usage.md) · [Español](usage.es.md) · [Français](usage.fr.md) · [Deutsch](usage.de.md) · [Italiano](usage.it.md) · [Nederlands](usage.nl.md) · [Polski](usage.pl.md) · [Português (Brasil)](usage.pt-br.md) · [Português (Portugal)](usage.pt-pt.md) · [Русский](usage.ru.md) · [Stato delle traduzioni](../translation-status.md)

<details>
<summary>Stato di questa traduzione</summary>

| Voce | Stato |
| --- | --- |
| Versione di riferimento | 1.9.3-beta.23 |
| Ultima sincronizzazione | 2026-12-31 |
| Revisione linguistica | Traduzione assistita dall’IA |
| Rispetto all’originale | Sincronizzata con l’originale inglese. |

</details>

---
<!-- velair-docs:end -->

Questa guida spiega Velair dal punto di vista di un utente Home Assistant.

Usa [Gruppi stanza](room-groups.it.md) quando più dispositivi controllano la stessa stanza. Il gruppo possiede una programmazione, un’assegnazione di Profilo e un modello di apprendimento; la Panoramica continua a mostrare i singoli dispositivi. Configura i membri in Gruppi stanza e l’ordine di visualizzazione nelle Impostazioni.

Se più unità interne condividono un’unità esterna che non può riscaldare e raffrescare contemporaneamente, apri **Impostazioni → Compatibilità HVAC**. Scegli **Aggiungi gruppo di compatibilità**, assegna un nome univoco al gruppo e seleziona almeno due dispositivi gestiti. Ogni dispositivo può appartenere a un solo gruppo di compatibilità, anche quando il monitoraggio è disattivato. I membri di uno stesso gruppo stanza possono usare unità esterne diverse. Il monitoraggio lascia invariate le programmazioni, le regolazioni manuali e i comandi inviati ai dispositivi.

Le opzioni **Attiva monitoraggio** e **Notifiche persistenti** sono attive per impostazione predefinita in ogni nuovo gruppo. Disattiva le notifiche per usare le tue automazioni con il sensore [Conflitto di modalità HVAC](sensors.it.md#hvac-mode-conflict). Velair può segnalare le modalità rilevate da Home Assistant, ma non può impedire il blocco dell’apparecchio.

L’intestazione **Compatibilità HVAC** mostra **Conflitto** se almeno un gruppo monitorato presenta modalità opposte. Altrimenti mostra **Non disponibile** se un sensore manca o non è disponibile, **Sconosciuto** se le letture sono incomplete oppure **OK** se nessun gruppo monitorato presenta conflitti. I gruppi disattivati sono esclusi. Se non ci sono gruppi attivi, l’intestazione non mostra alcuno stato.

Espandi la sezione per vedere lo stato di ciascun gruppo. Seleziona una riga per modificare il gruppo o usa il cestino per eliminare il gruppo e il relativo sensore dopo la conferma. Le notifiche precedenti restano in Home Assistant.

<a id="outdoor-sensors"></a>
## Sensori esterni

Se più stanze usano la stessa stazione meteo, scegli il sensore di temperatura, quello di umidità o entrambi in **Impostazioni → Sensori esterni**. Il salvataggio mantiene le selezioni esistenti, anche quando puntano alla stessa entità.

Scegli **Usa sensore globale** separatamente per ciascuna lettura esterna in [Comfort](comfort.it.md#indoor-vs-outdoor) o per la temperatura esterna in [Precondizionamento](adaptive-preconditioning.it.md#outdoor-temperature-sensor). Cambiando il sensore globale si aggiornano solo queste selezioni. Se lo rimuovi, la lettura resta indisponibile finché non scegli una nuova fonte. Per fare un’eccezione, seleziona un sensore specifico nella funzione interessata. La scheda termostato conserva la propria selezione per la visualizzazione della temperatura esterna.

Per configurare più stanze contemporaneamente, scegli **Applica alle zone**. Passa da **Comfort** a **Precondizionamento** per selezionare le letture di ogni stanza. **Seleziona tutto** include tutte le letture disponibili nell’elenco corrente, anche quelle che usano un sensore locale diverso. Deseleziona quelle che vuoi mantenere locali. Le letture che usano già un sensore globale restano collegate e non vengono conteggiate come modifiche. Controlla il totale e il numero di sostituzioni, poi scegli **Applica** per salvare entrambi gli elenchi insieme.

In un gruppo stanza, le impostazioni di Comfort si applicano a ciascun membro. Se solo alcuni membri usano sensori locali diversi, selezionando una lettura compare un’opzione **Sostituisci** separata. **Seleziona tutto** attiva anche questa opzione. Deselezionala per mantenere i sensori locali di quei membri. Il precondizionamento si applica al gruppo ed esclude le zone con controllo esterno. Tutti gli interruttori conservano il loro stato.

<a id="library-order"></a>
## Ordine delle librerie

Usa **Sposta su** e **Sposta giù** accanto alle voci salvate per ordinare Profili, Modalità personalizzate, Modelli, Preset climatici, Gruppi stanza e alimentazioni condivise. I pulsanti appaiono quando sono visibili almeno due voci salvate; le nuove bozze non contano e non ricevono frecce. Sono disponibili su mobile, tablet e desktop. Ogni spostamento viene salvato subito, indipendentemente dalle modifiche in sospeso nell’editor. Scartare una bozza mantiene l’ordine salvato.

I selettori riutilizzano l’ordine della relativa libreria: Configurazione attiva, Profili nelle Modalità, modelli e preset della programmazione, destinazioni di Ritorno programmato e alimentazione nell’editor delle schede. Le opzioni integrate mantengono la posizione. Nuovi Profili, Modalità personalizzate, Modelli, preset e alimentazioni appaiono in fondo; rinominare una voce ne mantiene la posizione.

I Gruppi stanza condividono l’ordine delle unità definito in Impostazioni. Spostare un gruppo nella libreria cambia l’ordine relativo dei gruppi nelle altre viste per unità e mantiene i dispositivi indipendenti nelle loro posizioni. Un nuovo gruppo prende inizialmente la posizione del primo membro. L’ordine dei membri resta un’impostazione separata.

Velair salva l’ordine e lo condivide tra i browser. Includi **Impostazioni** durante esportazione e importazione di un backup per trasferire queste preferenze. Importare solo le risorse mantiene le preferenze locali di ordinamento compatibili.

<a id="climate-name-display"></a>

## Visualizzazione dei nomi dei dispositivi climatici

Nelle **Impostazioni** del pannello laterale, **Visualizzazione dei nomi dei dispositivi climatici** permette di scegliere come vengono identificati i dispositivi gestiti in tutto Velair. **Nomi attuali (predefinito)** mantiene i nomi già visualizzati da Velair, comprese le combinazioni dei nomi del dispositivo e dell’entità. Le installazioni esistenti mantengono automaticamente questo formato.

**Nomi attuali con contesto dell’area** mantiene questi nomi e aggiunge separatamente l’area effettiva di Home Assistant quando più dispositivi gestiti condividono un nome. **Nomi delle entità con contesto** usa il nome proprio dell’entità, o quello del dispositivo se è la sua entità principale, con un contesto Home Assistant separato per i nomi ripetuti. Per un dispositivo chiamato `Test` e un’entità chiamata `Test 2`, il formato attuale è `Test Test 2`; il formato dell’entità è `Test 2`, con il contesto dell’area o del dispositivo quando necessario. L’area propria dell’entità ha la precedenza su quella del suo dispositivo.

Quando il contesto dell’area o del dispositivo non permette di distinguere nomi ripetuti, l’ID dell’entità rimane disponibile come riferimento. Le opzioni dei menu a discesa nativi mostrano il contesto sulla stessa riga. I nomi personalizzati delle schede e i nomi dei Gruppi stanza mantengono la priorità. Velair salva la preferenza e la condivide tra browser e schede; modificala dalle Impostazioni del pannello laterale. Non rinomina le entità di Home Assistant e non ne cambia gli ID, le programmazioni o i comandi climatici. Le versioni precedenti di Home Assistant mantengono i nomi esistenti quando i metadati strutturati dei nomi non sono disponibili.

<a id="sensor-entity-ids"></a>

## ID entità dei sensori

I nuovi sensori Velair usano l’ID entità del dispositivo climatico di origine e la funzione del sensore come base dei loro ID iniziali. Home Assistant applica le proprie regole di denominazione e risolve gli ID già occupati. Dispositivi con lo stesso nome visibile possono quindi ricevere ID di sensori distinguibili. I nomi dei sensori continuano a essere tradotti come prima.

I sensori esistenti mantengono gli ID registrati, compresi quelli personalizzati. Cambiare **Visualizzazione dei nomi dei dispositivi climatici**, importare le Impostazioni o riavviare non li rinomina.

Gli amministratori possono aprire **Impostazioni → Manutenzione → Verifica gli ID entità dei sensori** per esaminare i sensori esistenti. La revisione mostra il dispositivo di origine, l’ID attuale e quello proposto, compresi i sensori senza suffisso numerico e i sensori diagnostici disabilitati. Non viene selezionato nulla automaticamente. Seleziona le modifiche desiderate e conferma la ridenominazione; puoi anche chiudere la revisione senza apportare modifiche. Aggiornare la revisione ne cancella le selezioni. Una proposta modificata o non più aggiornata deve essere riesaminata prima di poter essere applicata.

Cambiare un ID entità può richiedere aggiornamenti ad automazioni, dashboard, modelli e riferimenti esterni. Controlla questi riferimenti prima di confermare; Velair non garantisce di riscriverli. Questa operazione non modifica i nomi dei sensori, le identità interne, le impostazioni o i comandi climatici. Se un lotto non riesce, Velair tenta di ripristinare gli ID precedenti e segnala le modifiche che rimangono.

<a id="panel-navigation-and-direct-links"></a>
## Navigazione del pannello e collegamenti diretti

**Panoramica** è sempre disponibile come scheda. Se le schede non entrano tutte, scorri orizzontalmente la barra. **Altro** rimane nell’intestazione di Velair e apre una finestra di dialogo sopra la sezione attuale. Seleziona una scorciatoia per aprire la relativa sezione e chiudere la finestra. Nei browser che non supportano le finestre modali, **Altro** apre direttamente l’editor completo del menu.

Seleziona **Personalizza menu** nella finestra per aprire il catalogo completo e scegliere cosa mostrare nella barra delle schede e in **Altro**. Seleziona la griglia vuota accanto a una sezione senza scheda per aggiungere la scorciatoia. Una griglia piena indica che la scorciatoia è inclusa. Selezionala di nuovo per rimuoverla. La puntina permette di scegliere **Mostra come scheda** o **Nascondi scheda**. Una puntina piena indica che la sezione è visibile come scheda. Al primo accesso all’editor da telefono, un breve suggerimento spiega come usare le puntine. Se la nuova scheda è fuori dalla parte visibile della barra, Velair conferma che è stata aggiunta.

Per **Programmazioni e Profili** e **Modelli e preset**, la puntina con la freccia apre un menu in cui puoi mostrare una sola sezione, entrambe insieme oppure nessuna. Un segno di spunta identifica ciascuna sezione accessibile dalla barra delle schede. Se due sezioni condividono una scheda, scegli quale aprire per prima in **All’apertura della scheda**. Puoi anche aprire direttamente ciascuna sezione dall’editor del menu.

Le preferenze di navigazione vengono salvate per il tuo account Home Assistant su quella installazione. Quando aggiorni Velair, le schede esistenti mantengono ordine e aspetto. Al primo aggiornamento alle schede personalizzabili, Velair parte da **Programmazioni** e aggiunge le schede per le funzioni che hai già configurato. I nuovi account iniziano con **Programmazioni**. Puoi nascondere tutte le schede facoltative.

Inizialmente **Altro** contiene tutte le sezioni senza scheda. Gli elenchi brevi mostrano direttamente le scorciatoie. Quelli più lunghi usano le stesse categorie del catalogo. Per esempio, se mostri solo **Programmazioni predefinite** nella barra delle schede, **Programmazioni del profilo** compare in **Altro**. La scheda combinata **Programmazioni e Profili** comprende entrambe. Quando modifichi le scorciatoie in **Altro**, Velair salva la selezione, anche se vuota. **Personalizza menu** resta sempre disponibile nella finestra. Se fissi una sezione selezionata, la sua scorciatoia sparisce da **Altro** finché la sezione è accessibile dalla barra. Ricompare quando togli la puntina.

Seleziona **Personalizza Altro…** nell’editor del menu per ordinare le scorciatoie o modificare il pulsante nell’intestazione. **Automatico** segue l’ordine del catalogo e raggruppa gli elenchi più lunghi per categoria. Scegli **Personalizzato** e usa le frecce per ordinare un elenco senza categorie. Se torni ad **Automatico**, l’ordine personalizzato rimane salvato per il futuro. In **Formato del pulsante**, confronta **Icona e testo** e **Solo icona** nell’anteprima dell’intestazione. Le modifiche vengono salvate subito nel tuo account e mantengono la selezione delle scorciatoie.

Scegli **Personalizza schede…** nell’editor del menu. Puoi scegliere **Icona e testo**, **Solo icona** o **Solo testo** per ogni scheda visibile, compresa **Panoramica**. Usa **Sposta su** o **Sposta giù** per cambiare l’ordine. Le modifiche vengono salvate subito. Quando mostri una scheda, viene aggiunta in fondo. Quando la nascondi, le altre mantengono lo stesso ordine. Passare da una sezione a entrambe in uno stesso gruppo, o viceversa, mantiene la posizione della scheda.

Usa **Ripristina schede** nella stessa finestra di dialogo per visualizzare in anteprima e ripristinare le impostazioni predefinite del tuo account. Vengono ripristinate le schede **Panoramica** e **Programmazioni**, il loro ordine e aspetto e la sezione iniziale di ciascun gruppo. Le scorciatoie selezionate per **Altro** restano invariate. Puoi poi tornare a un editor aperto e continuare a lavorare sulla bozza.

Se Velair mostra una breve introduzione dopo l’aggiornamento, puoi chiuderla e riaprirla in seguito con **Novità del menu**. **Controlla le schede** apre l’editor del menu e completa l’introduzione. Seleziona **Non mostrare più** prima di premere **Salta** per disattivarla per il tuo account.

Il pannello della barra laterale aggiorna l’URL quando apri una sezione, cambi sottosezione o apri l’editor del menu. Aprire o chiudere **Altro** lascia invariato l’URL. Aggiornare la pagina o aprire un URL copiato ripristina quella sezione. Anche Indietro e Avanti del browser seguono queste visite.

| Sezione | Percorso |
| --- | --- |
| Panoramica | `/velair` |
| Editor del menu | `/velair/more` |
| Programmazioni: Default | `/velair/schedules/default` |
| Programmazioni: Profili | `/velair/schedules/profiles` |
| Modalità | `/velair/modes` |
| Modelli: Modelli | `/velair/templates/templates` |
| Modelli: Preset climatici | `/velair/templates/presets` |
| [Controllo alimentazione](shared-climate-supply.it.md) | `/velair/supply-control` |
| [Gruppi stanza](room-groups.it.md) | `/velair/room-groups` |
| Sensori | `/velair/sensors` |
| Comfort | `/velair/comfort` |
| Precondizionamento | `/velair/preconditioning` |
| Ritorno programmato | `/velair/planned-return` |
| Diagnostica | `/velair/diagnostics` |
| Impostazioni | `/velair/settings` |

Usa questi percorsi nelle azioni di navigazione delle dashboard Home Assistant oppure aggiungili al tuo indirizzo Home Assistant per creare un collegamento completo. Aprire un collegamento seleziona una sezione; non attiva una modalità né cambia impostazioni climatiche.

Per esempio, un pulsante della dashboard può aprire la libreria dei preset climatici:

```yaml
type: button
name: Velair climate presets
icon: mdi:thermometer-lines
tap_action:
  action: navigate
  navigation_path: /velair/templates/presets
```

Cambia `navigation_path` con un qualsiasi percorso della tabella. Usa l’[azione standard di navigazione delle dashboard](https://www.home-assistant.io/dashboards/actions/) di Home Assistant. Per un segnalibro o un collegamento da un’altra applicazione, usa il tuo indirizzo Home Assistant seguito dal percorso, per esempio `https://your-home-assistant.example/velair/schedules/profiles`.

`/velair/schedules` apre Default e `/velair/templates` apre Modelli. `/velair/preconditioning` apre il precondizionamento adattivo e `/velair/planned-return` apre la scheda separata Ritorno programmato. I vecchi collegamenti alle sottosezioni di Precondizionamento aprono ancora la scheda corrispondente. `/velair/overview` apre Panoramica e il vecchio percorso `/velair/profiles` apre Modalità. Una sottosezione sconosciuta apre quella predefinita della propria scheda; una scheda sconosciuta apre Panoramica. Questi percorsi sono normalizzati senza aggiungere voci alla cronologia.

I collegamenti non conservano la selezione di singoli dispositivi, giorni, profili, modelli o preset. Le modifiche non salvate non vengono recuperate dopo un aggiornamento. Le conferme esistenti si applicano quando la navigazione scarterebbe modifiche; annullare mantiene sezione e URL attuali. Le schede Lovelace facoltative mantengono gli URL delle loro dashboard.

Mentre il pannello laterale è aperto, le schede condividono gli ultimi dati confermati del backend. Dopo il primo caricamento, cambiare scheda non ripete il caricamento iniziale. Gli aggiornamenti continuano durante la navigazione e restano valide le conferme delle modifiche non salvate. Aggiornare la pagina ricarica i dati e non recupera le bozze. Le schede Lovelace usano una sessione separata dal pannello. Quelle montate sulla stessa connessione Home Assistant condividono caricamento iniziale e aggiornamenti in tempo reale, mantenendo controlli e modifiche propri. Lovelace può mantenerle montate passando a un’altra vista della dashboard, permettendo di tornare senza ricaricarle. La sessione condivisa si chiude quando viene smontata l’ultima scheda; aggiornare la pagina avvia un nuovo caricamento. Non servono modifiche YAML.

<a id="help-and-documentation"></a>
## Aiuto e documentazione

Apri **Impostazioni → Aiuto e comunità** per consultare la documentazione, segnalare problemi in GitHub Issues o condividere domande e suggerimenti in Discussions. Usa l’icona di aiuto accanto a un’intestazione o a destra di una scelta del sottomenu per aprire una breve spiegazione e **Apri la guida**. Aprire l’aiuto di un sottomenu non lo seleziona né cambia le modifiche. Spiegazione e guida corrispondono alla scelta, anche se non è la sezione attiva. Nelle impostazioni, anche l’aiuto di **Modifiche esterne** offre la guida. Le icone di aiuto usano lo stesso punto interrogativo e si evidenziano al passaggio del puntatore; quelle informative continuano a dare brevi spiegazioni dei campi. Chiudi il dialogo con il pulsante, Escape o un clic all’esterno; il focus torna all’icona di aiuto.

Le brevi spiegazioni restano disponibili in Velair in tutte le lingue supportate dell’interfaccia, anche senza connessione internet. I collegamenti usano la lingua Home Assistant quando esiste una traduzione, altrimenti l’inglese per quella guida. Il collegamento mostra **In inglese** solo quando manca la traduzione nella tua lingua. Le guide tradotte mostrano sincronizzazione con la fonte e stato della revisione linguistica, con un collegamento all’originale inglese quando ci sono modifiche in attesa. Le build delle versioni pubblicate aprono la documentazione del tag corrispondente; quelle di sviluppo aprono quella attuale su `main`. I collegamenti alla documentazione e alla comunità aprono GitHub in una nuova scheda e richiedono internet solo all’apertura; non caricano automaticamente diagnostica o configurazione locale.

<a id="concepts"></a>
## Concetti

Velair gestisce le programmazioni delle entità `climate.*` selezionate durante la configurazione dell’integrazione. Ogni entità selezionata è una zona climatica gestita.

Una programmazione è composta da blocchi per giorno della settimana. Un blocco inizia a un’ora specifica e può:

- impostare una temperatura obiettivo, eventualmente con modalità HVAC e opzioni supportate come ventilazione, preset, oscillazione, oscillazione orizzontale o umidità obiettivo;
- impostare una o più opzioni supportate senza inviare una temperatura o cambiare modalità HVAC;
- cambiare solo modalità HVAC lasciando l’obiettivo al controllo del dispositivo;
- spegnere l’entità climatica.

Un blocco resta attivo fino all’inizio del prossimo nella settimana. Include mezzanotte e giorni vuoti: prima del primo blocco di un giorno, Velair mantiene il più recente di un giorno precedente. La sequenza mostra separatamente questo periodo ereditato, chiarendo dove il blocco è stato configurato.

<a id="external-adjustments-and-manual-adjustment"></a>
## Regolazioni esterne e regolazione manuale

Ogni zona può scegliere cosa fa Velair quando modalità HVAC o obiettivo cambiano esternamente, per esempio da scheda Home Assistant, telecomando IR o altra automazione. Configura **Modifiche esterne** nella riga di ogni dispositivo gestito in **Impostazioni**:

- **Mantieni l'automatico** è il valore predefinito e riapplica l’intento attuale di Velair.
- **Fino al prossimo blocco** rispetta la regolazione fino all’inizio del prossimo blocco effettivo.
- **Per una durata** riprende dopo i minuti configurati.
- **Fino alla ripresa** attende un’azione esplicita.

Durante la cessione del controllo, la panoramica seleziona **Regolazione manuale** nel controllo permanente Automatico/Manuale. Non è la modalità Velair **Manuale**: quella descrive come sono stati scelti i profili, mentre la regolazione manuale indica chi controlla un dispositivo. La ripresa riapplica la programmazione del profilo attivo, Default o altro intento attuale. Gli altri motivi indipendenti di pausa restano validi.

La panoramica seleziona **Programmazione automatica** mentre Velair controlla il dispositivo. Seleziona **Regolazione manuale** per mantenerne lo stato attuale senza modificarlo prima; usa il criterio manuale già salvato. Con **Mantieni l'automatico** salvato, un’azione manuale esplicita resta manuale fino alla ripresa senza cambiare quell’impostazione. Chiama `velair.enter_manual_adjustment` con il solo ID dell’entità climatica per acquisire lo stato attuale di riscaldamento, raffrescamento, spegnimento o intervallo nativo con il criterio salvato.

Con **Mantieni l'automatico**, Room Assist ricalcola e riapplica il proprio obiettivo prioritario. Con un criterio manuale cede il controllo senza ripristinare la correzione programmata. Sono supportati obiettivi singoli e intervalli nativi.

La guida completa spiega limiti di rilevamento, tutti i criteri, regolazioni ripetute, profili e modalità, priorità di incrementi e pause, riavvii, YAML esatto di servizi/eventi e sequenze reali passo passo. Consulta [Modifiche esterne e regolazione manuale](manual-control.it.md).

Velair calcola gli eventi futuri nel backend e programma callback precisi eseguiti una volta tramite Home Assistant. Il frontend si iscrive agli aggiornamenti tramite WebSocket, senza interrogazioni periodiche continue.

Durante un episodio di Ritorno programmato, la Panoramica mostra un riepilogo compatto della casa: origine settimanale o singola, processo attuale e ora pertinente di conferma o arrivo. Usa il normale sfondo delle schede del tema, un bordo viola discreto e l’icona principale del ritorno; le altre icone mantengono il colore del testo. Un ritorno futuro accettato aggiunge conteggi di preparazione con aiuto al passaggio del mouse, da tastiera e al tocco. Un’assenza confermata aggiunge una sequenza compatta in sola lettura con orari e Modalità di partenza/arrivo, accanto al riepilogo se c’è spazio o sotto nei contenitori stretti. Il pulsante di navigazione apre la scheda Ritorno programmato senza duplicare i controlli della partenza. Un problema può restare visibile anche senza partenza attiva.

Ogni dispositivo interessato mostra un segnale viola di rientro pianificato quando il backend indica controllo attuale di Assenza o preparazione all’arrivo. Stato normale, profilo e Room Assist restano visibili. Gli orari di preparazione futuri sono informazioni previsionali, non un segnale di controllo attivo. Manuale, incremento, pause indipendenti, arresto ed esecuzione esterna mantengono la priorità. Un dispositivo che mantiene semplicemente Default in una modalità Assenza personalizzata non riceve il segnale Assenza. L’indicatore descrive l’intento, non costituisce una prova di comando consegnato o obiettivo raggiunto.

Le informazioni di preparazione del ritorno sono separate dall’indicatore di autorità: ogni dispositivo può mostrare stato in attesa, in preparazione, pronto, sospeso, non disponibile o solo all’arrivo, inizio stimato, obiettivo e motivo pertinente anche seguendo ancora Assenza. Le stime mancanti non vengono sostituite con orari ipotetici. I ritorni inattivi non mantengono un’anteprima futura.

In **Impostazioni → Dispositivi e gruppi** le righe sono inizialmente compresse. Seleziona più nomi per vedere le impostazioni insieme oppure usa **Espandi tutti** e **Comprimi tutti**. La voce **Passi di frenata Alto** appare se Room Assist è attivo per la zona. Seleziona **Riordina** per trascinare le righe dalla maniglia o spostarle con le frecce. Velair salva ogni spostamento. Con **Fine** si riaprono le righe che avevi espanso.

Se il tuo hub mette i comandi in coda, espandi la zona e disattiva **Ripeti invio automaticamente** in **Comportamento**. L’opzione è attiva per impostazione predefinita nelle zone controllate localmente. Tutti i membri di un gruppo stanza condividono la stessa impostazione. Velair continua a verificare la conferma e mostra il risultato in [Diagnostica](diagnostics.it.md). Per sapere cosa succede alla riconnessione, consulta [Invio affidabile dei comandi climatici](resilient-climate-delivery.it.md).

Quando un dispositivo non pubblica `target_temp_step`, la riga in **Impostazioni** mostra **Incremento temperatura**. Velair usa `1` per impostazione predefinita e permette di fornire il passo reale positivo. Ricorda l’ultimo passo valido Home Assistant, così la scomparsa dell’attributo non invalida obiettivi decimali esistenti. Un passo pubblicato attuale ha sempre priorità. Salvare un valore manuale mentre manca l’attributo sostituisce quello ricordato come alternativa. Se l’entità pubblica poi nuovamente un passo, Velair ricorda la nuova griglia anche se conserva il valore manuale.

Se il termostato accetta 68 °F ma Velair cambia il valore in 68,1 °F, seleziona **Confronta esempi** in **Allineamento degli incrementi di temperatura** in **Impostazioni → Dispositivi e gruppi**. **Minimo del dispositivo** mantiene il comportamento precedente. **Zero** usa multipli dello stesso incremento. Il selettore compare solo quando le opzioni danno risultati diversi. Vedi [Allineamento degli incrementi di temperatura](temperature-units.it.md#temperature-step-alignment).

**Diagnostica** offre un’istantanea in sola lettura del pianificatore e delle zone, una cronologia limitata solo di esecuzione e un rapporto JSON con dati sensibili rimossi per le segnalazioni. Non aggiunge interrogazioni periodiche e non dipende da Recorder. Su desktop le colonne del registro sono ridimensionabili per la sessione; si azzerano al ricaricamento e non vengono salvate. Su mobile gli stessi eventi usano un layout compatto adattabile.

La diagnostica mostra anche stato del rientro domestico, partecipazione effettiva del dispositivo selezionato, stima della preparazione e motivi di sospensione. La disabilitazione della routine settimanale è separata dalla disponibilità dei rientri occasionali. La categoria **Rientro pianificato** registra pianificazione accettata, conferma, partenza, cambi di arrivo, avvii della preparazione, completamento, annullamento ed errori. Condivide il limite di 100 eventi e si azzera al riavvio; le preferenze delle categorie restano salvate. Aggiornare le viste non aggiunge voci. I rapporti includono il contesto, rimuovendo identificatori di modalità e profili anche quando si includono esplicitamente gli ID delle entità.

<a id="home-assistant-entities"></a>
## Entità Home Assistant

Velair crea entità persistenti Home Assistant che completano i suoi eventi transitori:

- **Prossimo evento programmato** è un sensore timestamp della prima azione in attesa. Gli attributi includono tutti gli eventi alla stessa ora, l’applicazione calcolata e l’orario originale quando il precondizionamento anticipa il blocco.
- **Stato della programmazione** descrive inattività, programmazione, sostituzione o pausa. Gli attributi includono modalità globale e scadenza della pausa; eventi futuri e sostituzioni di zona restano nei sensori dedicati evitando duplicazioni nella cronologia Recorder.
- **Stato della diagnostica** è un sensore enumerato diagnostico con `ok`, `warning` ed `error`. Espone solo attributi compatti: stato del pianificatore, conteggi dei dispositivi sani/con avvisi/con errori, conteggi e codici dei problemi attivi. Rende disponibile lo stato attuale senza testo grezzo delle eccezioni.
- Il sensore **Temperatura obiettivo attiva** viene creato per ogni dispositivo e mostra l’obiettivo gestito, compresi incrementi e blocchi anticipati. L’unità segue l’entità climatica. Per intervalli nativi lo stato singolo è indisponibile perché non esiste un unico valore corretto; usa gli attributi `target_temp_low` e `target_temp_high`.
- **Programmazione della zona** segue il programma settimanale durante le pause, le regolazioni manuali e l’Incremento. Usa [il blocco corrente e la prossima modifica](sensors.it.md#zone-schedule) in una dashboard o con un controller separato.
- Il sensore **Condizione ambientale** viene creato per dispositivo e mostra stati leggibili come confortevole, freddo, umido o caldo e umido. Mantiene qualità dei dati e ID delle fonti come attributi compatti senza copiare letture originali di temperatura o umidità.
- Il sensore **Opportunità di ventilazione** viene creato per dispositivo. Espone una classificazione prudente osservativa sull’utilità dell’aria esterna per avvicinare la stanza alla zona Comfort configurata. Non apre finestre né controlla il dispositivo.
- Il sensore **Qualità dell’aria** viene creato per dispositivo e mantiene la valutazione CO2 indipendente: buona, elevata, scarsa, non disponibile o non monitorata.
- **Sostituzione della zona** mostra nessuna sostituzione, incremento attivo o pausa attiva.
- **Controllo della zona** viene creato per dispositivo e indica controllo locale `automatic`, regolazione manuale attiva o fornitore esterno responsabile dell’esecuzione fisica. Gli attributi forniscono contesto di pianificatore, profilo, modalità e regolazione manuale. Un’eccezione esplicita di profilo aggiunge `profile_override: true`.
- **Diagnostica consegna** è un sensore diagnostico per dispositivo, disabilitato per impostazione predefinita. Espone l’ultimo esito solo di esecuzione e l’ultimo obiettivo la cui sequenza completa è stata accettata, senza errori grezzi o affermazioni sul comportamento fisico.
- **Avvio del precondizionamento** è un sensore timestamp dell’avvio calcolato del prossimo blocco anticipato o di quello attivo. Include orario di comfort, anticipo, direzione, origine del modello, obiettivo e modalità HVAC.
- **Room Assist** espone lo stato attuale e il contesto compatto dell’obiettivo senza duplicare letture originali di stanza e dispositivo.
- **Programmazione automatica** e **Modalità** sono entità di controllo modificabili. Spegnere la programmazione automatica la arresta senza termine; accenderla riprende la programmazione attiva. Una modalità personalizzata attiva i profili associati, **Predefinito** azzera l’insieme. **Manuale** indica che nessuna modalità personalizzata descrive tutti i profili effettivi. Con eccezioni di zona, `base_mode_id` e `base_mode_name` conservano la modalità di base. Gli attributi in tempo reale mostrano anche gli ID dei profili di base ed effettivi e le eventuali eccezioni. Velair lo mostra come stato anziché azione. Usa `velair.pause` per una pausa temporanea con durata.

Queste entità riutilizzano istantanee backend, ricevono aggiornamenti dal dispatcher e non interrogano periodicamente Home Assistant. Gli eventi servono per reagire a transizioni; le entità per conoscere lo stato attuale. Room Assist può correggere l’obiettivo dopo quello accettato; usa il sensore dedicato per il contesto della correzione applicata. Consulta [Riferimento dei sensori](sensors.it.md) per elenco completo, attributi ed esempi e [Sensori di controllo della zona e invio dei comandi](zone-sensors.it.md) per i contratti più dettagliati su controllo, Comfort, ventilazione e invio.

Rimuovendo un dispositivo dalle opzioni Velair, i suoi sensori generati vengono rimossi dal registro Home Assistant al ricaricamento. Le entità globali e quelle di altre integrazioni non sono interessate. Aggiungerlo di nuovo ricrea i sensori con ID univoci deterministici.

Home Assistant sceglie i nomi tradotti delle entità dalla lingua backend alla prima creazione. Cambiare solo la lingua dell’interfaccia di un utente non rinomina le voci esistenti. Puoi rinominarle manualmente in Home Assistant senza cambiarne il comportamento Velair.

<a id="open-velair"></a>
## Aprire Velair

Dopo la configurazione, Velair compare nella barra laterale di Home Assistant.

Il pannello laterale è l’interfaccia consigliata. La scheda Lovelace facoltativa serve per incorporare pannelli Velair specifici in una dashboard esistente.

Nelle dashboard di tipo Sezioni, le schede Velair usano un’altezza automatica affinché i controlli espansi, le zone aggiuntive e il testo su più righe riservino spazio sopra la scheda successiva. Se dopo l’aggiornamento una scheda esistente continua a sovrapporsi a un’altra, controlla il suo YAML nella dashboard: rimuovi un valore numerico di `grid_options.rows` oppure impostalo su `auto`. Le opzioni di layout salvate prevalgono sui valori predefiniti della scheda:

```yaml
grid_options:
  columns: 12
  rows: auto
```

L’elenco dei prossimi eventi nella Panoramica e le schede della dashboard mostrano il prossimo cambiamento di controllo previsto per ogni dispositivo, compresi preparazione stimata e arrivo durante un Ritorno programmato confermato. Tutte le righe condividono la disposizione compatta nome/fonte/ora/azione/HVAC, senza sottotitolo di stato sotto il nome. La guida finale spiega fase e, quando il ritorno ha priorità, Modalità di arrivo, sospensione e riferimento settimanale attuale. Si apre al passaggio del mouse, al focus da tastiera o al tocco. Le sospensioni spiegano le condizioni prioritarie senza promettere un avvio bloccato. I sensori dei prossimi eventi e le viste di anticipo settimanale mantengono il significato settimanale. Sono previsioni informative: non cambiano l’esecuzione né confermano l’invio al dispositivo.

La panoramica delle zone usa schede compatte adattabili per mostrare cosa stanno facendo Velair e il dispositivo in ogni stanza. Quando l’entità comunica `hvac_action`, il riepilogo usa Riscaldamento, Raffrescamento, Deumidificazione, Ventilazione, Inattivo, Spento, Preriscaldamento o Sbrinamento come stato principale. Identifica poi stato Velair programmato, manuale, incremento, pausa, precondizionamento o automazione disattivata, modalità HVAC comunicata e tempi pertinenti senza ripetere l’attività in un altro segnale. Se `hvac_action` manca o non è valido e l’apparecchio è in modalità Riscaldamento o Raffreddamento, la scheda mostra la modalità richiesta e indica che l’attività non è segnalata. Lo stato Spento segnalato ha la precedenza su attività precedenti. L’intestazione mostra **Spento · Room Assist**, **Spento · Manuale** o **Spento · Programmazione** quando i dati di controllo attuali permettono di risalire al motivo. Negli altri casi mostra **Spento** con il motivo non identificato. Se è Room Assist a spegnere l’apparecchio, appare la soglia per la riattivazione, quando disponibile. Le protezioni dei tempi minimi mostrano **In attesa di spegnimento** o **In attesa di riavvio** e il tempo rimanente prima che il controllo possa intervenire. Durante l’attesa l’attività di riscaldamento o raffrescamento rimane visibile. Questi tempi riguardano la protezione dei cambi di modalità comandati. L’avvio del compressore dipende dall’apparecchio. Ogni scheda presenta prima nome e ID, poi profilo attivo e segnali ordinati Room Assist/Comfort/aria/dati. A larghezze molto ampie condividono l’intestazione col riepilogo; nelle schede strette, mobile e Lovelace compatto, identità e stato restano affiancati finché c’è spazio. Nelle schede più strette, lo stato passa sotto l’identità. I segnali Profilo e Comfort occupano l’intera riga sottostante. Le etichette Profilo, ritorno, Room Assist e Comfort/aria/dati condividono tipografia compatta e disposizione icona/etichetta e valore. Il ritorno ha un accento viola discreto; Comfort distingue normale, informazione, avviso ed errore. I valori lunghi possono essere abbreviati visivamente per mantenere l’altezza compatta; il testo completo resta nella guida al passaggio del mouse, al focus da tastiera o al tocco. Il riepilogo usa icona coerente, testo equilibrato e accento discreto, senza intestazione fissa o badge decorativo. Con Room Assist attivo o in mantenimento, i dettagli sono raggruppati come Temperatura (dispositivo, sensore), Obiettivo (dispositivo, programmato) e Offset orientato alla direzione. Valori mancanti sono omessi. I segnali neutri restano discreti; il colore di avviso è riservato a condizioni da controllare.

Quando l’obiettivo corrente proviene da un preset Velair salvato, **Panoramica** mostra accanto all’obiettivo un’icona neutra a forma di termometro. L’icona identifica un preset della libreria, indipendente dalla modalità preset nativa del dispositivo. In Diagnostica, **Configurazione attiva** raccoglie sotto **Preset Velair** il nome e la chiave selezionabile per le automazioni. I blocchi con impostazioni proprie non hanno l’icona, anche se la loro temperatura coincide con quella di un preset salvato. Incremento, Regolazione manuale, pause ed esecuzione esterna non mantengono il preset del blocco precedente.

**Prossimi eventi** e **Ritorno programmato** mostrano la stessa icona accanto a ogni obiettivo o azione futura. Il loro preset può essere diverso da quello attivo. Un intervallo ha una sola icona per entrambi i limiti. L’icona del preset Velair è assente nella scheda del termostato.

Passa con il puntatore sull’icona, toccala o selezionala con la tastiera per aprire la guida contestuale standard con **Preset: nome completo**. L’icona si adatta alla dimensione dell’obiettivo accanto a cui compare, senza mostrare il nome o una sottolineatura al passaggio del puntatore. Premi Esc o tocca fuori per chiudere la guida. Se l’obiettivo corretto di una stanza raggruppata differisce dall’obiettivo nominale del preset, la guida indica anche quest’ultimo. Per gli obiettivi **Spento**, di sola modalità o di sole opzioni, accanto all’icona compare l’azione corrispondente. In Diagnostica, il nome è abbreviato a un massimo di 24 caratteri visibili, compresi i puntini di sospensione. La chiave selezionabile per le automazioni è riportata per intero sotto il nome. La guida mostra il nome completo. La visualizzazione non modifica il nome o la chiave salvati.

La scheda Lovelace supporta questi valori `view`:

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
### Scheda dello stato in tempo reale della fornitura

Scegli la vista `supply-live` nell’editor visivo e seleziona per nome una fornitura configurata nel controllo della fornitura. La scheda integra lo stesso monitor in sola lettura del pannello laterale: letture del backend, obiettivi, isteresi e richiesta di riscaldamento o raffrescamento, con un climate per riga e altezza adattata al contenuto. Riceve aggiornamenti in tempo reale finché è montata, anche fuori dall’area visibile; rimuovendola si annulla la sottoscrizione. Non modifica la fornitura né le sue regole.

L’editor salva l’ID interno stabile della fornitura in `supply_id`. Nell’esempio, sostituisci `boiler` con l’ID salvato dall’editor; non è un ID di entità `switch.*` né di gruppo stanza. Non viene selezionata automaticamente alcuna fornitura. Se quella selezionata viene eliminata, la scheda chiede di sceglierne un’altra invece di passare alla prima disponibile.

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

Le sei opzioni di visualizzazione hanno valore `true` per impostazione predefinita. Imposta un’opzione su `false` per nascondere quell’informazione abituale. Il campo facoltativo `title` sostituisce il titolo predefinito quando l’intestazione è visibile.

| YAML | Informazione |
| --- | --- |
| `supply_show_header` | Intestazione |
| `supply_show_connection` | Indicatore di connessione in tempo reale |
| `supply_show_switch_state` | Stato dell’interruttore |
| `supply_show_room_count` | Numero di stanze che richiedono la fornitura |
| `supply_show_legend` | Legenda del grafico |
| `supply_show_demand_description` | Descrizione abituale della richiesta, come Richiesta stimata |

Caricamento, errori, disconnessione, sospensione, stato sconosciuto dell’interruttore o della richiesta e attese in corso restano visibili anche disattivando tutte le opzioni. Nascondere le informazioni abituali non nasconde le condizioni che influiscono sull’interpretazione delle letture.

<a id="planned-return-card"></a>
### Scheda del rientro pianificato

Aggiungi a una dashboard gli stessi controlli di rientro domestico della barra laterale:

```yaml
type: custom:velair-card
view: planned-return
```

Per una normale partenza pendente, una riga del timer spiega la verifica della casa vuota e mostra la scadenza backend nell’ora locale Home Assistant. La configurazione di assenza si applica solo dopo la conferma se tutte le fonti indicano ancora assenza. Prima della conferma non c’è un conto alla rovescia in tempo reale o una sequenza della partenza. Con **Applica configurazione assenza ora**, Assenza e la sua sequenza iniziano subito; la conferma della partenza abilita separatamente il ritorno automatico tramite presenza, mentre preparazione e arrivo programmati restano attivi.

L’editor visivo chiama la vista **Ritorno programmato**. Mostra solo i controlli compatti del **Ritorno singolo**, con conteggi delle fonti di presenza, assenza e sconosciute in alto a destra. Il ritardo salvato di conferma compare solo prima di un’assenza attiva confermata. Senza fonti salvate, gli indicatori sono omessi: **Pianifica il ritorno** conferma esplicitamente la partenza e attiva subito Assenza. L’arrivo salvato controlla ancora preparazione e destinazione; Velair non rileva l’arrivo fisico senza fonti. Quelle configurate sconosciute/non disponibili mantengono l’attesa normale salvo selezione di **Applica configurazione assenza ora**, e la routine settimanale richiede fonti. Imposta data e ora future prima di uscire o quando sei già fuori. Un episodio attivo offre solo **Annulla** e **Modifica arrivo**. Annullare interrompe il rientro e ripristina modalità/profili precedenti dopo partenza confermata o Assenza manuale immediata, anche prima della conferma della partenza monitorata; una normale conferma pendente non cambia selezione. Per esempio, partendo da Comfort con ritardo di cinque minuti: annullare dopo due lascia Comfort, annullare dopo Assenza ripristina Comfort e i profili originali. Consulta gli [esempi di annullamento](planned-return.it.md#cancelling-a-return-examples), inclusi avvii senza sensori, modifiche di arrivo e selezioni esplicite. Finito o annullato il rientro, compare un nuovo modulo data/ora anche se tutti risultano ancora assenti. **Pianifica il ritorno** resta visibile ma disabilitato se configurazione o pianificatore non sono disponibili. La barra laterale usa gli stessi pulsanti e nuovo modulo. Solo indicatori finali di presenza/ritardo sono specifici della scheda; la barra laterale conserva configurazione completa settimanale, presenza e preparazione. Entrambe mostrano una fase compatta sotto il titolo con tooltip esplicativo; durante la conferma il titolo del processo fornisce il contesto. Prima della partenza confermata, un’icona accessibile e **Arrivo previsto** identificano il ritorno salvato, allineati a titolo/stato; il valore è un indicatore cliccabile senza matita o sottolineatura. Il grafico confermato usa una superficie di arrivo scura simile a un campo, con la stessa tipografia della partenza, senza matita né sottolineatura. Entrambi aprono lo stesso editor. **Indietro**, blu con freccia, scarta la modifica locale e chiude ripristinando l’arrivo salvato. Avviso e protezione di navigazione si cancellano; la configurazione della routine non salvata resta protetta. Riaprire parte dal salvato; il successo chiude, errori e aggiornamenti mantengono la bozza. Orari di partenza e arrivo usano la stessa tipografia; Annulla è rosso pieno compatto con testo bianco sotto i dati a sinistra, solo con ritorno annullabile ed editor chiuso. Modificando, **Indietro** è a sinistra e Modifica arrivo verde a destra. Entrambi hanno superfici visibili di 32 pixel entro aree tattili di 44. I contatori restano in alto a destra; il ritardo scompare dopo la partenza confermata.

Configura fonti di presenza, modalità, conferma dell’assenza e routine settimanale nella scheda **Ritorno programmato** della barra laterale. La scheda usa quella configurazione salvata; non espone campi di configurazione o interruttore settimanale. I filtri dei termostati non limitano la scheda domestica. Dashboard e barra laterale aggiornano lo stesso episodio backend; le bozze di arrivo restano locali a ogni scheda fino all’invio.

Durante un’assenza confermata, gli orari di partenza e arrivo modificabile sono sopra la sequenza; le Modalità Assenza e Ritorno sono sotto. Le guide di partenza, icona di arrivo e Modalità spiegano il significato al passaggio del mouse, al focus da tastiera o al tocco. La data di arrivo resta un pulsante di modifica separato. Un segno verticale neutro Adesso marca il tempo UTC trascorso alla fine del segmento colorato. Le date compaiono se gli estremi sono in giorni diversi nel fuso Home Assistant. Una bozza di arrivo non sposta l’estremo prima dell’accettazione. Stati in attesa e terminali o assenza di partenza confermata non hanno una sequenza mobile. Un errore attivo con partenza valida conserva sequenza e annullamento. L’orologio locale si aggiorna ogni minuto solo quando visibile e attivo, senza interrogare Home Assistant.

I dispositivi adattivi idonei hanno punti colorati e legende corrispondenti con nomi e orari di inizio stimati visibili, oltre alle guide complete. I punti sovrapposti condividono un cerchio segmentato. Stanze sospese, pronte, non disponibili o solo all’arrivo non ricevono punti. La legenda della casa parte su una riga; +N espande le altre stanze nella scheda e Mostra meno le richiude. Gli aggiornamenti ordinari conservano l’espansione; cambi di arrivo salvato, destinazione o episodio la azzerano. Le etichette di preparazione conservano conteggi e dettagli di arrivo/primo inizio nelle guide. Anche contatori di presenza, ritardo e fase hanno guide da tastiera e mobile. Configurazione settimanale, fonti e preparazione dettagliata restano nella barra laterale. Preparazione stimata e tempo trascorso non confermano attività HVAC fisica né progresso termico.

<a id="everyday-climate-card"></a>
### Scheda termostato per l’uso quotidiano

Nell’editor delle schede di Velair, scegli **Termostato: uso quotidiano**. Ciascuna delle cinque sezioni riassume le tue scelte. Quando apri una sezione, la precedente si chiude. Inizia da **Termostati in questa scheda** per selezionare e ordinare i termostati. Usa **Comandi e comportamento** per i permessi, i pulsanti della temperatura e le azioni. In **Informazioni e indicatori**, scegli cosa mostrare e disponi le icone alla fine della sezione. **Orario** e **Aspetto** riguardano la cronologia, il prossimo evento, lo sfondo e il piè di scheda. Per i caratteri e i colori, vedi [Personalizzare la scheda per l’uso quotidiano con card-mod](#styling-everyday-with-card-mod).

Per impostazione predefinita si apre il primo della lista. Con due o più termostati, l’elenco compare su una sola riga scorrevole. Se i nomi non rientrano nella scheda, il termostato attivo resta al centro. Scorri o trascina l’elenco per selezionare il termostato più vicino al centro al termine dello scorrimento, oppure usa le frecce per passare da un termostato all’altro. Nella disposizione su più righe, seleziona un termostato premendo sul suo nome.

Scorri lateralmente con il dito o trascina tenendo premuto il pulsante sinistro del mouse in qualsiasi punto della scheda, anche sulla cronologia, sui comandi, sui margini o sul logo. Al rilascio passi al termostato precedente o successivo. Tocca o fai clic su un blocco della cronologia per vederne i dettagli. Puoi continuare a scorrere la plancia in verticale. Il selettore dei termostati, il pannello **Incremento rapido** espanso, i popup, i menu aperti e le finestre di dialogo mantengono i propri gesti.

Se c’è un solo termostato, per impostazione predefinita il nome compare al centro sopra la temperatura impostata. Se la plancia mostra già il nome della stanza, disattiva **Mostra nome del termostato** in **Termostati in questa scheda** (`everyday_show_name: false`). La scheda conserva il nome personalizzato e mostra sempre il selettore quando aggiungi un secondo termostato.

Se l’avvio è lento, la scheda mostra **Connessione a Velair…**. Caricata la programmazione, attende fino a otto secondi che il primo termostato comunichi il suo stato. Un termostato spento è già considerato pronto.

Se un termostato non è disponibile, puoi comunque selezionare un’altra stanza. La scheda nasconde i comandi e le letture della stanza non disponibile, ma mantiene visibili la cronologia e il prossimo evento se già noti. I comandi ricompaiono automaticamente quando il termostato si riconnette. Se Velair non è raggiungibile o la richiesta iniziale richiede più di dieci secondi, usa **Riprova** per richiedere nuovamente la programmazione.

Con due o più termostati, attiva **Mostra l’attività accanto ai nomi dei termostati** per sapere quali stanno riscaldando, raffrescando o sono inattivi senza selezionarli. I puntini indicano la stessa attività segnalata dall’apparecchio che appare nell’alone della temperatura. Per impostazione predefinita, l’arancione indica riscaldamento e preriscaldamento, il blu raffrescamento e il grigio inattività. Un puntino vuoto indica che il termostato è spento o non disponibile.

Con due o più termostati, trovi **Transizione tra termostati** accanto a **Disposizione dell’elenco dei termostati**. **Trascinamento continuo** è l’opzione predefinita. Il termostato adiacente segue il gesto. Per cambiare termostato, trascina di almeno il 24% della larghezza del corpo della scheda prima di rilasciare, oppure seleziona un nome per vedere lo scorrimento completo. Con **Scorrimento incrociato**, i termostati si spostano in direzioni opposte con una dissolvenza. Con **Zoom leggero**, il termostato selezionato compare con una lieve variazione della scala.

Con tutte queste animazioni, al termine della transizione viene evidenziato il nome della nuova stanza. Se l’elenco è scorrevole, il nome selezionato viene centrato. I blocchi della programmazione e il prossimo evento compaiono gradualmente, mentre la scala temporale resta ferma. Con **Nessuna animazione** il cambio è immediato, come quando è attiva la riduzione del movimento del dispositivo. Le schede salvate con **Discreta** o **Più visibile** usano **Trascinamento continuo**. Le schede salvate con **Istantanea** usano **Nessuna animazione**.

Usa **Nomi dei termostati in questa scheda** per assegnare un nome più breve a ogni termostato.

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

Il numero grande indica la temperatura impostata. Le letture più piccole mostrano la temperatura segnalata dal termostato selezionato e la sua lettura di umidità.

In **Temperatura, umidità e Comfort**, apri **Sensori di umidità**. La **Fonte umidità** è impostata su **Automatico** per ogni termostato. Quando Comfort monitora l’umidità per quel termostato, la scheda segue la stessa lettura, compresa quella del sensore di riserva se Comfort lo sta usando. Negli altri casi usa l’umidità segnalata dal termostato. L’opzione **Automatico** mostra il nome e l’ID entità della fonte. L’editor indica l’ID selezionato come **Fonte** sopra il selettore, accanto al nome del termostato se la scheda ne mostra più di uno. Il pulsante di informazioni accanto a **Fonte umidità** spiega come viene scelta.

Seleziona un sensore di Home Assistant per usarlo in questa scheda. Il sensore selezionato ha la precedenza finché non scegli di nuovo **Automatico**. Se la fonte in uso non fornisce una lettura valida, la scheda mostra un trattino.

Se Comfort è attivo per il termostato selezionato, accanto alle letture compare un’icona colorata a forma di divano. Passa con il puntatore sull’icona o toccala per vedere lo stato attuale di Comfort.

In **Temperatura, umidità e Comfort** puoi scegliere quali letture mostrare e se mostrare l’icona di Comfort. In **Indicatori di stato** puoi scegliere se mostrare Room Assist, il precondizionamento, gli errori e gli interventi temporanei attivi. Passa con il puntatore su un indicatore o toccalo per informazioni. Gli indicatori delle singole funzioni compaiono quando la funzione corrispondente è attiva per il termostato selezionato e c’è uno stato da mostrare.

In **Finestre e porte**, usa **Visualizzazione finestre** per scegliere **Nessuno**, **Finestre aperte**, **Finestre chiuse** o **Finestre aperte e chiuse**. Apri **Configura contatti** per scegliere i contatti di finestre o porte per ogni termostato. **Nessuno** nasconde l’elenco e conserva le tue scelte. I contatti della sua area di Home Assistant compaiono per primi, con nome, area e ID entità. La scheda mostra un’icona e un conteggio per ogni gruppo attivo con contatti corrispondenti. Passa il puntatore sull’icona o toccala per vedere i nomi. I contatti non disponibili sono esclusi da entrambi i conteggi. Questi indicatori sono informativi. Un’automazione separata o il [blueprint per la pausa a finestre aperte](blueprints/pause-zone-for-open-windows.it.md) può mettere in pausa il termostato.

Usa **Disposizione delle informazioni** in **Informazioni e indicatori** per organizzare in righe letture e indicatori di tutti i termostati della scheda. Per impostazione predefinita, temperatura, umidità, Comfort e conteggi delle finestre attivati condividono la prima riga. Gli altri indicatori compaiono sotto. La modalità resta accanto a **Comandi** se non cambi **Visualizzazione della modalità**.

L’editor mostra esempi degli elementi abilitati, così puoi posizionare un avviso o un incremento anche quando è inattivo. Trascina un elemento o selezionalo per visualizzare le frecce di spostamento sotto l’anteprima. Puoi anche usare le frecce della tastiera. Premi Esc o il pulsante di chiusura per terminare lo spostamento.

**Aggiungi riga** crea una riga vuota. Usa il suo pulsante di chiusura per rimuoverla. Seleziona un elemento e scegli **Unisci righe** per unire la sua riga a quella precedente. La prima riga si unisce alla seconda. **Ripristina** reimposta l’ordine senza cambiare la visibilità degli elementi o la visualizzazione della modalità. Gli elementi nascosti mantengono la loro posizione quando li riattivi. Nella plancia, gli elementi vanno a capo in base allo spazio disponibile e le righe vuote scompaiono.

L’alone dietro la temperatura impostata segue l’attività segnalata dal termostato selezionato. Il colore del riscaldamento o del raffrescamento scompare quando il termostato è inattivo o non segnala l’attività. Un incremento rimane visibile con il suo indicatore e l’orario di fine anche se il termostato è inattivo.

Attiva **Anima lo sfondo** in **Aspetto** per mostrare lente onde di calore durante il riscaldamento e fiocchi di neve in movimento durante il raffrescamento. L’animazione è disattivata per impostazione predefinita e rispetta la preferenza del dispositivo per il movimento ridotto. L’alone di pausa rimane fisso e conserva il colore ambra.

Per impostazione predefinita, il pulsante **Comandi** propone **Manuale**, **Incremento** e **Pausa**. In **Comandi e comportamento**, apri **Menu dei comandi** per scegliere quali comandi mostrare, aggiungere script Home Assistant e disporli nell’ordine desiderato nel menu. Le azioni per gli script supportano nome, icona, colore e conferma facoltativa. Se è attiva una sola azione, il suo pulsante sostituisce **Comandi**. Se sono attive più azioni, **Comandi** apre il menu. Il logo monocromatico di Velair è centrato in fondo alla scheda. Attiva **Apri il pannello Velair dal logo in fondo alla scheda** in **Aspetto** per usare il logo come collegamento al pannello. L’opzione è disattivata per impostazione predefinita.

Manuale, Incremento e Pausa aprono una finestra di dialogo sopra la plancia, anche quando la scheda si trova in una finestra a comparsa di Bubble Card. Sugli schermi bassi i campi scorrono all’interno della finestra, mentre il titolo e i pulsanti rimangono visibili. I menu a discesa si aprono sopra il modulo e le loro opzioni scorrono separatamente.

Puoi impostare la durata di un incremento o di una pausa temporizzata in ore o minuti. Scegli **Temperatura impostata fissa** per inserire un obiettivo oppure **Regolazione relativa** per alzare o abbassare l’obiettivo attuale del dispositivo. Su un termostato con intervallo di temperature, un incremento relativo sposta insieme entrambi i limiti.

In **Pausa**, usa **Durante la pausa** per scegliere come deve comportarsi il dispositivo. **Spegni e consenti modifiche esterne** lo spegne una sola volta. Puoi poi riaccenderlo senza terminare la pausa. Le due opzioni di spegnimento sono disponibili solo con **Controllo completo** e se la scheda consente la modalità **Spento**.

In **Comandi e comportamento**, usa **Pulsanti della temperatura (+ e −)** per scegliere come funzionano su questa scheda. Puoi aprire Incremento o Incremento rapido anche quando l’azione Incremento è nascosta nel **Menu dei comandi**. **Segui la politica del termostato** è l’opzione predefinita. In modalità automatica, i pulsanti seguono la politica delle [modifiche esterne](#external-adjustments-and-manual-adjustment). Se la politica consente le modifiche, i pulsanti avviano la regolazione manuale. Con **Mantieni l'automatico**, i pulsanti attenuati indicano dove cambiare la politica.

Quando si può avviare un nuovo incremento, **Apri Incremento** apre la finestra con la temperatura impostata proposta, a prescindere dalla politica delle modifiche esterne. Scegli la durata e seleziona **Applica**.

**Apri Incremento rapido nella scheda** mostra la temperatura proposta e la durata modificabile sotto i comandi del termostato. Scegli come applicare le modifiche in **Applica modifiche**.

- **Manualmente** è l’opzione predefinita. Tocca **+** e **−** per regolare la temperatura proposta, poi **Applica** per confermare o **Scarta** per tornare alla temperatura impostata attuale.
- **Automaticamente** invia una sola modifica, per impostazione predefinita sei secondi dopo l’ultima regolazione. Imposta **Attesa prima di applicare (secondi)** su un numero intero di almeno 3. Tieni aperta la plancia fino alla fine del conto alla rovescia, che si interrompe mentre trascini il cursore o modifichi un campo della durata. Il cerchio su **Applica** indica il tempo rimanente. Tocca **Applica** per confermare subito o **Annulla** per annullare la modifica. Entrambi i pulsanti restano disponibili anche con il pannello compresso. Tocca la temperatura impostata o premi **Esc** per comprimere il pannello senza interrompere il conto alla rovescia. La temperatura proposta resta visibile con l’orario di fine proposto o **Manuale ∞**. Tocca il riepilogo per riaprire il pannello senza far ripartire il conto alla rovescia. Anche il ripristino di entrambi i valori originali annulla la modifica in sospeso. La sola apertura del pannello non avvia mai un incremento.

Finché la scheda resta aperta, ogni termostato conserva la propria modifica in sospeso. Il conto alla rovescia continua anche se cambi stanza o apri un altro comando. A zero, Velair applica la modifica al termostato originale. Con la conferma manuale, torna a quel termostato per scegliere **Applica** o **Scarta**. Se il termostato entra o esce da un gruppo di stanze o cambia la composizione del gruppo, la scheda scarta la modifica in sospeso. Riordinare gli stessi membri conserva la modifica e il conto alla rovescia.

Aprendo **Comandi → Incremento** ritrovi la temperatura e il timer in sospeso, se compatibili. Chiudere la finestra lascia intatta la regolazione rapida. Confermare un’altra azione per quel termostato sostituisce la modifica in sospeso.

Dopo una modifica automatica riuscita, il pannello aperto mostra brevemente **Applicato**, poi si comprime lasciando visibile l’indicatore attivo. Se il pannello è già compresso, compare direttamente l’indicatore. In caso di errore, il pannello si apre per permetterti di leggere il messaggio e scegliere **Riprova** o **Annulla**.

In **Opzioni di durata**, **Solo con timer** mantiene il cursore originale. Scegli **Timer predefinito, consenti ∞** o **∞ predefinito, consenti un timer** per offrire entrambe le possibilità. La prima tacca a destra indica la durata massima del timer. Trascina oltre la tacca o tocca **∞** per una regolazione manuale a tempo indeterminato. Durante la modifica, tocca di nuovo **∞** per ripristinare il timer precedente o trascina indietro il cursore su una durata definita. Il timer e l’attesa prima di applicare la modifica sono indipendenti.

**Manuale ∞** mantiene la temperatura o l’intervallo selezionato finché non riprendi il controllo automatico, anche con **Mantieni l'automatico**. Il criterio per le modifiche esterne del termostato rimane invariato. Tocca l’indicatore per modificare la regolazione o il pulsante quadrato di arresto per riprendere la programmazione attuale. Con ∞ attivato puoi passare direttamente da un incremento a una regolazione manuale esplicita a tempo indeterminato e viceversa. Le altre regolazioni manuali mantengono i consueti comandi diretti.

Con **Automaticamente** o ∞ attivato, puoi continuare a toccare **+** e **−** durante un incremento. Se cambi solo la temperatura, l’orario di fine rimane esattamente lo stesso. Se scegli una durata diversa, l’intervallo parte quando Velair accetta la modifica. Per esempio, se un incremento termina alle 21:30, alzare la temperatura alle 21:15 lascia la fine prevista alle 21:30. Tocca il pulsante quadrato di arresto per annullare un incremento attivo. Durante la modifica, la cronologia e **Fine dell’incremento in corso** mostrano ancora l’incremento confermato finché Velair non accetta la modifica.

In **Presentazione**, **Sovrapposizione** mantiene il comportamento precedente e copre temporaneamente le letture e la cronologia. Scegli **Espandibile** per mantenerle visibili. Tocca la temperatura impostata per aprire Incremento rapido senza cambiarla. Toccala di nuovo o premi **Esc** per comprimere il pannello. Se hai scelto **Manualmente** e ci sono modifiche non salvate, la scheda mantiene la temperatura impostata attuale sopra un pulsante **In sospeso** che mostra la temperatura e la durata proposte o ∞. Se modifichi solo la temperatura di un incremento attivo, la durata è il tempo rimanente. Se la durata non è valida, compare invece **Modifiche in sospeso**. Tocca il pulsante per controllare e applicare o scartare la modifica.

Con **Espandibile** o **Automaticamente**, inserisci un numero intero da 1 a 300 secondi in **Chiudi dopo un periodo di inattività**. Il valore predefinito è 10 secondi. Seleziona **Mai** per disattivare il timer. Deselezionando **Mai** ripristini i 10 secondi. Il timer scorre quando la proposta è valida e non ci sono modifiche in sospeso. Si ferma mentre digiti o trascini il cursore. Anche con **Mai**, il pannello si comprime dopo una modifica automatica riuscita. Chiudere il pannello lascia attivo un incremento già applicato.

Imposta **Durata iniziale** in ore e minuti per questa scheda. Se ∞ è l’opzione predefinita, **Durata predefinita del timer** determina il tempo proposto quando torni al timer. Ogni nuovo timer parte dalla durata configurata, un’ora per impostazione predefinita. La scheda mantiene il valore iniziale entro i limiti del cursore senza arrotondarlo al passo. Per esempio, puoi iniziare da 45 minuti con un passo di 10 minuti.

Imposta il minimo, il massimo e il passo del cursore di Incremento rapido in minuti interi. Lascia vuoto il minimo per **Automatico**. Il cursore parte dal valore di un passo o dal massimo se inferiore. Per impostazione predefinita va da 10 a 240 minuti in passi da 10. Puoi comunque digitare una durata di appena 1 minuto. Le schede esistenti con un minimo di zero usano **Automatico**.

Un minimo positivo si applica sia al cursore sia alle durate digitate. Con un minimo di 5, un passo di 10 e un massimo di 32, il cursore offre 5, 15, 25 e 32 minuti. Limiti uguali fissano la durata e disattivano i campi della durata iniziale. Tocca uno dei numeri nel riquadro della durata per selezionarlo e immettere una durata esatta, ad esempio **1 h 25 min**. Usa **↑** e **↓** per cambiare il valore attivo di un’ora o di un minuto. Con **Avanti** o **Invio** passi dalle ore ai minuti. Puoi inserire valori compresi tra due passi del cursore. Una durata pari a zero o fuori dai limiti impedisce sia l’applicazione manuale sia quella automatica.

Per esempio, con 21 °C impostati e un passo di 0,5 °C, **+** propone 21,5 °C. Se il termostato usa un intervallo di 20–24 °C, **+** accanto al limite inferiore propone 20,5–24 °C. Ogni pulsante rispetta il passo e i limiti del termostato. Usa l’indicatore dell’incremento attivo per modificare un incremento in corso. Usa il pulsante quadrato dello stesso indicatore per terminarlo.

Seleziona il nome o l’ora di fine di una pausa attiva della scheda per aprire la relativa finestra. Il quadrato rosso termina la pausa della scheda o ripristina il controllo automatico dopo una regolazione manuale. Se è ancora attiva un’altra pausa, l’indicatore rimane visibile. Il pulsante di arresto della scheda lascia in vigore le pause di altre automazioni.

In **Comandi e comportamento**, apri **Modalità del termostato** e scegli **Visualizzazione della modalità**.

- **Accanto ai comandi** mantiene la modalità attuale accanto a **Comandi**. È l’opzione predefinita per le schede nuove ed esistenti. Una freccia indica quando puoi aprire il selettore.
- **Come indicatore** posiziona l’icona della modalità accanto alle letture. Toccala o passaci sopra con il puntatore per vedere la modalità e l’attività segnalata. Spostala in **Disposizione delle informazioni**. La scheda ricorda la posizione quando cambi visualizzazione.
- **Nascosta** rimuove la modalità dalla vista principale. La scheda indica comunque quando il termostato è spento, non disponibile o controllato dall’esterno.

Senza selettore, la scheda centra il pulsante rimasto e nasconde l’intera riga dei comandi se non ci sono azioni. Cambiare visualizzazione mantiene i permessi. Seleziona **Permessi di controllo** subito sotto.

- **Sola lettura** (`everyday_mode_control: view`) mostra letture e stato. La scheda non può cambiare temperatura o modalità né avviare o interrompere una regolazione.
- **Solo temperatura** (`everyday_mode_control: temperature`) permette di cambiare l’obiettivo nella modalità attiva usando i pulsanti della temperatura configurati, inclusi Incremento rapido e ∞. Il criterio di regolazione del termostato resta valido. Se il termostato è spento, tocca un pulsante della temperatura bloccato per ricevere aiuto. In un gruppo di stanze tutti i membri devono essere accesi nella stessa modalità. La scheda nasconde i cambi di modalità, Pausa e gli script personalizzati. Terminare una regolazione della temperatura restituisce il controllo alla programmazione, che può cambiare la modalità.
- **Controllo completo** (predefinito, `everyday_mode_control: change`) permette di scegliere le **Modalità consentite per termostato**. Deseleziona le modalità da escludere. I termostati di un gruppo di stanze condividono queste impostazioni. Se cambi livello di permessi, le esclusioni vengono conservate per quando torni al controllo completo.

Le schede esistenti con `everyday_mode_control: show` mantengono il comportamento precedente. **Mostra soltanto (versione precedente)** blocca i cambi di modalità e i nuovi incrementi, ma le regolazioni dirette della temperatura potrebbero restare disponibili. Scegli **Sola lettura** per disattivare anche queste. Le impostazioni riguardano questa scheda. Gli altri comandi di Home Assistant restano indipendenti.

Con il controllo completo, la stessa selezione vale per Incremento e per la scorciatoia con **+** e **−**. Quando le modalità sono limitate, serve una modalità consentita. Se quella attuale è esclusa, la scheda la mostra comunque. Scegline una consentita nella finestra di Incremento. Se **Spento** è escluso, la Pausa lascia il termostato invariato. Con modalità limitate gli script personalizzati vengono nascosti, perché possono cambiare modalità autonomamente. Quando termina una pausa o un incremento, oppure torni in Automatico, la programmazione attiva può comunque essere ripristinata.

Con **Mantieni l'automatico**, quando scegli un’altra modalità dal selettore principale, la scheda mostra come accedere a **Regolazione manuale** o cambiare il criterio in **Modifiche esterne**. Il selettore mantiene la modalità attuale. Per cambiare modalità per un periodo limitato con questo criterio, apri **Incremento** e scegli una modalità supportata e una durata. Con un criterio che consente le modifiche, scegliendo riscaldamento o raffrescamento in modalità automatica si apre una modifica temporizzata con la modalità scelta nel titolo e un’anteprima dell’orario di ripresa della programmazione. Se un termostato appartiene a un gruppo stanza, le regolazioni manuali usano i controlli del gruppo e le letture provengono dal termostato selezionato.

La cronologia mostra la programmazione effettiva di oggi. Una mano su un blocco dorato a tinta unita indica una regolazione manuale. Un blocco a righe con l’icona di pausa indica che la programmazione è in pausa. Una modifica a tempo indeterminato inizia all’attivazione e prosegue oltre la mezzanotte fino alla ripresa. L’indicatore **∞** e la dicitura **Fino alla ripresa** la distinguono da una modifica temporizzata. Seleziona un blocco per vedere l’ora di inizio e quando termina la modifica. I blocchi stretti mantengono l’icona.

Apri **Orario** per configurare separatamente la cronologia e il prossimo evento. Disattiva **Mostra l’ora corrente** per nascondere la linea dell’ora corrente e la sua etichetta. L’indicatore è attivo per impostazione predefinita. **Etichette dei blocchi della cronologia** offre **Temperatura**, **Modalità** e **Temperatura e modalità**. Se scegli entrambe, i blocchi più stretti danno la precedenza alla temperatura impostata. I blocchi senza temperatura impostata mostrano l’azione. Seleziona un blocco per visualizzare l’intervallo orario, l’azione e, quando sono specificate, la modalità HVAC e la temperatura impostata. Quando la temperatura non entra per intero, l’etichetta viene nascosta. Seleziona il blocco per vedere il valore completo.

In **Colori della cronologia**, scegli **Per preset** o **Per temperatura** per questa scheda. **Per preset** è l’opzione predefinita per le nuove schede. I blocchi usano il [colore del proprio preset climatico](linked-schedules.it.md#block-presets) quando è configurato. Negli altri casi si usano i colori abituali di Velair. **Per temperatura** usa i colori degli intervalli della scheda. Le schede che usano già gli intervalli di temperatura continuano a usarli. Tornando a **Per preset**, gli intervalli rimangono salvati per un utilizzo successivo.

Con **Per temperatura** apri **Intervalli di temperatura** per assegnare un colore a un massimo di 12 intervalli. Ogni limite è condiviso dagli intervalli adiacenti. Se la temperatura impostata coincide con un limite, si usa l’intervallo inferiore. Per esempio, con un limite di 17 °C, 17 °C usa il colore dell’intervallo inferiore e 17,5 °C quello dell’intervallo successivo. **Aggiungi intervallo** divide un intervallo esistente in corrispondenza di un nuovo limite. Se rimuovi un intervallo, puoi vedere l’intervallo unito e il relativo colore prima di confermare. Scegli un colore per intervallo. Il campione accanto al selettore mostra il bordo e il riempimento con il tema attivo. Blocchi programmati e incrementi usano gli stessi intervalli di temperatura. Una coppia di temperature impostate usa il colore dell’intervallo se entrambi i valori vi rientrano. Il fulmine identifica l’incremento. Le regolazioni manuali e le pause mantengono i propri colori.

Il riepilogo del prossimo evento indica quando termina un intervento temporaneo e cosa prevede di applicare Velair in quel momento, quando è possibile determinarlo.

<a id="styling-everyday-with-card-mod"></a>
#### Personalizzare la scheda per l’uso quotidiano con card-mod

Puoi cambiare i caratteri e i colori di una singola scheda per l’uso quotidiano senza cambiare il tema della plancia. Per usare questi esempi, installa e carica [card-mod](https://github.com/thomasloven/lovelace-card-mod) in Home Assistant. Velair funziona anche senza.

**Rendi le letture più visibili sul telefono.** Apri l’editor di codice della scheda. Per una scheda esistente, copia solo la sezione `card_mod` con lo stesso rientro di `view`. Per una nuova scheda, sostituisci `climate.living_room` con il tuo termostato.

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

In questo modo ingrandisci le letture attuali e riduci lo spessore dei caratteri della temperatura impostata. `10cqi` corrisponde al 10% della larghezza interna della scheda. `clamp()` mantiene il risultato tra 28 e 42 pixel. Se il termostato ha due temperature impostate, prova prima a omettere `target-size` per mantenere la disposizione più compatta usata da Velair per gli intervalli.

**Abbina i colori a quelli della plancia.** Usa un colore fisso per ogni attività e lascia che Home Assistant scelga il colore delle azioni quando cambi tema.

```yaml
card_mod:
  style: |
    ha-card {
      --velair-everyday-heat-color: #df7139;
      --velair-everyday-cool-color: #378bd5;
      --velair-everyday-accent-color: var(--primary-color);
    }
```

Per combinare gli esempi, incolla le righe dei colori nel primo blocco `ha-card { ... }`. Usa una sola chiave `card_mod` per scheda. Aggiungi allo stesso modo le variabili della tabella, terminando ogni riga con un punto e virgola. Rimuovi una riga per ripristinare il valore predefinito. Dopo aver modificato dimensioni o colori del testo, verifica il risultato nella colonna più stretta della plancia e con entrambi i temi, chiaro e scuro.

| Variabile | Cosa cambia |
| --- | --- |
| `--velair-everyday-name-size` | Dimensione dei caratteri del titolo della stanza o dei nomi nel selettore dei termostati |
| `--velair-everyday-name-weight` | Spessore dei caratteri di questi nomi |
| `--velair-everyday-target-size` | Dimensione del valore della temperatura impostata, inclusi entrambi i valori di un intervallo. L’unità si ridimensiona in proporzione |
| `--velair-everyday-target-weight` | Spessore dei caratteri della temperatura impostata e della relativa unità |
| `--velair-everyday-target-color` | Colore abituale della temperatura impostata. L’anteprima di Incremento rapido usa il colore di Incremento |
| `--velair-everyday-reading-size` | Dimensione di temperatura attuale, umidità e indicatori nelle righe delle informazioni |
| `--velair-everyday-heat-color` | Alone del riscaldamento, puntini di attività e icone del riscaldamento e della temperatura |
| `--velair-everyday-cool-color` | Alone del raffrescamento, puntini di attività e icone del raffrescamento e dell’umidità |
| `--velair-everyday-boost-color` | Indicatori di Incremento, anteprima di Incremento rapido, cursore, conto alla rovescia e colore predefinito di Incremento nella cronologia |
| `--velair-everyday-accent-color` | Elementi che evidenziano le azioni, come la tinta del pulsante **Applica** e l’icona del prossimo evento |

Usa lunghezze CSS come `18px` o `1.125rem` per le dimensioni, numeri senza unità come `400` o `700` per lo spessore e colori CSS o variabili del tema per i colori. Velair fonde gli aloni e gli sfondi dei pulsanti con lo sfondo della scheda. La cronologia conserva i colori assegnati per preset o intervallo di temperatura.

<a id="climate-status-and-control-card"></a>
### Scheda di stato e controllo climatico

Scegli **Termostato: vista tecnica** nell’editor delle schede o usa `view: climate` per una scheda compatta dedicata a un’entità `climate.*` gestita. Segue il tema Home Assistant tramite variabili di colori e superfici e si adatta a chiaro, scuro, mobile, tablet e desktop.

La scheda combina temperatura, umidità, modalità HVAC e `hvac_action` comunicati con dati attuali di controllo ed esecuzione Velair. Riutilizza sequenza giornaliera effettiva, icona e colore del profilo della panoramica. Modalità, profilo, Comfort, Room Assist e precondizionamento compaiono solo se configurati e pertinenti. Un dispositivo eseguito esternamente mostra fornitore e pubblicazione anziché funzioni locali o azioni specifiche. L’azione facoltativa di rientro occasionale controlla la casa ed è indipendente dal responsabile del dispositivo selezionato.

Per un membro di un gruppo, la scheda mantiene le letture e il Comfort individuali del termostato e usa i controlli e la programmazione condivisi. I controlli della temperatura rispettano i limiti comuni del gruppo. Una terza riga dell’intestazione mostra icona, nome del gruppo e pulsante informativo sotto lo stato esistente, senza cambiare l’allineamento dell’icona della modalità. La guida spiega le azioni condivise ed elenca i membri. **Mostra gruppo** è attivo per impostazione predefinita (`climate_show_group: true`), indipendentemente dalla visualizzazione del nome del termostato. Disattivarlo nasconde solo queste informazioni. Un termostato senza gruppo non mostra la riga, anche se l’opzione è attiva.

Le schede Panoramica, Cronologia di oggi e Riepilogo zone mantengono un filtro individuale limitato al termostato scelto. Selezionare un gruppo include tutti i suoi membri.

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

L’area di controllo combina azioni rapide ordinate col selettore Automatico/Manuale configurabile indipendentemente, usando lo stesso modello della panoramica. Il pannello inferiore raggruppa modalità HVAC, obiettivo attuale quando acceso e scorciatoia al dialogo nativo. Ogni modalità pubblicata ha un’icona. Le modifiche dirette restano in sola lettura mentre Velair gestisce la programmazione: scegli prima **Manuale**, attendi la conferma della regolazione manuale, poi usa obiettivo e modalità. **Automatico** riprende la programmazione. Incremento, pause indipendenti, arresto e indisponibilità bloccano la modifica con spiegazione. La pausa interna della regolazione manuale non blocca questi controlli. Le zone esterne mantengono la scorciatoia nativa; un rientro occasionale abilitato può ancora aprire i controlli domestici.

Sono supportati obiettivi singoli e intervalli nativi compatibili, inclusi intervalli in Caldo, Freddo e Auto su entità che accettano solo due setpoint; le modifiche inviano entrambi i limiti insieme. Velair usa `min_temp`, `max_temp` e `hvac_modes` pubblicati. Le regolazioni usano `target_temp_step` se pubblicato, altrimenti l’ultimo passo valido comunicato per preservare obiettivi decimali. Segue l’alternativa manuale nelle impostazioni, poi `1` se nessun passo è stato mai comunicato o configurato. Non inventa modalità HVAC.

Le schede create prima dell’elenco ordinato usavano `climate_show_boost_action`, `climate_show_pause_action` e `climate_custom_actions`. Velair continua a leggerli, mentre l’editor visivo scrive `climate_actions` quando cambia l’elenco.

**Ritorno singolo** è un’altra azione fornita da Velair. Supporta le stesse opzioni di visibilità, nome nascosto e posizionamento automatico/Altro di incremento e pausa. L’editor elenca prima incremento, pausa e rientro occasionale, anche se nascosti. Il rientro usa un accento viola per distinguersi dalla pausa. Aprirlo sostituisce il pannello inferiore con modulo compatto di partenza o cronologia e controlli dell’episodio attuale. La X torna ai controlli climatici senza annullare la partenza. Modifiche di arrivo non salvate richiedono conferma di chiusura e un’azione in corso deve finire prima. Impostazioni ed effetti riguardano l’intera casa, non solo il dispositivo selezionato.

I pannelli incremento, pausa e rientro occasionale si uniscono a bordo e superficie della barra, come i controlli normali. Le azioni di sola icona mantengono larghezza compatta e centratura; aprire un pannello aggiunge spazio per l’icona di chiusura.

Le schede esistenti mantengono nascosta l’azione salvo abilitazione esplicita. Quelle create dal selettore Home Assistant la includono abilitata inizialmente, anche passando poi a `climate`. Una scheda YAML senza azione `planned-return` la mantiene nascosta. Abilitala nell’editor o aggiungi l’azione mostrata sopra.

L’editor mantiene le azioni fornite nella sezione fissa e offre ordinamento per quelle personalizzate. Aprirlo non riordina l’elenco salvato della dashboard.

Per impostazione predefinita, umidità attuale e scorciatoia cronologia usano gli attributi dell’entità climatica selezionata. Imposta `climate_humidity_entity` per usare invece valore attuale e cronologia nativa di un sensore dedicato. Velair non deduce la relazione perché le integrazioni non la pubblicano coerentemente.

Entità di temperatura esterna e finestre sono contesto facoltativo della dashboard. Velair non le rileva, gestisce o automatizza tramite la scheda. Gli stati delle finestre sono solo informativi, anche se usati da un’altra automazione o dal [blueprint finestre](blueprints/pause-zone-for-open-windows.it.md). Imposta `climate_window_display` su `grouped` o `individual`; l’editor offre caselle separate per lettura esterna e finestre, non mostrando le sezioni finché non scegli un’entità. L’intera intestazione dello stato attuale comprime il pannello aperto. Letture e contesto usano indicatori che vanno a capo anziché scorrere, mantenendo visibili tutti i sensori alle larghezze ridotte. Una valutazione Comfort disponibile usa una riga descrittiva separata sotto l’intestazione compressa con condizione, indicazione contestuale, icona e accento. L’editor può mostrarvi anche letture derivate abilitate; altrimenti restano nella riga espansa. La riga Comfort è omessa se non disponibile. Il controllo di espansione resta fisso mentre gli indicatori occupano le righe necessarie. Lo stato visivo vale solo per la sessione attiva della scheda. Stato attuale parte chiuso, ma l’editor può farlo partire aperto; il valore iniziale non impedisce apertura/chiusura manuale.

L’editor segue lo stesso ordine verticale della scheda. Può nascondere indipendentemente barra di stato, nome, stato operativo, singoli controlli e azioni, temperatura, umidità, lettura esterna, finestre, Comfort, letture Comfort compresse facoltative, sequenza, Room Assist e precondizionamento. Il nome può essere sostituito con un’etichetta locale, anche vuota, e ripristinato al nome descrittivo attuale. Se tutti gli elementi dello stato attuale sono disabilitati, l’intero contenitore è omesso. Le opzioni di visibilità omesse restano visibili per preservare le schede esistenti. Ogni lettura di temperatura o umidità visibile include la scorciatoia compatta alla cronologia nativa della fonte; ometterla omette anche la scorciatoia. Ogni categoria è richiudibile e i singoli script personalizzati restano chiusi finché non serve modificarli, mantenendo l’editor pratico su schermi stretti. Cambiare script aggiorna il nome dall’entità, poi di nuovo personalizzabile. La scorciatoia dell’intestazione Velair resta sempre presente per identificare la scheda e tornare all’integrazione. Ogni azione diretta può nascondere il nome riducendosi all’icona; etichetta accessibile e nome completo in Altro sono conservati.

Le azioni rapide condividono la riga superiore col selettore Automatico/Manuale. Restano in un gruppo indipendente all’estremo opposto a ogni larghezza. Se i nomi superano lo spazio, mantengono la larghezza naturale e il gruppo scorre orizzontalmente senza troncarli o mandarli a capo. Aprire incremento o pausa sostituisce in posizione il pannello normale; Annulla o una seconda pressione torna ai controlli. La barra di scorrimento nativa è nascosta. In caso di overflow, controlli direzionali occupano spazi esterni fissi e compaiono solo se restano azioni fuori schermo, senza coprire o ridimensionare la riga; se entrano tutte gli spazi scompaiono. La riga permette scorrimento tattile e trascinamento mouse/penna senza eseguire l’azione da cui parte il trascinamento. Gli script confermano brevemente accettazione o errore sul pulsante e incremento/pausa aperti mostrano la chiusura.

L’intestazione usa l’attività operativa attuale come segnale principale e raggruppa azione, origine dell’esecuzione e modalità HVAC sotto il nome. Una firma Velair compatta resta la scorciatoia al pannello, mantenendo nome del progetto e autore su due righe a ogni larghezza.

Sequenza e Room Assist riutilizzano i grafici Velair, incluso lo scorrimento su schermi stretti. Imposta `climate_room_assist_display` su `text`, `chart` o `both` per mostrare spiegazione concisa, grafico o entrambi. Lo stato resta vicino al titolo e la spiegazione usa una seconda riga se abilitata. Solo le viste col grafico si comprimono; quella solo testo resta visibile senza un controllo ingannevole di espansione.

`climate_preconditioning_display` segue il modello `text`, `chart` o `both`. La preparazione di un ritorno accettato è separata dall’anticipo settimanale, con stato della stanza, inizio stimato, obiettivo e motivo pertinente. Questi dettagli descrivono ritorno salvato e intento di controllo, non attività fisica. I controlli integrati di Ritorno singolo mostrano solo il punto idoneo del dispositivo selezionato, senza etichette di preparazione, e mantengono nome e inizio stimato nella legenda. Senza un punto attuale, una breve spiegazione di stato/motivo sostituisce la sequenza. L’arrivo resta modificabile e l’annullamento disponibile; queste azioni riguardano comunque il ritorno della casa. La sequenza misura il tempo verso l’arrivo, non il progresso termico. Il titolo del precondizionamento mantiene lo stato programmato o attivo e la seconda riga facoltativa indica obiettivo e avvio calcolato. Il solo grafico mantiene lo stato sopra l’anteprima espandibile. Entrambe le sezioni grafiche partono chiuse salvo configurazione diversa; l’opzione iniziale appare nell’editor visivo solo se è selezionato un grafico. Titolo della sequenza, Profilo e Modalità attivi conservano opzioni di visibilità separate; le etichette Modalità/Profilo hanno altezza ridotta per la scheda. L’espansione manuale resta locale alla sessione della scheda.

Incremento apre un modulo interno per un obiettivo assoluto o un intervallo e le opzioni supportate dal dispositivo, tra cui durata, modalità HVAC, ventilazione, preset, oscillazione, oscillazione orizzontale e umidità. Pausa permette di scegliere una durata limitata o indefinita e un’[azione di pausa della zona](#velairpause_zone). Puoi lasciare il dispositivo invariato, mantenerlo spento o spegnerlo una sola volta e consentire modifiche esterne. La scheda non espone `pause_id`, che identifica i motivi di pausa delle automazioni. Se la pausa può avere un altro responsabile o motivo, apre Velair anziché cancellare implicitamente i motivi. Dalla scheda puoi tornare dal controllo manuale a quello automatico. Queste azioni locali non compaiono per zone esterne. Puoi nascondere separatamente Incremento e Pausa/Ripresa e spostarli nell’elenco insieme agli script. Comportamento, etichette, icone e moduli sono forniti da Velair e non personalizzabili.

L’elenco può contenere anche entità `script.*` scelte dall’utente. Ogni scorciatoia ha nome locale, icona MDI, colore e conferma facoltativa. Velair salva solo presentazione nella scheda Lovelace ed esegue l’entità tramite `script.turn_on`; script, permessi e azioni restano gestiti da Home Assistant. Non accetta JavaScript arbitrario, template, dati di servizi o sequenze incorporate. Gli script devono quindi funzionare senza campi obbligatori; definisci valori necessari o predefiniti nello script stesso. Ogni azione usa `placement: auto` o `placement: more`. Le automatiche occupano le prime tre posizioni dirette disponibili e vanno in **Altro** quando piene. Quelle assegnate a `more` restano sempre nel menu indipendentemente dall’ordine. Il limite di tre è fisso. **Altro** è omesso senza azioni; **Apri Velair** resta la voce finale fissa ma non fa apparire da sola il menu. Gli script restano disponibili per zone esterne perché indipendenti, mentre le azioni Velair mantengono vincoli di controllo e disponibilità.

La linea sottile superiore è un indicatore semantico dello stato operativo, non progresso. Riscaldamento/preriscaldamento usano accento caldo, raffrescamento freddo, deumidificazione e ventilazione restano fermi, inattività è attenuata nella modalità attiva, spento neutro e indisponibilità un segnale di errore interrotto. L’animazione è un breve segnale del cambio di stato, disabilitato con movimento ridotto. `off` HVAC ha priorità su un vecchio `idle`, mostrando **Spento** con icona di alimentazione; inattività con modalità selezionata usa termostato neutro e non sembra una pausa Velair.

Le schede Lovelace per zona possono limitare i termostati visualizzati. È solo un filtro della dashboard, non cambia dati salvati o pianificatore. Le schede globali `overview-status` e `active-setup` non offrono selezione termostato o giorno perché non legate a uno specifico dispositivo o editor.

Aggiungi `view: active-setup` separatamente dalla scheda stato del pianificatore. Usa l’editor o `active_setup_controls` per scegliere controlli `modes`, `profiles` o `both`:

```yaml
type: custom:velair-card
view: active-setup
active_setup_controls: profiles
```

Il valore predefinito è `both` e ogni variante mostra **Base** ed **Eccezioni**, con l’identità reale Modalità/Profilo/Predefinito della base e i gruppi di eccezioni con il numero di stanze. Base e tipo condividono una piccola riga di contesto sopra il nome; i nomi lunghi vanno a capo su telefoni e schede strette. La base mostra quante zone incluse la ereditano ancora; eccezioni e zone Predefinite fuori dal Profilo sono escluse. Una base Predefinita include tutte le zone gestite. È copertura della selezione, non attività. **Distribuzione della casa**, sotto la base, è inizialmente chiusa. Seleziona l’etichetta per mostrare barra e legenda; selezionala di nuovo o premi Esc per chiudere mantenendo l’intestazione ferma. La barra copre tutte le zone gestite e l’etichetta ne indica il totale. La legenda usa colori dei Profili, icone ridotte e conteggi allineati a destra. I conteggi delle eccezioni corrispondono all’elenco, anche fuori dalla base. Le zone non coperte senza eccezioni formano un segmento neutro Predefinito. Il totale della casa è distinto dal denominatore di copertura della base. Senza zone gestite non c’è barra. I Profili di base sono identificati nella legenda espansa senza elenco separato dei componenti della Modalità. Le larghezze maggiori danno più spazio alle eccezioni; le schede strette mantengono il riepilogo impilato. Seleziona qualsiasi punto di una riga di eccezione per espanderne le stanze sotto mantenendo visibili tutte le eccezioni; seleziona di nuovo o premi Esc per chiudere. Intestazione e conteggio restano fermi, il contenuto cresce verso il basso. Aprire un altro gruppo chiude il precedente. I nomi delle stanze non compaiono nel riepilogo compatto e gli elenchi lunghi scorrono nell’area espansa. Il dettaglio è in sola lettura in ogni variante; Configurazione attiva non ha un menu separato di modifica per zona. Il controllo solo Profili mantiene un’azione per gli orari Predefiniti. Scegliere direttamente un Profilo sostituisce tutti quelli attivi e imposta Manuale. Le zone non più coperte tornano agli orari Predefiniti anziché conservare la vecchia Modalità. Usa una Modalità per attivare più Profili senza sovrapposizioni come base. L’icona dei livelli applica un Profilo solo alle zone configurate come eccezioni e conserva le altre selezioni. Consulta [base ed eccezioni di zona](climate-profiles.it.md#a-base-with-independent-zone-exceptions).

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

Se `entities` è omesso, le schede per zona mostrano tutti i termostati gestiti.

Per `view: sensors`, l’editor può nascondere interruttore, selettore del sensore ambiente, tolleranza Room Assist, delta massimo, ritardo o stato in tempo reale per una vista solo informativa o compatta.

Per `view: comfort`, l’editor può limitare i termostati e nascondere indipendentemente configurazione e grafici di temperatura, umidità o CO2. Sono scelte visive solo della dashboard: non cambiano impostazioni Comfort, sensori, soglie, eventi o entità generate.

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
## Creare una programmazione giornaliera

Entrando in **Programmazioni**, Velair apre il giorno locale attuale. La selezione viene poi mantenuta passando fra termostati, programmazioni Default e di profilo o dati backend aggiornati.

1. Seleziona il dispositivo da configurare.
2. Scegli una **Suddivisione dei giorni**, poi un giorno o un gruppo di giorni.
3. Usa **Programmazione propria** per blocchi indipendenti oppure un modello con **Solo orari** o **Orari e impostazioni**. Per blocchi indipendenti continua sotto.
4. Aggiungi un blocco.
5. Scegli l’ora iniziale.
6. Scegli una modalità HVAC o lascia `Mantieni la modalità corrente`.
7. Inserisci temperatura o intervallo oppure opzioni climatiche senza obiettivo.
8. Salva.

Nelle impostazioni aggiuntive, un **Preset Velair** può fornire la configurazione climatica mantenendo l’orario indipendente. I giorni collegati seguono l’ambito del modello scelto. Consulta [regole complete](linked-schedules.it.md) ed [esempi domestici](linked-schedule-examples.it.md) prima di scegliere copia o collegamento.

Dopo una modalità HVAC esplicita non-off, usa il termometro compatto nella cella Obiettivo per disabilitare l’input di temperatura. Il campo grigio mostra un trattino e il blocco chiama solo `climate.set_hvac_mode` senza obiettivo singolo o intervallo. È utile per `auto`, dove integrazione o dispositivo possono riprendere il proprio programma, ma disponibile per ogni modalità non-off dichiarata. Lo stesso pulsante riabilita l’input ripristinando l’obiettivo precedente della bozza, che deve essere valido prima del salvataggio. I blocchi esistenti mantengono il comportamento attuale.

I blocchi di sola modalità non eseguono precondizionamento o Room Assist, non avendo obiettivo da raggiungere o correggere. Non permettono neppure impostazioni facoltative, affinché l’azione salvata sia un cambio HVAC univoco. I fornitori esterni devono dichiarare esplicitamente supporto; Velair non li converte mai in blocchi di temperatura.

Per programmare un preset o un’altra opzione senza obiettivo, scegli l’opzione nei controlli aggiuntivi e disabilita l’input Obiettivo. Puoi combinare preset, ventilazione, oscillazione, oscillazione orizzontale e umidità obiettivo. Chiama solo i servizi climatici corrispondenti; non invia `climate.set_temperature`, non cambia HVAC e non accende un dispositivo spento. Serve almeno un’opzione supportata. Modifiche dirette a quelle opzioni fra eventi non vengono ripristinate subito. I blocchi non eseguono precondizionamento o Room Assist. Più controlli ricevono chiamate separate in sequenza: se una successiva fallisce, quelli precedenti potrebbero essere già cambiati; Velair segnala l’invio fallito.

Applicando un modello o profilo a un altro dispositivo, Velair conserva le opzioni supportate. Se un blocco di sole opzioni resta vuoto, rifiuta la programmazione di destinazione anziché salvare un’azione vuota.

Velair usa le capacità dell’entità selezionata nell’editor. Le modalità non supportate non sono offerte e le temperature sono limitate all’intervallo del dispositivo.

Nei blocchi di temperatura, `Mantieni la modalità corrente` invia l’obiettivo e le eventuali opzioni selezionate senza richiedere un’altra modalità quando il dispositivo è acceso. Se è spento, Velair lo avvia nella prima modalità supportata compatibile con l’obiettivo. Il blocco può essere salvato se il dispositivo dichiara almeno una modalità diversa da Off compatibile con il tipo di obiettivo: questo non garantisce che la modalità in esecuzione sia compatibile al momento dell’applicazione. In caso di incompatibilità, l’invio fallisce senza cambiare modalità. Alcune integrazioni dichiarano il supporto per un singolo obiettivo soltanto dopo l’avvio di una modalità; Velair avvia quindi la modalità compatibile prima di inviare l’obiettivo e lascia che il servizio Home Assistant segnali eventuali errori specifici del dispositivo. Gli intervalli nativi richiedono comunque un supporto esplicito. Velair non converte mai un singolo obiettivo in un intervallo o viceversa.

Scegli **Solo temperatura** nel selettore della modalità del blocco per aggiornare l’obiettivo senza chiedere a Velair di accendere il dispositivo o cambiarne la modalità HVAC. Un dispositivo spento resta spento se l’integrazione accetta obiettivi da spento; uno acceso mantiene la modalità reale. È una scelta distinta: **Mantieni modalità attuale**, modalità esplicite e orari salvati mantengono il comportamento. Questi blocchi non possono includere opzioni aggiuntive come un preset, perché potrebbero cambiare lo stato operativo.

La scelta vale per tutto il blocco attivo: cambi manuali di modalità HVAC, avvio, ripresa e recupero dell’invio. Cambiare solo la modalità HVAC non avvia una regolazione manuale; cambiare la temperatura segue ancora la politica esterna configurata. Room Assist e preparazione anticipata non operano mentre il dispositivo è spento. Possono riprendere dopo un’accensione esterna usando la modalità attuale compatibile. Un Incremento esplicito resta una richiesta distinta che può accenderlo.

Il supporto dipende dall’integrazione climatica. Alcune nascondono o rifiutano obiettivi da spento, oppure si accendono internamente alla ricezione. Velair non invia cambi di modalità o accensione come ripiego per un blocco Solo temperatura. Un errore viene segnalato; Velair non accende brevemente il dispositivo per impostare l’obiettivo. Gli intervalli nativi richiedono la relativa capacità. I fornitori esterni di orari devono supportare esplicitamente questa politica.

L’editor mantiene visibili le opzioni climatiche selezionate in una riga compatta. Apri il controllo delle opzioni del blocco per vedere cosa invierà: l’eventuale obiettivo, la gestione della modalità HVAC e le opzioni selezionate. La spiegazione chiarisce anche che una singola temperatura non viene trasformata in un intervallo. Questo comportamento vale per programmazioni, Profili e modelli. L’editor mostra un avviso, senza impedire il salvataggio, se un blocco precedente dello stesso giorno seleziona una modalità che potrebbe non accettare quel tipo di obiettivo. Se nessun blocco precedente con modalità esplicita o spegnimento determina la modalità, l’indicazione si basa su quella attuale del dispositivo. La modalità può cambiare prima dell’esecuzione del blocco, quindi l’avviso è condizionale.

I blocchi di temperatura contengono una singola temperatura obiettivo oppure un intervallo completo con limite inferiore e superiore. L’editor usa le funzionalità dichiarate dall’entità climatica e, quando sono supportati, propone un intervallo per i nuovi blocchi `heat_cool`. Un intervallo viene visualizzato, ad esempio, come `20–24 °C`. Velair non inventa un intervallo a partire da una singola temperatura e rifiuta obiettivi incompleti, invertiti o incompatibili prima di inviare un comando.

Le entità che supportano solo intervalli usano entrambi i limiti nelle modalità dichiarate `heat`, `cool`, `auto` o `heat_cool`. L’editor conserva quei valori passando tra modalità compatibili, **Mantieni la modalità corrente** e **Solo temperatura**. I due limiti possono essere uguali. Per le entità con entrambi i formati, il formato segue la politica per modalità configurata in Impostazioni. Per le entità con solo intervalli, Secco e Solo ventilazione restano blocchi di sola modalità senza temperatura. Per le entità con entrambi i formati, la politica determina il formato; l’integrazione può comunque rifiutare un’operazione non supportata.

Con un’entità con solo intervalli, Mantieni avvia un dispositivo spento nella prima modalità compatibile dichiarata; non evita una modalità attiva incompatibile cambiandola. Per le entità con entrambi i formati, un blocco Mantieni con intervallo conserva la preferenza per `heat_cool` da spento. Solo temperatura può inviare entrambi i limiti da spento quando l’entità dichiara il supporto agli intervalli e una modalità di climatizzazione compatibile, senza accendere il dispositivo né cambiarne la modalità. Un’entità nota con solo intervalli non può accettare un obiettivo singolo, nemmeno da spenta.

L’editor di intervallo usa **Obiettivo inferiore** e **Obiettivo superiore** per queste entità. Sono i due valori accettati dall’integrazione; Velair non deduce che Auto abbia la banda automatica di riscaldamento/raffrescamento di `heat_cool`. Le stesse verifiche si applicano a Profili, preset, Incremento e modelli copiati o collegati. Modelli e Preset usano i formati configurati per le destinazioni possibili. Velair verifica ogni destinazione effettiva al momento dell’applicazione. Se Incremento non ha limiti attuali utilizzabili, inseriscili entrambi prima di applicarlo.

Room Assist e il Precondizionamento adattivo supportano gli intervalli nativi `heat_cool` e gli intervalli fissi Caldo o Freddo con un setpoint di riferimento selezionato in **Impostazioni → Dispositivi e gruppi**. Senza questa scelta, la coppia nominale della modalità fissa si applica all’ora prevista senza correzione Room Assist, anticipo o apprendimento termico; Ritorno programmato la applica all’arrivo. Gli intervalli Auto conservano questa limitazione.

Quando il dispositivo selezionato espone controlli aggiuntivi, l’editor del blocco li mostra. Per esempio, un condizionatore può offrire modalità ventilatore, preset, oscillazione, oscillazione orizzontale o umidità. Velair memorizza e invia soltanto le opzioni supportate dal dispositivo selezionato; quelle non supportate vengono omesse.

Se un blocco usa `Off`, i campi obiettivo non vengono usati perché il blocco spegne l’entità climatica.

**Suddivisione dei giorni e modifica di più giorni**

La programmazione Predefinita di ogni dispositivo e quella di ogni dispositivo in un Profilo ricordano la propria **Suddivisione dei giorni**. Scegli **Giorni singoli**, **Feriali / Fine settimana** o **Tutti i giorni** prima di selezionare una scheda del giorno. Gli orari esistenti iniziano con Giorni singoli.

Tutte le suddivisioni mantengono le sette celle nello stesso ordine settimanale configurato. Giorni singoli ne seleziona una. Feriali / Fine settimana seleziona insieme lunedì–venerdì oppure sabato e domenica, qualunque giorno venga premuto. Con domenica per prima, selezionare sabato seleziona anche domenica all’estremo opposto. Tutti i giorni seleziona ogni cella. Le celle selezionate adiacenti sono unite; quelle separate restano in posizione. Premere una cella del gruppo già selezionato conserva la bozza.

Scegliere la suddivisione conserva i blocchi esistenti. Salva la scelta con la programmazione Predefinita oppure **Salva profilo** per un Profilo. Ogni zona può usare una suddivisione diversa. I modelli giornalieri restano elenchi giornalieri di blocchi.

Se i giorni selezionati hanno configurazioni salvate identiche, modifica direttamente l’orario comune. Altrimenti **Orari diversi** permette di esaminare gli orari e scegliere esplicitamente una base. Giorni con blocchi e collegamenti identici condividono un’alternativa con le etichette dei giorni. Ogni alternativa usa le barre compatte della Panoramica con obiettivo e modalità nei segmenti colorati, senza elenco permanente sotto. L’icona informativa apre l’orario completo con ore, impostazioni e riferimenti al passaggio del mouse, al focus da tastiera o al tocco; consultarla non sceglie l’alternativa. Fai clic o tocca un’alternativa per sceglierla come base; sfondo e bordo identificano l’unica configurazione scelta. Frecce, Spazio e Invio permettono la selezione da tastiera. Le alternative restano disponibili per cambiare base prima di salvare. Con **Tutti i giorni** o **Feriali / Fine settimana**, scegli e salva prima l’alternativa per sette giorni, cinque feriali o due del fine settimana. Selezionare e premere **Salva** applica direttamente senza ulteriore conferma. L’editor comune si apre dopo il successo; puoi quindi cambiare l’orario condiviso. Un errore conserva selezione e confronto per riprovare. Le alternative vuote mostrano **Nessun blocco proprio** senza ripetere un conteggio zero; la guida spiega che rimuovono i blocchi propri dei giorni selezionati, che un giorno vuoto non è uno spegnimento e che può continuare la continuità settimanale. La disposizione è adatta al mobile. Scegliere una base non salva nulla. **Salva** è disabilitato senza base e compare sotto il contenuto a destra. Un riepilogo identifica giorno fonte e giorni che riceveranno l’orario. Il salvataggio sostituisce le configurazioni del gruppo e lascia intatti gli altri giorni. Temperature identiche non implicano configurazioni identiche se modelli o preset differiscono. Etichette compatte identificano modello e ambito del collegamento, preset o indipendenza quando le impostazioni effettive sembrano uguali. I riferimenti completi restano nella guida.

Aggiungere, rimuovere o spostare blocchi, applicare un modello, cambiare l’ambito del collegamento e scollegare riguarda tutti i giorni selezionati al salvataggio. Gli altri restano invariati. **Salva come modello** salva un elenco giornaliero riutilizzabile. Copiare verso altri dispositivi riguarda gli stessi giorni della settimana selezionati e conserva le loro suddivisioni. Per clonare da un giorno all’altro, torna a Giorni singoli.

La sequenza raggruppata mostra i blocchi comuni modificati, senza selettore di anteprima separato né segmento ereditato specifico di un giorno. Giorni singoli mostra ancora la continuità dal precedente. La continuità settimanale del pianificatore non cambia e i blocchi ereditati non vengono mai copiati in quelli salvati. I limiti dei dispositivi vengono validati per ogni giorno interessato prima del salvataggio completo.

Le suddivisioni sopravvivono ai riavvii di Home Assistant e alle esportazioni portabili. Le vecchie esportazioni senza suddivisione vengono importate con Giorni singoli. Anche i vecchi riferimenti a suddivisioni personalizzate si aprono così, conservando blocchi e collegamenti di ogni giorno.

<a id="target-format-by-climate-and-mode"></a>
## Formato di temperatura per climatizzatore e modalità

Home Assistant segnala il supporto per temperature singole e intervalli, ma non fornisce una tabella per modalità HVAC. In **Impostazioni → Climi gestiti**, ogni climatizzatore con entrambi i formati ha il menu **Modalità con due setpoint**. Chiuso riassume le modalità selezionate; aprilo per selezionare o deselezionare ciascuna modalità. Offre solo quelle dichiarate dal dispositivo, escluso Spento. Caldo/Freddo è selezionata inizialmente se disponibile; le altre non sono selezionate automaticamente. Una selezione vuota è valida. I climatizzatori con un solo formato lo usano senza selettore. L’aiuto accanto all’etichetta spiega i limiti. Le modifiche passano comunque dalla verifica delle incompatibilità prima dell’applicazione.

Questa impostazione descrive come Velair deve inviare gli obiettivi; non dimostra che l’apparecchio fisico accetti o usi entrambi i valori. L’integrazione può rifiutare o ignorare un parametro. Velair segnala le incompatibilità note prima del salvataggio e gli errori di invio ricevuti. Non esegue test automatici del dispositivo né prove di cambio modalità.

Per le modalità a due setpoint, **Setpoint di riferimento** compare in Caldo e Freddo, anche per dispositivi che supportano solo intervalli. Scegli **Setpoint inferiore** o **Setpoint superiore** secondo il valore usato nella modalità. **Non configurato** conserva l’invio della programmazione ma disabilita Room Assist e Precondizionamento adattivo per quell’intervallo fisso. Configuralo una volta per dispositivo e modalità; le due funzioni condividono la selezione gestita dal backend, inclusa in esportazione e importazione. Cambiarla ritira l’assistenza e le osservazioni obsolete. Non cambia temperature o formato dell’obiettivo.

Room Assist calcola l’isteresi della modalità fissa intorno al limite scelto e sposta insieme i due setpoint, conservandone la distanza entro i limiti fisici. Il precondizionamento prevede e apprende da quel limite nella direzione della modalità e invia in anticipo la coppia originale completa. `heat_cool` conserva il controllo di banda esistente senza questo selettore. Gli intervalli `auto` restano non supportati da queste funzioni.

**Predefinito**, ogni zona dei **Profili**, **Incremento** e i controlli climatici usano questa politica per mostrare uno o due campi per una modalità esplicita. Cambiare modalità mantiene bozze temporanee separate per ogni formato. Tornare a un formato ripristina i valori inseriti durante quella modifica; i valori mancanti vanno completati. Velair non inventa un intervallo né riduce due limiti a un unico obiettivo. Queste bozze alternative non vengono salvate né recuperate dopo un aggiornamento della pagina.

**Mantieni la modalità corrente** e **Solo temperatura** non indicano una modalità esplicita. Se il climatizzatore può usare entrambi i formati nelle sue modalità, scegli quello desiderato nelle Impostazioni aggiuntive del blocco. La modalità effettiva viene convalidata nuovamente all’esecuzione. Solo temperatura non attiva né cambia la modalità HVAC.

<a id="formats-in-templates-and-presets"></a>
### Formati in Modelli e Preset

Per una modalità esplicita, Velair considera i climatizzatori gestiti che la dichiarano:

- Se tutti usano una temperatura, l’editor mostra un campo.
- Se tutti usano due setpoint, mostra due campi.
- Se compaiono entrambi i formati, la prima azione nelle Impostazioni aggiuntive alterna tra **Usa due setpoint** e **Usa una temperatura**. I nuovi blocchi iniziano con una temperatura, tranne Caldo/Freddo che inizia con due.
- Senza climatizzatori compatibili o con capacità incerte, la scelta resta disponibile invece di presumere un accordo.

Mantieni e Solo temperatura combinano le modalità effettive possibili. Anche Caldo/Freddo permette il cambio quando le destinazioni reali usano formati diversi. L’azione usa il pulsante delle impostazioni esistente su desktop e mobile; non aggiunge una colonna accanto ai campi temperatura. I valori di preset collegati restano in sola lettura finché non vengono scollegati.

Modelli e Preset esistenti conservano i valori salvati quando cambiano le impostazioni del dispositivo. Un formato diventato incompatibile è segnalato con un’azione esplicita di correzione; aprire un editor non converte né rimuove i valori. Assegnare risorse e copiare programmazioni convalida il formato per ogni destinazione.

<a id="reviewing-changes-to-the-mode-policy"></a>
### Verificare le modifiche alla politica per modalità

Cambiare selezione mostra prima un’anteprima delle programmazioni Predefinito, di tutti i Profili e degli utilizzi di Modelli o Preset condivisi interessati. Le correzioni si applicano localmente al giorno e al climatizzatore in Predefinito o nel suo Profilo. Inserisci gli obiettivi mancanti; Velair non sceglie temperature sostitutive. Se una correzione Room Assist attiva è incompatibile con il nuovo formato, la verifica spiega che il salvataggio la terminerà automaticamente. Le impostazioni Room Assist restano disponibili per modalità compatibili. Gli altri obiettivi temporanei incompatibili vanno corretti o terminati prima dell’applicazione.

La verifica raggruppa i giorni interessati sotto Predefinito o il relativo Profilo. Dopo **Controlla modifiche**, gruppi e giorni sono compressi per consultare facilmente i conteggi. Apri un giorno per modificarne i blocchi; può essere espanso un solo editor di giorno alla volta. Gli elenchi grandi sono divisi in pagine. **Prossimo elemento da verificare** porta alla correzione successiva, anche in un’altra pagina. Chiudere una sezione o cambiare pagina conserva i valori inseriti. Prima della prima verifica compaiono solo **Controlla modifiche** e Annulla. In seguito **Salva** sostituisce Controlla modifiche. Completa i valori e salva: Velair convalida con il backend le correzioni e i blocchi attuali e salva solo se la verifica riesce. Non serve una seconda verifica separata. Gli errori di convalida, connessione o archiviazione conservano i valori inseriti.

Aggiungere o rimuovere una modalità con due setpoint durante la modifica torna a Controlla modifiche e nasconde Salva fino alla verifica della nuova selezione. Le bozze delle temperature restano disponibili, inclusi i valori alternativi singoli o a intervallo tornando a un formato precedente. Vengono corretti solo i blocchi interessati dalla selezione attuale; quelli tornati compatibili conservano i riferimenti originali.

Non c’è un selettore dell’ambito di correzione. Correggere un blocco che usa un Preset crea un valore locale integrato nel blocco. Correggere un giorno collegato a un Modello rimuove il collegamento di quel giorno; gli altri blocchi conservano valori e riferimenti a Preset non interessati. Gli altri giorni mantengono i collegamenti. La verifica spiega lo scollegamento prima del salvataggio. Modelli, Preset e altre destinazioni non cambiano: ogni giorno interessato richiede le proprie correzioni complete. Le modifiche future alla risorsa originale non aggiornano più i blocchi o il giorno scollegati.

La verifica mantiene intatta la configurazione attuale finché politica e correzioni non possono essere salvate insieme. Una modifica concorrente richiede una nuova verifica. Un errore di archiviazione lascia la configurazione precedente. Se un climatizzatore smette di dichiarare una modalità salvata, Velair conserva l’impostazione e la segnala invece di eliminarla silenziosamente. Room Assist termina solo dopo il salvataggio riuscito, senza ripristinare il vecchio obiettivo. Velair applica quindi l’obiettivo nominale programmato attuale; gli errori di invio usano il normale recupero. Un salvataggio fallito mantiene correzione e configurazione precedenti.

Selezionare due setpoint per Caldo, Freddo o Auto non abilita Room Assist né il Precondizionamento adattivo per essi. L’assistenza termica degli intervalli resta limitata a Caldo/Freddo; Ritorno programmato applica comunque l’obiettivo nominale all’arrivo.

<a id="repairing-saved-temperatures"></a>
## Correzione delle temperature salvate

Se cambia l’intervallo consentito, scegli **Vedi in Diagnostica** in Programmazioni. [Problemi di programmazione](diagnostics.it.md) indica l’origine di ciascun obiettivo salvato e l’intervallo accettato dal termostato. Anche dopo un salvataggio riuscito può comparire il numero di blocchi ancora da correggere altrove.

Per la programmazione predefinita, correggi il giorno o il gruppo di giorni selezionato. Per un Profilo, correggi tutti i blocchi interessati di quel Profilo prima di salvare. I preset condivisi devono essere compatibili con tutti i termostati che li usano. I controller esterni ricevono un’intera settimana, quindi tutta la settimana deve essere valida prima della pubblicazione. All’avvio Velair ignora gli obiettivi locali fuori intervallo e non li invia.

<a id="timeline-editing"></a>
## Modifica della sequenza temporale

La sequenza temporale rappresenta visivamente le 24 ore del giorno selezionato.

- Trascina un blocco per spostarne l’ora di inizio.
- Trascina il bordo di un blocco per ridimensionare l’intervallo tra blocchi adiacenti.
- Usa l’elenco dei blocchi per impostare con precisione ora, modalità e temperatura.

<a id="preconditioning"></a>
## Precondizionamento

Per gestire l’assenza in base alla presenza e agli arrivi settimanali o occasionali, consulta [Rientro pianificato](planned-return.it.md). Configura la routine nella scheda Ritorno programmato e usa lo stato in tempo reale per vedere le singole fonti di presenza e modificare un arrivo occasionale senza cambiare la settimana salvata. **Pianifica il ritorno** può attendere una partenza confermata con un orario occasionale anche quando la routine settimanale automatica è disabilitata. Senza fonti di presenza salvate, l’avvio esplicito applica invece subito la configurazione Assenza; la normale preparazione e l’arrivo salvato vengono comunque eseguiti.

Scegli [Ripristina la configurazione precedente](planned-return.it.md#restore-previous-setup) come destinazione per preparare il rientro secondo le programmazioni in uso prima della partenza, comprese le eccezioni per stanza. **Predefinito** disattiva i Profili attivi e applica la programmazione predefinita di ogni stanza. In entrambi i casi, le pause e gli incrementi a tempo mantengono la scadenza originale.

Il precondizionamento permette a Velair di avviare un obiettivo di comfort programmato prima dell’ora visibile del blocco, per un dispositivo climatico gestito.

Quando è abilitato per un dispositivo nella scheda Precondizionamento, l’ora del blocco rappresenta il momento desiderato per il comfort. Velair può applicare l’obiettivo prima, usando la previsione adattiva, mentre l’ora originale rimane visibile negli eventi futuri.

Se Velair ricalcola quando si trova già nella finestra di precondizionamento, applica subito l’obiettivo se la temperatura attuale richiede ancora riscaldamento o raffrescamento.

La scheda Precondizionamento elenca i dispositivi gestiti nell’ordine configurato in Impostazioni. Per ciascuno permette di:

- abilitare o disabilitare il precondizionamento;
- impostare un anticipo massimo, fino a 1440 minuti;
- configurare i parametri del modello adattivo e la differenza minima di temperatura;
- esaminare separatamente l’apprendimento del riscaldamento e del raffrescamento;
- ripristinare i parametri di regolazione predefiniti;
- azzerare l’apprendimento di una direzione senza influire sull’altra.

La configurazione è suddivisa in tempi e limiti, modello di apprendimento, cronologia e contesto esterno facoltativo. Quando il contesto esterno è disabilitato, anche il selettore del sensore è disabilitato. I dispositivi non disponibili non possono abilitare il precondizionamento e la scheda ne spiega il motivo.

Ogni controllo di regolazione include una breve guida contestuale. Passa il puntatore sull’icona informativa, raggiungila con il focus o toccala per vedere come l’aumento, la riduzione o l’attivazione dell’impostazione influenzano il precondizionamento.

Il precondizionamento è adattivo. Velair prevede ciascun evento futuro dalla differenza di temperatura attuale, inizialmente con un modello locale e poi, quando dispone di osservazioni complete sufficienti, con dati locali simili. Le previsioni basate sulla cronologia apprendono il potenziale termico per grado: piccole variazioni passate possono essere scalate per differenze future maggiori e grandi variazioni per differenze minori. Le osservazioni più simili e più recenti hanno maggiore influenza.

Velair non anticipa i blocchi `Off`. Se la temperatura attuale è già abbastanza vicina all’obiettivo, mantiene l’ora normale del blocco.

Per gli intervalli nativi `heat_cool`, Velair usa il limite inferiore quando la stanza richiede riscaldamento e quello superiore quando richiede raffrescamento. Viene comunque applicato in anticipo l’intero intervallo e l’apprendimento registra quale limite ha guidato la sessione.

Configurazione dettagliata ed esempi di riscaldamento, raffrescamento, sensore esterno, automazioni e Lovelace sono descritti in [Precondizionamento adattivo](adaptive-preconditioning.it.md).

Prima dell’avvio anticipato, Velair ascolta le variazioni di temperatura rilevanti dei dispositivi gestiti con precondizionamento abilitato. Per impostazione predefinita usa `current_temperature` del termostato. Se Room Sensor Assist è abilitato per quel dispositivo, usa il sensore ambiente selezionato come temperatura effettiva della stanza per le decisioni e l’apprendimento. Quando la variazione è sufficiente a incidere sulla differenza attuale, Velair raggruppa gli aggiornamenti e ricalcola localmente la prossima azione del pianificatore. Anche i pannelli aperti raggruppano le variazioni rilevanti della temperatura interna o esterna configurata in un unico aggiornamento, senza interrogazioni continue. Se cambia l’avvio anticipato dello stesso evento visibile, la sua riga viene evidenziata brevemente per rendere percepibile la modifica senza finestre di dialogo o notifiche globali.

<a id="room-assist"></a>
## Room Assist

La scheda Room Assist elenca i dispositivi gestiti nell’ordine configurato in Impostazioni. Per ciascuno permette di configurare Room Sensor Assist.

Il sensore ambiente selezionato è utile per valvole termostatiche o termostati il cui sensore integrato è troppo vicino a un radiatore, a un’uscita d’aria o a un’altra fonte locale di calore. Selezionarlo da solo non modifica il controllo di Velair. Diventa la temperatura ambiente effettiva soltanto quando Room Sensor Assist è abilitato: in quel caso Velair regola anche l’obiettivo del termostato affinché il dispositivo possa continuare a riscaldare o raffrescare in base alla lettura esterna della stanza.

Gli esempi dettagliati di riscaldamento, raffrescamento, automazioni e Lovelace sono descritti in [Room Assist](room-assist.it.md).

Room Sensor Assist è un’opzione avanzata che richiede un sensore di temperatura ambiente, ma non il precondizionamento adattivo. Per un blocco fisso `heat` o `cool` con fascia di tolleranza diversa da zero, Velair tratta i due bordi della fascia come soglie di commutazione. Mantiene una fase di esecuzione finché il sensore esterno raggiunge il bordo opposto, poi la inverte: il riscaldamento fisso si inizializza prudentemente verso il limite inferiore e il raffrescamento verso quello superiore. La correzione massima di assistenza limita la correzione con segno rispetto al bordo attivo. Con una fascia di tolleranza di `0` resta il comportamento precedente, con correzione intorno all’obiettivo centrale. Gli obiettivi scalari `auto` e `heat_cool` mantengono questo comportamento neutro; gli intervalli nativi `heat_cool` mantengono una fascia stabile di mantenimento, senza costringere un’unità automatica ad alternare attivamente riscaldamento e raffrescamento. La fascia di tolleranza predefinita è `0.3 °C` o `1 °F`, supporta incrementi di `0.1` gradi da `0` a `5 °C` o `9 °F` e si applica subito al salvataggio. La correzione massima predefinita è `2 °C` o `4 °F`, configurabile con incrementi di `0.1` gradi fino a `10 °C` o `18 °F`. L’obiettivo o l’intervallo visibile della programmazione rimane invariato; continuano ad applicarsi l’allineamento al passo di temperatura, la protezione programmata e i limiti fisici del dispositivo. La fase esiste soltanto durante l’esecuzione e riparte dopo una modifica di blocco, obiettivo o modalità, la cancellazione dello stato Room Assist o il ricaricamento dell’integrazione. Room Assist ordinario agisce tramite la temperatura impostata e non può ignorare il firmware del dispositivo. Usa un blocco `Off` per un arresto programmato oppure attiva lo Spegnimento dell’apparecchio per una richiesta esplicita Spento alla soglia di ritiro esistente.

Le impostazioni Room Assist sono raggruppate in **Quando richiedere e ritirare**, **Risposta del termostato**, **Protezione e aggiornamenti** e **Spegnimento dell’apparecchio**, con riepiloghi dei valori salvati. I controlli normali salvano immediatamente. **Comprendi e prova** apre una bozza separata e un ciclo illustrativo limitato di Riscaldamento/Raffreddamento con gli stessi calcoli. Nulla viene inviato o salvato prima di **Applica modifiche**; l’esempio non prevede tempi fisici di riscaldamento o raffreddamento. Vedi [l’esempio guidato](room-assist.it.md#understand-and-try) per confronto, ereditarietà, ritardo effettivo e riferimenti di intervalli fissi supportati.

Lo [Spegnimento dell’apparecchio](room-assist.it.md#equipment-shutdown) facoltativo riutilizza le stesse soglie di isteresi per inviare `off` alla fine della richiesta e ripristinare modo Riscaldamento/Raffreddamento e obiettivo attualmente programmati al suo ritorno. È disattivato per impostazione predefinita; i tempi minimi acceso/spento sono zero secondi. Servono banda morta positiva, riferimento esterno valido, blocco esplicito Riscaldamento/Raffreddamento e supporto dichiarato di Spento. Il grafico separa azione richiesta e protezione in attesa dal [Controllo alimentazione](shared-climate-supply.it.md#equipment-shutdown), le cui attese scorrono insieme senza un secondo ciclo termico.

Velair segue l’unità di temperatura configurata in Home Assistant, senza un’impostazione Celsius o Fahrenheit separata. Impostazioni mostra l’unità Home Assistant in sola lettura per consentire di verificare il comportamento attivo; la modifica va effettuata nelle impostazioni del sistema di unità di Home Assistant. Nuove programmazioni, modelli integrati, soglie Comfort, limiti Room Assist e impostazioni predefinite del precondizionamento adattivo sono fisicamente equivalenti nelle due unità. Le letture dei sensori di temperatura esterni vengono convertite prima del confronto con l’obiettivo climatico.

Velair memorizza i valori termici nell’unità registrata insieme ai dati. Se Home Assistant cambia unità, interrompe la programmazione e le scritture termiche, crea una notifica persistente e propone in Impostazioni una migrazione esplicita dall’unità memorizzata a quella attuale. Continua soltanto se tutti i valori salvati sono ancora nell’unità di origine indicata: i valori già nell’unità di destinazione verrebbero convertiti in modo errato. Programmazioni, modelli, obiettivi delle sostituzioni attuali e precedenti, limiti Comfort, valori Room Assist, impostazioni, velocità termiche e osservazioni del precondizionamento adattivo vengono migrati atomicamente.

L’aggiornamento una tantum dai dati delle versioni pubblicate di Velair che supportavano soltanto Celsius è diverso. Se Home Assistant usa già Fahrenheit, Velair considera quei dati in Celsius senza chiedere conferma, mantiene fermo il pianificatore e indirizza l’utente a **Reimposta Velair**. Il ripristino elimina la configurazione precedente e crea atomicamente nuove impostazioni Fahrenheit. Dopo questo aggiornamento, i successivi cambi di unità Home Assistant usano la conversione esplicita completa descritta sopra, preservando i dati.

Le esportazioni attuali nel formato portabile v33 conservano i valori originali e ne dichiarano l’unità. Le versioni precedenti di Velair non possono importare esportazioni v33: per ripristinarle usa una versione compatibile. I file precedenti supportati, tra cui v4, v5, v8 e v9, restano importabili. L’importazione converte i dati termici selezionati quando l’unità del file differisce da quella attuale di Home Assistant. I vecchi file senza unità vengono considerati in Celsius, perché tutte le versioni pubblicate di Velair che li producevano memorizzavano valori Celsius. L’esportazione rimane disponibile mentre la programmazione è ferma per un aggiornamento dell’unità, permettendo di salvare una copia di riferimento prima del ripristino e importarla in seguito.

Se un dispositivo non era disponibile durante la migrazione o l’importazione, Velair ne verifica i limiti e il passo di temperatura effettivo. Un `target_temp_step` valido pubblicato da Home Assistant ha priorità sull’ultimo passo segnalato e poi sul valore di ripiego configurato manualmente per la zona. Il pannello avvisa quando un obiettivo salvato non è più compatibile, affinché possa essere corretto prima di fare affidamento sulla programmazione.

Il comportamento completo di aggiornamento, migrazione, backup e recupero è descritto in [Unità di temperatura e migrazione](temperature-units.it.md).

Quando Room Sensor Assist è abilitato, il grafico in tempo reale separa **Stanza**, **Obiettivo**, **Dispositivo** e **Impostata** in etichette compatte collegate verticalmente alle rispettive posizioni di temperatura. Espandi un'etichetta per i dettagli. **Normale** mostra richiesta attuale, prossima soglia effettiva ed eventuale incremento di preparazione; **Dettagliato** aggiunge distanza della stanza, regolazione totale e incremento già incluso nel totale. Le etichette si trovano sulle linee di misura quando c'è spazio, altrimenti sotto. Una freccia continua rappresenta la richiesta, mentre una tratteggiata punta alla ripresa durante l'attesa; nessuna rappresenta un andamento misurato del sensore o attività fisica HVAC.

Una sottile striscia tratteggiata sopra l'asse mostra la banda di controllo nominale con la legenda sotto. Le soglie effettive di frenata restano separate. Un intervallo nativo `heat_cool` tratteggia solo i margini esterni di Room Assist. Per un intervallo fisso Caldo o Freddo, la striscia circonda invece il setpoint di riferimento scelto. Parentesi separate mostrano le fasce nominale e applicata complete; **Dettagliato** misura lo spostamento comune con segno quando diverso da zero. Una tolleranza zero non disegna aree tratteggiate e la legenda mostra zero. Nascondere `show_room_assist_deadband` nasconde impostazione, striscia e legenda.

Il grafico mostra la richiesta una sola volta nel badge di stato e la soglia di arresto o ripresa accanto alla freccia. **Spiegazione** apre un breve contesto sotto il grafico senza ripetere tali etichette o le letture di temperatura; **Dati tecnici** raggruppa le temperature impostate sul dispositivo, i limiti di controllo e l’origine e i tempi nella stessa area. Si può aprire un solo dettaglio alla volta. Seleziona di nuovo il pulsante o premi Escape per chiuderlo; questi controlli di presentazione non modificano la richiesta.

Le fasi di calcolo, richiesta e applicazione coincidenti condividono un solo valore conservando tutte le etichette; i valori diversi, le informazioni sulla temperatura di riferimento di un intervallo e i limiti di preparazione restano distinti. Le letture rimangono nel grafico e i gruppi di incremento di preparazione o protezione compaiono solo quando pertinenti. Una richiesta sconosciuta resta sconosciuta. I valori provengono da Home Assistant e dallo stato di esecuzione di Velair, senza nuova cronologia. Senza un blocco di temperatura gestito attivo, la scheda mostra uno stato di attesa. Un sensore selezionato con Assist spento resta salvato e viene mostrato come inattivo.

Room Sensor Assist reagisce agli eventi e non interroga periodicamente le temperature. Ascolta soltanto il sensore ambiente configurato e l’entità climatica mentre l’assistenza è attiva, raggruppa le variazioni usando il ritardo di aggiornamento per dispositivo, allinea gli obiettivi temporanei al passo effettivo pubblicato, all’ultimo segnalato o a quello configurato, ignora movimenti inferiori al passo e ripristina l’obiettivo programmato reale quando il pianificatore o la zona vengono messi in pausa, inizia un incremento, il blocco spegne il dispositivo, il sensore diventa inutilizzabile o la funzione viene disabilitata. La cancellazione dello stato di esecuzione elimina anche la fase di isteresi della modalità fissa. Se il precondizionamento adattivo ha già avviato un blocco futuro in anticipo, Room Sensor Assist segue quell’obiettivo fino all’ora di comfort programmata, senza tornare al blocco precedente.

Quando il precondizionamento viene disabilitato per un dispositivo, Velair non registra ascoltatori della temperatura dedicati, non pianifica ricalcoli, non avvia sessioni di apprendimento e non salva nuove osservazioni per quel dispositivo. I campioni già appresi vengono conservati e possono essere riutilizzati se il precondizionamento viene riabilitato.

Velair conserva inoltre una cronologia locale compatta dei tentativi di precondizionamento. Apre una sessione di apprendimento durante l’applicazione anticipata dell’obiettivo di comfort e salva un’osservazione compatta quando il dispositivo raggiunge la soglia obiettivo o arriva l’ora di comfort. Le sessioni interrotte da incrementi, pause, arresti del pianificatore o modifiche della programmazione vengono scartate.

La scheda Precondizionamento mostra lo stato di apprendimento locale per dispositivo. Riscaldamento e raffrescamento sono registrati separatamente e una direzione non supportata dall’entità climatica appare non disponibile. Quando Velair dispone di osservazioni complete sufficienti per una direzione supportata, può usare dati locali simili al posto del modello iniziale.

Ogni direzione supportata ha una scheda di stato compatta che indica se l’apprendimento è pronto, quale fonte del modello è attiva e il numero di campioni completi, parziali e non validi.

La scheda offre anche un’azione di azzeramento dell’apprendimento per ogni direzione supportata. Ricalibra da zero riscaldamento o raffrescamento separatamente, conservando programmazioni, impostazioni di precondizionamento e cronologia dell’altra direzione.

**Ripristina le impostazioni predefinite** azzera gli scostamenti di riscaldamento e raffreddamento e ripristina gli altri parametri di precondizionamento del dispositivo. Lo stato di attivazione e le impostazioni del sensore ambiente restano invariati. Velair cancella i dati di apprendimento solo per le modalità in cui cambia lo scostamento. Ad esempio, con +2 °C per il riscaldamento e 0 °C per il raffreddamento, vengono cancellati solo i campioni del riscaldamento.

Un tentativo incompleto può anticipare un avvio futuro. Nei giorni più miti il margine può ridursi senza perdere la protezione nei giorni più difficili. Velair valuta il comfort all’ora programmata separatamente dal campione usato per l’apprendimento. [Esempi](adaptive-preconditioning.it.md#partial-and-invalid-observations).

Velair conserva cronologie compatte separate per riscaldamento e raffrescamento, affinché l’uso stagionale di una direzione non elimini l’apprendimento dell’altra.

Tutte le impostazioni e i calcoli del precondizionamento vengono eseguiti localmente in Home Assistant. Velair non invia cronologia climatica o dati delle programmazioni a servizi esterni.

I dettagli tecnici sugli stati di apprendimento locale, sull’output API e sulle regole di previsione sono descritti in [Interni del precondizionamento adattivo](../developer/adaptive-preconditioning.md).

<a id="environmental-comfort"></a>
## Comfort ambientale

La scheda Comfort elenca i dispositivi gestiti nell’ordine configurato in Impostazioni. Per ciascuno può monitorare temperatura ambiente, umidità e CO2. Può anche mostrare letture facoltative di punto di rugiada, umidità assoluta e Humidex, calcolate localmente dalla temperatura e dall’umidità effettive oppure fornite da un sensore Home Assistant esistente.

Comfort svolge soltanto monitoraggio. Non modifica blocchi, obiettivi climatici, modalità ventilatore, preset o pause. Descrive invece la stanza con condizioni comprensibili, come `Freddo e umido`, mantiene separata la qualità dell’aria CO2, indica se le letture sono complete ed emette eventi per le automazioni quando cambia la valutazione.

La temperatura può provenire da un sensore dedicato Comfort, dal sensore ambiente Room Assist quando configurato o da `current_temperature` dell’entità climatica. L’umidità può usare un sensore selezionato o `current_humidity` dell’entità quando disponibile. La CO2 viene valutata soltanto se è selezionato un sensore CO2.

Il modello Comfort Semplice predefinito usa un unico intervallo rettangolare di temperatura e umidità. Il modello guidato trasforma un riferimento di umidità al punto medio in una curva psicrometrica dipendente dalla temperatura. Il modello personalizzato in funzione della temperatura permette limiti di umidità diversi agli estremi di temperatura più freddo e più caldo: Velair interpola l’intervallo effettivo e mostra la sua area obiettivo inclinata, senza affermare che rappresenti un comfort universale. Le zone esistenti rimangono sul modello Semplice finché non viene modificato esplicitamente.

Queste letture aggiuntive sono disabilitate per impostazione predefinita e rimangono informative: non cambiano la classificazione Comfort o il comportamento climatico. Quando Comfort è disabilitato per un dispositivo, Velair non registra ascoltatori dei sensori Comfort per quel dispositivo. Quando è abilitato, ascolta soltanto i sensori selezionati pertinenti e l’entità climatica. Non ci sono interrogazioni continue.

Comfort può anche confrontare la stanza con sensori esterni espliciti di temperatura e, facoltativamente, umidità. Il blocco **Indoor vs outdoor** mostra la differenza di temperatura, l’umidità assoluta interna ed esterna e l’umidità relativa che l’aria esterna avrebbe alla temperatura interna. Quando il backend individua una direzione utile o un conflitto, Velair mostra un suggerimento prudente di ventilazione; il confronto non viene mai trattato come un comando. La configurazione è contenuta nel pannello Comfort richiudibile e disabilitare il confronto conserva gli ID dei sensori selezionati. I controlli **Ventilation guidance** per dispositivo permettono di richiedere differenze maggiori o minori di temperatura, umidità prevista e contenuto d’acqua nell’aria prima di mostrare il messaggio; i margini prudenti originali restano predefiniti.

Configurazione dettagliata ed esempi di riscaldamento, raffrescamento, CO2, automazioni e privacy sono descritti in [Comfort ambientale](comfort.it.md).

<a id="templates"></a>
## Modelli

I modelli sono insiemi giornalieri di blocchi riutilizzabili. Le impostazioni possono essere manuali o usare preset condivisi Velair. La scheda Modelli contiene anche la libreria dei preset climatici: un preset Velair condivide le impostazioni climatiche senza condividere gli orari dei blocchi.

La scheda Modelli permette di:

- creare un nuovo modello;
- rinominare un modello;
- modificarne i blocchi;
- applicarlo a dispositivi e giorni della settimana selezionati;
- eliminare i modelli privi di giorni collegati.

In Programmazioni, seleziona un modello come origine di un giorno per collegarne gli orari o la configurazione completa. La copia di un modello rimane un’operazione separata.

La scheda Programmazioni può anche salvare il giorno attuale come nuovo modello.

Quando copia o collega un modello a un dispositivo, Velair ne verifica modalità HVAC, tipi di obiettivo, limiti di temperatura e restrizioni del fornitore. Obiettivi fuori limite e modalità incompatibili vengono rifiutati. Le impostazioni manuali vengono adattate ai passi di temperatura supportati; i valori dei preset condivisi vengono adattati a ogni destinazione senza modificare la libreria. Le impostazioni facoltative non supportate vengono filtrate purché il blocco conservi un’azione valida.

Copiare i blocchi crea orari indipendenti, ma mantiene i riferimenti attivi ai preset. I collegamenti **Solo orari** condividono gli orari con assegnazioni climatiche indipendenti. I collegamenti **Orari e impostazioni** condividono l’intero modello e rendono i controlli della destinazione di sola lettura. Le modifiche al modello verificano tutti i giorni collegati, compresi i Profili inattivi. La modifica ne mantiene la posizione nella libreria.

Consulta [Preset dei blocchi e modelli collegati](linked-schedules.it.md) per tutte le regole e [Esempi pratici](linked-schedule-examples.it.md) per configurazioni complete, valori di ripiego dei nuovi blocchi, conversioni dei collegamenti, conteggi degli utilizzi e risoluzione dei problemi.

I modelli possono includere ogni impostazione climatica facoltativa disponibile tra i dispositivi gestiti, risultando utili anche negli impianti misti. Quando un modello viene applicato a un dispositivo specifico, Velair conserva soltanto le opzioni supportate. Per esempio, un modello può contenere `fan_mode: quiet` per un condizionatore, ma quel campo viene eliminato automaticamente se applicato a una valvola termostatica che non espone modalità ventilatore.

<a id="climate-profiles"></a>
## Profili climatici

I Profili climatici permettono di passare tra piani settimanali coordinati per più zone senza sovrascriverne le programmazioni predefinite. Ogni Profilo può assegnare a una zona una programmazione settimanale alternativa, metterla in pausa oppure mantenerne la programmazione predefinita. Le zone omesse continuano a usare le programmazioni predefinite. In **Pausa**, scegli **Spegni e consenti modifiche esterne** per spegnere il dispositivo solo quando la zona passa a questo comportamento. Puoi poi usare il dispositivo senza uscire dal Profilo. Consulta [Profili climatici](climate-profiles.it.md) per tutte le opzioni di pausa.

Una Modalità può attivare più Profili insieme quando le zone configurate non si sovrappongono. L’attivazione diretta sostituisce l’insieme attivo con un solo Profilo e seleziona Manuale. Le zone presenti nell’insieme precedente ma non in quel Profilo tornano alle programmazioni predefinite. L’attivazione applica i blocchi attivi all’ora attuale, compresi quelli iniziati in un giorno precedente, e annulla gli incrementi nelle zone interessate. Le pause globali e per zona mantengono la priorità.

Il pannello laterale usa **Programmazioni** come spazio completo di pianificazione. Scegli **Programmazioni predefinite** per modificare la settimana normale oppure **Programmazioni del profilo** per creare un Profilo e configurare un termostato alla volta con **Programmazione predefinita**, **Programmazione del profilo** o **Pausa**. Entrambe le origini offrono la stessa sequenza temporale, opzioni dei blocchi, modelli e strumenti di clonazione, ma il salvataggio conserva una distinzione: un giorno predefinito viene salvato direttamente, mentre metadati e comportamento dei termostati del Profilo vengono salvati atomicamente come un unico Profilo. Puoi comunque attivare un Profilo dalla sua riga. La scheda separata **Modalità** combina i Profili in configurazioni riutilizzabili senza duplicarne l’editor.
Mentre Velair elabora le zone interessate, una barra globale mostra zona attuale, conteggio elaborato e risultato finale positivo o con errori parziali in tutte le schede. In Lovelace compare soltanto nella scheda Configurazione attiva, dove si attivano Modalità e Profili. Elaborato significa che Home Assistant e Velair hanno terminato la gestione della zona, inclusi i casi in cui una pausa o una sostituzione non richiedono comandi climatici; non significa che la stanza abbia già raggiunto la temperatura obiettivo.
I risultati positivi scompaiono automaticamente dopo un breve periodo di conferma. Quelli parziali o falliti restano visibili finché non vengono chiusi. Le automazioni Home Assistant possono attivare un Profilo con `velair.activate_profile` o selezionare un valore configurabile nell’entità nativa `select.velair_mode`.

Consulta [Profili climatici](climate-profiles.it.md) per configurazione, automazioni, riavvio, interazioni e portabilità.

<a id="external-schedule-execution"></a>
## Esecuzione esterna della programmazione

Normalmente Velair memorizza la settimana di una zona e la esegue tramite la sua entità Home Assistant `climate.*`. Quando **Impostazioni → Sistemi esterni** rileva un controller compatibile, una zona idonea può delegargli l’esecuzione. Velair pubblica quindi l’intera settimana effettiva selezionata dalla programmazione predefinita, da un Profilo o da una Modalità. La zona deve prima avere una programmazione effettiva salvata con almeno un blocco di temperatura; altrimenti Velair mantiene l’esecuzione locale e spiega il requisito in Impostazioni.

Una zona gestita esternamente resta limitata alla programmazione. Velair non invia azioni climatiche dirette per incrementi, pausa o ripresa, regolazione manuale, Room Assist o precondizionamento adattivo. Il comportamento **Pausa** del Profilo non è disponibile, mentre **Programmazione predefinita** e **Programmazione del profilo** selezionano la settimana da pubblicare. I limiti specifici del controller vengono mostrati una volta per ciascun sistema in uso in Impostazioni e applicati anche durante la modifica delle programmazioni predefinite e dei Profili compatibili. Se il controller richiede un punto implicito di continuità a mezzanotte, l’editor lo include nel conteggio visibile dei punti di commutazione giornalieri.

Dopo un tentativo nell’esecuzione corrente di Home Assistant, Panoramica mostra soltanto **Pubblicazione**, **Published** o **Fallito**. **Published** significa che l’integrazione esterna ha accettato la chiamata al servizio; non conferma che il controller fisico abbia applicato la programmazione. La zona conserva l’attività normale e il prossimo evento, mentre un indicatore compatto **Esterno** mostra controller e stato di pubblicazione. Velair non effettua interrogazioni, riletture o nuovi tentativi automatici. Consulta [Esecuzione esterna della programmazione](external-systems.it.md) per sistemi supportati, limiti, passaggio di controllo e stato attuale della verifica.

<a id="clone-schedules"></a>
## Clonazione delle programmazioni

Sotto l’editor, Velair può clonare il giorno attuale:

- su altri giorni della settimana dello stesso dispositivo;
- sullo stesso giorno della settimana di altri dispositivi gestiti.

Per la clonazione tra giorni, **Lun-ven**, **Fine settimana**, **Tutti i giorni** e **Cancella selezione** permettono una selezione rapida delle destinazioni, mantenendo disponibili i singoli giorni. Queste scorciatoie cambiano soltanto le destinazioni selezionate: **Clona** rimane un’azione esplicita e il giorno di origine non è mai incluso.

Le azioni di clonazione salvano prima le modifiche in sospeso quando necessario. Copiano la configurazione di origine, inclusi modello, tipo di collegamento, assegnazioni per i collegamenti dei soli orari e riferimenti ai preset. Clonare un giorno indipendente rimuove il collegamento di quel giorno nella destinazione; gli altri giorni mantengono i loro collegamenti. Le destinazioni incompatibili fanno rifiutare la clonazione senza modificare alcuna destinazione selezionata. Usa **Scollega** dopo la clonazione se il nuovo giorno non deve più seguire il modello.

<a id="pause-stop-and-resume"></a>
## Pausa, arresto e ripresa

Velair dispone di controlli globali del pianificatore:

- **Pausa** sospende l’esecuzione automatica per una durata in minuti.
- **Arresta** sospende l’esecuzione automatica a tempo indeterminato.
- **Riprendi** riporta il pianificatore alla modalità automatica.

Durante una pausa temporanea, Panoramica mostra il tempo rimanente e l’avanzamento. Al termine della pausa globale, Velair applica il blocco in vigore in quel momento per ciascuna zona in controllo automatico. Le pause indipendenti delle singole zone rimangono attive.

La durata delle pause e degli incrementi viene inserita in minuti. L’interfaccia dei servizi Home Assistant permette valori fino a 10 080 minuti, pari a sette giorni.

Una pausa di zona riguarda un dispositivo climatico gestito o il suo [gruppo stanza](room-groups.it.md). Le altre zone continuano a seguire la propria programmazione. In **Panoramica**, guarda sotto **Automatico / Manuale** oppure seleziona il blocco tratteggiato della pausa nella cronologia di oggi.

**Panoramica** e le schede **Termostato: vista tecnica** e **Termostato: uso quotidiano** mostrano l’effetto della pausa sul termostato. Se più motivi si sovrappongono, **Mantenuto spento** ha la precedenza su **Modifiche esterne consentite**, che a sua volta ha la precedenza su **Termostato invariato**. I dettagli della cronologia mostrano lo stesso comportamento.

- Sotto **Automatico / Manuale**, **Riprendi** avvia direttamente il conto alla rovescia se c’è una sola pausa. Una pausa di gruppo riguarda tutti i membri.
- Nella cronologia, selezionando una pausa di zona si apre sempre una finestra di dialogo. Se c’è un solo motivo, scegli **Annulla** per mantenerlo o **Riprendi** per avviare il conto alla rovescia nella finestra. Se un altro comando impedisce la ripresa della programmazione, **Rimuovi** elimina solo la pausa di zona e lascia attivo quel comando.
- Usa **Gestisci** quando sono attivi più motivi. Scegli il motivo da rimuovere e conferma. Il conto alla rovescia appare accanto a quel motivo e gli altri restano visibili. La finestra si chiude quando rimane un solo motivo. Un’automazione può aggiungere di nuovo il proprio motivo a una successiva attivazione.

In Panoramica e nella relativa cronologia, un conto alla rovescia di cinque secondi ti dà il tempo di selezionare **Annulla**. Velair invia la richiesta di rimozione solo al termine del conto alla rovescia. Anche chiudere la finestra della pausa o la scheda di origine durante il conto alla rovescia annulla la richiesta. L’annullamento non può ripristinare una pausa già scaduta. Le azioni di ripresa delle schede del termostato per la vista tecnica e l’uso quotidiano hanno effetto immediato.

La rimozione di un motivo lascia attivi tutti gli altri. Al termine dell’ultimo motivo, Velair applica il blocco corrente se è attivo e la programmazione è consentita. Altrimenti lascia il dispositivo invariato. Il selettore Automatico / Manuale gestisce separatamente la [regolazione manuale](manual-control.it.md).

<a id="boost"></a>
## Incremento

L’incremento agisce su una singola zona climatica. Sostituisce temporaneamente la programmazione di un’entità e lascia funzionare normalmente le altre zone.

All’avvio di un incremento, Velair acquisisce lo stato climatico ripristinabile della zona, inclusi modalità HVAC e singolo obiettivo o intervallo completo quando Home Assistant li espone. L’istantanea può includere anche le opzioni supportate dal dispositivo, come il suo preset, la modalità ventola, le impostazioni di oscillazione e l’umidità obiettivo. Questa istantanea serve soltanto a decidere cosa fare al termine dell’incremento.

Quando ripristina lo stato salvato, Velair evita di reinviare modalità HVAC e opzioni del dispositivo che corrispondono già. Se un’opzione deve cambiare, la applica prima della temperatura o dell’intervallo finale, in modo che un preset del dispositivo non sostituisca l’obiettivo di ripresa previsto con una temperatura precedente. L’effetto del preset del dispositivo sulla sua programmazione nativa o sulla durata della forzatura dipende comunque dall’integrazione Home Assistant.

L’incremento è disponibile tramite servizi Home Assistant, script, automazioni e controlli della dashboard. L’editor principale rimane così concentrato sulla programmazione, mentre sono possibili automazioni avanzate, per esempio:

- avviare un incremento per una stanza da un pulsante;
- avviarlo dopo un movimento;
- avviarlo da un assistente vocale;
- usare una modalità HVAC preferita durante l’incremento.

Alla scadenza o all’annullamento di un incremento, Velair gestisce la zona in questo ordine:

1. Se esiste un blocco attivo con modalità HVAC esplicita, applica il relativo obiettivo programmato.
2. Se il blocco attivo spegne il dispositivo, lo spegne.
3. Se non esiste un blocco attivo, ripristina lo stato acquisito prima dell’incremento.
4. Se il blocco di temperatura attivo usa `Keep`, Velair applica la temperatura attuale o l’intervallo completo di quel blocco usando la modalità HVAC salvata prima dell’incremento. Le opzioni salvate del dispositivo vengono ripristinate, salvo che il blocco attuale scelga un valore diverso. Se la modalità salvata era spento, Keep usa il consueto primo modo compatibile diverso da spento. Le modalità salvate incompatibili o assenti vengono segnalate come errori di consegna anziché dedotte.

Per esempio, un dispositivo in Raffreddamento a 24 °C può eseguire temporaneamente un incremento in Riscaldamento a 22 °C. Se al termine dell’incremento il blocco attivo è Mantieni la modalità corrente a 20 °C, Velair torna a Raffreddamento a 20 °C senza inviare prima i vecchi 24 °C. I blocchi di sola temperatura, modalità esplicita, sola modalità, sole opzioni e spento mantengono il comportamento normale. Questa regola specifica del ritorno non modifica Keep durante la normale applicazione della programmazione.

Velair salva un ritorno pendente prima di rimuovere l’incremento. Se Home Assistant si riavvia prima della conferma di consegna, il ritorno riprende usando il blocco allora attivo, anche quando **Applica la programmazione attiva dopo l'avvio** è disabilitato. Questo completa un ritorno già iniziato; non riattiva l’incremento e non applica la programmazione di tutte le zone. L’indisponibilità temporanea del dispositivo usa il recupero di consegna esistente. Un nuovo controllo manuale, un incremento, una pausa, un cambio di Profilo o Modalità Velair oppure la disabilitazione o riassegnazione della zona sostituisce il ritorno precedente.

<a id="startup-behavior"></a>
## Comportamento all’avvio

Per impostazione predefinita, dopo l’avvio di Home Assistant Velair ripristina lo stato memorizzato del pianificatore, ma non forza i dispositivi a un obiettivo programmato.

In Impostazioni puoi abilitare **Applica la programmazione attiva dopo l'avvio**. Quando è attivo, dopo l’avvio di Home Assistant Velair applica ai dispositivi gestiti il blocco attuale, purché il pianificatore sia in modalità automatica. Un blocco iniziato in un giorno precedente resta attivo fino all’inizio del successivo blocco settimanale. Gli incrementi attivi vengono rispettati.

Un ritorno da incremento incompleto viene recuperato indipendentemente da questa impostazione, come descritto in [Incremento](#boost).

<a id="automation-blueprints"></a>
## Blueprint per automazioni

Velair fornisce blueprint Home Assistant facoltativi tramite la documentazione:

- passare tra azioni Casa/Assenza scelte usando un’unica entità consolidata di presenza;
- mettere in pausa uno o più dispositivi gestiti mentre una finestra o una porta selezionata rimane aperta;
- selezionare Modalità stagionali o altre azioni una sola volta dopo la conferma di un nuovo intervallo stagionale, con notifiche immediate per letture non valide.

Usano eventi di stato Home Assistant e ritardi configurabili, senza interrogazioni periodiche. Il blueprint di presenza può segnalare quando il gruppo consolidato, il sensore template o l’helper resta non disponibile, senza eseguire azioni Casa o Assenza. Quello delle finestre identifica la pausa che crea, affinché la chiusura non rimuova una pausa manuale o di un’altra automazione. Se un contatto resta sconosciuto o non disponibile, Home Assistant mostra una notifica diagnostica ritardata per l’insieme dei termostati e la chiude automaticamente dopo il recupero; il contatto interessato continua comunque a impedire la ripresa. Consulta [Blueprint per automazioni](blueprints.it.md) per configurazione, esempi, comportamento all’avvio e regola di un’automazione per zona per i contatti delle finestre.

Il [blueprint stagionale](blueprints/seasonal-climate-selection.it.md) conferma un nuovo intervallo stagionale per 30 minuti per impostazione predefinita. Le variazioni all’interno dell’intervallo mantengono la scadenza originale; le azioni vengono eseguite una sola volta per ogni ingresso nell’intervallo. All’avvio controlla soltanto la diagnostica. Usa il normale editor delle azioni Home Assistant per selezionare le Modalità Velair. Configura una vera Modalità con pausa e spegnimento se il clima mite deve fermare la climatizzazione: le azioni vuote lasciano invariato il funzionamento attuale.

<a id="portability"></a>
## Portabilità

La scheda Impostazioni permette di esportare e importare un file JSON versionato.

Il file può contenere:

- programmazioni dei termostati;
- modelli;
- preset condivisi dei blocchi;
- impostazioni del pannello;
- apprendimento del precondizionamento adattivo;
- definizioni dei Profili climatici;
- definizioni delle Modalità.

Le esportazioni conservano i due tipi di collegamento ai modelli, riferimenti ai preset, relazioni di Master del precondizionamento, politiche di formato e riferimento dell’obiettivo, appartenenza ai gruppi e configurazione condivisa. Le impostazioni di zona conservano anche le programmazioni facoltative dei sensori Room Assist, il livello di frenata selezionato, il numero di passi di frenata Alto per zona, i margini minimi separati di richiesta e ritiro e il limite facoltativo dell’obiettivo programmato, indipendentemente dalle programmazioni di temperatura e dai Profili. I riferimenti di esecuzione accettata del master restano locali e non vengono esportati. Esportare programmazioni o Profili include modelli e preset necessari come sezioni aggiuntive selezionate. Se sono coinvolti dati di gruppo, vengono inclusi anche gruppi, programmazioni e Profili necessari, persino partendo dall’esportazione dell’apprendimento. L’importazione valida la configurazione combinata, inclusi i consumatori esistenti delle risorse sostituite. I preset si uniscono per chiave stabile: le corrispondenti vengono sostituite e i preset locali assenti restano. Le impostazioni di zona conservano anche lo Spegnimento dell’apparecchio e i tempi minimi acceso/spento, indipendentemente da programmazioni termiche e Profili.

Le esportazioni che includono un profilo con **Spegni e consenti modifiche esterne** richiedono il modello portatile 40. Le altre esportazioni conservano il modello richiesto dal contenuto selezionato.

Includi **Impostazioni** e **Programmazioni dei termostati** per trasferire gli ID dei sensori esterni globali e le selezioni che li usano. Se esporti solo le zone, le selezioni globali seguono i sensori di destinazione. Le esportazioni che includono sensori esterni globali o riferimenti a questi sensori richiedono almeno il modello portatile 39.

Esporta **Impostazioni** per includere i gruppi di compatibilità HVAC e le relative preferenze di notifica. I file contenenti questi gruppi richiedono il modello portatile 38. L’installazione di destinazione deve gestire tutti i dispositivi selezionati. I backup non includono i dettagli degli incidenti.

Negli altri casi, le esportazioni che includono una zona con **Ripeti invio automaticamente** disattivato usano il modello 37. Nei backup precedenti delle zone, l’opzione è attiva per impostazione predefinita.

Negli altri casi, le esportazioni che includono Ritorno programmato con **Ripristina la configurazione precedente** usano il modello 36 e richiedono un importatore compatibile con questa destinazione. Negli altri casi, le esportazioni che includono una zona con allineamento **Zero** usano il modello 35 e richiedono un importatore che supporti l’allineamento degli incrementi di temperatura. I backup precedenti delle zone usano **Minimo del dispositivo**. Negli altri casi, le esportazioni usano il modello 34 quando includono una fonte della richiesta configurata per un’alimentazione condivisa o per un termostato. Questi file richiedono Velair 1.9.3-beta.11 o una versione successiva compatibile. Le esportazioni senza nessuna di queste impostazioni usano il modello 33, che può essere importato da Velair 1.9.3-beta.9 e dalle versioni successive compatibili. Le importazioni da versioni precedenti compatibili usano l’isteresi se la fonte della richiesta non è configurata. Se mancano le impostazioni dello Spegnimento dell’apparecchio, la funzione resta disabilitata ed entrambi i tempi minimi rimangono a zero. Conserva un’esportazione della versione precedente se hai bisogno di ritornare a quella versione. Vedi [l’esempio di backup](linked-schedule-examples.it.md#back-up-the-whole-setup).

Durante l’importazione puoi scegliere le sezioni da sovrascrivere. L’importazione sostituisce i dati selezionati: esporta prima se ti serve un punto di recupero. Le definizioni di Profili e Modalità sono portabili, la loro selezione attiva no. Velair mantiene gli ID dei Profili attivi ancora esistenti e torna alle programmazioni predefinite soltanto quando non ne rimane nessuno.

Ogni nuova esportazione registra l’unità di temperatura. Importando un file dell’altro sistema di unità, Velair converte i valori termici selezionati nell’unità Home Assistant attuale. I valori associati a un dispositivo disponibile vengono allineati al suo passo obiettivo effettivo; quelli indipendenti usano una precisione prudente quando non è disponibile un passo comune dei dispositivi. Il valore manuale di ripiego per zona è portabile, mentre l’ultimo passo osservato su un’entità locale non viene esportato. I file precedenti senza unità registrata vengono segnalati nella schermata di importazione e interpretati come Celsius.

L’apprendimento del Precondizionamento adattivo viene associato all’ID esatto dell’unità di controllo: ID entità Home Assistant per un dispositivo indipendente o ID interno stabile del gruppo. L’apprendimento senza unità corrispondente viene mostrato prima dell’importazione e ignorato. Per le unità corrispondenti sostituisce la calibrazione; l’apprendimento locale assente dal file resta invariato. Gli storici del gruppo non vengono distribuiti ai membri. Vedi [Gruppi stanza](room-groups.it.md#learning-and-membership-changes) prima di rimuovere membri o sciogliere il gruppo.

Ripristinare un backup dell’apprendimento del gruppo ripristina anche l’appartenenza e le sezioni di configurazione condivisa necessarie. Controlla queste dipendenze nell’anteprima di importazione; non è un ripristino isolato della calibrazione che lascia invariati i membri.

I valori di configurazione del precondizionamento sono già inclusi in **Programmazioni dei termostati**. La sezione separata **Apprendimento del precondizionamento** contiene la cronologia della calibrazione locale, che richiede tempo per essere acquisita.

<a id="maintenance"></a>
## Manutenzione

La scheda Impostazioni mostra le informazioni tecniche di versione:

- build del frontend;
- versione del modello di esportazione portabile;
- versione del modello di archiviazione;
- versione dell’integrazione.

Include anche un’azione di ripristino. Elimina tutti i dati di programmazione di Velair, incluse programmazioni, modelli, impostazioni di visualizzazione delle zone, incrementi e pause attivi, criteri per le regolazioni esterne per dispositivo e regolazioni manuali attive, impostazioni di Comfort e Room Assist, impostazioni e apprendimento del precondizionamento adattivo e comportamento all’avvio. Ricrea poi valori predefiniti adeguati all’unità per i dispositivi attualmente gestiti. La selezione delle categorie di Diagnostica e il registro di esecuzione corrente restano disponibili. Le preferenze di navigazione restano associate al tuo account Home Assistant. Per ripristinare le schede predefinite, usa **Ripristina schede** nell’editor del menu. Velair chiede conferma prima di ripristinare i dati di programmazione.

<a id="services"></a>
## Servizi

Velair espone servizi Home Assistant per automazioni e script:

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

I servizi che indirizzano un’entità funzionano soltanto con i dispositivi selezionati durante la configurazione. Se viene fornita un’entità non gestita, Velair rifiuta la chiamata prima di modificare qualsiasi cosa.

<a id="velairupdate_block_preset"></a>
### `velair.update_block_preset`

Aggiorna un preset condiviso salvato usando il suo `preset_key` stabile. Gli aggiornamenti parziali conservano i campi omessi; una sostituzione esplicita può cambiarne l’azione. Le modifiche interessano ogni riferimento e usano le normali verifiche, priorità delle sostituzioni e ricalcoli di Precondizionamento. Consulta [Automazioni dei preset](preset-automations.it.md) per i campi e gli esempi con temperatura esterna, intervalli, opzioni del dispositivo e spegnimento/ripristino. Il servizio modifica una definizione condivisa: non seleziona un altro preset per un blocco.

<a id="velairactivate_profile"></a>
### `velair.activate_profile`

Attiva un Profilo climatico salvato e applica subito il comportamento effettivo attuale. Sostituisce l’intero insieme di Profili attivi; le zone non coperte tornano alle programmazioni predefinite. Usa l’ID stabile mostrato da Velair anziché il nome modificabile. L’attivazione diretta imposta il selettore Modalità su `manual`. Omettere `profile_id` riporta ancora alle programmazioni predefinite per compatibilità; le nuove automazioni dovrebbero usare esplicitamente `velair.deactivate_profile`.

```yaml
action: velair.activate_profile
data:
  profile_id: vacation
```

<a id="velairdeactivate_profile"></a>
### `velair.deactivate_profile`

Disattiva tutti i Profili attivi e riporta immediatamente ogni zona alla programmazione predefinita.

```yaml
action: velair.deactivate_profile
```

<a id="velairset_temperature"></a>
### `velair.set_temperature`

Imposta per un’entità climatica gestita una singola temperatura o un intervallo con limite inferiore e superiore. `hvac_mode` è facoltativo.

È un servizio di utilità limitato a Velair, non una sostituzione di `climate.set_temperature` di Home Assistant. Le differenze sono:

- accetta soltanto entità gestite da Velair;
- verifica l’obiettivo rispetto a funzionalità e limiti di temperatura conosciuti da Velair;
- usa le regole Velair per la scelta della modalità HVAC quando ne viene fornita una o quando il dispositivo deve essere acceso.

Usa i servizi climatici nativi Home Assistant per il controllo generico. Usa `velair.set_temperature` quando un’automazione deve agire soltanto su dispositivi gestiti da Velair.

Puoi fornire anche i campi facoltativi `fan_mode`, `preset_mode`, `swing_mode`, `swing_horizontal_mode` e `humidity`. Velair applica soltanto quelli supportati dal dispositivo di destinazione.

```yaml
action: velair.set_temperature
data:
  entity_id: climate.living_room
  temperature: 21
  hvac_mode: heat
  fan_mode: quiet
```

Per un intervallo, ometti `temperature` e fornisci entrambi i limiti:

```yaml
action: velair.set_temperature
data:
  entity_id: climate.living_room
  target_temp_low: 20
  target_temp_high: 24
  hvac_mode: heat_cool
```

`temperature` e i campi dell’intervallo si escludono a vicenda. I due limiti sono richiesti insieme.

<a id="velairset_hvac_mode"></a>
### `velair.set_hvac_mode`

Imposta una modalità HVAC dichiarata diversa da Off senza inviare una temperatura obiettivo. Velair accetta soltanto dispositivi gestiti con esecuzione locale, verifica la modalità rispetto all’entità e registra il comando come azione propria, affinché non venga scambiato per una regolazione esterna.

```yaml
action: velair.set_hvac_mode
data:
  entity_id: climate.living_room
  hvac_mode: auto
```

Usa questo servizio quando un’automazione Velair deve cambiare soltanto la modalità HVAC. Velair non include nella chiamata un singolo obiettivo o un intervallo; l’integrazione o il dispositivo possono comunque modificare internamente il proprio stato al cambio di modalità. Un invio riuscito disabilita Room Assist attivo, perché Velair non controlla più una temperatura obiettivo per quel comando. Un invio fallito lascia Room Assist invariato e non emette un evento di obiettivo applicato.

Usa il servizio nativo `climate.set_hvac_mode` di Home Assistant per il controllo generico esterno a Velair. La modalità `off` viene intenzionalmente rifiutata: per quello scopo distinto usa l’azione Velair appropriata di pausa, programmazione o controllo climatico.

<a id="velairapply_schedule"></a>
### `velair.apply_schedule`

Applica immediatamente il blocco attualmente attivo. Se `entity_id` viene omesso, applica il blocco attivo a tutti i dispositivi gestiti.

```yaml
action: velair.apply_schedule
data:
  entity_id: climate.living_room
```

<a id="velairboost"></a>
### `velair.boost`

Sostituisce temporaneamente il controllo di un’entità climatica. Alla scadenza, Velair applica l’obiettivo programmato esplicito attivo se presente, oppure ripristina lo stato acquisito prima dell’incremento se non esiste un obiettivo esplicito da applicare.

```yaml
action: velair.boost
data:
  entity_id: climate.living_room
  temperature: 22
  duration_minutes: 45
  hvac_mode: heat
  fan_mode: high
```

Velair acquisisce lo stato ripristinabile prima di applicare l’incremento. Lo rifiuta quando il dispositivo non è disponibile e lo stato non può essere acquisito in sicurezza.

Per impostazione predefinita, l’avvio di un incremento richiede `duration_minutes` e sostituisce qualsiasi incremento esistente. Per evitare di sovrascrivere la regolazione di un’altra persona, usa il campo facoltativo `expected_boost_start`.

- Invia la stringa `"none"` e una durata per avviare l’incremento solo se non ce ne sono altri attivi.
- Per modificare un incremento esistente, passa la sua stringa esatta `started_at` da `active_overrides` nella risposta di Velair alla richiesta di programmazione. Ometti `duration_minutes` per mantenere la scadenza originale o specifica una nuova durata per cambiarla. La modalità HVAC e le opzioni del dispositivo omesse vengono conservate. Leggi il valore aggiornato di `started_at` prima di un’ulteriore modifica.

Velair rifiuta una modifica non più valida se l’incremento è scaduto, è stato annullato o è stato sostituito. Ogni incremento ha sempre un orario di fine definito.

Un incremento con intervallo usa `target_temp_low` e `target_temp_high` al posto di `temperature`, seguendo le stesse regole di `velair.set_temperature`.

In alternativa, fornisci `temperature_offset` al posto di `temperature` o di un intervallo di temperature obiettivo. Velair legge l’obiettivo attuale comunicato dal dispositivo prima di rimuovere le correzioni di Room Assist o di preparazione, aggiunge una sola volta lo scostamento con il suo segno e avvia un normale incremento con obiettivo fisso. Non usa né segue l’obiettivo programmato. Lo scostamento usa l’unità di temperatura configurata in Home Assistant, anche per gruppi di dispositivi con unità native diverse: un valore negativo abbassa l’obiettivo e uno positivo lo alza, anche in raffrescamento.

Ad esempio, per ridurre di tre gradi l’obiettivo attuale del dispositivo:

```yaml
action: velair.boost
data:
  entity_id: climate.living_room
  temperature_offset: -3
  duration_minutes: 60
```

Per alzarlo invece di due gradi:

```yaml
action: velair.boost
data:
  entity_id: climate.living_room
  temperature_offset: 2
  duration_minutes: 30
```

Se l’obiettivo calcolato supera i limiti effettivi del dispositivo in Velair, l’incremento relativo usa l’obiettivo supportato più vicino e indica l’obiettivo richiesto, quello applicato e il limite raggiunto in un’unica notifica persistente di Home Assistant. Il normale arrotondamento al passo di temperatura del dispositivo non genera questo avviso. Ad esempio, `28 °C + 5 °C` con un massimo di `30 °C` avvia un incremento a `30 °C`. Per gli intervalli, entrambi i limiti si spostano insieme mantenendo l’ampiezza: `20–24 °C + 3 °C` con un massimo di `25 °C` diventa `21–25 °C`. Uno scostamento interamente bloccato da un limite avvia comunque un incremento con l’obiettivo invariato.

Un incremento relativo richiede un obiettivo comunicato valido, un formato dell’obiettivo e una modalità HVAC compatibili. Uno stato assente, non valido o non disponibile viene rifiutato; Velair non lo sostituisce con la temperatura ambiente o un obiettivo programmato. I gruppi richiedono un obiettivo comune comunicato dai dispositivi. Ogni nuova chiamata al servizio rilegge l’obiettivo e può accumulare scostamenti; i tentativi successivi di invio e i riavvii riutilizzano l’obiettivo assoluto salvato. Durata, annullamento, sostituzione e comportamento di ritorno sono gli stessi degli altri incrementi. I moduli del pannello e delle schede continuano ad accettare obiettivi assoluti.

La notifica del limite viene creata dopo che Home Assistant ha accettato l’incremento limitato; un errore della notifica non blocca il controllo del dispositivo. L’avviso termina insieme al relativo incremento o con una sostituzione riuscita. L’avvio dell’integrazione elimina i vecchi avvisi senza ricalcolare lo scostamento né ricreare l’avviso. L’evento `boost_started` comunica come sempre l’obiettivo assoluto risolto.

<a id="velaircancel_boost"></a>
### `velair.cancel_boost`

Annulla in anticipo un incremento attivo. Usa lo stesso comportamento di ritorno della scadenza normale: un blocco di temperatura con `Keep` combina il proprio obiettivo attuale con la modalità HVAC precedente all’incremento, mentre i blocchi espliciti mantengono il comportamento abituale. Senza un blocco programmato applicabile, Velair ripristina lo stato salvato del dispositivo, incluse le opzioni supportate. Non ha effetto se non è attivo un incremento.

```yaml
action: velair.cancel_boost
data:
  entity_id: climate.living_room
```

<a id="velairenable_room_sensor_assist"></a>
### `velair.enable_room_sensor_assist`

Abilita Room Sensor Assist per un dispositivo gestito. Deve già avere un sensore di temperatura ambiente configurato nella scheda Room Assist.

```yaml
action: velair.enable_room_sensor_assist
data:
  entity_id: climate.living_room
```

<a id="velairdisable_room_sensor_assist"></a>
### `velair.disable_room_sensor_assist`

Disabilita Room Sensor Assist per un dispositivo gestito. Se Velair stava applicando un obiettivo corretto dall’assistenza, ripristina quello programmato attuale.

```yaml
action: velair.disable_room_sensor_assist
data:
  entity_id: climate.living_room
```

<a id="velairpause"></a>
### `velair.pause`

Sospende l’esecuzione automatica della programmazione. Ometti `duration_minutes` per fermarla a tempo indeterminato.

```yaml
action: velair.pause
data:
  duration_minutes: 60
```

<a id="velairresume"></a>
### `velair.resume`

Riprende l’esecuzione automatica e applica la programmazione attuale.

```yaml
action: velair.resume
```

<a id="velairpause_zone"></a>
### `velair.pause_zone`

Sospende la programmazione automatica di un’entità climatica gestita mentre il resto di Velair continua a funzionare. Ometti sia `duration_minutes` sia `until_next_block` per una pausa a tempo indeterminato.

Imposta `until_next_block: true` per terminare questa pausa all’inizio del prossimo blocco della programmazione effettiva della zona. Usa l’orario nominale del blocco, non un avvio anticipato di precondizionamento adattivo. La scadenza viene fissata alla chiamata e sopravvive ai riavvii; successive modifiche alla programmazione non la spostano. Non può essere combinato con `duration_minutes`. Se non esiste un blocco futuro, la chiamata fallisce senza modificare la zona. Gli altri motivi di pausa continuano a mantenerla sospesa finché non terminano anch’essi.

```yaml
action: velair.pause_zone
data:
  entity_id: climate.guest_room
  pause_id: external_control
  action: none
  until_next_block: true
```

Il campo facoltativo `action` determina il comportamento del dispositivo.

| Azione | All’inizio della pausa | Se qualcuno accende il dispositivo durante la pausa |
| --- | --- | --- |
| `none` (valore predefinito del servizio) | Lo lascia invariato. | Lo lascia acceso. |
| `turn_off` | Lo spegne. | Lo spegne di nuovo. |
| `turn_off_once` | Lo spegne una sola volta. | Lo lascia acceso. |

Usa **Spegni e consenti modifiche esterne** (`turn_off_once`) per permettere di riavviare il riscaldamento o il raffrescamento da Home Assistant o dal termostato senza riprendere la programmazione. La modifica non avvia una regolazione manuale e non cambia la scadenza della pausa. Se un altro motivo attivo richiede `turn_off`, il dispositivo resta spento.

Con `turn_off_once`, Velair invia una sola richiesta di spegnimento. Se il dispositivo non è disponibile, la programmazione viene comunque messa in pausa. Velair non riprova alla riconnessione o dopo un riavvio per evitare di annullare una modifica esterna successiva. Anche il rinnovo della stessa pausa identificata con azione `turn_off_once` lascia il dispositivo invariato.

Le automazioni possono anche inviare un `pause_id` facoltativo di 1–128 lettere, numeri, punti, trattini bassi, due punti o trattini, con una lettera o un numero iniziale. Una pausa identificata aggiunge un motivo senza sostituire quelli con altri ID. Riutilizzare l’ID aggiorna soltanto quel motivo. Ripetere esattamente la stessa richiesta non ha effetto. Le chiamate senza `pause_id` sostituiscono le pause di zona indipendenti con un’unica pausa manuale. Il motivo di [regolazione manuale](manual-control.it.md) è gestito separatamente.

Imposta `expected_unpaused: true` per rifiutare la richiesta se nella zona è già attivo un motivo di pausa, inclusa la regolazione manuale. Le schede del termostato per la vista tecnica e l’uso quotidiano usano questa verifica per preservare una pausa iniziata mentre il modulo era aperto. La verifica si applica con o senza `pause_id` e riguarda solo i motivi di questa zona. Ometti il campo o usa `false` per il comportamento predefinito descritto sopra.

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

Riprende l’esecuzione automatica per un’entità climatica gestita. Per impostazione predefinita applica il blocco attivo per quel dispositivo se presente; altrimenti lo lascia invariato.

Con `pause_id`, Velair rimuove soltanto quel motivo. Gli altri mantengono la zona in pausa e la programmazione viene applicata soltanto al termine dell’ultimo motivo. Usa `resume_all: true` per rimuovere esplicitamente tutte le pause di zona indipendenti. La regolazione manuale resta attiva. Omettere entrambi i campi conserva il precedente comportamento di ripresa completa. I campi non possono essere combinati e `resume_all: false` senza ID viene rifiutato.

I motivi scadono indipendentemente. Se uno di quelli rimasti usa `turn_off`, l’azione effettiva della pausa mantiene lo spegnimento. Gli incrementi vengono rifiutati mentre una zona è in pausa.

```yaml
action: velair.resume_zone
data:
  entity_id: climate.guest_room
  apply_current_schedule: true
  pause_id: window_guard
```

<a id="velairset_daily_schedule"></a>
### `velair.set_daily_schedule`

Sostituisce la programmazione di un giorno della settimana per un dispositivo gestito.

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

I blocchi possono includere valori facoltativi `fan_mode`, `preset_mode`, `swing_mode`, `swing_horizontal_mode` e `humidity`. Quelli non supportati vengono rimossi per il dispositivo di destinazione prima del salvataggio o dell’applicazione.

Usa `action: set_climate_options` con uno o più di questi campi e senza temperatura o `hvac_mode` per chiamare soltanto i rispettivi servizi Home Assistant. Per esempio:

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

Copia un giorno predefinito salvato, inclusi collegamento al modello e riferimenti ai preset, su giorni selezionati. Ometti `target_entity_ids` per copiare all’interno del dispositivo di origine oppure fornisci quell’elenco per copiare su altri dispositivi gestiti. Ogni combinazione dispositivo/giorno selezionata viene verificata e salvata in un’unica transazione.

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

Per copiare la stessa configurazione del lunedì su altri termostati:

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

Il servizio copia l’origine salvata più recente con il blocco della configurazione acquisito. `expected_revision` facoltativo rifiuta l’operazione se la configurazione è cambiata; il pannello fornisce automaticamente la propria revisione corrente. I Profili si modificano e si salvano tramite il flusso che li gestisce nella loro interezza. Copiare un giorno indipendente salvato rimuove i collegamenti dei giorni di destinazione selezionati; gli altri giorni vengono conservati.

<a id="velairclear_schedule"></a>
### `velair.clear_schedule`

Cancella la programmazione di un giorno. Ometti `weekday` per cancellare tutti i giorni del dispositivo gestito.

```yaml
action: velair.clear_schedule
data:
  entity_id: climate.living_room
  weekday: sunday
```

<a id="automation-events"></a>
## Eventi per automazioni

Velair emette anche eventi Home Assistant utilizzabili come trigger delle automazioni. Sono transitori: non vengono salvati come configurazione e non sostituiscono le entità diagnostiche.

Tutti gli eventi di esecuzione usano lo stesso tipo di evento Home Assistant:

```text
velair_event
```

Il campo `event` del payload identifica cambi dell’insieme dei Profili, cambi della modalità del pianificatore, obiettivi applicati, piani e osservazioni del precondizionamento adattivo, variazioni del Comfort ambientale, cambi di stato e obiettivo Room Assist, incrementi e pause di zona.

Consulta [Eventi per automazioni](automation-events.it.md) per regole esatte di emissione, eliminazione dei duplicati, campi disponibili e un payload completo di esempio per ciascun tipo di evento.
