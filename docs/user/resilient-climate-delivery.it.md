<a id="resilient-climate-delivery"></a>
# Invio affidabile dei comandi climatici
<!-- velair-docs:start -->
Traduzioni: [Originale in inglese](resilient-climate-delivery.md) · [Español](resilient-climate-delivery.es.md) · [Français](resilient-climate-delivery.fr.md) · [Deutsch](resilient-climate-delivery.de.md) · [Italiano](resilient-climate-delivery.it.md) · [Nederlands](resilient-climate-delivery.nl.md) · [Polski](resilient-climate-delivery.pl.md) · [Português (Brasil)](resilient-climate-delivery.pt-br.md) · [Português (Portugal)](resilient-climate-delivery.pt-pt.md) · [Русский](resilient-climate-delivery.ru.md) · [Stato delle traduzioni](../translation-status.md)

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

Velair preserva l’intento climatico del pianificatore quando un termostato gestito si sta temporaneamente riconnettendo.

Se un’entità diventa `unknown` o `unavailable`, Velair attende che Home Assistant la segnali nuovamente disponibile. Il comportamento dipende dai cambiamenti di stato: Velair non interroga periodicamente il dispositivo. Alla riconnessione, verifica ciò che deve essere attivo *in quel momento*. Non ripete il comando che era in vigore prima dell’interruzione.

Per esempio, supponiamo che un profilo Assenza richiedesse 17 °C mentre un termostato era offline. Se prima della riconnessione viene selezionata la modalità Presenza, Velair risolve e invia l’obiettivo attuale di Presenza, anziché il comando ormai superato a 17 °C. La stessa regola vale per modalità, incremento, pausa, Room Assist e precondizionamento adattivo anticipato.

<a id="automatic-delivery-retries"></a>
## Ripeti invio automaticamente

In **Impostazioni → Dispositivi e gruppi**, espandi una zona controllata localmente. In **Comportamento**, l’opzione **Ripeti invio automaticamente** è attiva per impostazione predefinita. Tutti i membri di un gruppo stanza condividono la stessa impostazione.

Disattiva l’opzione se il tuo hub mette già i comandi in coda. Velair effettua un solo tentativo per ogni nuova richiesta, anche se Home Assistant rifiuta la chiamata. Se Home Assistant accetta il comando, Velair attende la conferma per un massimo di 5 secondi e riconosce anche le conferme tardive. Quando disattivi l’opzione, Velair annulla i tentativi in attesa e lascia terminare l’eventuale chiamata in corso. Il salvataggio dell’impostazione non invia comandi al dispositivo.

Se la zona era offline prima del primo tentativo, Velair invia comunque la richiesta attuale alla riconnessione. Con l’opzione disattivata, se è già stato effettuato un tentativo, Velair non ripete l’invio alla riconnessione. Nei gruppi che inviano comandi a tutti i membri, il tentativo avviene non appena è disponibile almeno un membro. Se l’opzione è disattivata, i membri ancora offline in quel momento non riceveranno la richiesta neanche in seguito.

Con l’opzione attiva, se Home Assistant rifiuta una chiamata o il dispositivo continua a segnalare un valore diverso da quello richiesto, Velair effettua al massimo altri due tentativi per quell’invio. Il primo avviene dopo circa 2 secondi, il secondo dopo altri 10 secondi circa. Dopo l’ultimo tentativo accettato, Velair attende per 5 secondi la segnalazione del valore richiesto. Non appena il dispositivo segnala quel valore, la conferma è completa e non servono altri tentativi.

Il ripristino è indipendente per ogni zona gestita. Se più dispositivi separati cambiano blocco contemporaneamente, solo quello il cui obiettivo rimane diverso riceve un nuovo tentativo. Gli altri dispositivi non vengono ritardati né ricevono di nuovo i comandi. Questi controlli usano gli stati riportati da Home Assistant e i listener esistenti dei cambiamenti di stato, senza letture periodiche del dispositivo.

Prima di riprovare, Velair verifica nuovamente l’intento attuale, compresi eventuali nuovi blocchi, incrementi o pause. Un nuovo intento o l’arresto/la rimozione di Velair annulla le operazioni obsolete in attesa per quel dispositivo. Diagnostica mostra se la conferma è in attesa, ottenuta, ripristinata dopo un nuovo tentativo o ancora assente. Anche un errore silenzioso risolto rimane nella cronologia limitata degli invii.

Con l’opzione attiva, alla riconnessione restano validi il termine per la conferma in sospeso e i tentativi rimanenti. Se non ci sono conferme o tentativi in sospeso, Velair avvia un nuovo ciclo di invio per il valore attuale. Le normali segnalazioni di stato non azzerano il conteggio dei tentativi. Una segnalazione tardiva del valore richiesto risolve la discrepanza senza che Velair invii un altro comando.

Quando Home Assistant si arresta o si riavvia, Velair annulla le attività di recupero in sospeso e i timer di conferma senza attendere i dispositivi offline.

Le azioni manuali sulla temperatura vengono eseguite una sola volta. Velair non applica in ritardo un vecchio obiettivo manuale dopo la riconnessione del dispositivo.

Con **Spegni e consenti modifiche esterne** (`turn_off_once`), Velair effettua un solo tentativo anche se sono abilitati i tentativi automatici. La pausa di zona o di profilo resta attiva se il dispositivo era offline. Alla riconnessione Velair non invia il comando di spegnimento per evitare di annullare una modifica esterna successiva.

Un evento Velair che indica l’applicazione significa che Home Assistant ha accettato l’intera sequenza di chiamate climatiche, comprese la modalità richiesta e le opzioni supportate. Non conferma che l’apparecchiatura fisica abbia raggiunto la temperatura. Per verificarne il funzionamento effettivo, usa lo stato dell’entità climatica e la diagnostica dell’integrazione del dispositivo.

Questo comportamento funziona con riscaldamento, raffrescamento, obiettivi singoli, intervalli nativi `heat_cool`, azioni di spegnimento e opzioni supportate per ventilazione, preset, oscillazione e umidità. I blocchi che contengono solo opzioni seguono gli stessi criteri di invio senza impostare un obiettivo o una modalità HVAC. Le chiamate ai servizi vengono eseguite in sequenza: se una chiamata successiva fallisce, un’opzione precedente potrebbe essere già cambiata, ma Velair non segnala l’intero blocco come applicato.
