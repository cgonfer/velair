<a id="room-assist"></a>

# Room Assist
<!-- velair-docs:start -->
Traducciones: [Original en inglés](room-assist.md) · [Español](room-assist.es.md) · [Français](room-assist.fr.md) · [Deutsch](room-assist.de.md) · [Italiano](room-assist.it.md) · [Nederlands](room-assist.nl.md) · [Polski](room-assist.pl.md) · [Português (Brasil)](room-assist.pt-br.md) · [Português (Portugal)](room-assist.pt-pt.md) · [Русский](room-assist.ru.md) · [Estado de las traducciones](../translation-status.md)

<details>
<summary>Estado de esta traducción</summary>

| Dato | Estado |
| --- | --- |
| Versión de referencia | 1.9.3-beta.9 |
| Última sincronización | 2026-12-06 |
| Revisión lingüística | Traducción asistida por IA |
| Respecto al original | Sin cambios pendientes respecto al original inglés. |

</details>

---
<!-- velair-docs:end -->

Room Assist permite a Velair utilizar un sensor de temperatura de la habitación independiente del equipo gestionado, manteniendo el control sobre la entidad real `climate.*`.

Con un bloque **Solo temperatura**, Room Assist queda suspendido mientras el equipo está apagado. No lo enciende ni restaura un modo HVAC anterior al retirar su corrección previa. Después de un encendido externo, puede asistir usando el modo compatible real sin solicitar un cambio de modo. Actualizar el objetivo programado mientras está apagado sigue dependiendo de la integración del equipo.

Resulta útil para válvulas termostáticas, válvulas de radiador, termostatos de pared o aires acondicionados cuya lectura integrada no representa la temperatura real de la habitación. Por ejemplo, una válvula junto a un radiador puede indicar `22 °C` mientras el sensor de habitación sigue indicando `20.5 °C`.

Todos los cálculos utilizan la unidad de temperatura que Home Assistant asigna a la entidad gestionada. Los ejemplos siguientes usan Celsius para facilitar la lectura, pero los mismos límites de histéresis, corrección con signo, protección del objetivo programado, anchura del intervalo, paso de temperatura y límites físicos se aplican directamente en Fahrenheit. Por ejemplo, una desviación de `4 °F` en la temperatura de la habitación supone una corrección de `4 °F`; no se trata como temperatura absoluta ni se le añade la constante de conversión de Celsius a Fahrenheit.

Room Assist funciona localmente y mediante eventos. Velair no realiza sondeo continuo ni envía datos de sensores fuera de Home Assistant.

<a id="what-it-does"></a>

## Qué hace

Velair conserva el objetivo programado como objetivo real del usuario, pero ajusta temporalmente el objetivo enviado a la entidad de climatización a partir del sensor externo de habitación y la lectura propia del equipo.

