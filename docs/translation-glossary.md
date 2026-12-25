# Documentation translation glossary

Use these terms consistently when translating Velair user documentation. Keep Home Assistant entity IDs, service names, attributes, YAML keys, code samples, and external URLs unchanged. Interface labels may be translated to match the maintained locale; identifiers such as `Room Assist`, `Humidex`, and `HVAC` remain recognizable.

Use **tab bar** for the horizontal row, including when describing scrolling.
Use **tabs** for an account's selected entries and their preferences.

| English | Spanish | French |
| --- | --- | --- |
| More | Más | Plus |
| Customize menu | Personalizar menú | Personnaliser le menu |
| Customize More… | Personalizar Más… | Personnaliser Plus… |
| Quick access | Accesos rápidos | Accès rapide |
| Shortcut order | Orden de los accesos | Ordre des raccourcis |
| Button format | Formato del botón | Format du bouton |
| Show as a tab | Mostrar como pestaña | Afficher sous forme d’onglet |
| Hide tab | Ocultar pestaña | Masquer l’onglet |
| Customize tabs… | Personalizar pestañas… | Personnaliser les onglets… |
| Reset tabs | Restablecer pestañas | Réinitialiser les onglets |
| When opening the tab | Al abrir la pestaña | À l’ouverture de l’onglet |

Use these panel labels under **Settings → Climates and groups**.

| English | Spanish | French |
| --- | --- | --- |
| Expand all | Desplegar todos | Tout déplier |
| Collapse all | Contraer todos | Tout replier |
| Reorder | Reordenar | Réorganiser |
| Done | Hecho | Terminé |
| Behavior | Comportamiento | Comportement |
| Automatic delivery retries | Reintentos automáticos de entrega | Nouvelles tentatives d’envoi automatiques |
| Compare examples | Comparar ejemplos | Comparer les exemples |

The Room Assist selector **Braking** uses the canonical English options
**Default**, **Moderate** and **High**. Here, braking means withdrawing heating
or cooling demand more firmly around the room target; it does not mean an
explicit physical shutdown or predictive preconditioning. These new labels
use the maintained panel translations; the Spanish and French labels are:

| English | Spanish | French |
| --- | --- | --- |
| Braking | Frenado | Freinage |
| Default | Predeterminado | Par défaut |
| Moderate | Moderado | Modéré |
| High | Alto | Élevé |

**High braking steps** is the per-zone Settings count used by High braking;
it is dimensionless. The temperature equivalent follows the equipment's step
in the active Celsius or Fahrenheit unit. Match these panel labels:

| English | Spanish | French |
| --- | --- | --- |
| High braking steps | Pasos de frenado Alto | Pas de freinage Élevé |

The former Room Assist **Minimum control margin** is now **Minimum request
margin**. **Minimum withdrawal margin** follows it unless customized; zero is
an independent value. They set minimum requested gaps from the equipment's
internal reading and do not widen the room's deadband or change braking
thresholds.

**Limit setpoint to scheduled target** is a separate optional output protection:
a floor in fixed heating and a ceiling in fixed cooling. It is disabled by
default and does not disable ordinary correction when withdrawal margin is
zero. Do not reuse a braking or deadband label for this switch.

Use the maintained panel labels for these controls and the guided explorer:

| Language | Minimum request margin | Minimum withdrawal margin | Limit setpoint to scheduled target | Understand and try |
| --- | --- | --- | --- | --- |
| Spanish | Margen mínimo de solicitud | Margen mínimo de retirada | Limitar consigna al objetivo programado | Entender y probar |
| French | Marge minimale de demande | Marge minimale de retrait | Limiter la consigne à la cible programmée | Comprendre et essayer |
| German | Mindestanforderungsabstand | Mindestrücknahmeabstand | Sollwert auf Zeitplanziel begrenzen | Verstehen und ausprobieren |
| Italian | Margine minimo di richiesta | Margine minimo di ritiro | Limita la temperatura impostata all’obiettivo programmato | Comprendi e prova |
| Dutch | Minimale aanvraagmarge | Minimale terugnamemarge | Instelpunt begrenzen tot schemadoel | Begrijpen en uitproberen |
| Polish | Minimalny margines żądania | Minimalny margines wycofania | Ogranicz wartość zadaną do celu harmonogramu | Zrozum i wypróbuj |
| Portuguese (Brazil) | Margem mínima de solicitação | Margem mínima de retirada | Limitar temperatura solicitada à temperatura-alvo programada | Entender e experimentar |
| Portuguese (Portugal) | Margem mínima de solicitação | Margem mínima de retirada | Limitar temperatura solicitada à temperatura-alvo programada | Entender e experimentar |
| Russian | Минимальный запас запроса | Минимальный запас снятия запроса | Ограничивать заданную температуру целью расписания | Разобраться и попробовать |

**Equipment shutdown** reuses the existing Room Assist demand thresholds to send
an explicit climate Off request and restore scheduled heating/cooling. It is
separate from setpoint braking and from switching a distinct shared source.
Its minimum times protect commanded mode transitions, not measured compressor
operation. Use these maintained panel labels:

| Language | Equipment shutdown | Minimum time on | Minimum time off |
| --- | --- | --- | --- |
| Spanish | Apagado del equipo | Tiempo mínimo encendido | Tiempo mínimo apagado |
| French | Arrêt de l’équipement | Durée minimale de marche | Durée minimale d’arrêt |
| German | Geräteabschaltung | Mindestlaufzeit | Mindeststillstandszeit |
| Italian | Spegnimento dell’apparecchio | Tempo minimo di accensione | Tempo minimo di spegnimento |
| Dutch | Apparaat uitschakelen | Minimale inschakelduur | Minimale uitschakelduur |
| Polish | Wyłączanie urządzenia | Minimalny czas pracy | Minimalny czas postoju |
| Portuguese (Brazil) | Desligamento do equipamento | Tempo mínimo ligado | Tempo mínimo desligado |
| Portuguese (Portugal) | Desligamento do equipamento | Tempo mínimo ligado | Tempo mínimo desligado |
| Russian | Выключение оборудования | Минимальное время работы | Минимальное время простоя |

| English | Spanish | French |
| --- | --- | --- |
| sidebar panel | panel de la barra lateral | panneau de la barre latérale |
| climate entity | entidad de climatización | entité climatique |
| managed climate | equipo de climatización gestionado | équipement climatique géré |
| Room groups | Grupos de habitación | Groupes de pièce |
| scheduler | programador | planificateur |
| schedule | horario / programación | horaire / programmation |
| schedule block | bloque del horario | bloc horaire |
| target temperature | temperatura objetivo | température cible |
| target range | intervalo de temperaturas objetivo | plage de températures cibles |
| heating | calefacción | chauffage |
| cooling | refrigeración | refroidissement |
| climate profile | perfil climático | profil climatique |
| Mode | Modo | Mode |
| Base | Base | Base |
| Exceptions | Excepciones | Exceptions |
| Day layout | Distribución de días | Répartition des jours |
| Controls and behavior | Controles y comportamiento | Commandes et comportement |
| Information and indicators | Información e indicadores | Informations et indicateurs |
| Information layout | Distribución de la información | Disposition des informations |
| Mode display | Visualización del modo | Affichage du mode |
| Control permissions | Permisos de control | Autorisations de commande |
| View only | Solo visualización | Consultation seule |
| Temperature only | Solo temperatura | Température uniquement |
| Full control | Control completo | Contrôle total |
| Quick Boost | Refuerzo rápido | Forçage rapide |
| Apply changes | Aplicar cambios | Appliquer les modifications |
| Initial duration | Duración inicial | Durée initiale |
| Duration options | Opciones de duración | Options de durée |
| Undo | Deshacer | Annuler |
| Show climate name | Mostrar nombre del termostato | Afficher le nom du thermostat |
| Close after inactivity | Cerrar tras inactividad | Fermer après une période d’inactivité |
| Apply | Aplicar | Appliquer |
| Temperature step alignment | Alineación del paso de temperatura | Alignement du pas de température |
| Device minimum | Mínimo del dispositivo | Minimum de l’appareil |
| Zero | Cero | Zéro |
| climate preset | preset climático | préréglage climatique |
| linked template | plantilla vinculada | modèle lié |
| times only | solo horarios | horaires uniquement |
| times and settings | horarios y ajustes | horaires et réglages |
| Boost | Refuerzo | Forçage |
| Pause | Pausa | Pause |
| Manual adjustment | ajuste manual | réglage manuel |
| Preconditioning master | Maestro de preacondicionamiento | Maître de préconditionnement |
| Independent | Independiente | Indépendant |
| Adaptive Preconditioning | Preacondicionamiento adaptativo | préconditionnement adaptatif (« Anticipation » / « Anticipation adaptative du confort » dans le panneau) |
| Planned Return | Regreso a casa | Retour prévu |
| One-off return | Regreso puntual | Retour ponctuel |
| household occupancy | ocupación del hogar | occupation du foyer |
| confirmed departure | salida confirmada | départ confirmé |
| away setup | configuración de ausencia | configuration d’absence |
| return setup | configuración de retorno | configuration de retour |
| Room Assist | Room Assist | Room Assist |
| Environmental Comfort | Confort ambiental | Confort environnemental |
| Backup sensors | Sensores de respaldo | Capteurs de secours |
| Environmental condition | Estado ambiental | Conditions ambiantes |
| relative humidity | humedad relativa | humidité relative |
| absolute humidity | humedad absoluta | humidité absolue |
| dew point | punto de rocío | point de rosée |
| freshness | vigencia de los datos | fraîcheur des données |
| stale reading | lectura desactualizada | relevé périmé |
| Diagnostics | Diagnóstico | Diagnostic |
| bounded history | historial limitado | historique limité |
| delivery evidence | evidencia de entrega de órdenes | preuve de transmission des commandes |
| troubleshooting | resolución de problemas | dépannage |
| read-only | de solo lectura | en lecture seule |
| local-first | con prioridad local | priorité au fonctionnement local |
| source of truth | fuente de referencia | source de référence |

English remains the canonical source. Synchronization and linguistic review are recorded separately for each guide. A blank glossary cell means the term is pending translation, not an English fallback copy.

Literal control names follow the interface even when a locale still displays an English label. Narrative wording may use a natural localized term and explain that label. Blueprint form labels remain English unless the blueprint itself provides a translation.

