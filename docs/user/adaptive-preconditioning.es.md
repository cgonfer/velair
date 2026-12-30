<a id="adaptive-preconditioning"></a>

# Preacondicionamiento adaptativo
<!-- velair-docs:start -->
Traducciones: [Original en inglés](adaptive-preconditioning.md) · [Español](adaptive-preconditioning.es.md) · [Français](adaptive-preconditioning.fr.md) · [Deutsch](adaptive-preconditioning.de.md) · [Italiano](adaptive-preconditioning.it.md) · [Nederlands](adaptive-preconditioning.nl.md) · [Polski](adaptive-preconditioning.pl.md) · [Português (Brasil)](adaptive-preconditioning.pt-br.md) · [Português (Portugal)](adaptive-preconditioning.pt-pt.md) · [Русский](adaptive-preconditioning.ru.md) · [Estado de las traducciones](../translation-status.md)

<details>
<summary>Estado de esta traducción</summary>

| Dato | Estado |
| --- | --- |
| Versión de referencia | 1.9.3-beta.22 |
| Última sincronización | 2026-12-27 |
| Revisión lingüística | Traducción asistida por IA |
| Respecto al original | Sin cambios pendientes respecto al original inglés. |

</details>

---
<!-- velair-docs:end -->

El Preacondicionamiento adaptativo permite a Velair iniciar la calefacción o la refrigeración antes de un bloque programado para que la habitación esté más cerca de la temperatura objetivo cuando comience el bloque.

Un bloque **Solo temperatura** no autoriza cambios de modo HVAC. Mientras su equipo esté apagado, Velair no inicia la preparación anticipada ni recoge muestras de aprendizaje térmico para ese objetivo. Al encenderlo externamente, la preparación puede recalcularse usando el modo compatible real. Esta opción no puede garantizar el confort a la hora del bloque mientras el equipo siga apagado.

Por ejemplo, un bloque a las `07:00` con `21 °C` significa «estar cerca de `21 °C` a las `07:00`», no «empezar a cambiar a `21 °C` a las `07:00`».

El Preacondicionamiento adaptativo se ejecuta localmente en Home Assistant. Velair guarda sus ajustes y muestras de aprendizaje en el almacenamiento de Home Assistant y nunca envía su historial de temperaturas, observaciones ni datos de calibración a un controlador externo. Las zonas delegadas mediante Ejecución externa de horarios no utilizan Preacondicionamiento adaptativo; solo se publica su horario semanal efectivo.

<a id="setup"></a>
## Configuración

La pestaña de Preacondicionamiento contiene los ajustes adaptativos y el aprendizaje de cada equipo independiente o grupo de habitación. Aquí los miembros agrupados aparecen como una habitación. Regreso a casa tiene su propia pestaña para ocupación, llegadas semanales y ausencia actual. Ambas incluyen introducción y ayuda contextual. Sus rutas directas son `/velair/preconditioning` y `/velair/planned-return`. Los enlaces antiguos siguen abriendo su pestaña correspondiente. Consulta [Regreso a casa](planned-return.es.md).

1. Abre la pestaña de Preacondicionamiento.
2. Expande el equipo o grupo que quieras configurar.
3. Habilita el preacondicionamiento.
4. Conserva los ajustes predeterminados salvo que tengas un motivo para modificarlos.
5. Opcionalmente, selecciona un sensor exterior.

El preacondicionamiento se configura por equipo independiente o grupo de habitación. El aprendizaje de calefacción y refrigeración se registra por separado: las muestras de una dirección no sustituyen a las de la otra.