El [Apagado del equipo](#equipment-shutdown) opcional permite que esa misma decisión de demanda apague un equipo compatible y restaure su modo programado cuando vuelva la demanda. Está desactivado por defecto.

Para un objetivo único en `heat` o `cool` fijos, una banda muerta distinta de cero crea dos límites de conmutación. Con el frenado **Predeterminado**, Room Assist recuerda hacia qué límite avanza y solo cambia de dirección cuando el sensor externo alcanza el límite opuesto. Así crea un ciclo real de histéresis basado en el sensor externo, en lugar de permitir que el sensor interno del equipo inicie otro ciclo cerca del objetivo central. El Ajuste máximo de control limita la corrección con signo calculada desde el límite activo. Los niveles opcionales de frenado retiran la demanda con más firmeza; **Alto** empieza a retirarla en el objetivo programado, en vez de esperar al límite de conmutación más alejado.

Los objetivos únicos `auto` y `heat_cool` y los intervalos nativos `heat_cool` conservan su comportamiento neutro o de margen del intervalo. Velair no obliga a esos modos a alternar entre calefacción y refrigeración activas mediante un ciclo de histéresis de temperatura única.

La entidad de climatización sigue siendo el actuador. Velair no crea una entidad virtual ni evita el firmware del dispositivo. Si tu termostato o válvula permite vincular directamente un sensor externo, esa opción nativa suele seguir siendo la mejor primera elección.

Para dos consignas en `heat` o `cool` fijo, selecciona primero **Consigna de referencia** para ese equipo y modo en **Ajustes → Equipos y grupos**. Elige **Consigna inferior** o **Consigna superior** según el valor que use realmente tu equipo; Velair no lo deduce de su capacidad de intervalos. El Preacondicionamiento adaptativo comparte esta selección.

Room Assist utiliza el límite elegido como objetivo fijo de calefacción o refrigeración, incluidos el ciclo de histéresis de una consigna y la protección del objetivo programado. Mueve ambas consignas la misma cantidad, conservando su separación. Las dos deben ajustarse al paso y a los límites físicos del equipo, por lo que el otro límite puede restringir la corrección disponible. La información sobre límites físicos sigue disponible en el gráfico y en **Datos técnicos**.

Con **Sin configurar**, los pares de modo fijo se envían sin cambios ni corrección de Room Assist. Los intervalos en `auto` siguen sin admitir asistencia; las bandas nativas `heat_cool` conservan su comportamiento. Se mantienen los ajustes guardados. Cambiar referencia o modo elimina la asistencia obsoleta sin restaurar un objetivo corregido antiguo sobre la nueva intención.

<a id="setup"></a>

## Configuración

1. Abre la pestaña Room Assist.
2. Expande el equipo que quieras configurar.
3. En **Control por sensor de estancia**, elige **Sensor fijo** o **Por horario**, configura la opción elegida y guarda cualquier cambio de modalidad.
4. Activa Control por sensor de estancia.
5. Ajusta la banda muerta de Room Assist para definir los límites inferior y superior de conmutación en calor o frío fijo alrededor de su objetivo único o referencia de intervalo elegida, o el margen neutro para modos automáticos de una consigna y bandas nativas `heat_cool`.
6. Modifica Ajuste máximo de control si el valor predeterminado es insuficiente para esa habitación o menor que la diferencia de consigna que el termostato puede necesitar para dejar de calentar o enfriar.
7. Opcionalmente, elige **Frenado: Moderado** o **Alto** para retirar la demanda con más firmeza. Estos niveles requieren una banda muerta de Room Assist mayor que cero. **Predeterminado** conserva el comportamiento existente.
8. Opcionalmente, configura **Margen mínimo de solicitud** si las correcciones pequeñas no hacen responder al termostato. **Margen mínimo de retirada** lo sigue inicialmente; introduce un valor independiente o elige **Usar margen de solicitud** para restaurar la herencia. Ambos márgenes deben caber dentro del Ajuste máximo de control. Deja la solicitud en `0` y la retirada heredada para conservar el comportamiento existente.
9. Opcionalmente, activa **Limitar consigna al objetivo programado** en calefacción o refrigeración fija. Impide que la consigna asistida final quede por debajo del objetivo de calefacción programado o por encima del de refrigeración. Está desactivado por defecto.
10. Ajusta Retraso de actualización si las actualizaciones de sensores parecen demasiado lentas o frecuentes.
11. Opcionalmente, despliega **Apagado del equipo** y activa **Apagar el equipo al terminar la demanda**. Configura **Tiempo mínimo encendido** y **Tiempo mínimo apagado** para los cambios de modo solicitados; ambos valen `0` segundos por defecto.

Solo se muestra la opción seleccionada. Si **Sensor fijo** ya es la modalidad guardada, cambiar su sensor se guarda inmediatamente. Alternar entre **Sensor fijo** y **Por horario** cambia un borrador: **Guardar** aplica la modalidad y sus ajustes, y **Cancelar** restaura la configuración guardada. Al alternar se conservan el sensor fijo y la programación guardada; no se activan ambos a la vez.


<a id="understand-and-try"></a>
### Entender y probar

Los ajustes se agrupan por finalidad y todos los grupos comienzan contraídos; abre los que necesites. **Cuándo solicitar y retirar** contiene la banda y el frenado. **Respuesta del termostato** contiene ambos márgenes mínimos y el Ajuste máximo de control. **Protección y actualizaciones** contiene el límite de objetivo programado y la demora de actualización. Los grupos cerrados resumen los valores guardados, incluida la herencia de retirada y el límite de objetivo activado. Los controles normales siguen guardando al cambiarlos. Las explicaciones largas están en los botones de ayuda, sin ocupar permanentemente la configuración. **Apagado del equipo** contiene la acción opcional de Apagado y sus tiempos mínimos de modo.

Elige **Entender y probar**, o **Ver efecto** en la ayuda de un campo, para abrir una prueba independiente. El gráfico aparece primero. Las preguntas inferiores explican los ajustes y muestran sus controles; abrir una pregunta no elige valores. La entrada general comienza con las preguntas cerradas; **Ver efecto** abre la correspondiente al campo. Cada pregunta ofrece cómo comparar cambios y sus descripciones explican cada control. Un mensaje informativo encima del gráfico sigue el paso seleccionado sin taparlo. El aviso visible aclara que no se envían órdenes ni se incluye preparación temporal. **Habitación**, **Objetivo**, **Equipo** y **Consigna** conservan los nombres del gráfico en directo. Aquí Consigna es una solicitud calculada de ejemplo, nunca evidencia de entrega. El mensaje distingue esa consigna del equipo de la lectura de habitación donde se retira o reanuda la demanda.

1. Selecciona Calor o Frío fijo para el ejemplo. Se admiten objetivos únicos e intervalos fijos con referencia configurada. Auto y Calor/Frío nativo siguen siendo configurables, pero no se reproducen aquí.
2. Abre una pregunta y edita los valores de prueba. Los controles relacionados aparecen juntos, como margen de solicitud y corrección máxima. Una retirada de cero sigue siendo independiente; **Usar margen de solicitud** restaura la herencia. La comparación compacta junto a los controles mantiene el resultado accesible en móvil. Su explicación sigue el ajuste editado o seleccionado explícitamente; pasar con Tab a otro campo no le atribuye el cambio anterior. Con varios cambios pendientes, Actual/Prueba compara la prueba completa. **Ver dónde cambia** navega por resultados en caché sin cambiar valores ni solicitar otra vista previa. Un ajuste no tiene por qué cambiar cada muestra: el paso, los límites y la fase del dispositivo pueden absorber su efecto.
3. Alterna **Actual** y **Prueba** en el mismo paso. Reproduce, pausa o avanza/retrocede por pasos. La reproducción mueve suavemente el gráfico entre muestras calculadas; la pausa congela toda la transición visible, incluidos marcadores, conectores y tamaños de círculos. La altura reservada impide que las etiquetas solapadas desplacen los controles. El gráfico indica **Ejemplo** y **Consigna**: son solicitudes calculadas, no órdenes entregadas. El paso, los límites físicos y las protecciones pueden absorber un cambio. En pausa, **Consigna** mantiene su nombre e identifica el último valor calculado del equipo con una explicación aparte; no es una orden interpolada. El indicador Habitación muestra la lectura congelada. Editar un ajuste de regulación conserva esa lectura y el tramo de ida o vuelta del ciclo. Ambas variantes recalculan su propio historial de fases a esa temperatura, sin sustituirla por el número de muestra anterior. Cambiar la banda actualiza el rayado y la leyenda aunque el frenado Alto siga retirando en el objetivo.
4. Abre **Datos y detalles del ejemplo** para revisar o editar el objetivo y la lectura interna. Los valores reales disponibles inicializan el ejemplo; se identifican los valores proporcionados cuando faltaba una lectura. Nunca se aplican al horario real ni al modo del equipo. Los detalles del gráfico, los datos técnicos y los accesos a las etapas del ciclo están siempre disponibles. Cambiar modo, objetivo o lectura interna inicia otro ciclo. Los intervalos deben mantener una amplitud positiva que el paso y los límites del equipo permitan entregar. Los valores incompatibles se rechazan sin estrechar silenciosamente la banda. Corrígelos en los datos del ejemplo: se conservan tras un error y el gráfico anterior se identifica como el último ejemplo calculado.
5. Revisa las columnas alineadas **Actual** y **Prueba** de **Cambios por aplicar** y elige **Aplicar cambios** o descarta la prueba. Solo se guardan los ajustes de Room Assist editados. Si cambian la configuración, la titularidad del control, las capacidades o las unidades, actualiza y revisa el ejemplo antes de aplicar. Un fallo conserva el borrador para corregirlo o reintentarlo.

Pulsa fuera del diálogo, usa su botón de cierre, Escape o **Descartar** para salir. Si los ajustes de Room Assist difieren de los guardados, confirma antes de descartarlos; cancelar mantiene la prueba abierta. Los cambios de lecturas ilustrativas, modo del ejemplo o reproducción no requieren confirmación. El diálogo permanece abierto mientras **Aplicar cambios** guarda.

Las lecturas de habitación siguen un recorrido ilustrativo de ida y vuelta; la interna permanece congelada salvo edición. El ejemplo no predice la evolución de la habitación, la inercia térmica ni el tiempo de calentamiento o enfriamiento. Muestra regulación normal sin extra temporal de preparación. Alto usa los pasos ya configurados en Ajustes; su profundidad no es otro ajuste editable de la prueba.

La demora de actualización tiene una secuencia virtual de eventos independiente. La primera lectura abre la ventana de actualización; las siguientes actualizan sus datos sin prolongar el plazo. Velair usa actualmente la menor demora entre los candidatos activos de Room Assist. El ejemplo muestra la demora configurada y efectiva cuando otra zona la reduce. Los segundos virtuales describen esa ventana, no una predicción térmica. Visitar los eventos conserva la posición pausada del ciclo. **Volver al ciclo**, o cerrar la pregunta de demora, recupera esa posición y conserva los ajustes de prueba. La demora cambia los tiempos de actualización, no la banda espacial de control.

Reproducir, pausar y reanudar reutiliza resultados sin solicitar vistas previas. La pausa captura inmediatamente la ilustración, sin sustituirla por una muestra calculada anterior o posterior. Editar un ajuste evalúa la lectura de habitación congelada mediante la vista previa de solo lectura. Los círculos completos cambian suavemente de tamaño cuando coinciden o se separan temperaturas; el gráfico en directo conserva sus marcadores. El movimiento visual no interpola decisiones nuevas: las solicitudes numéricas siguen siendo los valores de las muestras calculadas. La reproducción se pausa al ocultar la página y se detiene al cerrar; con movimiento reducido se puede navegar sin reproducción automática. Navegar explícitamente por las vistas del gráfico libera la ilustración congelada a su muestra calculada. Explorar nunca envía órdenes, guarda configuración, cambia la fase real ni añade observaciones de aprendizaje.

<a id="optional-braking"></a>

### Frenado opcional

El frenado modifica la consigna enviada al equipo y conserva la temperatura programada como objetivo real de la habitación. Está disponible en **Calor** y **Frío** fijos, incluidos los equipos de dos consignas con una consigna de referencia configurada. No modifica los modos automáticos de consigna única ni las bandas nativas `heat_cool`.

**T** es el objetivo programado, **H** la banda muerta de Room Assist y **S** el paso efectivo de consigna del equipo:

| Frenado | Calefacción: retirar demanda | Calefacción: volver a pedir calor | Refrigeración: retirar demanda | Refrigeración: volver a pedir frío |
| --- | --- | --- | --- | --- |
| Predeterminado | Comportamiento existente | Comportamiento existente | Comportamiento existente | Comportamiento existente |
| Moderado | A T + H | A T − H | A T − H | A T + H |
| Alto | A T | A T − H | A T | A T + H |

Durante la retirada de demanda, **Moderado** limita la consigna de calefacción a un máximo de **T − S**, o la de refrigeración a un mínimo de **T + S**. **Alto** utiliza **dos pasos** por defecto. Si el cálculo existente ya retira más demanda, Velair conserva ese resultado más intenso. Son límites fijos mientras el frenado está activo: las actualizaciones del sensor no restan ni suman otro paso cada vez.

Para cambiar la intensidad de Alto en una zona, abre **Ajustes → Equipos y grupos** y configura **Pasos de frenado Alto** para ese equipo o grupo. El ajuste acepta números enteros de `2` a `10` y muestra la diferencia de temperatura equivalente según el paso efectivo de consigna del equipo y su unidad actual. Se guarda de forma independiente por zona y solo se aplica al seleccionar **Alto** en Room Assist. **Predeterminado** y **Moderado** no utilizan este ajuste.

Por ejemplo, `3` pasos de `0.5 °C` equivalen a una diferencia de `1.5 °C`. Tres pasos de `1 °F` equivalen a `3 °F`. El número de pasos no es una temperatura y no cambia al convertir entre Celsius y Fahrenheit; la diferencia equivalente sigue el paso efectivo del equipo. Room Assist conserva su selector y muestra el número configurado y la diferencia equivalente.

Por ejemplo, con un objetivo de calefacción de `20.5 °C`, una banda muerta de `0.5 °C` y un paso del equipo de `0.5 °C`:

- **Moderado** retira demanda a `21 °C`, con una consigna del equipo no superior a `20 °C`.
- **Alto**, con sus dos pasos predeterminados, retira demanda a `20.5 °C`, con una consigna del equipo no superior a `19.5 °C`.
- Con **Pasos de frenado Alto** en `3`, Alto sigue retirando demanda a `20.5 °C`, pero la consigna del equipo no supera `19 °C`.
- Ambos vuelven a pedir calor cuando el sensor externo alcanza `20 °C`.

Cambiar el número de pasos de Alto modifica el límite de consigna, no las temperaturas de retirada o reactivación. En refrigeración, el límite correspondiente se sitúa por encima del objetivo programado en lugar de por debajo. Es un ajuste fijo: no aumenta progresivamente mientras la habitación permanece fuera de la banda.

Antes de retirar demanda, el cálculo de asistencia existente no cambia. El frenado permanece activo hasta alcanzar el límite de reactivación, incluso al cruzar el objetivo central. Si la asistencia se inicia o reinicia con la habitación dentro de su banda, conserva la inicialización prudente existente sin iniciar deliberadamente un ciclo de climatización.

El estado actual muestra las temperaturas efectivas de retirada y reactivación. El gráfico mantiene visible la banda muerta nominal y distingue los umbrales efectivos de frenado. La demanda del suministro compartido sigue la misma fase confirmada.

Desactiva **Apagado del equipo** antes de poner la banda de control a cero. Elige **Predeterminado** antes de poner la banda muerta a cero. El nivel guardado se conserva si el modo o la referencia de temperatura actuales no permiten usarlo, y el estado explica por qué el frenado adicional está inactivo. Las combinaciones guardadas inválidas suspenden el frenado adicional sin modificar silenciosamente la banda muerta.

Las consignas físicas mínima y máxima pueden limitar el frenado disponible. Con dos consignas se mueve el par completo y cualquiera de sus límites puede restringir el desplazamiento. **Datos técnicos** distingue el resultado solicitado y el aplicado, y el gráfico identifica el límite alcanzado.

El frenado reduce la demanda de calor o frío; no confirma que la válvula, el compresor o el termostato se hayan detenido. El control del equipo, sus tiempos mínimos de funcionamiento y la inercia térmica pueden seguir causando sobrepasos. Este ajuste no aprende ciclos ni retira demanda antes del objetivo programado. Valídalo con ciclos reales de calefacción y refrigeración antes de confiar en un nivel para una habitación concreta.

<a id="equipment-shutdown"></a>

### Apagado del equipo

**Apagar el equipo al terminar la demanda** cambia la acción en los límites de conmutación existentes de Room Assist. No crea otra histéresis ni cambia los umbrales de Predeterminado, Moderado o Alto. Sin la opción, la retirada modifica la consigna como antes. Con ella, Room Assist puede enviar `off` y restaurar después el modo **Calor** o **Frío** y el objetivo programados actuales.

Requiere un sensor externo de habitación válido, una banda de control positiva, un bloque explícito de Calor o Frío y un equipo que indique compatibilidad con `off`. Los intervalos de modo fijo usan su **Consigna de referencia** configurada. **Solo temperatura**, **Mantener modo actual**, modos automáticos e intervalos bidireccionales nativos conservan su comportamiento. Los ajustes se conservan cuando un bloque o dispositivo no permite usarlos; el estado indica el motivo de inactividad.

Por ejemplo, con Calor a `21 °C`, banda de `1 °C` y frenado Alto, Room Assist retira demanda a `21 °C` y vuelve a pedir calor a `20 °C`. El Apagado del equipo usa esos mismos límites para solicitar Apagado y Calor. El objetivo de habitación sigue en `21 °C` mientras el equipo está apagado. En refrigeración se invierte la dirección de temperatura.

**Tiempo mínimo encendido** y **Tiempo mínimo apagado** admiten segundos enteros de `0` a `86400`. Ambos valen `0` por defecto, lo que desactiva esa espera. El mínimo encendido solo retrasa el apagado por temperatura; mientras tanto sigue aplicándose la retirada por consigna existente. Un bloque explícito de Apagado o la toma de control manual mantienen su prioridad. El mínimo apagado protege un nuevo arranque automático, incluida la restauración nativa, el Refuerzo y los bloques posteriores. Cambiar un ajuste recalcula la protección restante desde la transición de modo original; no reinicia una cuenta completa con cada lectura.

Si el sensor de habitación deja de estar disponible, Velair suspende esta regulación y restaura el modo y el objetivo programados actuales cuando lo permite la protección de arranque. Tras aceptarse la restauración, el [Control de suministro](shared-climate-supply.es.md#equipment-shutdown) puede volver a usar la consigna y temperatura nativas. Si el equipo oculta su temperatura interna mientras está apagado, el sensor externo aún puede determinar cuándo vuelve la demanda; se restaura el objetivo programado antes de reanudar la corrección normal con lecturas válidas.

Desactivar la opción conserva sus tiempos guardados y cualquier protección de arranque pendiente. Reiniciar Home Assistant respeta el ajuste existente de aplicar el horario activo al arrancar. Velair no guarda un objetivo antiguo ni una fase de histéresis para reproducirlos. Reconstruye la protección de modo a partir del estado disponible y espera el intervalo completo si se desconoce la antigüedad de la transición.

El gráfico conserva los límites de parada y reanudación y añade la acción de apagado/reactivación solicitada, modo, motivo de espera y momento habilitado. Una consigna conservada estando apagado es contexto, no una solicitud de funcionamiento. Los estados de Suministro aparecen separados porque otra habitación puede mantener la fuente compartida encendida. **Entender y probar** muestra la misma acción y una secuencia temporal ilustrativa independiente: las muestras del recorrido de temperatura no implican tiempo transcurrido. Ni el gráfico, ni las llamadas aceptadas, ni los modos comunicados demuestran el funcionamiento físico del compresor o la válvula; los tiempos mínimos protegen las transiciones de modo solicitadas.

Room Assist conmuta el `climate` gestionado, no un interruptor separado. El interruptor de Suministro debe accionar una fuente compartida distinta, no otra vía para apagar el mismo equipo. Consulta [Apagado del equipo y suministro compartido](shared-climate-supply.es.md#equipment-shutdown) para las reglas de coordinación.

Las exportaciones portables usan el modelo **33** para conservar los márgenes independientes de solicitud y retirada, el límite opcional del objetivo programado, los pasos de frenado Alto, el nivel de frenado y las compensaciones de preparación. Las importaciones antiguas compatibles sin número de pasos de Alto usan `2`. Conserva una copia de la versión anterior si necesitas volver a ella; las versiones antiguas de Velair no pueden importar exportaciones del modelo 33. También conservan el Apagado del equipo y sus tiempos. Las importaciones antiguas compatibles sin estos ajustes lo dejan desactivado con ambos mínimos en `0`.

<a id="minimum-control-margin"></a>

### Margen mínimo de control

Algunos termostatos necesitan una diferencia considerable entre su temperatura interna y la consigna para responder. Un sensor montado en el radiador puede medir varios grados más que la habitación mientras el sensor externo aún pide calor. **Margen mínimo de solicitud** pide al menos esa diferencia al solicitar calefacción o refrigeración. **Margen mínimo de retirada** refuerza la corrección opuesta al retirar la demanda. La solicitud vale `0` por defecto; la retirada la sigue hasta introducir un número independiente. El comportamiento predeterminado no cambia, incluidas las actualizaciones desde clientes antiguos.

Estos ajustes tienen funciones distintas:

| Ajuste | Función |
| --- | --- |
| Banda de control de Room Assist | Determina la banda de conmutación o neutra del sensor externo de la habitación. |
| Margen mínimo de solicitud | Refuerza una solicitud respecto a la lectura interna del termostato. |
| Margen mínimo de retirada | Refuerza la retirada; inicialmente sigue el margen de solicitud. |
| Ajuste máximo de control | Limita esa corrección; aumentar solo el máximo no solicita una corrección mayor. |
| Frenado | Cambia los umbrales de retirada de demanda y añade una protección de la consigna programada. |

Ambos márgenes admiten `0–10 °C` (`0–18 °F`) y no pueden superar el Ajuste máximo de control. Si los ajustes son incompatibles, Velair pide aumentar primero el máximo o reducir el margen. No modifica ninguno automáticamente. Los incrementos del campo siguen el paso efectivo de consigna del equipo.

Room Assist comprueba primero su consigna redondeada habitual frente a la lectura interna del equipo. Si la diferencia ya alcanza el mínimo seleccionado en la dirección solicitada y respeta el máximo, conserva la consigna. No añade el mínimo a una corrección ya suficiente.

Con un paso efectivo de `0.5 °C`:

| Lectura interna | Consigna habitual | Mínimo | Resultado antes de protecciones posteriores |
| --- | --- | --- | --- |
| `22 °C` | `23.5 °C` | `0.5 °C` hacia arriba | Conserva `23.5 °C`: la diferencia ya es `1.5 °C`. |
| `22.2 °C` | `22.5 °C` | `0.5 °C` hacia arriba | Usa `23 °C`: `22.5 °C` solo aporta `0.3 °C`. |
| `22.3 °C` | `22 °C` | `0.5 °C` hacia abajo | Usa `21.5 °C`: `22 °C` solo aporta `0.3 °C`. |

Hacia arriba corresponde a pedir calor o retirar refrigeración; hacia abajo, a pedir refrigeración o retirar calor. Se compara la lectura interna tal como se comunica, sin redondearla antes al paso de consigna.

Un mínimo positivo conserva también la protección de corrección máxima existente. Por ejemplo, al retirar calor con lectura interna de `21.4 °C`, una consigna habitual de `20.5 °C` está a `0.9 °C`. Con máximo `0.6 °C` y mínimo `0.1 °C`, usa `21 °C` para respetar el máximo. Un mínimo de cero conserva el cálculo y redondeo anteriores. Ninguno cambia la banda de conmutación de la habitación.

Por ejemplo, configura un objetivo de calefacción de `19.5 °C`, una banda de control de `±0.3 °C`, frenado **Predeterminado** y tanto el margen como el máximo en `10 °C`. Con una lectura interna de `21.5 °C` y un paso de consigna compatible de `0.5 °C`:

| Sensor externo de la habitación | Fase de Room Assist | Consigna solicitada al equipo |
| --- | --- | --- |
| En `19.2 °C` o por debajo | Pedir calor hacia `19.8 °C` | `31.5 °C`: lectura interna + 10 |
| Sube por la banda | Seguir pidiendo calor | Lectura interna actual + 10 |
| Alcanza `19.8 °C` | Retirar la demanda de calor hasta `19.2 °C` | `11.5 °C`: lectura interna − 10 |

La lectura interna puede cambiar, por lo que las solicitudes posteriores usan su valor actual. El objetivo de la habitación sigue siendo `19.5 °C`; las consignas elevadas o reducidas del equipo no amplían la banda de confort. El frenado Moderado o Alto conserva sus propios umbrales de parada y reanudación, y mantiene un resultado existente que retire más demanda.

La refrigeración fija funciona en sentido contrario. Con un objetivo de `24 °C`, banda de `±0.3 °C`, lectura interna de `26 °C` y margen/máximo de `10 °C`, Room Assist solicita `16 °C` mientras se necesita refrigeración y `36 °C` cuando la habitación alcanza `23.7 °C`, antes de aplicar los límites del dispositivo. La refrigeración se reanuda en `24.3 °C`. Con banda cero y sin fase retenida, solo se refuerzan correcciones no nulas; la igualdad permanece neutra.

Los modos automáticos de consigna única y los rangos nativos **Calor/frío** solo refuerzan las solicitudes activas de calefacción o refrigeración. Dentro de la banda neutra de la habitación conservan el mantenimiento existente. Bajar mucho la consigna para detener la calefacción podría, de otro modo, iniciar refrigeración en un equipo bidireccional. En los rangos nativos, ambos límites se desplazan juntos y conservan su separación original. Los pares de modo fijo usan la consigna de referencia configurada; las configuraciones de rango no compatibles siguen sin ser compatibles.

El paso y los límites físicos del equipo pueden impedir alcanzar el margen solicitado. Por ejemplo, con lectura interna de `21.7 °C`, margen/máximo de `10 °C` y una rejilla de `0.5 °C`, no existe una consigna válida exactamente a `10 °C` de distancia. Velair elige una corrección válida dentro del máximo cuando es posible e indica que el paso limita el margen. Con dos consignas, conservar la anchura del rango puede restringir aún más el movimiento. La explicación en directo y **Datos técnicos** identifican un margen activo o limitado.

La protección de la consigna programada, el frenado y las compensaciones temporales de preparación pueden producir un desplazamiento final mayor que el Ajuste máximo de control. Ese ajuste limita la corrección de Room Assist, no cada protección o incremento temporal posterior. Durante la preparación, el margen sigue su dirección actual antes de añadir la compensación.

Esta función solicita una diferencia de consigna. No confirma la apertura física de la válvula, el funcionamiento del compresor ni una parada inmediata. Utiliza el menor margen que funcione con tu equipo y comprueba ciclos reales completos de calefacción o refrigeración.

Configurar la retirada en `0` elimina solo su refuerzo mínimo. La corrección normal con signo y el frenado seleccionado siguen aplicándose. Por ejemplo, con objetivo de calefacción `20 °C`, habitación `21 °C`, equipo `20 °C`, banda cero y frenado Predeterminado, Room Assist aún puede solicitar `19 °C`. En refrigeración, objetivo `24 °C`, habitación `23 °C` y equipo `24 °C` pueden solicitar `25 °C`. Elige **Usar margen de solicitud** para eliminar la personalización en lugar de copiar el valor actual: los cambios futuros de solicitud afectarán también a la retirada.

<a id="optional-scheduled-target-limit"></a>
### Límite opcional del objetivo programado

**Limitar consigna al objetivo programado** añade una protección final a la salida de Room Assist. En calefacción no permite una consigna inferior al objetivo nominal programado; en refrigeración no permite una superior. Los ejemplos anteriores envían por tanto al menos `20 °C` en calefacción y como máximo `24 °C` en refrigeración. Si el objetivo de calefacción no coincide con la rejilla, usa el primer paso válido superior; en refrigeración, el primero inferior. Los intervalos de modo fijo usan la referencia configurada y desplazan ambos límites juntos, conservando su amplitud entregable. Si ningún objetivo válido respeta límites físicos y paso, se muestra el error de entrega existente en lugar de cruzar la frontera.

Esta protección se aplica después de la corrección normal, márgenes mínimos, frenado y extras de preparación. Puede sustituir una consigna de frenado Moderado o Alto, sin cambiar los umbrales de parada/reanudación de la habitación. El Ajuste máximo de control sigue limitando la corrección anterior; la protección final puede superarlo. El gráfico y los datos técnicos muestran la solicitud final y explican una solicitud de frenado interceptada. El extra efectivo de preparación puede absorberse parcial o totalmente; su base más el extra efectivo sigue igualando la solicitud final.

El ajuste se conserva pero queda inactivo en modos automáticos y bandas nativas Calor/Frío, o si Room Assist no es aplicable; su estado explica el motivo. Mantener y Solo temperatura lo usan cuando el modo efectivo es calefacción o refrigeración fija. Los nuevos bloques programados, Perfiles y órdenes explícitas aún pueden cambiar el objetivo nominal. El Control de alimentación compartida sigue usando la demanda y umbrales existentes de la habitación, independientemente de esta protección final de consigna.

<a id="optional-sensor-schedule-beta"></a>

### Programación opcional de sensores (beta)

Room Assist puede utilizar distintas referencias de temperatura durante la semana sin cambiar tus programaciones de temperatura, perfiles ni modos. Elige **Por horario** en **Control por sensor de estancia** para configurarlas. Elige **Sensor fijo** para volver al sensor de estancia fijo.

Elige una referencia predeterminada y añade franjas con días de la semana, horas de inicio y fin y una referencia. Guarda el borrador completo para aplicarlo; Cancelar descarta las ediciones. Las referencias pueden ser sensores de temperatura disponibles en Home Assistant o la temperatura propia del equipo. Fuera de las franjas se aplica la referencia predeterminada. Las franjas pueden cruzar medianoche y pertenecen a los días de inicio seleccionados; se rechazan los solapamientos. La hora de inicio está incluida y la de fin queda excluida. Se utiliza la zona horaria configurada en Home Assistant.

Por ejemplo, elige **Sin corrección de Room Assist** como referencia predeterminada y un sensor del despacho de 08:00 a 17:00, de lunes a viernes. Tus programaciones de temperatura de verano/invierno siguen determinando la temperatura deseada. Durante la jornada laboral, Room Assist calcula las correcciones con el sensor del despacho. Fuera de ese horario, Velair envía la consigna programada normal y el termostato regula con su propia referencia. Esto no cambia el sensor físico que utiliza internamente el firmware del dispositivo.

El único interruptor de Room Assist controla si la asistencia está activada. Apagarlo conserva ambas configuraciones guardadas. Elegir **Sensor fijo** y guardar recupera el sensor de estancia fijo conservado. Si una referencia externa no está disponible, Velair suspende su corrección y utiliza la consigna programada normal cuando tiene el control automático; no elige otra habitación silenciosamente ni reutiliza una lectura antigua. La asistencia se reanuda cuando esa referencia vuelve a ser utilizable.

Los cambios de referencia no quitan el control al ajuste manual, Refuerzo ni las pausas. Cuando se reanuda el control automático, Velair utiliza la referencia válida en ese momento. En los grupos de habitación, la temperatura propia del equipo corresponde a la referencia de temperatura configurada para el grupo.

**Limitación de la beta:** la referencia cambia a su hora exacta programada. El Preacondicionamiento adaptativo no inicia un objetivo anticipado que atraviese un cambio de referencia; vuelve a calcular después de esa transición. Cambiar de habitación no es una solicitud para preparar antes la siguiente habitación. Las observaciones de aprendizaje se relacionan con su fuente de temperatura para que un salto de lectura entre habitaciones no se interprete como calefacción o refrigeración.

Todas las lecturas externas seleccionadas deben estar disponibles de forma independiente en Home Assistant. En Nest, una configuración que utilice la integración oficial para el termostato y otra integración para un sensor remoto necesita pruebas en la instalación. Mantén fija la referencia propia de Nest si pretendes usar la lectura del termostato como referencia estable de una habitación. Velair no selecciona el sensor activo interno de Nest. Un sistema HVAC compartido sigue afectando a todas las habitaciones que abastece; elegir una referencia no crea zonas físicas independientes.

<a id="room-groups"></a>
### Grupos de habitación

Elige el grupo en Room Assist y usa los mismos controles de sensor, habilitación, banda muerta, corrección máxima y actualización. La temperatura propia del grupo procede del miembro elegido en **Grupos de habitación → Referencia de temperatura**; el sensor externo opcional se configura aquí. Deshabilitar o quitar Room Assist devuelve la medición efectiva a ese miembro.

El grupo tiene una configuración y una corrección compartidas, no un controlador independiente por miembro. Velair conserva el objetivo programado y envía la orden asistida según el modo de envío del grupo: todos los miembros por defecto, o el destinatario explícito cuando la instalación ya propaga las órdenes. Las comprobaciones de capacidades, paso y límites se aplican a los destinatarios reales. Los miembros siguen visibles individualmente en Resumen.

Room Sensor Assist no requiere Preacondicionamiento adaptativo. Puede funcionar con bloques programados normales y con bloques que el Preacondicionamiento adaptativo haya iniciado antes.

Un bloque de temperatura con **Mantener modo actual** sigue aplicando su objetivo programado. Room Assist utiliza el modo en el que funciona realmente el equipo; si está apagado, Velair lo inicia en un modo compatible. **Mantener modo actual** no significa «mantener la consigna del termostato sin cambios» en un bloque de temperatura. Un bloque de solo opciones no tiene objetivo, por lo que Room Assist no actúa en él.

Retraso de actualización es la espera que agrupa los cambios de temperatura del sensor de habitación o del equipo antes de recalcular. El valor predeterminado es `20` segundos. Configúralo en `0` para recalcular inmediatamente, o hasta `300` segundos para agrupar actualizaciones frecuentes.

La banda muerta de Room Assist es independiente de la diferencia mínima del Preacondicionamiento adaptativo. Su valor predeterminado es `0.3 °C` o `1 °F`, acepta `0` para desactivarla y puede configurarse en pasos de `0.1` grados hasta `5 °C` o `9 °F`. Guardarla mientras Room Assist está activo actualiza inmediatamente el objetivo asistido.

El gráfico actual dibuja la banda muerta nominal como una franja fina rayada inmediatamente encima del eje de temperatura, con una leyenda correspondiente debajo. Los umbrales efectivos de parada y reanudación proceden del estado de control confirmado, por lo que **Alto** puede detener la demanda en el objetivo mientras sigue visible toda la franja nominal. En los modos automáticos de temperatura única representa el margen neutro. Los intervalos nativos `heat_cool` rayan solo los márgenes exteriores junto a la banda nominal, con una leyenda **Margen exterior**. Una banda muerta cero no dibuja zona rayada; la leyenda muestra el margen cero configurado. Estos indicadores describen límites configurados, no el movimiento del sensor. Ocultar `show_room_assist_deadband` en una tarjeta Lovelace de Room Assist oculta juntos el ajuste, la franja y la leyenda.

Al actualizar desde una versión en la que Room Assist compartía la diferencia mínima del Preacondicionamiento adaptativo, Velair copia una sola vez el valor existente a la nueva banda muerta de Room Assist. Conserva así la anchura configurada previamente, incluido un valor histórico que no se ajuste al nuevo incremento de entrada de 0.1 grados; `heat` y `cool` fijos utilizan entonces ese valor con el ciclo de histéresis descrito abajo. Tras migrar, ambos ajustes son independientes: cambiar uno nunca cambia el otro. Una zona nueva o restablecida utiliza el valor predeterminado correspondiente a la unidad indicado arriba.

<a id="understanding-the-live-status"></a>

## Entender el estado actual

La pestaña Room Assist indica qué puede hacer Velair actualmente para cada equipo gestionado, para que no tengas que deducirlo a partir de la consigna del termostato:

| Estado | Significado |
| --- | --- |
| **Sin configurar** | No se ha seleccionado un sensor externo de habitación. |
| **Desactivado** | Hay un sensor guardado, pero Room Assist está desactivado. |
| **En espera** | Room Assist está activado, pero no hay un bloque de temperatura activo compatible o todavía no hay un cálculo utilizable. |
| **Listo** | Velair tiene las lecturas y el objetivo necesarios para calcular la asistencia, pero aún no ha aplicado un objetivo asistido. |
| **Ajustando** | Velair ha aplicado un objetivo corregido temporal o un intervalo desplazado. |
| **Manteniendo** | Room Assist mantiene neutro un objetivo único automático, mantiene un intervalo nativo `heat_cool` o la protección programada conserva un objetivo del lado seguro. Un ciclo fijo `heat` o `cool` puede permanecer **Ajustando** mientras recorre la banda muerta. |
| **Bloqueado** | Una pausa, Refuerzo, estado Manual u otro estado del programador tiene prioridad sobre Room Assist. |
| **No disponible** | No puede utilizarse actualmente el equipo gestionado o la capacidad de objetivo necesaria. La interfaz muestra el motivo cuando se conoce. |

Cuando Room Assist está activo, Resumen condensa esta información en **Hacia el límite inferior**, **Hacia el límite superior**, **Activo**, **Manteniendo** o **Protección de consigna**, según corresponda, y muestra los valores programados y aplicados. El mínimo o máximo del termostato es distinto de la protección programada: el gráfico etiqueta el límite físico alcanzado, **Datos técnicos** separa los valores solicitados y aplicados, y Home Assistant recibe una notificación persistente hasta que deja de alcanzarse ese límite físico.

<a id="fixed-heating-hysteresis-example"></a>

## Ejemplo de histéresis de calefacción fija

Escenario con frenado **Predeterminado**:

- Bloque programado: `21 °C`, `heat`
- Banda muerta de Room Assist: `±0.3 °C`
- Límite inferior: `20.7 °C`
- Límite superior: `21.3 °C`
- Ajuste máximo de control: `2 °C`
- Paso de temperatura del equipo: `0.1 °C`

El ciclo funciona paso a paso:

1. Los sensores de habitación y del equipo indican `21.0 °C`. Al ser un nuevo ciclo de calefacción fija dentro de la banda, Velair comienza de forma segura **hacia el límite inferior**.
2. El objetivo activo de histéresis es `20.7 °C`. La corrección se calcula desde ese borde, no desde los `21 °C` centrales del horario:

   ```text
   correction = 20.7 - 21.0 = -0.3 °C
   climate target = 21.0 + (-0.3) = 20.7 °C
   ```

   Es un objetivo de calefacción pensado para no solicitar calor, sujeto al paso compatible y los límites físicos del equipo.
3. Si la habitación pasa por `20.9 °C`, Velair mantiene la fase. No solicita calor simplemente por cruzar los `21 °C` centrales del horario.
4. Cuando el sensor externo alcanza `20.7 °C`, Velair cambia **hacia el límite superior** de `21.3 °C`.
5. Supón que la habitación está a `20.7 °C` y el sensor del equipo a `20.5 °C`. La nueva corrección solicita calor:

   ```text
   correction = 21.3 - 20.7 = +0.6 °C
   climate target = 20.5 + 0.6 = 21.1 °C
   ```

6. Velair sigue apuntando al límite superior mientras la habitación pasa por `21.0 °C`. A `21.3 °C`, vuelve hacia `20.7 °C`, aplica una corrección negativa y repite el ciclo.

El objetivo visible del horario permanece en `21 °C`. El objetivo temporal es solo el valor enviado al termostato. Si la corrección calculada supera el Ajuste máximo de control, Velair la limita antes de sumarla a la lectura actual del equipo.

La fase de modo fijo solo existe durante la ejecución. Se inicia otro ciclo al cambiar el bloque, objetivo o modo HVAC, limpiar Room Assist o recargar Velair. Si un ciclo nuevo `heat` comienza con la habitación dentro de la banda, avanza hacia el límite inferior para no solicitar calor inmediatamente.

Cuando esta protección cambia el resultado, el estado actual de Room Assist explica ambos valores. Identifica el objetivo calculado y el conservado realmente por Velair, y Resumen muestra el estado compacto `Protección de consigna`. Es un comportamiento de protección normal, no un error del termostato, por lo que no crea una notificación persistente de Home Assistant. Los límites físicos del termostato siguen identificados en el gráfico y en **Datos técnicos**, con su notificación independiente.

El dispositivo sigue siendo responsable de la protección del compresor, los tiempos mínimos de funcionamiento y su respuesta física. El ciclo de histéresis da a Velair una estrategia de consignas más firme, pero no garantiza el instante exacto en que cambie de estado el relé, válvula o compresor.

<a id="heating-with-a-capped-delta"></a>

## Calefacción con una diferencia limitada

Situación:

- Bloque programado: `25 °C`, `heat`
- Sensor de habitación: `18 °C`
- Temperatura actual del equipo: `17.1 °C`
- Banda muerta de Room Assist: `0 °C` (corrección con signo anterior)
- Ajuste máximo de control: `5 °C`

La diferencia real de la habitación es grande:

```text
25 - 18 = 7 °C
```

Velair limita la diferencia de asistencia al máximo configurado:

```text
assist delta = 5 °C
climate target = 17.1 + 5 = 22.1 °C
```

Con un paso de `0.5 °C`, el objetivo de calefacción se redondea hacia abajo a `22 °C`.

Esto evita que Room Assist envíe objetivos poco realistas al termostato, manteniendo una demanda suficiente para calentar la habitación.

<a id="fixed-cooling-hysteresis-example"></a>

## Ejemplo de histéresis de refrigeración fija

Escenario con frenado **Predeterminado**:

- Bloque programado: `24 °C`, `cool`
- Banda muerta de Room Assist: `±0.5 °C`
- Límite inferior: `23.5 °C`
- Límite superior: `24.5 °C`
- Ajuste máximo de control: `2 °C`
- Paso de temperatura del equipo: `0.5 °C`

La refrigeración es simétrica, pero un ciclo nuevo dentro de la banda comienza de forma segura **hacia el límite superior** para no solicitar refrigeración inmediatamente:

1. Con ambos sensores a `24.0 °C`, el borde activo es `24.5 °C`:

   ```text
   correction = 24.5 - 24.0 = +0.5 °C
   climate target = 24.0 + 0.5 = 24.5 °C
   ```

   Aumentar el objetivo de refrigeración fija reduce la demanda de refrigeración.
2. La fase no cambia mientras la habitación recorre la banda. Cuando el sensor externo alcanza `24.5 °C`, Velair pasa a dirigirse hacia `23.5 °C`.
3. Si la habitación está entonces a `24.5 °C` y el sensor del equipo indica `25.0 °C`:

   ```text
   correction = 23.5 - 24.5 = -1.0 °C
   climate target = 25.0 - 1.0 = 24.0 °C
   ```

   Esto solicita refrigeración.
4. Velair sigue apuntando al borde inferior mientras la habitación pasa por `24.0 °C`. A `23.5 °C`, vuelve hacia `24.5 °C` y repite el ciclo.

El ajuste al paso de temperatura y los límites físicos siguen aplicándose a cada objetivo temporal. El firmware del dispositivo sigue controlando el ciclo real de refrigeración.

<a id="how-legacy-inversion-and-scheduled-protection-work-together"></a>

## Cómo actúan juntas la inversión anterior y la protección programada

La inversión con signo y la protección del objetivo programado resuelven dos aspectos distintos del mismo problema de control. La inversión cambia la dirección de la corrección cuando la habitación cruza el objetivo. La protección programada es el límite final de seguridad cuando esa corrección inversa aún deja el objetivo de un modo fijo en el lado que solicita climatización respecto al horario.

Los ejemplos de refrigeración siguientes utilizan un horario de `22 °C`, una banda muerta de `0 °C`, un paso de temperatura de `0.5 °C` y un Ajuste máximo de control suficiente para no limitar el cálculo. Las columnas «sin inversión» y «antes de la protección» son valores intermedios explicativos; no son modos seleccionables de Room Assist.

| Habitación externa | Lectura del equipo | Sin inversión tras cruzar el objetivo | Resultado con signo antes de la protección | Objetivo final | Motivo |
| --- | --- | --- | --- | --- | --- |
| `24 °C` | `25.1 °C` | No aplicable | `23.5 °C` | `23.5 °C` | La habitación sigue necesitando refrigeración. |
| `21 °C` | `19 °C` | `19 °C` | `20 °C` | `22 °C` | La inversión eleva el objetivo, pero aún solicitaría refrigeración; se aplica el límite inferior programado. |
| `21 °C` | `25 °C` | `25 °C` | `26 °C` | `26 °C` | El objetivo inverso mayor ya está de forma segura por encima del horario, por lo que se conserva. |

La calefacción es simétrica. Con un horario de calefacción de `20 °C`, una lectura externa de `21 °C` y una interna de `24 °C`, el resultado con signo es `23 °C`; la protección aplica en su lugar el límite superior programado de `20 °C`. Si la habitación externa está a `24 °C` y la lectura interna es `21.5 °C`, el resultado inverso más intenso es `17.5 °C`, que ya es seguro y permanece sin cambios.

Cuando la protección del objetivo programado determina la solicitud final sin ajustes posteriores, el gráfico en directo la identifica junto a **Consigna**. Si otro límite cambia la solicitud final, su indicación existente tiene prioridad y la protección anterior sigue explicada en los detalles. Pasa el ratón, enfoca o toca el indicador para ver el valor calculado, la frontera aplicable y el resultado final cuando se conoce. **Explicación** y **Datos técnicos** usan la misma evidencia. La indicación requiere una intervención registrada; coincidir con **Objetivo** no significa que la protección haya cambiado la solicitud.

El ejemplo guiado muestra la misma causa en su gráfico, explicación y comparación compacta. Son solicitudes calculadas, no órdenes entregadas. **Actual** y **Prueba** pueden tener consignas finales idénticas aunque solo una haya sido recortada; la explicación nombra la variante afectada sin atribuir su protección a la otra. En intervalos, los valores intermedios identifican la referencia elegida y la Consigna final conserva el par completo. El frenado mantiene su nombre y los límites posteriores de paso, intervalo, físicos u objetivo opcional se indican aparte, sin atribuir todo el resultado final a la protección anterior.

Esta protección de retirada se distingue de **Limitar consigna al objetivo programado**: el techo habitual de calefacción o suelo de refrigeración impide que una solicitud sin demanda cruce al lado que solicita actividad. El límite opcional impide una consigna de calefacción inferior al Objetivo o una de refrigeración superior. Ninguna explicación confirma que el equipo se haya detenido físicamente.

Por eso la inversión sigue siendo útil incluso con protección programada: puede alejar el objetivo del lado que solicita climatización cuando la lectura del equipo lo permite, mientras la protección cubre los casos en que la lectura interna ha pasado al lado incorrecto.

Con banda muerta distinta de cero, `heat` y `cool` fijos utilizan el ciclo con fase recordada descrito arriba, en lugar de cambiar de dirección en el objetivo central. Una banda muerta de `0` conserva el cálculo con signo anterior: la corrección cambia de signo al cruzar el objetivo programado y no se mantiene una fase de histéresis.

Un objetivo único compatible `auto` o `heat_cool` también conserva el cálculo con signo anterior. Dentro de su banda muerta, Velair utiliza el objetivo compatible más cercano a la lectura del equipo, en lugar de obligarlo a alternar activamente entre calefacción y refrigeración. Un equipo nativo `heat_cool` conserva ambos límites del usuario y recibe el intervalo asistido completo descrito abajo.

<a id="device-hysteresis-and-minimum-run-time"></a>

## Histéresis del dispositivo y tiempo mínimo de funcionamiento

Room Assist controla el objetivo enviado mediante Home Assistant. No puede sustituir la histéresis del firmware, la protección del compresor, el tiempo mínimo de funcionamiento ni la decisión del termostato sobre cuándo una consigna igual a su lectura se considera reposo.

Por ejemplo, un ciclo de calefacción fija que avanza hacia el límite inferior envía un objetivo pensado para reducir la demanda de calefacción hasta que el sensor externo alcance ese borde. Un dispositivo con histéresis interna amplia o tiempo mínimo de funcionamiento puede empezar o seguir calentando temporalmente. Velair no deduce un margen de parada específico sin documentar ni inspecciona `hvac_action` para cambiar su fase.

La protección programada evita que Velair desplace el objetivo al otro lado de la consigna del usuario al variar el sensor interno; no promete una parada inmediata de la climatización. Vincular un sensor externo o calibrarlo directamente en el dispositivo sigue siendo la mejor opción cuando está disponible. Utiliza un bloque `Off` para una parada programada, o activa [Apagado del equipo](#equipment-shutdown) cuando una regulación compatible de Calor/Frío fijo deba enviar una orden explícita de Apagado en su límite de retirada.

El Ajuste máximo de control debe permitir la corrección inversa que pueda necesitar el dispositivo. El editor de Room Assist mantiene esta orientación visible debajo del nombre del ajuste para que no pase inadvertida al configurar. Por ejemplo:

```text
Thermostat stopping gap: 2.5 °C
Maximum assist delta:    2.0 °C  -> may be insufficient
Maximum assist delta:    3.0 °C  -> permits enough inverse correction
```

Con Margen mínimo de control en `0`, configurar `3 °C` no aplica inmediatamente una corrección de `3 °C`. Solo permite que Room Assist alcance ese valor cuando la diferencia de la habitación externa lo requiera.

Este ajuste limita la corrección proporcional, no la consigna final después de proteger el objetivo programado. El frenado opcional refuerza esa protección con su límite de uno o dos pasos; no cambia el Ajuste máximo de control ni aplica todo el máximo en cada actualización. Un [Margen mínimo de control](#minimum-control-margin) distinto de cero puede solicitar una corrección mayor incluso cuando la diferencia de temperatura externa es pequeña.

<a id="why-climate-target-can-differ-from-the-calculation"></a>

### Por qué la Consigna del termostato puede diferir del cálculo

**Consigna** es el objetivo que comunica actualmente la entidad cuando Room Assist está listo o bloqueado. Mientras está ajustando o manteniendo un objetivo único aplicado, muestra en cambio la consigna temporal enviada por Velair. Ninguno de esos valores es el objetivo programado de habitación ni el límite activo de histéresis. Un equipo acepta objetivos según sus propios incrementos, por lo que Velair puede necesitar ajustar la consigna final al paso efectivo publicado, último comunicado, manual o predeterminado.

Por ejemplo, en refrigeración fija, Room Assist puede calcular `23.9 °C` para un equipo que acepta pasos de `0.5 °C`. Velair aplica `24.0 °C`: la refrigeración se ajusta hacia arriba para no enfriar más de lo calculado. La calefacción fija se ajusta hacia abajo y los modos automáticos de temperatura única utilizan el paso más cercano. Expande la etiqueta **Consigna** o abre **Datos técnicos** para consultar el valor mostrado y cualquier información disponible sobre el cálculo, el paso efectivo y el valor aplicado. Si la alineación cambió la consigna confirmada, **Datos técnicos** también muestra el valor anterior a la alineación al paso. Los límites físicos mínimo o máximo y la protección del objetivo programado se indican por separado y no se describen como alineación al paso.

<a id="heatcool-range-example"></a>

## Ejemplo de intervalo de calefacción/refrigeración

Room Assist también admite intervalos nativos `heat_cool`. Trata los objetivos inferior y superior como una única banda de confort y siempre los desplaza juntos, por lo que su separación nunca cambia.

Situación:

- Intervalo programado: `19–24 °C`
- Sensor de habitación: `18 °C`
- Temperatura actual del equipo: `22 °C`
- Ajuste máximo de control: `2 °C`
- Paso de temperatura del equipo: `0.5 °C`

La habitación está `1 °C` por debajo del límite de calefacción. Velair coloca el límite inferior `1 °C` por encima de la lectura del equipo y desplaza el superior la misma cantidad:

```text
applied range = 23–28 °C
```

El equipo indica `22 °C`, por debajo del límite inferior aplicado, y puede solicitar calor. Si la habitación supera después `24 °C`, Velair utiliza el límite superior del mismo modo para solicitar refrigeración. Cuando la habitación entra por primera vez en la banda programada, incluida la banda muerta configurada alrededor de sus límites, Velair coloca la banda aplicada de forma que la lectura del equipo quede dentro. Después mantiene estable esa banda mientras la habitación externa permanezca dentro. No sigue los cambios posteriores del sensor interno, porque esa lectura puede variar precisamente cuando funcionan el compresor, ventilador, válvula o radiador.

El intervalo aplicado siempre se ajusta al paso del equipo y se desplaza como conjunto al alcanzar los límites físicos del objetivo. Velair nunca ajusta Mínimo y Máximo independientemente.

Si un objetivo único o intervalo calculado supera el mínimo o máximo compatible del termostato, Velair aplica el resultado válido más cercano. El gráfico etiqueta el límite alcanzado; **Datos técnicos** muestra el objetivo único o intervalo solicitado y aplicado. Home Assistant también crea una notificación persistente para el límite activo; las actualizaciones repetidas del sensor no crean duplicados y Velair la retira tras recuperarse.

<a id="when-velair-does-nothing"></a>

## Cuándo Velair no actúa

Room Assist requiere un paso efectivo de temperatura válido y positivo. Velair utiliza primero `target_temp_step` publicado por el equipo gestionado. Si falta, el último paso válido comunicado por esa entidad conserva la misma serie de objetivos válidos. Después se utiliza el valor manual alternativo por zona mostrado en Ajustes, con `1` por defecto si no existe ningún valor. Guardar el campo mientras falta el atributo da prioridad a ese valor explícito eliminando la observación recordada; un valor válido comunicado posteriormente vuelve a recordarse. Velair no deduce una relación con otra entidad.

Room Assist no aplica un objetivo asistido cuando:

- no hay un sensor de habitación seleccionado;
- Room Sensor Assist está desactivado;
- el programador no está en modo automático;
- el equipo está pausado o tiene un refuerzo;
- no hay un bloque de temperatura activo;
- el bloque activo es `Off`;
- la temperatura del sensor de habitación o del equipo no está disponible o no es numérica;
- el cambio calculado es menor que el paso de temperatura de la entidad;
- el modo HVAC no puede interpretarse como calefacción o refrigeración.

En estos casos, Velair mantiene o restaura el objetivo programado normal cuando es seguro hacerlo.

<a id="external-adjustments-and-manual-adjustment"></a>

## Ajustes externos y ajuste manual

Con la política predeterminada **Mantener automático**, Room Assist sigue determinando el objetivo y Velair recalcula y aplica de nuevo su objetivo asistido actual tras detectar un cambio externo de consigna o modo HVAC. Con cualquier política manual, Room Assist cede el control cuando el cambio coloca el equipo en **Ajuste manual**. Velair captura el estado externo completo del evento de cambio de estado de Home Assistant, elimina la corrección activa de Room Assist sin restaurar el objetivo programado y conserva la temperatura objetivo única o intervalo nativo `heat_cool` externos. Así evita que Room Assist contrarreste inmediatamente un ajuste desde una tarjeta, mando físico u otro origen externo.

Ejemplo:

```text
Scheduled cooling target: 24 °C
Room Assist temporary target: 26 °C
External adjustment: 23 °C
Result during Manual adjustment: 23 °C
```

Al reanudar la Planificación automática, Velair calcula la intención del horario o Perfil vigente. Room Assist puede calcular entonces una corrección nueva con las lecturas actuales; no recupera su antigua corrección de `26 °C` ni la fase de histéresis de modo fijo. Recargar Velair o Home Assistant produce el mismo reinicio del estado de ejecución: vuelve a calcularse el bloque actual y se elige una fase nueva segura según el modo y lectura de habitación actuales.

Un cambio externo que cumpla las condiciones conserva el control automático o inicia/actualiza el ajuste manual según la política guardada para ese equipo. Consulta [Cambios externos y ajuste manual](manual-control.es.md) para ver políticas, ejemplos de servicios, interacciones con Refuerzos/Perfiles y límites de atribución.

<a id="planned-return"></a>

## Regreso a casa

Durante [Regreso a casa](planned-return.es.md), Room Assist sigue el objetivo temporal de llegada de cada zona cuando empieza a prepararse. No sigue utilizando la temperatura del Modo Ausente ni vuelve a ella cuando cambia un bloque del horario de ausencia. Las demás zonas siguen Ausente hasta que comienza su propia preparación.

Por ejemplo, un objetivo Ausente de 16 grados pasa a un objetivo de llegada de 21 grados cuando esa habitación empieza a prepararse. Room Assist puede ajustar la consigna física para alcanzar 21 grados en el sensor de habitación. El ajuste manual y las pausas explícitas suspenden su intervención para esa zona. Seleccionar explícitamente un Modo/Perfil cancela la preparación anticipada del episodio y mantiene esa selección. El control **Cancelar este regreso** también elimina la preparación; después de confirmar la salida, restaura el Modo y Perfiles anteriores registrados. Consulta los [ejemplos de cancelación](planned-return.es.md#cancelling-a-return-examples).

<a id="adaptive-preconditioning"></a>

## Preacondicionamiento adaptativo

Cuando el Preacondicionamiento adaptativo está activado e inicia anticipadamente un bloque futuro, Room Assist sigue ese objetivo futuro hasta la hora de confort programada.

Esto importa porque la hora actual puede seguir perteneciendo a un bloque anterior. Velair trata el bloque anticipado ya iniciado como objetivo gestionado activo, de modo que Room Assist no vuelve a calcular respecto al bloque anterior.

Cuando Room Sensor Assist está activado, el Preacondicionamiento adaptativo también utiliza el sensor de habitación seleccionado como fuente efectiva de temperatura para sus decisiones y aprendizaje.

Las compensaciones opcionales independientes de calefacción y refrigeración se configuran en Preacondicionamiento. Room Assist calcula el objetivo base a partir del objetivo original de la habitación y después Velair aplica el extra de preparación. Los límites del equipo reducen el extra; las bandas de dos consignas conservan su anchura. Una compensación positiva configurada conserva temporalmente la dirección de preparación hasta el umbral original de la habitación, aunque el extra efectivo sea cero o Room Assist haya heredado una fase sin demanda. Tras ese umbral o el inicio programado, el extra termina y se reanudan la histéresis y el frenado ordinarios. Los intervalos nativos `heat_cool` conservan sus limitaciones existentes de compatibilidad con el frenado.

Room Assist confirma su demanda efectiva de calefacción o refrigeración junto con el objetivo aplicado. Durante la preparación incluye la solicitud temporal y conserva por separado su fase ordinaria de histéresis. Suministro climático compartido sigue esa demanda efectiva mediante su integración existente con Room Assist; no añade otra compensación, histéresis ni regla de preparación. Cuando termina el extra, vuelve la demanda ordinaria de Room Assist. Una orden fallida o sustituida no confirma una solicitud nueva, y una restauración fallida no puede dejar que la preparación retirada solicite suministro indefinidamente. Consulta [Suministro climático compartido](shared-climate-supply.es.md#room-assist).

El gráfico distingue el objetivo nominal de la consigna final de Room Assist más preparación. Su insignia de extra incluye un `0` limitado; **Datos técnicos** separa la base, el extra solicitado, el efectivo y la orden final. Durante la preparación, el umbral **Fin de preparación** tiene un botón de información que explica el margen de llegada configurado. Un objetivo de `21 °C` con margen de llegada `0.1 °C` termina la preparación de calefacción en `20.9 °C`; esto es independiente de la banda de control de Room Assist. Consulta [Compensación temporal de consigna](adaptive-preconditioning.es.md#temporary-setpoint-offset) para ver ejemplos de calefacción, refrigeración y límites físicos.

<a id="automation-events"></a>

## Eventos de automatización

Los eventos de actualización también pueden incluir un objeto `braking` con el nivel configurado y efectivo, la fase activa, las temperaturas efectivas de frenado y reanudación, el límite de consigna y el motivo de inactividad, si existe. Estos campos adicionales describen la política de demanda confirmada, no la actividad física del equipo. Consulta [Actualización de Room Sensor Assist](automation-events.es.md#room-sensor-assist-updated) para ver un ejemplo.

Velair emite el evento estándar de Home Assistant `velair_event`.

Room Assist emite:

- `room_sensor_assist_state_changed`: se activó o desactivó Room Assist.
- `room_sensor_assist_updated`: Velair aplicó un objetivo de climatización asistido temporal.
- `room_sensor_assist_restored`: Velair dejó de gestionar el objetivo asistido temporal y restauró el objetivo programado habitual cuando fue posible.

Consulta [Eventos de automatización](automation-events.es.md#room-sensor-assist-state-changed) para ver los datos completos y todos los motivos de restauración.

Ejemplo de datos del evento:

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

Los cuatro campos de histéresis son opcionales. En los eventos de automatización aparecen para un ciclo fijo de una consigna `heat` o `cool` con banda muerta no nula; faltan para la corrección antigua con banda muerta cero, los modos automáticos de una consigna y todos los intervalos. Los intervalos fijos con referencia configurada muestran su fase de histéresis en el estado de funcionamiento en directo; sus eventos conservan los pares completos de límites y `range_shift`.

Una actualización de intervalo utiliza las bandas programada y aplicada completas, en lugar de campos de temperatura única:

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

Ejemplo de disparador de automatización:

```yaml
trigger:
  - platform: event
    event_type: velair_event
    event_data:
      event: room_sensor_assist_updated
      entity_id: climate.living_room
```

Room Assist también puede controlarse desde automatizaciones con:

- `velair.enable_room_sensor_assist`
- `velair.disable_room_sensor_assist`

<a id="lovelace"></a>

## Lovelace

La vista Room Assist está disponible como tarjeta Lovelace:

```yaml
type: custom:velair-card
view: sensors
entities:
  - climate.living_room
```

El panel lateral y las tarjetas usan el mismo gráfico en directo. Las etiquetas compactas **Habitación**, **Objetivo**, **Equipo** y **Consigna** se conectan verticalmente con sus posiciones de temperatura. Pasa el cursor, enfoca o pulsa una etiqueta para ver los detalles. **Normal** muestra la solicitud actual y el siguiente umbral; **Detallado** añade la diferencia entre habitación y objetivo, el ajuste total y cualquier extra de preparación ya incluido en ese total. Las etiquetas de medida se sitúan sobre sus líneas cuando hay espacio y debajo en caso contrario.

Una flecha continua representa la calefacción o refrigeración solicitada. Una flecha discontinua representa la espera y apunta al umbral de reanudación. Estas flechas describen la demanda de Room Assist, no una tendencia de temperatura medida ni una prueba de que funcione una válvula o compresor. Si no hay demanda aceptada disponible, el gráfico indica esa incertidumbre en lugar de inventar una solicitud o un estado de espera.

La franja rayada inmediatamente encima del eje conserva la banda de control nominal y su leyenda. Una parada efectiva por frenado se marca por separado; la franja no implica que la demanda continúe más allá de esa parada. La etiqueta de consigna identifica el frenado solo cuando su protección ha cambiado realmente la orden aplicada. Para un intervalo nativo `heat_cool`, corchetes separados muestran las bandas completas de objetivo y aplicada, con rayado en los márgenes exteriores de Room Assist. Los límites físicos están etiquetados.

El gráfico muestra la solicitud en su insignia de estado, las lecturas en las etiquetas de temperatura y el umbral de parada o reanudación junto a la flecha. Si falta la lectura de la habitación y no se puede dibujar esa relación, el umbral permanece en la insignia de estado. **Explicación** abre un contexto breve debajo del gráfico: cómo difieren las lecturas de los sensores, por qué un ciclo continúa tras alcanzar el objetivo de confort o qué preparación, frenado o límite del equipo afecta al ajuste. Añade contexto sin repetir las temperaturas, la solicitud ni la ayuda de la banda de control. El gráfico no tiene un resumen independiente repetido debajo.

**Datos técnicos** agrupa las etapas de la consigna del equipo, los límites de control y el origen y momento en la misma zona de detalle. Las lecturas permanecen en el gráfico en lugar de repetirse en otra tabla. Los valores consecutivos calculado, solicitado, anterior al ajuste de paso y aplicado comparten una fila cuando coinciden, conservando los nombres de todas las etapas; los valores distintos se mantienen separados. Las órdenes de intervalo y la información de su consigna de referencia única permanecen diferenciadas. Los valores de parada y reanudación no se repiten como siguiente umbral ni como un límite nominal idéntico, y la dirección del ciclo se muestra sin repetir su temperatura. Siguen disponibles el paso del equipo y las protecciones o límites físicos pertinentes. El extra de preparación tiene su propio grupo, incluidos los valores solicitado y aplicado cuando difieren y un cero limitado. Origen y momento muestra la entidad del sensor y el inicio del bloque con fecha; si no hay fecha, utiliza solo la hora. Los grupos se apilan en paneles y tarjetas estrechos. Solo puede abrirse una vista de detalle a la vez; vuelve a seleccionar su botón o pulsa Escape para cerrarla. Los botones funcionan con teclado y pantalla táctil, y el detalle permanece debajo del gráfico sin cubrir otros controles. Abrir o cerrar un detalle no cambia la solicitud de control. El gráfico se adapta a columnas estrechas sin cambiar la escala de temperatura ni desplazar una lectura de su posición real.

La tarjeta Lovelace de Room Assist también puede ocultar partes individuales si quieres una vista compacta solo para el panel:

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

Las opciones `show_room_assist_*` omitidas tienen el valor predeterminado `true`.

<a id="technical-details"></a>

## Detalles técnicos

Los detalles para desarrolladores sobre campos de almacenamiento, estado de ejecución, cálculo del objetivo asistido, restauración y eventos están en [Funcionamiento interno de Room Assist](../developer/room-assist.md).