## Room Assist graph controls

The shared graph uses **Normal** and **Detailed** for its presentation modes.
**Explanation** and **Technical data** open alternate views in the same inline
detail area. Use these maintained panel labels for literal control references;
an explanation of a request does not confirm physical equipment operation.
The temperature roles are **Room**, **Target**, **Equipment** and **Setpoint**.
Guided examples reuse these same panel keys, including while paused. Their
**Example** context and separate sample help identify computed values rather
than delivered commands; do not introduce a second set of temperature names.
Scheduled-target withdrawal protection, active braking and the optional final
target limit are distinct causes. Preserve their distinction in chip help and
explanations; a calculated example request is not an applied equipment command.

| Language | Normal | Detailed | Explanation | Technical data |
| --- | --- | --- | --- | --- |
| Spanish | Normal | Detallado | Explicación | Datos técnicos |
| French | Normal | Détaillé | Explication | Données techniques |
| German | Normal | Detailliert | Erklärung | Technische Daten |
| Italian | Normale | Dettagliato | Spiegazione | Dati tecnici |
| Dutch | Normaal | Gedetailleerd | Uitleg | Technische gegevens |
| Polish | Normalny | Szczegółowy | Wyjaśnienie | Dane techniczne |
| Portuguese (Brazil) | Normal | Detalhado | Explicação | Dados técnicos |
| Portuguese (Portugal) | Normal | Detalhado | Explicação | Dados técnicos |
| Russian | Обычный | Подробный | Объяснение | Технические данные |

## Supply control terminology

The panel tab is **Supply control**; **Shared climate supply** is the full feature
name. Its list is **Shared supplies** and each entry is a **supply**. Reserve
general thermostat groups for other grouping features. The localized labels below
match the maintained panel controls. Backend identifiers such as
`shared_demand_groups`, `groups` and `group_id` retain their literal spelling.

| Language | Supply control | Shared climate supply | Shared supplies |
| --- | --- | --- | --- |
| Spanish | Control de suministro | Suministro climático compartido | Suministros compartidos |
| French | Contrôle de l’alimentation | Alimentation climatique partagée | Alimentations partagées |
| German | Versorgungssteuerung | Gemeinsame Klimaversorgung | Gemeinsame Versorgungen |
| Italian | Controllo alimentazione | Alimentazione climatica condivisa | Alimentazioni condivise |
| Dutch | Toevoerregeling | Gedeelde klimaattoevoer | Gedeelde toevoeren |
| Polish | Sterowanie zasilaniem | Wspólne zasilanie klimatyzacji | Wspólne zasilania |
| Portuguese (Brazil) | Controle do fornecimento | Fornecimento de climatização compartilhado | Fornecimentos compartilhados |
| Portuguese (Portugal) | Controlo do fornecimento | Fornecimento de climatização partilhado | Fornecimentos partilhados |
| Russian | Управление подачей | Общая подача для климатических устройств | Общие источники подачи |

| Language | Supply name | Add supply | Remove supply | Save supplies |
| --- | --- | --- | --- | --- |
| Spanish | Nombre del suministro | Añadir suministro | Eliminar suministro | Guardar suministros |
| French | Nom de l’alimentation | Ajouter une alimentation | Supprimer l’alimentation | Enregistrer les alimentations |
| German | Versorgungsname | Versorgung hinzufügen | Versorgung entfernen | Versorgungen speichern |
| Italian | Nome dell’alimentazione | Aggiungi alimentazione | Elimina alimentazione | Salva alimentazioni |
| Dutch | Toevoernaam | Toevoer toevoegen | Toevoer verwijderen | Toevoeren opslaan |
| Polish | Nazwa zasilania | Dodaj zasilanie | Usuń zasilanie | Zapisz zasilania |
| Portuguese (Brazil) | Nome do fornecimento | Adicionar fornecimento | Remover fornecimento | Salvar fornecimentos |
| Portuguese (Portugal) | Nome do fornecimento | Adicionar fornecimento | Remover fornecimento | Guardar fornecimentos |
| Russian | Название источника подачи | Добавить источник подачи | Удалить источник подачи | Сохранить источники подачи |

| Language | Use supply hysteresis | Custom hysteresis values |
| --- | --- | --- |
| Spanish | Usar histéresis del suministro | Valores de histéresis personalizados |
| French | Utiliser l’hystérésis de l’alimentation | Valeurs d’hystérésis personnalisées |
| German | Versorgungshysterese verwenden | Eigene Hysteresewerte |
| Italian | Usa isteresi dell’alimentazione | Valori di isteresi personalizzati |
| Dutch | Toevoerhysterese gebruiken | Aangepaste hysteresewaarden |
| Polish | Użyj histerezy zasilania | Własne wartości histerezy |
| Portuguese (Brazil) | Usar histerese do fornecimento | Valores de histerese personalizados |
| Portuguese (Portugal) | Usar histerese do fornecimento | Valores de histerese personalizados |
| Russian | Использовать гистерезис источника подачи | Свои значения гистерезиса |