Un [grupo de habitación](room-groups.es.md#learning-and-membership-changes) guarda un modelo térmico y decide un único inicio; sus miembros no aprenden ni se preparan por separado. La referencia de temperatura aporta la lectura propia, o el sensor de Room Assist habilitado aporta la medición efectiva de la habitación. Quitar un miembro reinicia el aprendizaje de ese miembro y del grupo restante. Disolver el grupo inicia historiales independientes para todos; los antiguos no se reparten ni restauran. Renombrar o reordenar conserva el aprendizaje.

Se admiten intervalos nativos `heat_cool`. Si la habitación está por debajo del objetivo inferior en más de la Diferencia mínima de temperatura, Velair calcula desde ese límite y aplica anticipadamente el intervalo completo para calentar. Por encima del objetivo superior en más de esa diferencia, calcula desde el límite superior y aplica el intervalo completo para refrigerar. Dentro del intervalo o de las bandas muertas de sus límites, mantiene la hora habitual. Siempre envía ambos límites; nunca reduce el intervalo a una temperatura.

Para dos consignas en `heat` o `cool` fijo, selecciona **Consigna de referencia** para ese equipo y modo en **Ajustes → Equipos y grupos**. Elige el límite que use realmente tu equipo: **Consigna inferior** o **Consigna superior**. Room Assist comparte esta selección. La preparación y el aprendizaje usan solo ese límite como objetivo de calefacción o refrigeración según el modo, incluso si eliges el superior para calentar o el inferior para refrigerar. Velair adelanta el par nominal completo, también en Regreso a casa; nunca envía solo el límite seleccionado.

Con **Sin configurar**, los pares de modo fijo mantienen su hora y no producen muestras térmicas. Regreso a casa los aplica a la llegada sin anticipación. Los intervalos en `auto` conservan esta limitación porque elegir un límite no define cómo calienta o enfría el equipo. El comportamiento nativo `heat_cool` no cambia. Cambiar la referencia invalida las observaciones iniciadas con la interpretación anterior.

<a id="temporary-setpoint-offset"></a>
## Compensación temporal de consigna

**Compensación de calefacción** y **Compensación de refrigeración** añaden esfuerzo opcional al actuador durante la preparación anticipada. Ambas empiezan en `0`, que conserva el comportamiento existente. Elige cada valor según el paso efectivo de temperatura del equipo, hasta `5 °C` (`9 °F`). El mayor valor seleccionable es el paso compatible más alto dentro de ese límite. Son diferencias de temperatura: una compensación de calefacción de `2 °C` suma dos grados; una de refrigeración de `2 °C` resta dos grados.

El objetivo programado de la habitación y el objetivo de aprendizaje no cambian. Por ejemplo, preparar un bloque de calefacción de `21 °C` con compensación `2 °C` envía temporalmente `23 °C`. Preparar uno de refrigeración de `24 °C` con compensación `1.5 °C` envía temporalmente `22.5 °C`. Con Diferencia mínima de temperatura `0.1 °C`, esas preparaciones terminan en `20.9 °C` y `24.1 °C`, respectivamente. La compensación también se retira al comenzar el bloque. Velair concilia entonces el horario actual, Room Assist y los demás controles activos mediante su comportamiento existente de entrega y recuperación.

Para un objetivo de dos consignas, ambos límites se desplazan la misma cantidad. Una banda de calefacción `20–24 °C` con compensación solicitada `3 °C` y máximo físico `25 °C` pasa a `21–25 °C`: mantiene cuatro grados de anchura y la compensación efectiva se reduce a `1 °C`. En refrigeración sucede lo equivalente en el mínimo físico. El extra efectivo se redondea hacia abajo a un paso de diferencia compatible y nunca supera lo solicitado. Si no queda margen, una compensación positiva configurada puede aplicar `0 °C`; la preparación conserva su dirección hasta alcanzar el umbral original de la habitación.

Cambiar la compensación configurada de una dirección reinicia solo su aprendizaje. El predictor, la selección de muestras y las reglas de validez de observaciones no cambian. Las sesiones cuyo extra efectivo varía por los límites del equipo o por Room Assist siguen siendo aptas según esas reglas. Restaurar los valores predeterminados del preacondicionamiento pone ambas compensaciones a cero y reinicia solo las direcciones cuyo valor haya cambiado; conserva los ajustes independientes de Room Assist, incluido el frenado.

Si el equipo comunica después un paso distinto, Velair conserva la solicitud guardada y reduce solo el extra aplicado a un paso compatible. Convertir la unidad de temperatura conserva la diferencia física y no reinicia el aprendizaje. El modelo portable `28` etiqueta el aprendizaje exportado con la compensación configurada para su dirección; importarlo exige una configuración resultante coincidente. El aprendizaje antiguo se considera de compensación cero. Una importación de solo configuración que cambia una compensación reinicia el aprendizaje local conservado de esa dirección.

El panel mantiene **Objetivo programado** y el valor atribuido a Velair en el objetivo original. El marcador existente **Objetivo aplicado** muestra la orden final. Una insignia de compensación activa muestra el extra efectivo con signo, incluido un cero limitado; sus detalles explican el objetivo original, la base de Room Assist, el extra solicitado, el efectivo, la orden final y cualquier limitación del equipo.

<a id="after-reaching-the-target"></a>
## Después de alcanzar el objetivo

Cuando una preparación anticipada aceptada alcanza su umbral de llegada antes de empezar el bloque, Velair mantiene el objetivo original de ese bloque hasta su hora programada. La compensación temporal termina al llegar. Esto también funciona con compensación cero, sin Room Assist y cuando la observación es demasiado corta para ser una muestra de aprendizaje.

Por ejemplo, el bloque actual es de `20 °C` y la preparación de un bloque futuro de `21 °C` termina en `20.9 °C`. Resumen mantiene **Objetivo** en `21 °C`, en lugar de volver a `20 °C` al terminar la observación. Con compensación de calefacción de `2 °C`, la orden temporal de `23 °C` vuelve al valor nominal de `21 °C`. Si **Aplicada** también es `21 °C`, se oculta el valor duplicado como de costumbre. En refrigeración sucede lo equivalente: un objetivo futuro de `24 °C` alcanzado en `24.1 °C` conserva el nominal `24 °C` al terminar una orden temporal de `22 °C`. Room Assist puede aplicar su corrección o frenado ordinarios respecto a ese objetivo nominal.

Velair guarda localmente esta preparación completada y valida el horario y contexto de control correspondientes después de reiniciar. **Aplicar la planificación activa al arrancar** sigue decidiendo si envía una orden:

| Opción de inicio | Preparación completada válida antes del bloque |
| --- | --- |
| Activada | Aplica el objetivo nominal recuperado, por ejemplo `21 °C`, mediante la entrega normal. No restaura su compensación de preparación. |
| Desactivada | Recupera el nominal `21 °C` para el panel y la intención actual sin enviar objetivo, modo ni otras opciones del bloque por esta recuperación. Muestra por separado el objetivo realmente aplicado si difiere. |

La recuperación no reabre el aprendizaje ni reactiva el extra si la temperatura se desvía mientras Home Assistant está desconectado. Necesita una finalización guardada correctamente; una consigna comunicada por sí sola no demuestra que terminara la preparación. Un fallo al guardar no puede garantizar continuidad tras otro reinicio. Las pausas, el ajuste manual, las anulaciones, la preparación deshabilitada y los horarios o la titularidad del control sustituidos siguen teniendo prioridad. Cambiar la consigna de referencia, los miembros del grupo de habitación o el Modo activo también invalida una finalización guardada si su contexto preparado ya no coincide. A la hora nominal del bloque toma el relevo la programación ordinaria.

Sin una preparación anticipada completada y confirmada, la distinción existente sigue siendo válida: **Objetivo** `20 °C` y **Aplicada** `21 °C` pueden describir valores programados y del equipo diferentes. Activar el preacondicionamiento por sí solo no cambia esto.

<a id="live-predictions"></a>
## Predicciones en directo

Al expandir un equipo, cada modo compatible muestra una tarjeta de predicción actual. Utiliza los mismos datos del backend sobre el próximo evento que la pestaña Resumen, de modo que las pausas, refuerzos, modos incompatibles y bloques que no pueden adelantarse se tratan de forma coherente. Cuando existe un bloque futuro adecuado, la tarjeta muestra el inicio calculado, la hora objetivo, el adelanto, la temperatura y el modo programados, y si Velair utiliza el modelo inicial o un historial local de casos similares.

La preparación de Regreso a casa se identifica por separado de la anticipación del horario semanal. Para un regreso futuro aceptado, la información de preparación del equipo muestra su estado de regreso, el inicio estimado, el objetivo de llegada y cualquier motivo de suspensión o falta de disponibilidad. Overview, Regreso a casa y las cards de climatización usan la misma información de regreso del backend; no es otro evento del horario semanal. Una estancia puede seguir el modo de ausencia mientras muestra una estimación para el regreso. **Preparando** describe la intención de control de Velair, no confirma que el dispositivo haya recibido una orden ni que esté calentando o refrigerando físicamente. La línea temporal del regreso muestra el tiempo transcurrido hacia la llegada guardada, no un porcentaje de progreso térmico. Consulta [Preparación de estancias](planned-return.es.md#room-preparation) para conocer el significado de los estados.

Para comprobar un cálculo concreto, abre **Detalles del cálculo** en la tarjeta de predicción. Esta sección opcional muestra los valores del backend utilizados: recuentos de muestras, estimación de observaciones completas, límite inferior de observaciones parciales, estimación combinada, redondeo y adelanto final. Está oculta por defecto para mantener sencilla la vista habitual.

<a id="preconditioning-master"></a>
## Maestro de preacondicionamiento

Deja **Maestro de preacondicionamiento** en **Independiente** para conservar el comportamiento existente. Para que la preparación anticipada de un equipo dependa de otro, selecciona ese equipo gestionado en los ajustes de la habitación dependiente. Elige de nuevo **Independiente** para desvincularlos. El ajuste se aplica al horario efectivo de la habitación, incluidos los perfiles, las excepciones de zona y Regreso a casa. No sustituye sus temperaturas ni sus bloques.

Un maestro puede servir a varias habitaciones dependientes. Una habitación no puede depender de sí misma, y no se admiten cadenas ni ciclos: un equipo dependiente no puede ser también maestro.

Velair selecciona el bloque del maestro cuya hora objetivo esté más cerca de la hora objetivo del bloque dependiente. En caso de empate, usa el bloque anterior. Las horas objetivo no tienen que coincidir. El equipo dependiente comienza en el momento más tardío entre su inicio previsto propio y el inicio de preparación de ese bloque del maestro:

| Inicio propio | Inicio del maestro | Objetivo de la habitación | Inicio efectivo |
| --- | --- | --- | --- |
| 17:40 | 17:55 | 18:45 | 17:55 |
| 18:10 | 17:55 | 18:45 | 18:10 |
| 17:40 | Sin preparación anticipada | 18:45 | Bloque normal a las 18:45 |
| 17:40 | 19:00 | 18:45 | Bloque normal a las 18:45 |

Si el bloque del maestro seleccionado no puede prepararse con antelación, Velair no lo sustituye por otro. Una preparación de calefacción no habilita una de refrigeración, ni viceversa. Siguen aplicándose las pausas, anulaciones, comprobaciones de disponibilidad y límites de anticipación máxima existentes. Un maestro no disponible o desactivado sigue configurado; el equipo dependiente no pasa silenciosamente a ser independiente.

**Anticipación mínima (min)** sigue excluyendo las predicciones independientes cortas. Esperar al maestro, al igual que una entrega tardía de órdenes, puede dejar una ventana real más corta. El aprendizaje utiliza esa ventana restante sin inventar un inicio anterior ni mover el objetivo programado.

El inicio mostrado es una previsión. Durante la ejecución, la orden de preparación correspondiente del maestro debe ser aceptada antes de que comience un equipo dependiente. Esto no confirma el estado del relé de la caldera, el flujo de agua ni la calefacción o refrigeración reales. Velair no sube la temperatura del maestro para solicitar calor en nombre de otras habitaciones. El bloque programado normal sigue ejecutándose a su propia hora.

El aprendizaje comienza cuando el equipo dependiente inicia realmente su preparación limitada por el maestro, usando su temperatura en ese momento y el tiempo restante hasta su propio bloque. Se mantienen las reglas de llegada anticipada al objetivo, observaciones parciales y muestras no válidas. La finalización posterior del maestro no detiene una preparación ya iniciada en el equipo dependiente. Vincular o desvincular no borra las muestras de aprendizaje guardadas.

Abre **Detalles del cálculo** para consultar la estimación independiente, el maestro seleccionado y el inicio efectivo. Diagnóstico muestra el motivo de la dependencia junto a las evidencias de preparación y aprendizaje existentes. Las referencias guardadas del inicio de órdenes permiten mantener la continuidad de ejecución tras reiniciar; una observación de aprendizaje interrumpida no se reanuda y estas referencias técnicas no se incluyen en las exportaciones portátiles.

<a id="understanding-learning-activity"></a>
## Entender la actividad de aprendizaje

Cada dirección compatible puede mostrar una explicación breve junto a la información de aprendizaje existente: Velair está observando una transición, espera una transición apta o no puede observar por un motivo conocido. Esto describe el aprendizaje; no confirma que el equipo esté calentando o enfriando físicamente. Las transiciones anteriores muestran explícitamente su fecha y no se presentan como actividad actual.

Usa la acción **Diagnóstico** que la acompaña para abrir ese equipo y su historial de preacondicionamiento, sin un filtro de fecha que oculte entradas anteriores. La sección de funciones existente muestra la actividad actual y la última transición de aprendizaje conservada. Despliega sus detalles para revisar las temperaturas, los umbrales configurados y las duraciones disponibles para esa decisión. Consulta [Evidencias de aprendizaje](diagnostics.es.md#learning-evidence).

Un contador de muestras que no cambia no demuestra una avería. Una transición puede no aportar una diferencia de temperatura útil, una observación puede seguir en curso o su resultado puede ser parcial o no válido. Las explicaciones solo usan evidencias registradas por Velair; no deducen el funcionamiento de la caldera ni la existencia de un suministro de calor compartido. El estado del aprendizaje y la predicción del siguiente bloque son independientes: una habitación puede tener poco historial aprendido y aun así no necesitar anticipación para un objetivo concreto.

<a id="how-it-starts"></a>

## Cómo comienza

Velair calcula la diferencia de temperatura actual para el próximo bloque de temperatura programado.

Para un intervalo `heat_cool`, «temperatura objetivo» significa a continuación el límite inferior al calentar y el superior al refrigerar.

Para un intervalo fijo `heat` o `cool`, significa el límite de referencia elegido, con la dirección determinada por ese modo fijo.

Para calefacción:

```text
delta = target temperature - current temperature
```

Para refrigeración:

```text
delta = current temperature - target temperature
```

Si la diferencia es igual o menor que la Diferencia mínima de temperatura, Velair mantiene la hora habitual del bloque y no comienza antes.

<a id="schedule-boundaries-and-other-climates"></a>

## Límites del horario y otros equipos

Un inicio anticipado semanal no puede alcanzar ni cruzar el bloque efectivo del horario inmediatamente anterior del mismo equipo, incluido un bloque `Off`. Si la ventana calculada alcanza o cruza ese límite, Velair mantiene la hora normal de confort. Por ejemplo, con `Off` a las `19:00` y `heat` a las `20:00`, se descarta un inicio calculado a las `18:00`: se aplica `Off` a las `19:00` y la calefacción comienza a las `20:00`. Un bloque `Off` a las `22:00` de la noche anterior no impide un inicio a las `05:35` para las `07:00` si no hay ningún bloque intermedio. La misma regla se aplica a la refrigeración y a los intervalos nativos `heat_cool`; no cambia las predicciones de llegada de Regreso a casa.

Un equipo que ya está preacondicionando no retrasa los bloques ni los inicios anticipados de otros equipos. Si el procesamiento de una acción cruza otra transición, Velair calcula el objetivo actualmente autorizado del equipo afectado en lugar de repetir órdenes obsoletas. Las pausas, los refuerzos, el ajuste manual, las zonas desactivadas y la ejecución externa del horario siguen determinando si puede enviarse un objetivo. Esta recuperación se aplica mientras funciona el programador; el comportamiento configurado de aplicación al arrancar no cambia.

<a id="initial-model-example"></a>

## Ejemplo del modelo inicial

El modelo inicial incluye 30 minutos fijos. La anticipación mínima descarta las previsiones demasiado cortas.

```text
lead = 30 + fallback_minutes_per_degree * delta_t
```

Situación:

- Bloque programado: `21 °C`, `heat`, hora objetivo `07:00`
- Temperatura de la habitación: `18 °C`
- Anticipación mínima: `10 min`
- Modelo inicial: `25 min/°C` o el equivalente `13.89 min/°F`
- Anticipación máxima: `24 h`

Cálculo:

```text
delta = 21 - 18 = 3 °C
lead = 30 + 25 * 3 = 105 min
start = 07:00 - 105 min = 05:15
```

Velair aplica el objetivo programado a las `05:15` y mantiene las `07:00` como hora visible del objetivo de confort.

<a id="heating-with-learned-history"></a>

## Calefacción con historial aprendido

Tras suficientes observaciones correctas, Velair puede utilizar un historial local de casos similares en lugar del modelo inicial.

Situación:

- Bloque programado: `21 °C`, `heat`, hora objetivo `07:00`
- Temperatura actual de la habitación: `18.5 °C`
- Diferencia actual: `2.5 °C`
- Observaciones completas similares:

```text
A: 2.0 °C in 50 min -> 25.0 min/°C
B: 2.4 °C in 72 min -> 30.0 min/°C
C: 2.8 °C in 84 min -> 30.0 min/°C
D: 2.1 °C in 63 min -> 30.0 min/°C
E: 2.6 °C in 91 min -> 35.0 min/°C
```

Supongamos que las cinco muestras tienen la misma antigüedad y no hay lecturas exteriores. Con Percentil de confort en `80`, Velair elige un valor prudente entre las muestras completas similares. En este ejemplo es `35.0 min/°C`.

```text
lead = 2.5 * 35 = 87.5 min
```

Velair redondea hacia arriba en pasos de cinco minutos. Los múltiplos exactos no cambian.

```text
87.5 min -> 90 min
start = 07:00 - 90 min = 05:30
```

<a id="cooling-example"></a>

## Ejemplo de refrigeración

Situación:

- Bloque programado: `23 °C`, `cool`, hora objetivo `22:00`
- Temperatura de la habitación: `27 °C`
- Anticipación mínima: `10 min`
- Modelo inicial: `25 min/°C`
- Anticipación máxima: `24 h`

Cálculo:

```text
delta = 27 - 23 = 4 °C
lead = 30 + 25 * 4 = 130 min
start = 22:00 - 130 min = 19:50
```

Cuando el equipo disponga de suficientes observaciones de refrigeración, Velair utilizará solo ese historial. No se mezcla con el de calefacción porque la misma habitación y el mismo dispositivo pueden calentar y enfriar a ritmos distintos.

<a id="partial-and-invalid-observations"></a>

## Observaciones parciales e inválidas

Velair guarda observaciones locales compactas tras los intentos de preacondicionamiento.

Las observaciones completas son ejemplos útiles en los que la habitación alcanzó el umbral objetivo a tiempo.

Las observaciones parciales indican que Velair comenzó antes, pero la habitación no alcanzó el umbral objetivo a la hora de confort programada. Actúan como límites inferiores: Velair sabe que hacía falta más tiempo, pero no inventa una hora de finalización.

Las observaciones inválidas se conservan solo para diagnóstico y no influyen en el modelo. Una diferencia demasiado pequeña o un tiempo para alcanzar el objetivo fuera de los límites permitidos pueden invalidar la observación. Si la sesión se interrumpe o falta una temperatura necesaria, Velair suele omitir o descartar el intento sin guardar una muestra.

Cuando las condiciones idénticas llenan la selección, cinco cambios en la misma dirección en los últimos siete intentos pueden dar entrada a muestras más recientes. Un día excepcional por sí solo no rompe el empate.

Con al menos cinco observaciones completas similares, Velair puede reducir el margen de una parcial si hoy la diferencia es menor. Tres observaciones completas similares posteriores eliminan ese margen para las diferencias que cubren. Un intento largo puede seguir protegiendo los días más exigentes hasta que caduque.

Con **Percentil dinámico de confort** activado y diez intentos válidos, si un intento reciente con un tiempo próximo al previsto se quedó corto y otro tardó más de lo previsto en completarse, Velair aún puede añadir hasta cinco minutos a una anticipación ya prevista.

Por ejemplo, 150 minutos no bastaron para calentar de 16 a 18,5 °C. Con un objetivo de 18,5 °C a las 06:45 y la habitación ya a 17,65 °C, el mismo historial puede dar una anticipación de 80 minutos (05:25) en lugar de 180 (03:45). El resultado depende del historial de la habitación. Si la habitación se enfría más durante la espera, Velair puede recalcular el arranque.

Velair comprueba por separado el confort a la hora programada. La habitación puede alcanzar el objetivo antes de tiempo y volver a enfriarse para las 06:45. Si alcanza el umbral hasta 15 minutos tarde, la muestra parcial sigue siendo parcial. Si faltan lecturas o están desactualizadas, el confort queda sin determinar. Esta comprobación no envía órdenes ni entrena el modelo.

<a id="outdoor-temperature-sensor"></a>

## Sensor de temperatura exterior

El sensor de temperatura exterior es opcional.

Elige **Usar sensor global** para usar la fuente de temperatura de [Ajustes → Sensores exteriores](usage.es.md#outdoor-sensors). También puedes mantener un sensor específico para esta zona o desactivar el contexto exterior. Cambiar la fuente compartida puede afectar a las próximas horas de inicio, incluida la preparación de Regreso a casa. Las observaciones anteriores conservan las lecturas registradas en su momento.

Si está configurado, Velair guarda su valor como contexto local de las observaciones y compara posteriormente las condiciones actuales con observaciones anteriores similares. No consulta servicios meteorológicos, no requiere Internet ni aplica una corrección fija al modelo inicial.

Si el sensor exterior no está disponible al guardar una muestra, Velair guarda la observación sin ese contexto.

<a id="room-assist-interaction"></a>

## Interacción con Room Assist

Por defecto, el Preacondicionamiento adaptativo utiliza `current_temperature` de la entidad de climatización.

Si Room Sensor Assist está activado para ese equipo y hay un sensor de habitación seleccionado, el Preacondicionamiento adaptativo utiliza ese sensor como temperatura efectiva de la habitación para sus decisiones y aprendizaje.

Durante la preparación, Room Assist calcula primero su objetivo base válido habitual; después se añade la compensación temporal. Por ejemplo, un objetivo nominal de calefacción de `21 °C`, una base de Room Assist de `22 °C` y una compensación de calefacción de `2 °C` envían `24 °C` si el equipo lo permite. Room Assist nunca usa esa orden temporal como objetivo de aprendizaje de la habitación. Una compensación positiva configurada mantiene temporalmente activa la dirección de preparación aunque Room Assist haya heredado una fase de histéresis sin demanda. Al alcanzar el umbral original de preparación, vuelven a aplicarse la histéresis normal y el nivel de frenado elegido. Esta prioridad también se mantiene cuando los límites físicos reducen el extra efectivo a cero; configurar cero conserva el comportamiento existente.

Esto resulta útil para válvulas termostáticas o termostatos cuyo sensor integrado está demasiado cerca de un radiador, una salida de aire u otra fuente local de calor. Consulta [Room Assist](room-assist.es.md) para conocer cómo actúa sobre el equipo.

<a id="automation-events"></a>

## Eventos de automatización

Velair utiliza tres eventos `velair_event` para este ciclo:

- `preconditioning_plan_updated` cuando aparece o cambia un plan calculado;
- `preconditioning_plan_cancelled` cuando un plan publicado deja de ser aplicable;
- `preconditioning_observation_recorded` después de guardar una muestra de aprendizaje.

Consulta [Eventos de automatización](automation-events.es.md#preconditioning-plan-updated) para ver las reglas precisas de emisión y ejemplos completos del contenido de los eventos.

Ejemplo de disparador de automatización:

```yaml
trigger:
  - platform: event
    event_type: velair_event
    event_data:
      event: preconditioning_plan_updated
      entity_id: climate.living_room
```

<a id="when-velair-does-nothing"></a>

## Cuándo Velair no actúa

El Preacondicionamiento adaptativo no comienza antes cuando:

- está desactivado para ese equipo;
- el programador no está en modo automático;
- la zona está pausada o tiene un refuerzo;
- el siguiente bloque es `Off`;
- el equipo no admite la dirección necesaria de calefacción o refrigeración;
- la diferencia de temperatura es igual o menor que la Diferencia mínima de temperatura;
- la temperatura necesaria no está disponible o no es numérica.

<a id="lovelace"></a>

## Lovelace

La vista de Preacondicionamiento está disponible como tarjeta Lovelace:

```yaml
type: custom:velair-card
view: preconditioning
entities:
  - climate.living_room
```

La tarjeta Lovelace utiliza la misma configuración del backend que el panel principal de Velair.

<a id="technical-details"></a>

## Detalles técnicos

Los detalles para desarrolladores sobre almacenamiento, algoritmo de aprendizaje, tratamiento de observaciones parciales, ponderación por similitud y salida de la API están en [Funcionamiento interno del preacondicionamiento adaptativo](../developer/adaptive-preconditioning.md).
