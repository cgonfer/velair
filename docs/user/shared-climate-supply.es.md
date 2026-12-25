<a id="shared-climate-supply"></a>
# Suministro climático compartido
<!-- velair-docs:start -->
Traducciones: [Original en inglés](shared-climate-supply.md) · [Español](shared-climate-supply.es.md) · [Français](shared-climate-supply.fr.md) · [Deutsch](shared-climate-supply.de.md) · [Italiano](shared-climate-supply.it.md) · [Nederlands](shared-climate-supply.nl.md) · [Polski](shared-climate-supply.pl.md) · [Português (Brasil)](shared-climate-supply.pt-br.md) · [Português (Portugal)](shared-climate-supply.pt-pt.md) · [Русский](shared-climate-supply.ru.md) · [Estado de las traducciones](../translation-status.md)

<details>
<summary>Estado de esta traducción</summary>

| Dato | Estado |
| --- | --- |
| Versión de referencia | 1.9.3-beta.19 |
| Última sincronización | 2026-12-24 |
| Revisión lingüística | Traducción asistida por IA |
| Respecto al original | Sin cambios pendientes respecto al original inglés. |

</details>

---
<!-- velair-docs:end -->

El suministro climático compartido controla un `switch` común, por ejemplo, un relé de demanda de caldera, a partir de la demanda de los termostatos asociados. Velair puede estimarla según la temperatura de las habitaciones o usar la actividad que indican los termostatos. Habilita el suministro en **Control de suministro** cuando hayas terminado de configurarlo.

<a id="configure-a-supply"></a>
## Configurar un suministro

Abre **Control de suministro** en el panel de Velair y elige **Añadir suministro**. Selecciona una entrada para editarla junto al listado o debajo en pantallas estrechas. Si no hay suministros, el estado vacío ofrece **Añadir suministro**. El listado **Suministros compartidos** contiene circuitos controlados de calefacción o refrigeración; es independiente de la agrupación general de termostatos.