| Language | Demand source | Hysteresis | Thermostat activity | Use supply demand source | Use hysteresis |
| --- | --- | --- | --- | --- | --- |
| English | Demand source | Hysteresis | Thermostat activity | Use supply demand source | Use hysteresis |
| Spanish | Fuente de demanda | Histéresis | Actividad del termostato | Usar la fuente de demanda del suministro | Usar histéresis |
| French | Source de demande | Hystérésis | Activité du thermostat | Utiliser la source de demande de l’alimentation | Utiliser l’hystérésis |
| German | Bedarfsquelle | Hysterese | Thermostataktivität | Bedarfsquelle der Versorgung verwenden | Hysterese verwenden |
| Italian | Fonte della richiesta | Isteresi | Attività del termostato | Usa la fonte della richiesta dell’alimentazione | Usa l’isteresi |
| Dutch | Bron van de vraag | Hysterese | Thermostaatactiviteit | Vraagbron van de toevoer gebruiken | Hysterese gebruiken |
| Polish | Źródło zapotrzebowania | Histereza | Aktywność termostatu | Użyj źródła zapotrzebowania zasilania | Użyj histerezy |
| Portuguese (Brazil) | Fonte de demanda | Histerese | Atividade do termostato | Usar a fonte de demanda do fornecimento | Usar histerese |
| Portuguese (Portugal) | Fonte da procura | Histerese | Atividade do termóstato | Usar a fonte da procura do fornecimento | Usar histerese |
| Russian | Источник данных о потребности | Гистерезис | Работа термостата | Как у источника подачи | Использовать гистерезис |

The following field and mode names are literal panel labels. Their values are
temperature differences from the target. Symmetric hysteresis is the magnitude
on each side; deactivation hysteresis extends past the target in the heating or
cooling direction. Live monitor distances describe computed control limits and
can differ from these saved settings.

| Language | Activation hysteresis | Deactivation hysteresis | Symmetric hysteresis | Custom hysteresis |
| --- | --- | --- | --- | --- |
| English | Activation hysteresis | Deactivation hysteresis | Symmetric hysteresis | Custom hysteresis |
| Spanish | Histéresis de activación | Histéresis de desactivación | Histéresis simétrica | Histéresis personalizada |
| French | Hystérésis d’activation | Hystérésis de désactivation | Hystérésis symétrique | Hystérésis personnalisée |
| German | Einschalthysterese | Ausschalthysterese | Symmetrische Hysterese | Benutzerdefinierte Hysterese |
| Italian | Isteresi di attivazione | Isteresi di disattivazione | Isteresi simmetrica | Isteresi personalizzata |
| Dutch | Inschakelhysterese | Uitschakelhysterese | Symmetrische hysterese | Aangepaste hysterese |
| Polish | Histereza włączenia | Histereza wyłączenia | Symetryczna histereza | Niestandardowa histereza |
| Portuguese (Brazil) | Histerese de ativação | Histerese de desativação | Histerese simétrica | Histerese personalizada |
| Portuguese (Portugal) | Histerese de ativação | Histerese de desativação | Histerese simétrica | Histerese personalizada |
| Russian | Гистерезис включения | Гистерезис выключения | Симметричный гистерезис | Настраиваемый гистерезис |

## German

| English | German |
| --- | --- |
| sidebar panel | Seitenleisten-Panel |
| climate entity | Klimaentität |
| managed climate | verwaltetes Klimagerät |
| Room groups | Raumgruppen |
| scheduler | Zeitplaner |
| schedule | Zeitplan |
| schedule block | Zeitplanblock |
| target temperature | Zieltemperatur / Solltemperatur |
| target range | Solltemperaturbereich |
| heating | Heizen / Heizung |
| cooling | Kühlen / Kühlung |
| climate profile | Klimaprofil |
| Mode | Modus |
| Base | Basis |
| Exceptions | Ausnahmen |
| Day layout | Tagesaufteilung |
| More | Mehr |
| Customize menu | Menü anpassen |
| Customize More… | „Mehr“ anpassen… |
| Quick access | Schnellzugriff |
| Shortcut order | Reihenfolge der Verknüpfungen |
| Button format | Schaltflächenformat |
| Controls and behavior | Steuerung und Verhalten |
| Information and indicators | Informationen und Anzeigen |
| Information layout | Anordnung der Informationen |
| Mode display | Modusanzeige |
| Control permissions | Steuerungsrechte |
| View only | Nur ansehen |
| Temperature only | Nur Temperatur |
| Full control | Volle Steuerung |
| Quick Boost | Schnellanpassung |
| Apply changes | Änderungen anwenden |
| Initial duration | Anfangsdauer |
| Duration options | Daueroptionen |
| Undo | Rückgängig |
| Show climate name | Name des Klimageräts anzeigen |
| Close after inactivity | Bei Inaktivität schließen |
| Apply | Anwenden |
| Temperature step alignment | Ausgangspunkt der Temperaturschritte |
| Device minimum | Geräteminimum |
| Zero | Null |
| climate preset | Klima-Preset |
| linked template | verknüpfte Vorlage |
| times only | Nur Zeiten |
| times and settings | Zeiten und Einstellungen |
| Boost | Temporäre Anpassung |
| Pause | Pause |
| Manual adjustment | Manuelle Anpassung |
| Preconditioning master | Vorkonditionierungs-Master |
| Independent | Unabhängig |
| Adaptive Preconditioning | adaptive Vorkonditionierung |
| Planned Return | Geplante Rückkehr |
| One-off return | einmalige Rückkehr |
| household occupancy | Anwesenheit im Haushalt |
| confirmed departure | bestätigte Abwesenheit |
| away setup | Abwesenheitskonfiguration |
| return setup | Rückkehrkonfiguration |
| Room Assist | Room Assist |
| Environmental Comfort | Umgebungskomfort |
| Environmental condition | Umgebungszustand |
| relative humidity | relative Luftfeuchtigkeit |
| absolute humidity | absolute Luftfeuchtigkeit |
| dew point | Taupunkt |
| freshness | Aktualität der Daten |
| stale reading | veralteter Messwert |
| Diagnostics | Diagnose |
| bounded history | begrenzter Verlauf |
| delivery evidence | Übertragungsnachweise |
| troubleshooting | Fehlerbehebung |
| read-only | schreibgeschützt |
| local-first | vorrangig lokal |
| source of truth | maßgebliche Datenquelle |

The environmental-condition sensor is named **Raumklima** in the integration. **Lieferdiagnose** is the searchable delivery-sensor label; explanatory prose uses Übertragungsdiagnose. Adaptive Preconditioning also appears as Adaptive Komfortzeitplanung in the panel.

## Italian

| English | Italian |
| --- | --- |
| sidebar panel | pannello della barra laterale |
| climate entity | entità climatica |
| managed climate | dispositivo climatico gestito |
| Room groups | Gruppi stanza |
| scheduler | pianificatore |
| schedule | programmazione |
| schedule block | blocco della programmazione |
| target temperature | temperatura obiettivo |
| target range | intervallo di temperature obiettivo |
| heating | riscaldamento |
| cooling | raffrescamento |
| climate profile | profilo climatico |
| Mode | Modalità |
| Base | Base |
| Exceptions | Eccezioni |
| Day layout | Suddivisione dei giorni |
| More | Altro |
| Customize menu | Personalizza menu |
| Customize More… | Personalizza Altro… |
| Quick access | Accesso rapido |
| Shortcut order | Ordine delle scorciatoie |
| Button format | Formato del pulsante |
| Controls and behavior | Comandi e comportamento |
| Information and indicators | Informazioni e indicatori |
| Information layout | Disposizione delle informazioni |
| Mode display | Visualizzazione della modalità |
| Control permissions | Permessi di controllo |
| View only | Sola lettura |
| Temperature only | Solo temperatura |
| Full control | Controllo completo |
| Quick Boost | Incremento rapido |
| Apply changes | Applica modifiche |
| Initial duration | Durata iniziale |
| Duration options | Opzioni di durata |
| Undo | Annulla |
| Show climate name | Mostra nome del termostato |
| Close after inactivity | Chiudi dopo un periodo di inattività |
| Apply | Applica |
| Temperature step alignment | Allineamento degli incrementi di temperatura |
| Device minimum | Minimo del dispositivo |
| Zero | Zero |
| climate preset | preset climatico |
| linked template | modello collegato |
| times only | Solo orari |
| times and settings | Orari e impostazioni |
| Boost | Incremento |
| Pause | Pausa |
| Manual adjustment | Regolazione manuale |
| Preconditioning master | Master del precondizionamento |
| Independent | Indipendente |
| Adaptive Preconditioning | Precondizionamento adattivo |
| Planned Return | Rientro pianificato |
| One-off return | Ritorno singolo |
| household occupancy | presenza nell’abitazione |
| confirmed departure | partenza confermata |
| away setup | configurazione assenza |
| return setup | configurazione rientro |
| Room Assist | Room Assist |
| Environmental Comfort | Comfort ambientale |
| Environmental condition | Condizione ambientale |
| relative humidity | umidità relativa |
| absolute humidity | umidità assoluta |
| dew point | punto di rugiada |
| freshness | aggiornamento delle letture |
| stale reading | lettura non aggiornata |
| Diagnostics | Diagnostica |
| bounded history | cronologia limitata |
| delivery evidence | informazioni sull’invio dei comandi |
| troubleshooting | risoluzione dei problemi |
| read-only | sola lettura |
| local-first | priorità al funzionamento locale |
| source of truth | fonte di riferimento |

The Planned Return selector uses **Ritorno programmato**, while history uses **Rientro pianificato**. Boost also appears as **Potenziamento** in some climate-card controls. The panel uses **Raffreddamento** for cooling and **Freschezza dei dati** for data freshness; explanatory prose may use raffrescamento and aggiornamento delle letture. The delivery sensor is named **Diagnostica consegna di {zone}**.

## Dutch