Usa **Subir** y **Bajar** junto a las alimentaciones guardadas para ordenar esta lista. El selector de alimentación del editor de tarjetas usa el mismo orden. Mover una alimentación guarda su posición independientemente de los cambios pendientes y conserva su configuración de control automático. Consulta [Orden de las bibliotecas](usage.es.md#library-order).

Indica el **Nombre del suministro**, elige un interruptor existente, selecciona la **Función del suministro** (Calefacción o Refrigeración) y los termostatos gestionados que abastece el circuito. Cada interruptor solo puede pertenecer a un suministro. Los interruptores de control de Velair no pueden utilizarse como salidas.

La función describe qué proporciona el equipo compartido. No cambia los modos HVAC de los termostatos: una fuente de calor solo responde a demanda de calefacción y una fuente de frío solo a demanda de refrigeración.

Cada entrada muestra la función, el número de termostatos, el interruptor elegido y el estado guardado del control automático. Edita el nombre, el interruptor y la función directamente en el resumen superior, junto al control de habilitación. Cada ajuste aparece una sola vez; no hay una sección separada de ajustes del suministro. **Estado del interruptor** es el estado observado de la entidad; el resumen del listado describe la configuración guardada. El interruptor de habilitación edita un borrador hasta guardar, por lo que puede estar habilitado sin guardar mientras el estado guardado indica Deshabilitado. La demanda no se evalúa con el control deshabilitado o suspendido. Los botones de información explican estas diferencias, el control exclusivo del interruptor, la función y la temporización sin ampliar el formulario principal.

Usa **Eliminar suministro** (la papelera) en su entrada del listado; la eliminación es un borrador hasta guardar los suministros. Despliega **Opciones de temporización**, **Demanda e histéresis** o **Termostatos asociados** para editar esa parte. La ayuda junto al título abre un resumen y esta guía. Cambiar de suministro conserva los cambios sin guardar. **Guardar suministros**, al pie del editor, aplica el listado editado completo, incluidas las eliminaciones. La acción permanece visible al editar un borrador si el pie queda fuera de la vista. Sigue disponible en el estado vacío tras eliminar el último suministro. Como en Plantillas y Presets, no hay un botón separado para descartar. Salir de la pestaña con cambios solicita confirmación para descartarlos; al regresar se recupera el listado guardado. La navegación espera mientras se guarda o reanuda el control.

Devolver todos los valores editados a sus valores guardados elimina el borrador, permitiendo de nuevo las actualizaciones de configuración y **Reanudar control automático**. Los cambios guardados llegan a otros paneles conectados aunque no cambie la demanda.

Elige la **Fuente de demanda** del suministro en **Demanda e histéresis**.

- **Histéresis** es la opción predeterminada. Velair compara la temperatura de la habitación con la consigna para estimar cuándo solicitar calefacción o refrigeración y cuándo dejar de hacerlo.
- **Actividad del termostato** sigue la actividad de calefacción o refrigeración que indica el termostato. Elige esta opción solo después de comprobar que el termostato indica que está calentando o enfriando con el suministro compartido todavía apagado.

Cada termostato asociado tiene seleccionada por defecto la opción **Usar la fuente de demanda del suministro**. Puedes elegir otra fuente en **Termostatos asociados**. Si un termostato no puede indicar demanda antes de que arranque el suministro, elige **Usar histéresis** en su fila.

Para los termostatos que usan **Histéresis**, elige el comportamiento y las distancias de histéresis del suministro. Cada termostato hereda el comportamiento y puede usar distintos valores numéricos. En la fila de cada termostato seleccionado, **Histéresis del termostato** permite elegir **Usar histéresis del suministro** o **Valores de histéresis personalizados**. Las excepciones numéricas y los límites efectivos aparecen debajo de la fuente de demanda del termostato. Con **Histéresis personalizada**, cada valor puede heredarse de forma independiente. Los valores son diferencias de temperatura en la unidad actual del panel. Si cambias de unidad, Velair convierte estas diferencias como tales. Al cambiar a **Actividad del termostato**, sus valores de histéresis quedan guardados para cuando vuelvas a usarlos.

Los campos numéricos indican los valores no válidos mientras editas. La histéresis debe ser finita y no negativa; dejar una excepción vacía hereda el valor del suministro. No se puede guardar mientras algún suministro tenga números no válidos y el listado señala cuál necesita atención.

Guarda expresamente para aplicar la configuración. Habilitar el suministro da a Velair el control automático exclusivo del interruptor elegido. Evita que otra automatización controle continuamente la misma salida.

Los fallos de guardado aparecen junto a la acción de guardar. Los errores de configuración identifican el suministro, el campo y la corrección; Velair selecciona ese suministro, abre su sección y marca y enfoca el campo. Los errores de Home Assistant o conexión conservan su explicación original sin atribuirlos a un campo ajeno. Los borradores se conservan para corregir y reintentar, incluso tras eliminar el último suministro.

<a id="live-status"></a>
## Estado en directo

Elige **Estado en directo** en la cabecera de detalle de un suministro guardado para abrir su monitor de solo lectura. Usa la configuración guardada aunque el editor tenga cambios pendientes. Los suministros nuevos deben guardarse antes de abrir su monitor.

El resumen muestra el estado del interruptor comunicado por Home Assistant, cuántos termostatos solicitan suministro y el estado del control automático, incluidas las esperas por tiempo mínimo apagado o retardo de apagado. Una solicitud y un interruptor encendido no confirman calefacción, refrigeración, apertura de válvulas ni caudal físicos.

Cuando la demanda se evalúa a partir de la temperatura y hay lecturas, el termostato muestra una línea de temperatura con la lectura actual, la consigna efectiva y los umbrales de inicio y parada. Una banda rayada con el mismo color del tema que Room Assist marca el intervalo entre límites, haya o no solicitud. Si la habitación solicita suministro, una flecha fina de color sobre la línea va desde la lectura actual hacia el límite de parada: naranja para calor y azul para frío. Indica la dirección de temperatura solicitada, no flujo de calor ni funcionamiento físico confirmado. Sin demanda desaparece la flecha y el marcador actual es neutro; la banda estática sigue visible. La temperatura aumenta de izquierda a derecha en calor y frío. Valores y etiquetas siguen visibles sin pasar el cursor, también en móvil. Las lecturas actual y objetivo se centran sobre sus posiciones reales; las etiquetas próximas usan filas distintas. Cada marcador de inicio/parada reúne temperatura y distancia con signo al objetivo, sin necesitar otra tabla de límites.

Las etiquetas destacan el siguiente límite relevante. Durante la demanda, **Termina en** identifica la parada. Antes de que la lectura cruce el umbral de inicio, este es simplemente el **Límite inferior** para calor o **Límite superior** para frío. Tras cruzarlo hacia la banda retenida, **Se reinicia en** identifica el límite del siguiente ciclo. Sin demanda se destaca **Comienza en** y el otro límite usa una etiqueta neutra. Los límites coincidentes comparten un marcador. La demanda desconocida permanece neutra sin suponer una solicitud.

En los termostatos que usan **Actividad del termostato**, la línea de temperatura muestra la lectura actual y la consigna o el intervalo que indica el termostato, cuando están disponibles. Las ondas naranjas señalan una solicitud de calefacción y las azules, una de refrigeración. Si llega una solicitud nueva mientras consultas el monitor, las ondas pulsan una vez y permanecen estáticas hasta que termina la solicitud. Si está activada la reducción de movimiento, siempre permanecen estáticas. El resumen del suministro muestra por separado el estado observado del interruptor y cualquier retardo. Si falta la actividad, la demanda figura como desconocida.

Cuando Room Assist controla la demanda, el monitor identifica su origen y usa su sensor de habitación y límites de control confirmados, sin tratar la consigna corregida del termostato como objetivo ambiente. La pregunta **¿Por qué no se usa la histéresis del suministro?** abre una explicación de su prioridad y los ajustes guardados inactivos. Permanece cerrada hasta seleccionarla y conserva su estado durante las actualizaciones. Las instrucciones normales de inicio/parada no se repiten debajo del gráfico; los datos no disponibles o no evaluados sí tienen explicación. Por ejemplo, un objetivo de 17 °C con límites Room Assist de 16 y 18 °C implica una distancia de inicio de 1 °C por debajo y parada de 1 °C por encima, aunque la distancia de inicio de suministro inactiva sea 0.2 °C. Los intervalos nativos de Room Assist pueden usar un único umbral: los marcadores coincidentes no significan distancia cero al objetivo. Las lecturas ausentes o la demanda sin evaluar se muestran expresamente, sin conservar una solicitud antigua como dato en directo. Los termostatos apagados y los suministros deshabilitados o suspendidos mantienen visibles las lecturas actuales disponibles sin presentar objetivos ni límites no evaluados.

El monitor recibe actualizaciones mientras está abierto y cancela la suscripción al cerrarse. Muestra las últimas lecturas comunicadas a Home Assistant; no aumenta la frecuencia de comunicación de los dispositivos, simula temperaturas ni guarda historial.

<a id="how-estimated-demand-works"></a>
## Cómo funciona la demanda estimada

Los suministros nuevos creados en el panel usan **Parar en la consigna**, con **Histéresis de activación** de **0.3 °C** o **0.54 °F** e **Histéresis de desactivación** cero. Son diferencias equivalentes; las excepciones heredan los valores del suministro salvo que elijas valores personalizados. Los ejemplos siguientes usan otros valores para explicar cada comportamiento.

Cuando la fuente de demanda es **Histéresis**, esta define un umbral de arranque y otro de parada. Entre ambos se conserva la demanda anterior. Todas las comparaciones incluyen el propio umbral. Estos ejemplos usan una consigna de 22 °C:

Los valores de histéresis son diferencias de temperatura respecto a la consigna. La histéresis de activación determina cuándo comienza la demanda. La de desactivación indica cuánto debe rebasarse la consigna, en la dirección de calor o frío, para finalizarla. Parar en la consigna usa cero para desactivación. Simétrica aplica el mismo valor a cada lado; Histéresis personalizada permite ajustar ambos por separado.

| Comportamiento | Valores | Calefacción: arranque / parada | Refrigeración: arranque / parada |
| --- | --- | --- | --- |
| Parar en la consigna (predeterminado) | Histéresis de activación 0.5 °C | ≤21.5 / ≥22 °C | ≥22.5 / ≤22 °C |
| Simétrica | Histéresis simétrica 0.5 °C a cada lado | ≤21.5 / ≥22.5 °C | ≥22.5 / ≤21.5 °C |
| Histéresis personalizada | Histéresis de activación 0.5 °C; Histéresis de desactivación 0.2 °C | ≤21.5 / ≥22.2 °C | ≥22.5 / ≤21.8 °C |

El diagrama de **Demanda e histéresis** se actualiza al editar la función, el comportamiento o las distancias. Usa una consigna de ejemplo identificada, no la consigna actual de un termostato. Las temperaturas aparecen junto a los marcadores de arranque y parada; unas cotas enlazan las distancias de histéresis con la consigna de ejemplo. El eje de temperatura ambiente está identificado y aumenta hacia la derecha. La nota inferior explica que entre arranque y parada continúa una solicitud existente; si no la había, no se inicia. Dentro de los límites se conserva la demanda anterior. La calefacción solicita suministro en el lado frío y la refrigeración en el caliente. El diagrama explica la demanda estimada, sin simular equipos ni retardos. Su consigna de ejemplo es 22 °C o 72 °F. Mientras un valor está vacío, incompleto o no es válido, un diagrama gris sin temperaturas conserva la altura hasta que vuelva a ser válido.

La **Histéresis de activación** es la diferencia de temperatura respecto al objetivo antes de solicitar calor o frío. La **Histéresis de desactivación** es la diferencia más allá del objetivo antes de terminar la solicitud. La **Histéresis simétrica** aplica la misma diferencia a cada lado del objetivo; no es el ancho total de banda. La **Histéresis personalizada** permite ajustar activación y desactivación por separado. Ambas aceptan cero; con ambas a cero, justo en el objetivo no hay demanda. Dentro de la banda tras reiniciar o cambiar objetivo o histéresis, no se supone una demanda nueva. Cambiar de comportamiento conserva las paradas personalizadas, que vuelven a aplicarse al regresar a **Histéresis personalizada**.

**Parar en la consigna** es el punto de partida recomendado para termostatos ordinarios. **Simétrica** e **Histéresis personalizada** son opciones avanzadas: el termostato puede cerrar la válvula o detener el compresor en la consigna antes de alcanzar el umbral de parada situado más allá. La fuente compartida podría seguir solicitada. Estos ajustes estiman la demanda; no cambian los límites del propio termostato ni fuerzan el caudal de calor.

Mantén separados los umbrales de suministros de calor y frío que compartan un termostato con intervalo. Una distancia de parada grande puede mantener la solicitud de calor mientras empieza la de frío o a la inversa. Los suministros agregan demanda de forma independiente; no proporcionan un interbloqueo entre salidas opuestas. Utiliza interbloqueos de equipo adecuados cuando sean necesarios.

Se solicita la fuente cuando al menos un termostato asociado tiene demanda válida. Un termostato apagado o con dirección HVAC incompatible no solicita suministro, salvo una solicitud válida pendiente de [Apagado del equipo](#equipment-shutdown) que pertenezca a Room Assist. Los datos de temperatura ausentes o no disponibles producen demanda desconocida; no conservan indefinidamente una solicitud anterior. Otras habitaciones válidas pueden seguir solicitando suministro. Sin habitaciones con demanda válida, se solicita el apagado tras el retardo configurado.

Se usan los objetivos actuales, incluidos los cambios manuales y los de Preacondicionamiento adaptativo o Regreso a casa. Pausar un horario no deshabilita el control del suministro. Un intervalo válido usa por defecto el límite inferior para calefacción y el superior para refrigeración. Para un intervalo fijo de Calor o Frío con **Consigna de referencia** en **Ajustes → Equipos y grupos**, se usa ese límite y la dirección del modo fijo. Un objetivo ambiguo no solicita suministro.

<a id="how-thermostat-activity-works"></a>
## Cómo funciona la actividad del termostato

En Home Assistant, abre **Herramientas para desarrolladores → Estados** y busca la entidad `climate` del termostato. Comprueba que su atributo `hvac_action` pasa a `heating` para calefacción o a `cooling` para refrigeración cuando el suministro compartido aún está apagado. Haz esta comprobación antes de elegir **Actividad del termostato**. Un termostato que solo indica actividad después de arrancar el suministro necesita otra fuente de demanda para iniciarlo.

Un termostato disponible y en un modo HVAC compatible solicita suministro cuando su actividad coincide con la función del suministro. Un termostato en espera no lo solicita. Si el valor de actividad falta o no se reconoce, la demanda es desconocida y no puede activar el suministro. Velair sigue usando la fuente seleccionada. Para usar la temperatura de ese termostato, elige **Usar histéresis** en su fila. Los demás termostatos con demanda válida pueden seguir solicitando suministro.

Si un grupo de habitación usa **Actividad del termostato**, Velair comprueba el termostato seleccionado para recibir las órdenes o todos los termostatos del grupo, según el ajuste **Envío de órdenes**. Cualquier miembro activo con una actividad compatible puede solicitar suministro. Si ninguno lo solicita y la actividad de alguno es desconocida, la demanda del grupo es desconocida.

<a id="room-assist"></a>
## Room Assist

Un panel informativo azul al principio de **Demanda e histéresis**, antes del selector, explica la prioridad de Room Assist y cuándo se aplica la histéresis del suministro.

Cuando Room Assist controla el objetivo activo de una habitación, el suministro compartido sigue su demanda efectiva confirmada con independencia de la fuente configurada. Durante la regulación ordinaria, la fase `towards_upper` en calefacción fija solicita calor y `towards_lower` en refrigeración fija solicita frío. El control de intervalo nativo sigue su dirección confirmada. Los límites de conmutación de Room Assist siguen siendo los que mandan; la histéresis del suministro y las excepciones de habitación no se aplican por segunda vez.

Durante la preparación anticipada con una compensación de consigna positiva configurada, Room Assist también incluye la solicitud temporal de calefacción o refrigeración de esa preparación en su demanda efectiva. Su fase ordinaria de histéresis se conserva por separado. Por ejemplo, un objetivo de calefacción de `21 °C` con margen de preparación `0.1 °C` puede solicitar calor hasta `20.9 °C`, aunque la fase ordinaria estuviera en reposo. En refrigeración hacia `24 °C` sucede lo equivalente en `24.1 °C`. La consigna temporal del equipo no es un nuevo objetivo de habitación. Cuando termina el extra, Room Assist retoma su demanda ordinaria, que puede detener o continuar la solicitud. El suministro sigue aplicando sus retardos, tiempos mínimos y agregación entre habitaciones existentes, sin una regla de preparación independiente.

Solo se utiliza la intención de control actual confirmada. Un objetivo asistido no válido o pendiente es desconocido hasta disponer de una confirmación válida. Retirar la preparación también invalida su antigua solicitud temporal si falla la restauración del objetivo normal.

El objetivo corregido del termostato no se compara con un sensor externo de habitación. Room Assist puede dejar de solicitar suministro aunque el termostato siga comunicando el mismo objetivo ajustado.

Sin Room Assist, el suministro usa la fuente de demanda configurada. Con **Histéresis**, una compensación de preparación puede cambiar la consigna del termostato que se usa para estimar la demanda. Con **Actividad del termostato**, la solicitud sigue la actividad que indica el termostato durante la preparación.

<a id="equipment-shutdown"></a>

### Apagado del equipo

El [Apagado del equipo](room-assist.es.md#equipment-shutdown) opcional de Room Assist puede mantener un equipo apagado conservando el objetivo y la histéresis actuales de la habitación. El Control de suministro sigue esa misma demanda térmica; no aplica su propia histéresis a la consigna corregida ni interpreta un arranque protegido pendiente como un nuevo objetivo.

Cuando aparece demanda, la **Retardo de encendido** del Suministro empieza inmediatamente, incluso mientras el equipo espera su **Tiempo mínimo apagado**. Ambas esperas transcurren junto con la protección mínima de apagado restante del propio suministro. La fuente solo puede arrancar si la demanda sigue siendo válida y al menos un terminal asociado dispone de un modo encendido compatible y un objetivo disponibles y aceptados. El equipo no espera a que se encienda la fuente para aceptar su propia solicitud de arranque.

Por ejemplo, si quedan `60` segundos de protección del equipo y el Suministro exige `20` segundos de demanda continua, ambas cuentas empiezan con la demanda. La fuente puede arrancar tras `60` segundos, sujeta a la entrega y su propia protección; no se añaden entonces otros `20` segundos. La demanda continua de otra habitación no reinicia ese reloj compartido de confirmación.

Cuando termina la demanda térmica conjunta, la **Retardo de apagado** empieza mientras aún termina el **Tiempo mínimo encendido** de algún equipo. Una fuente ya encendida se retiene hasta el último momento habilitado, sin iniciar otra demora completa tras la retención del equipo. Una retención mínima de encendido, por sí sola, no puede arrancar una fuente apagada. Otras habitaciones pueden mantener la fuente solicitada; un terminal no disponible o una orden de Apagado fallida no pueden retener la demanda indefinidamente.

Las salidas protegen equipos distintos. Sus mínimos de apagado empiezan en sus propias transiciones de modo o interruptor, por lo que las esperas coordinadas no siempre son un único máximo universal. El control automático no acorta una protección válida de una salida física porque otra haya terminado de esperar.

Si se pierde el sensor de habitación, Room Assist devuelve el equipo al modo y la consigna programados cuando lo permite la protección de arranque. El suministro vuelve a usar la fuente de demanda configurada al aceptarse ese restablecimiento. Si sus lecturas no son utilizables, la demanda es desconocida. Si el suministro estaba suspendido manualmente, sigue suspendido durante todo el proceso.

Usa el interruptor para una **fuente compartida distinta**, como un relé de solicitud de caldera. Un interruptor que apaga indirectamente el mismo equipo gestionado crea dos vías de órdenes para un dispositivo y no se admite como segundo actuador de apagado. Velair no puede deducir relaciones físicas arbitrarias entre un interruptor y un equipo. El gráfico de Room Assist separa las solicitudes del equipo y los estados de las fuentes asociadas; una orden aceptada o un estado encendido no prueban flujo de calor, apertura de válvula ni funcionamiento físico del compresor.

<a id="timing-and-manual-control"></a>
## Temporización y control manual

**Retardo de encendido** requiere demanda continua antes de arrancar. Si desaparece o se vuelve desconocida, se reinicia la cuenta. Pertenece al suministro: una habitación puede dejar de solicitar mientras otra continúa sin reiniciarla. **Tiempo mínimo apagado** retrasa el arranque desde que se apaga el interruptor. Cuando aparece demanda, se espera el mayor de estos tiempos: el **tiempo mínimo apagado restante** o el **retardo de encendido completo**. No se suman.

Por ejemplo, con un mínimo apagado de 60 segundos y un retardo de encendido de 20:

- Si lleva un día apagado, la protección terminó: espera solo 20 segundos desde la demanda.
- Si aparece demanda justo después de apagarse, espera 60 segundos, el mayor de los tiempos.
- Si aparece 50 segundos después, quedan 10 de protección: espera 20 desde la demanda y permite arrancar a los 70 segundos del apagado.

La demanda debe mantenerse toda la espera. Estado en directo muestra el tiempo restante y si bloquea la confirmación de demanda o el mínimo apagado. Poner una opción a cero solo desactiva esa espera; la otra sigue aplicándose.

**Retardo de apagado** exige un periodo continuo sin demanda antes de apagar; su retorno cancela el retardo. Los tres ajustes aceptan segundos enteros de 0 a 86 400 y parten de cero. No hay tiempo mínimo encendido forzado que mantenga la fuente activa cuando las válvulas podrían haberse cerrado.

Renombrar un suministro o editar una distancia de parada que no se usa no reinicia su ciclo de demanda ni el retardo de apagado. Al habilitar de nuevo un suministro, se usa la última transición de apagado comunicada para respetar el tiempo mínimo apagado.

Apagar fuera de Velair el interruptor de un suministro habilitado suspende el control automático. Una notificación persistente de Home Assistant y una entrada de Actividad explican que se apagó fuera de Velair y seguirá en pausa hasta reanudar. El motivo también aparece junto a **Reanudar control automático** y en Estado en directo. Las temperaturas disponibles siguen visibles durante la pausa. Usa **Reanudar control automático** para evaluar de nuevo la demanda; reanudar no enciende necesariamente el suministro. Comienza un nuevo retardo de encendido cuando se confirma la demanda y sigue aplicándose el mínimo apagado. La suspensión se guarda entre reinicios. Guardar otros cambios no la elimina. Deshabilitar o eliminar solicita apagar la salida anterior.

Un apagado manual más reciente tiene prioridad frente a un guardado o reanudación ya en curso. Reanuda expresamente otra vez si quieres recuperar el control tras ese apagado. La suspensión manual también permanece guardada durante la migración de unidades de temperatura y el reinicio.

Un interruptor no disponible o una orden fallida aparecen en el suministro. Los intentos de entrega están limitados y no se repiten con cada actualización de sensor. Que Home Assistant acepte una orden no demuestra que el equipo físico haya funcionado.

Los suministros importados quedan deshabilitados y suspendidos. Revisa la salida, las habitaciones y las fuentes de demanda, habilita el suministro, guarda y reanuda expresamente el control automático cuando corresponda. Las copias que incluyen fuentes de demanda configuradas requieren como mínimo el modelo portátil 34. La alineación del paso de temperatura en **Cero** requiere el modelo 35 y el destino **Restaurar configuración anterior** requiere el modelo 36. Las [secciones exportadas](usage.es.md#portability) determinan qué modelo utiliza Velair.

<a id="supply-correction-notices"></a>
## Avisos de corrección del suministro

Si el control automático está activo, Home Assistant informa que el interruptor está encendido y no hay demanda, Velair solicita el apagado tras aplicar el retardo configurado. Si el encendido comunicado no tiene una orden de Velair asociada y Home Assistant informa de una transición a apagado que corresponde a su solicitud, Velair emite un aviso individual. La corrección solo cuenta si el contexto de Home Assistant vincula el apagado comunicado con la solicitud y se sabe que no hay demanda.

Tres correcciones del mismo suministro e interruptor en diez minutos generan un aviso de correcciones repetidas. Los avisos de corrección individual, correcciones repetidas y pausa tienen cada uno su propia notificación y un límite independiente de una cada 15 minutos por suministro e interruptor. Reasignar el interruptor reinicia el recuento de correcciones repetidas. Velair publica una notificación persistente de Home Assistant. Si la integración de Actividad está disponible, también añade una entrada del interruptor en **Actividad**.

Abre el evento de encendido del interruptor en **Actividad** para ver si Home Assistant muestra qué acción o automatización lo inició. Si solo hay un cambio de estado, busca una orden o una actualización de estado en los registros de la integración del dispositivo. Por ejemplo, una integración puede informar que el interruptor se ha apagado nada más recibir la solicitud y volver a indicar que está encendido mientras el relé físico se ha mantenido encendido todo el tiempo. Los avisos describen los estados comunicados y las solicitudes de apagado de Velair. Consulta la respuesta del dispositivo para verificar si el relé llegó a conmutar.

<a id="preconditioning-master-and-performance"></a>
## Maestro de preacondicionamiento y rendimiento

El [Maestro de preacondicionamiento](adaptive-preconditioning.es.md#preconditioning-master) condiciona el inicio de preparación de las habitaciones dependientes. El suministro compartido sigue la demanda de las habitaciones. Una caldera controlada por válvulas TRV no necesita automáticamente un maestro; Velair no crea dependencias entre estos ajustes.

El controlador escucha las entidades configuradas y usa un único trabajador que agrupa actualizaciones y como máximo un temporizador por suministro. No hace sondeo, no guarda muestras de temperatura ni requiere un navegador abierto. Los cambios rutinarios de temperatura sin un cambio relevante del estado de control no difunden una instantánea completa nueva del panel.