| English | Dutch |
| --- | --- |
| sidebar panel | zijbalkpaneel |
| climate entity | klimaatentiteit |
| managed climate | beheerd klimaatapparaat |
| Room groups | Kamergroepen |
| scheduler | planner |
| schedule | schema / planning |
| schedule block | schemablok |
| target temperature | doeltemperatuur |
| target range | doeltemperatuurbereik |
| heating | verwarmen / verwarming |
| cooling | koelen / koeling |
| climate profile | klimaatprofiel |
| Mode | Modus |
| Base | Basis |
| Exceptions | Uitzonderingen |
| Day layout | Dagindeling |
| More | Meer |
| Customize menu | Menu aanpassen |
| Customize More… | Meer aanpassen… |
| Quick access | Snelle toegang |
| Shortcut order | Volgorde van snelkoppelingen |
| Button format | Knopweergave |
| Controls and behavior | Bediening en gedrag |
| Information and indicators | Informatie en indicatoren |
| Information layout | Indeling van informatie |
| Mode display | Modusweergave |
| Control permissions | Bedieningsrechten |
| View only | Alleen bekijken |
| Temperature only | Alleen temperatuur |
| Full control | Volledige bediening |
| Quick Boost | Snelle aanpassing |
| Apply changes | Wijzigingen toepassen |
| Initial duration | Beginduur |
| Duration options | Duuropties |
| Undo | Ongedaan maken |
| Show climate name | Naam van thermostaat tonen |
| Close after inactivity | Sluiten bij inactiviteit |
| Apply | Toepassen |
| Temperature step alignment | Beginpunt van temperatuurstappen |
| Device minimum | Apparaatminimum |
| Zero | Nul |
| climate preset | klimaatpreset |
| linked template | gekoppeld sjabloon |
| times only | Alleen tijden |
| times and settings | Tijden en instellingen |
| Boost | Tijdelijke aanpassing |
| Pause | Pauzeren / pauze |
| Manual adjustment | Handmatige aanpassing |
| Preconditioning master | Master voor voorconditionering |
| Independent | Onafhankelijk |
| Adaptive Preconditioning | adaptieve voorconditionering |
| Planned Return | Geplande terugkeer |
| One-off return | Eenmalige terugkeer |
| household occupancy | aanwezigheid in het huishouden / bezetting van het huis |
| confirmed departure | bevestigd vertrek |
| away setup | afwezigheidsconfiguratie |
| return setup | terugkeerconfiguratie |
| Room Assist | Room Assist |
| Environmental Comfort | omgevingscomfort |
| Environmental condition | Omgevingsconditie |
| relative humidity | relatieve luchtvochtigheid |
| absolute humidity | absolute luchtvochtigheid |
| dew point | dauwpunt |
| freshness | actualiteit van gegevens |
| stale reading | verouderde meting |
| Diagnostics | Diagnostiek |
| bounded history | begrensde geschiedenis |
| delivery evidence | gegevens over opdrachtuitvoering / bewijs van opdrachtacceptatie |
| troubleshooting | problemen oplossen |
| read-only | alleen-lezen |
| local-first | met lokale werking als uitgangspunt |
| source of truth | leidende gegevensbron |

The delivery sensor is named **Leveringsdiagnose van {zone}**. The general Boost label is **Tijdelijke aanpassing**; some climate-card controls still use Versterking.

## Polish

| English | Polish |
| --- | --- |
| sidebar panel | panel boczny |
| climate entity | encja klimatu |
| managed climate | zarządzane urządzenie klimatyczne / zarządzana encja klimatu |
| Room groups | Grupy pomieszczeń |
| scheduler | mechanizm harmonogramów |
| schedule | harmonogram |
| schedule block | blok harmonogramu |
| target temperature | temperatura docelowa |
| target range | zakres temperatur docelowych |
| heating | ogrzewanie |
| cooling | chłodzenie |
| climate profile | Profil klimatyczny |
| Mode | Tryb |
| Base | Baza |
| Exceptions | Wyjątki |
| Day layout | Układ dni |
| More | Więcej |
| Customize menu | Dostosuj menu |
| Customize More… | Dostosuj menu „Więcej”… |
| Quick access | Szybki dostęp |
| Shortcut order | Kolejność skrótów |
| Button format | Format przycisku |
| Controls and behavior | Sterowanie i zachowanie |
| Information and indicators | Informacje i wskaźniki |
| Information layout | Układ informacji |
| Mode display | Wyświetlanie trybu |
| Control permissions | Uprawnienia do sterowania |
| View only | Tylko podgląd |
| Temperature only | Tylko temperatura |
| Full control | Pełne sterowanie |
| Quick Boost | Szybkie wzmocnienie |
| Apply changes | Stosowanie zmian |
| Initial duration | Początkowy czas trwania |
| Duration options | Opcje czasu trwania |
| Undo | Cofnij |
| Show climate name | Pokaż nazwę termostatu |
| Close after inactivity | Zamknij po okresie bezczynności |
| Apply | Zastosuj |
| Temperature step alignment | Punkt odniesienia kroku temperatury |
| Device minimum | Minimum urządzenia |
| Zero | Zero |
| climate preset | Preset klimatyczny |
| linked template | powiązany szablon |
| times only | Tylko godziny |
| times and settings | Godziny i ustawienia |
| Boost | Wzmocnienie |
| Pause | Pauza |
| Manual adjustment | Regulacja ręczna (etykieta panelu); sterowanie ręczne (opis działania) |
| Preconditioning master | Nadrzędny termostat przygotowania |
| Independent | Niezależnie |
| Adaptive Preconditioning | adaptacyjne przygotowanie temperatury (opis); Przygotowanie wstępne / Adaptacyjny czas komfortu (etykiety panelu) |
| Planned Return | Planowany powrót |
| One-off return | jednorazowy powrót |
| household occupancy | obecność domowników |
| confirmed departure | potwierdzone wyjście |
| away setup | konfiguracja nieobecności |
| return setup | konfiguracja powrotu |
| Room Assist | Room Assist |
| Environmental Comfort | Komfort otoczenia |
| Environmental condition | Warunki otoczenia |
| relative humidity | wilgotność względna |
| absolute humidity | wilgotność bezwzględna |
| dew point | punkt rosy |
| freshness | aktualność danych (opis); Świeżość danych (etykieta panelu) |
| stale reading | nieaktualny odczyt |
| Diagnostics | Diagnostyka |
| bounded history | ograniczona historia |
| delivery evidence | potwierdzenie przekazania poleceń |
| troubleshooting | rozwiązywanie problemów |
| read-only | tylko do odczytu |
| local-first | działający przede wszystkim lokalnie |
| source of truth | źródło odniesienia |

The Planned Return selector uses **Planowany powrót**, while history uses **Zaplanowany powrót**. The data-freshness section is labelled **Świeżość danych**. A separate indoor room sensor is a czujnik pokojowy; czujnik temperatury zewnętrznej denotes an outdoor sensor.

## Brazilian Portuguese

| English | Brazilian Portuguese |
| --- | --- |
| sidebar panel | painel da barra lateral |
| climate entity | entidade de climatização |
| managed climate | equipamento de climatização gerenciado |
| Room groups | Grupos de cômodo |
| scheduler | agendador |
| schedule | programação |
| schedule block | bloco da programação |
| target temperature | temperatura-alvo |
| target range | faixa de temperaturas-alvo |
| heating | aquecimento |
| cooling | resfriamento |
| climate profile | Perfil climático |
| Mode | Modo |
| Base | Base |
| Exceptions | Exceções |
| Day layout | Organização dos dias |
| More | Mais |
| Customize menu | Personalizar menu |
| Customize More… | Personalizar Mais… |
| Quick access | Acesso rápido |
| Shortcut order | Ordem dos atalhos |
| Button format | Formato do botão |
| Controls and behavior | Controles e comportamento |
| Information and indicators | Informações e indicadores |
| Information layout | Layout das informações |
| Mode display | Exibição do modo |
| Control permissions | Permissões de controle |
| View only | Somente visualizar |
| Temperature only | Somente temperatura |
| Full control | Controle total |
| Quick Boost | Reforço rápido |
| Apply changes | Aplicar alterações |
| Initial duration | Duração inicial |
| Duration options | Opções de duração |
| Undo | Desfazer |
| Show climate name | Mostrar nome do termostato |
| Close after inactivity | Fechar após inatividade |
| Apply | Aplicar |
| Temperature step alignment | Alinhamento do incremento de temperatura |
| Device minimum | Mínimo do dispositivo |
| Zero | Zero |
| climate preset | predefinição climática |
| linked template | modelo vinculado |
| times only | Somente horários |
| times and settings | Horários e configurações |
| Boost | Reforço |
| Pause | Pausa |
| Manual adjustment | Ajuste manual |
| Preconditioning master | Mestre do pré-condicionamento |
| Independent | Independente |
| Adaptive Preconditioning | Pré-condicionamento adaptativo |
| Planned Return | Retorno planejado |
| One-off return | Retorno pontual |
| household occupancy | presença na casa / ocupação da casa |
| confirmed departure | saída confirmada |
| away setup | configuração de ausência |
| return setup | configuração de retorno |
| Room Assist | Room Assist |
| Environmental Comfort | Conforto ambiental |
| Environmental condition | Condição ambiental |
| relative humidity | umidade relativa |
| absolute humidity | umidade absoluta |
| dew point | ponto de orvalho |
| freshness | atualização das leituras |
| stale reading | leitura desatualizada |
| Diagnostics | Diagnóstico |
| bounded history | histórico limitado |
| delivery evidence | evidências de envio de comandos |
| troubleshooting | solução de problemas |
| read-only | somente leitura / apenas para consulta |
| local-first | com prioridade ao funcionamento local |
| source of truth | fonte de referência |

## European Portuguese

| English | European Portuguese |
| --- | --- |
| sidebar panel | painel da barra lateral |
| climate entity | entidade de climatização |
| managed climate | equipamento de climatização gerido |
| Room groups | Grupos de divisão |
| scheduler | programador / agendador |
| schedule | programação |
| schedule block | bloco da programação |
| target temperature | temperatura-alvo |
| target range | intervalo de temperaturas-alvo |
| heating | aquecimento |
| cooling | arrefecimento |
| climate profile | Perfil climático |
| Mode | Modo |
| Base | Base |
| Exceptions | Exceções |
| Day layout | Organização dos dias |
| More | Mais |
| Customize menu | Personalizar menu |
| Customize More… | Personalizar Mais… |
| Quick access | Acesso rápido |
| Shortcut order | Ordem dos atalhos |
| Button format | Formato do botão |
| Controls and behavior | Controlos e comportamento |
| Information and indicators | Informação e indicadores |
| Information layout | Disposição da informação |
| Mode display | Apresentação do modo |
| Control permissions | Permissões de controlo |
| View only | Apenas visualizar |
| Temperature only | Apenas temperatura |
| Full control | Controlo total |
| Quick Boost | Reforço rápido |
| Apply changes | Aplicar alterações |
| Initial duration | Duração inicial |
| Duration options | Opções de duração |
| Undo | Anular |
| Show climate name | Mostrar nome do termóstato |
| Close after inactivity | Fechar após inatividade |
| Apply | Aplicar |
| Temperature step alignment | Alinhamento do incremento de temperatura |
| Device minimum | Mínimo do dispositivo |
| Zero | Zero |
| climate preset | predefinição climática |
| linked template | modelo associado / modelo ligado |
| times only | Apenas horários |
| times and settings | Horários e definições |
| Boost | Reforço |
| Pause | Pausa |
| Manual adjustment | Ajuste manual |
| Preconditioning master | Mestre do pré-condicionamento |
| Independent | Independente |
| Adaptive Preconditioning | Pré-condicionamento adaptativo |
| Planned Return | Regresso planeado |
| One-off return | regresso pontual |
| household occupancy | ocupação do agregado familiar |
| confirmed departure | saída confirmada |
| away setup | configuração de ausência |
| return setup | configuração de regresso |
| Room Assist | Room Assist |
| Environmental Comfort | Conforto ambiental |
| Environmental condition | Condição ambiental |
| relative humidity | humidade relativa |
| absolute humidity | humidade absoluta |
| dew point | ponto de orvalho |
| freshness | atualidade das leituras |
| stale reading | leitura desatualizada |
| Diagnostics | Diagnóstico |
| bounded history | histórico limitado |
| delivery evidence | evidências de envio |
| troubleshooting | resolução de problemas |
| read-only | apenas de leitura |
| local-first | funcionamento prioritariamente local |
| source of truth | fonte de referência |

Some existing interface labels use other Portuguese variants: **Cronograma de perfil**, **Programação padrão**, **Configurações adicionais** and **Sem preset do Velair**. Guides preserve these literal control names while explanatory prose uses European Portuguese. The freshness section is labelled **Atualização de dados**, and the delivery sensor uses **Diagnóstico de entrega**. A sensor separado da divisão measures indoors; sensor exterior denotes an outdoor sensor.

## Russian

| English | Russian |
| --- | --- |
| sidebar panel | панель в боковом меню |
| climate entity | климатическая сущность |
| managed climate | управляемое климатическое устройство |
| Room groups | Группы для комнат |
| scheduler | планировщик |
| schedule | расписание |
| schedule block | блок расписания |
| target temperature | целевая температура |
| target range | диапазон целевых температур |
| heating | отопление / обогрев |
| cooling | охлаждение |
| climate profile | климатический профиль |
| Mode | Режим |
| Base | База |
| Exceptions | Исключения |
| Day layout | Группировка дней |
| More | Ещё |
| Customize menu | Настроить меню |
| Customize More… | Настроить меню «Ещё»… |
| Quick access | Быстрый доступ |
| Shortcut order | Порядок ярлыков |
| Button format | Формат кнопки |
| Controls and behavior | Управление и поведение |
| Information and indicators | Информация и индикаторы |
| Information layout | Расположение информации |
| Mode display | Отображение режима |
| Control permissions | Права управления |
| View only | Только просмотр |
| Temperature only | Только температура |
| Full control | Полное управление |
| Quick Boost | Быстрый форсаж |
| Apply changes | Применение изменений |
| Initial duration | Начальная длительность |
| Duration options | Варианты длительности |
| Undo | Отменить |
| Show climate name | Показывать название термостата |
| Close after inactivity | Закрывать при бездействии |
| Apply | Применить |
| Temperature step alignment | Выравнивание шага температуры |
| Device minimum | Минимум устройства |
| Zero | Ноль |
| climate preset | климатический пресет |
| linked template | связанный шаблон |
| times only | Только время |
| times and settings | Время и настройки |
| Boost | Форсированный режим |
| Pause | Пауза |
| Manual adjustment | Ручная настройка |
| Preconditioning master | Ведущий термостат предварительной подготовки |
| Independent | Независимо |
| Adaptive Preconditioning | адаптивная предварительная подготовка («Предварительный прогрев» / «Адаптивное время достижения комфорта» в панели) |
| Planned Return | Запланированное возвращение |
| One-off return | Разовое возвращение |
| household occupancy | присутствие в доме |
| confirmed departure | подтверждённый уход |
| away setup | Настройка отсутствия |
| return setup | Настройка возвращения |
| Room Assist | Room Assist |
| Environmental Comfort | Комфорт окружающей среды |
| Environmental condition | Состояние окружающей среды |
| relative humidity | относительная влажность |
| absolute humidity | абсолютная влажность |
| dew point | точка росы |
| freshness | актуальность данных |
| stale reading | устаревшее показание |
| Diagnostics | Диагностика |
| bounded history | ограниченная история |
| delivery evidence | данные об отправке команд |
| troubleshooting | устранение неполадок |
| read-only | только для чтения |
| local-first | с приоритетом локальной работы |
| source of truth | единый источник достоверных данных |
