<a id="usage-guide"></a>

# Guía de uso
<!-- velair-docs:start -->
Traducciones: [Original en inglés](usage.md) · [Español](usage.es.md) · [Français](usage.fr.md) · [Deutsch](usage.de.md) · [Italiano](usage.it.md) · [Nederlands](usage.nl.md) · [Polski](usage.pl.md) · [Português (Brasil)](usage.pt-br.md) · [Português (Portugal)](usage.pt-pt.md) · [Русский](usage.ru.md) · [Estado de las traducciones](../translation-status.md)

<details>
<summary>Estado de esta traducción</summary>

| Dato | Estado |
| --- | --- |
| Versión de referencia | 1.9.3-beta.23 |
| Última sincronización | 2026-12-31 |
| Revisión lingüística | Traducción asistida por IA |
| Respecto al original | Sin cambios pendientes respecto al original inglés. |

</details>

---
<!-- velair-docs:end -->

Esta guía explica Velair desde el punto de vista de un usuario de Home Assistant.

Usa [Grupos de habitación](room-groups.es.md) cuando varios equipos controlan la misma habitación. El grupo tiene una programación, asignación de Perfil y modelo de aprendizaje; Resumen sigue mostrando los dispositivos individuales. Configura los miembros en Grupos de habitación y el orden de aparición en Ajustes.

Si varias unidades interiores comparten una unidad exterior que no puede calentar y enfriar a la vez, abre **Ajustes → Compatibilidad HVAC**. Elige **Añadir grupo de compatibilidad**, asigna un nombre único al grupo y selecciona al menos dos equipos gestionados. Cada equipo solo puede pertenecer a un grupo de compatibilidad, aunque la supervisión esté desactivada. Los miembros de un mismo grupo de habitación pueden usar distintas unidades exteriores. La supervisión no modifica las programaciones, los ajustes manuales ni las órdenes enviadas a los equipos.

**Activar supervisión** y **Notificaciones persistentes** están activados por defecto en cada grupo nuevo. Puedes desactivar las notificaciones y crear tus propias automatizaciones con el sensor de [Conflicto de modos HVAC](sensors.es.md#hvac-mode-conflict). Velair puede informar de los modos que detecta Home Assistant, pero no puede evitar que el equipo se bloquee.

La cabecera de **Compatibilidad HVAC** muestra **Conflicto** si algún grupo supervisado tiene modos opuestos. En caso contrario, muestra **No disponible** si falta un sensor o no está disponible, **Desconocido** si las lecturas están incompletas u **OK** si todos los grupos supervisados están libres de conflictos. Se excluyen los grupos desactivados. Si no hay grupos activos, la cabecera no muestra ningún estado.

Despliega la sección para consultar el estado de cada grupo. Selecciona una fila para editar el grupo o usa la papelera para eliminarlo junto con su sensor tras confirmar la acción. Las notificaciones anteriores se conservan en Home Assistant.

<a id="outdoor-sensors"></a>
## Sensores exteriores

Si varias habitaciones usan la misma estación meteorológica, selecciona su sensor de temperatura, su sensor de humedad o ambos en **Ajustes → Sensores exteriores**. Al guardarlos se conservan las selecciones existentes, aunque apunten a la misma entidad.

Elige **Usar sensor global** para cada lectura exterior que quieras compartir en [Confort](comfort.es.md#indoor-vs-outdoor) o para la temperatura exterior en [Preacondicionamiento](adaptive-preconditioning.es.md#outdoor-temperature-sensor). Al cambiar el sensor global solo se actualizan esas selecciones. Si lo quitas, la lectura deja de estar disponible hasta que elijas otra fuente. Para hacer una excepción, elige un sensor concreto en la función correspondiente. La tarjeta del termostato conserva su propia selección para la temperatura exterior.

Para configurar varias habitaciones a la vez, elige **Aplicar a zonas**. Alterna entre **Confort** y **Preacondicionamiento** para seleccionar las lecturas de cada habitación. **Seleccionar todo** incluye todas las lecturas disponibles en la lista actual, incluso las que usan otro sensor local. Desmarca las que quieras mantener como locales. Las que ya usan un sensor global siguen vinculadas y no cuentan como cambios. Revisa el total y el número de sustituciones y pulsa **Aplicar** para guardar las dos listas a la vez.

En un grupo de habitación, Confort se aplica a cada miembro. Si solo algunos miembros usan otros sensores locales, al seleccionar una lectura aparece la opción **Sustituir** por separado. **Seleccionar todo** también la marca. Desmárcala para conservar los sensores locales de esos miembros. El preacondicionamiento se aplica al grupo y omite las zonas con control externo. Todos los interruptores conservan su estado.

<a id="library-order"></a>
## Orden de las bibliotecas

Usa **Subir** y **Bajar** junto a las entradas guardadas para ordenar Perfiles, Modos personalizados, Plantillas, Presets climáticos, Grupos de habitación y alimentaciones compartidas. Los botones aparecen cuando hay al menos dos entradas guardadas visibles; los borradores nuevos no cuentan ni reciben flechas. Están disponibles en móvil, tableta y ordenador. Cada movimiento se guarda inmediatamente, independientemente de los cambios pendientes en el editor. Descartar un borrador conserva el orden guardado.

Los selectores reutilizan el orden de su biblioteca: Configuración activa, Perfiles de los Modos, plantillas y presets de horarios, destinos de Regreso a casa y alimentación del editor de tarjetas. Las opciones integradas conservan sus posiciones. Los Perfiles, Modos personalizados, Plantillas, presets y alimentaciones nuevos aparecen al final; renombrar conserva la posición.

Los Grupos de habitación comparten el orden de unidades de Ajustes. Mover un grupo en su biblioteca cambia el orden relativo de los grupos en otras vistas por unidad y conserva las posiciones de los equipos independientes. Un grupo nuevo ocupa inicialmente la posición de su primer miembro. El orden de miembros dentro del grupo sigue siendo un ajuste independiente.

Velair guarda el orden y lo comparte entre navegadores. Incluye **Ajustes** al exportar e importar una copia para trasladar estas preferencias. Importar solo recursos conserva las preferencias locales de orden compatibles.

<a id="climate-name-display"></a>

## Mostrar nombres de climatización

En **Ajustes** del panel lateral, **Mostrar nombres de climatización** permite elegir cómo se identifican los equipos gestionados en todo Velair. **Nombres actuales (predeterminado)** conserva los nombres que Velair ya muestra, incluidas las combinaciones de nombres de dispositivo y entidad. Las instalaciones existentes mantienen este formato automáticamente.

**Nombres actuales con contexto de área** conserva esos nombres y añade por separado el área efectiva de Home Assistant cuando varios equipos gestionados comparten un nombre. **Nombres de entidad con contexto** utiliza el nombre propio de la entidad, o el del dispositivo si es su entidad principal, y añade contexto separado de Home Assistant cuando se repiten nombres. Para un dispositivo llamado `Test` y una entidad llamada `Test 2`, el formato actual es `Test Test 2`; el formato de entidad es `Test 2`, con contexto de área o dispositivo cuando hace falta. El área propia de una entidad tiene prioridad sobre la de su dispositivo.

Cuando el contexto de área o dispositivo no permite distinguir nombres repetidos, el ID de entidad sigue disponible como referencia. Las opciones de los desplegables nativos muestran el contexto en la misma línea. Los nombres personalizados de las tarjetas y los nombres de los Grupos de habitación mantienen su prioridad. Velair guarda la preferencia y la comparte entre navegadores y tarjetas; cámbiala desde Ajustes del panel lateral. No cambia los nombres ni los ID de las entidades de Home Assistant, sus horarios ni las órdenes de climatización. Las versiones anteriores de Home Assistant conservan sus nombres existentes cuando no hay metadatos de nombres estructurados disponibles.

<a id="sensor-entity-ids"></a>

## ID de entidad de los sensores

Los sensores nuevos de Velair utilizan el ID de entidad del equipo de climatización de origen y la función del sensor como base para sus ID iniciales. Home Assistant aplica sus reglas de nombres y resuelve los ID que ya estén ocupados. Por tanto, los equipos con el mismo nombre visible pueden recibir ID de sensores que permitan distinguirlos. Los nombres de los sensores siguen traduciéndose como antes.

Los sensores existentes conservan sus ID registrados, incluidos los personalizados. Cambiar **Mostrar nombres de climatización**, importar Ajustes o reiniciar no los renombra.

Los administradores pueden abrir **Ajustes → Mantenimiento → Revisar IDs de entidad de los sensores** para revisar los sensores existentes. La revisión muestra el equipo de origen, el ID actual y el propuesto, incluidos los sensores sin sufijo numérico y los sensores de diagnóstico desactivados. No se selecciona nada automáticamente. Selecciona los cambios que quieras y confirma el cambio de ID; también puedes cerrar la revisión sin hacer cambios. Al actualizar la revisión se borran sus selecciones. Una propuesta modificada o desactualizada debe revisarse de nuevo antes de poder aplicarla.

Cambiar un ID de entidad puede requerir actualizar automatizaciones, paneles, plantillas y referencias externas. Revisa esas referencias antes de confirmar; Velair no garantiza que vaya a reescribirlas. Esta operación no cambia los nombres de los sensores, sus identidades internas, los ajustes ni las órdenes de climatización. Si falla un lote, Velair intenta restaurar los ID anteriores e informa de los cambios que permanezcan.

<a id="panel-navigation-and-direct-links"></a>

## Navegación del panel y enlaces directos

**Resumen** siempre está disponible como pestaña. Si no caben todas, desliza la barra horizontalmente. El botón **Más** permanece en la cabecera de Velair y abre un diálogo sobre la sección actual. Pulsa un acceso rápido para ir a su sección y cerrar el diálogo. En navegadores sin diálogos modales, **Más** abre directamente el editor del menú.

Elige **Personalizar menú** para ver el catálogo de secciones y decidir cuáles aparecen en la barra de pestañas y en **Más**. Pulsa la cuadrícula junto a una sección sin pestaña para añadirla a **Más**. La cuadrícula rellena indica que el acceso está incluido. Vuelve a pulsarla para quitarlo. La chincheta permite **Mostrar como pestaña** u **Ocultar pestaña**. Si está rellena, la sección tiene pestaña. Al abrir el editor por primera vez en el móvil, verás una indicación sobre las chinchetas. Si la nueva pestaña queda fuera de vista, Velair confirma que se ha añadido.

En Planificación y Plantillas, la flecha junto a la chincheta abre un menú para mostrar una de las secciones, las dos juntas o ninguna. Una marca de verificación indica qué secciones están disponibles desde las pestañas. Si muestras las dos juntas, usa **Al abrir la pestaña** para elegir cuál se abre primero. Puedes abrir cualquiera de las dos directamente desde el editor del menú.

Las preferencias de navegación se guardan para tu cuenta de Home Assistant en esa instalación. Al actualizar, Velair conserva las pestañas, su orden y su aspecto. La primera vez que actualizas a una versión con pestañas personalizables, Velair muestra Planificación y añade pestañas para las funciones que ya tienes configuradas. Las cuentas nuevas empiezan con Planificación. Puedes ocultar todas las pestañas opcionales.

Al principio, **Más** incluye todas las secciones sin pestaña. Las listas cortas muestran los accesos directamente. Las largas los agrupan por categorías, como en el catálogo. Por ejemplo, si solo muestras **Planificaciones predeterminadas** en la barra, **Planificaciones de Perfiles** aparece en **Más**. La pestaña combinada **Planificación y Perfiles** cubre ambas. Velair guarda tu selección de accesos aunque dejes la lista vacía. **Personalizar menú** siempre está disponible en el diálogo. Si fijas un acceso seleccionado como pestaña, desaparece de **Más** mientras esté accesible desde la barra. Al quitar la pestaña, vuelve a aparecer.

En el editor del menú, pulsa **Personalizar Más…** para ordenar los accesos o cambiar el botón de la cabecera. **Automático** sigue el orden del catálogo y agrupa las listas largas por categorías. Con **Personalizado**, usa las flechas para ordenar una lista sin categorías. Al volver a **Automático**, se conserva el orden personalizado. En **Formato del botón**, compara **Icono y texto** y **Solo icono** en la vista previa de la cabecera. Los cambios se guardan al momento en tu cuenta y se conserva la selección de accesos.

En el editor del menú, pulsa **Personalizar pestañas…** y elige **Icono y texto**, **Solo icono** o **Solo texto** para cada pestaña visible, incluida **Resumen**. Usa **Subir** o **Bajar** para ordenarlas. Cada cambio se guarda al momento. Cuando muestras una pestaña, se añade al final. Si la ocultas, las demás conservan su orden. Si cambias un grupo de mostrar una sección a mostrar las dos, o al revés, mantiene su posición.

**Restablecer pestañas** muestra una vista previa antes de confirmar el cambio. Recupera **Resumen** y **Planificación** y restablece el orden, el formato y la sección que se abre primero en cada grupo. Conserva los accesos que elegiste para **Más**. Puedes volver al editor que tenías abierto y continuar con tu borrador.

Si Velair te ofrece una introducción al actualizar, puedes cerrarla y volver a abrirla desde **Cambios en el menú**. **Revisar pestañas** abre el editor del menú y completa la introducción. Si marcas **No volver a mostrar** antes de pulsar **Saltar**, se descarta para tu cuenta.

El panel lateral actualiza la URL al abrir una sección, cambiar de subsección o abrir el editor del menú. Abrir o cerrar **Más** conserva la URL actual. Al actualizar la página o abrir una URL copiada, se recupera esa sección. Los botones Atrás y Adelante del navegador también siguen esta navegación.

| Sección | Ruta |
| --- | --- |
| Resumen | `/velair` |
| Editor del menú | `/velair/more` |
| Planificación: Predeterminados | `/velair/schedules/default` |
| Planificación: Perfiles | `/velair/schedules/profiles` |
| Modos | `/velair/modes` |
| Plantillas: Plantillas | `/velair/templates/templates` |
| Plantillas: Presets climáticos | `/velair/templates/presets` |
| [Control de suministro](shared-climate-supply.es.md) | `/velair/supply-control` |
| [Grupos de habitación](room-groups.es.md) | `/velair/room-groups` |
| Sensores | `/velair/sensors` |
| Confort | `/velair/comfort` |
| Preacondicionamiento | `/velair/preconditioning` |
| Regreso a casa | `/velair/planned-return` |
| Diagnóstico | `/velair/diagnostics` |
| Ajustes | `/velair/settings` |

Utiliza estas rutas en las acciones de navegación de los paneles de Home Assistant, o añádelas a la dirección de tu Home Assistant para crear un enlace completo. Abrir un enlace selecciona una sección; no activa un Modo ni cambia los ajustes de climatización.

Por ejemplo, un botón del panel puede abrir la biblioteca de presets climáticos:

```yaml
type: button
name: Velair climate presets
icon: mdi:thermometer-lines
tap_action:
  action: navigate
  navigation_path: /velair/templates/presets
```

Cambia `navigation_path` por cualquier ruta de la tabla. Esto utiliza la [acción de navegación estándar de los paneles](https://www.home-assistant.io/dashboards/actions/) de Home Assistant. Para un marcador o un enlace desde otra aplicación, utiliza la dirección de tu Home Assistant seguida de la ruta, por ejemplo `https://your-home-assistant.example/velair/schedules/profiles`.

`/velair/schedules` abre Predeterminados y `/velair/templates` abre Plantillas. `/velair/preconditioning` abre Preacondicionamiento y `/velair/planned-return` abre la pestaña independiente Regreso a casa. Los antiguos enlaces de subsección abren su pestaña correspondiente. `/velair/overview` abre Resumen, y la ruta antigua `/velair/profiles` abre Modos. Una subsección desconocida abre la subsección predeterminada de su pestaña; una pestaña desconocida abre Resumen. Estas rutas se normalizan sin añadir una entrada al historial.

Los enlaces no conservan la selección de un climatizador, día de la semana, Perfil, plantilla o preset concreto. Los cambios sin guardar no se recuperan al actualizar la página. Las confirmaciones existentes para descartar cambios se aplican cuando la navegación descartaría modificaciones sin guardar; cancelar mantiene la sección y la URL actuales. Las tarjetas Lovelace opcionales conservan las URL de sus paneles.

Mientras el panel lateral está abierto, sus pestañas comparten los últimos datos confirmados del backend. Tras la primera carga, cambiar de pestaña no repite esa carga inicial. Las actualizaciones continúan durante la navegación y siguen aplicándose las confirmaciones existentes para los cambios sin guardar. Actualizar la página vuelve a cargar los datos y no recupera borradores. Las tarjetas Lovelace opcionales utilizan una sesión separada de la del panel. Las tarjetas cargadas en la misma conexión de Home Assistant comparten la carga inicial de datos y las actualizaciones en directo, pero mantienen sus propios controles y cambios sin guardar. Lovelace puede conservar las tarjetas cargadas cuando visitas otra vista del panel, permitiéndote volver sin cargarlas de nuevo. La sesión compartida se cierra cuando se retira la última tarjeta; actualizar la página inicia una carga nueva. No se necesitan cambios en YAML.

<a id="help-and-documentation"></a>

## Ayuda y documentación

Abre **Ajustes → Ayuda y comunidad** para consultar la documentación, comunicar un problema en GitHub Issues o compartir preguntas y sugerencias en Discussions. Utiliza el icono de ayuda junto al encabezado de una sección o a la derecha de una opción de submenú para abrir una explicación breve y un enlace **Abrir guía**. Abrir la ayuda de un submenú no lo selecciona ni modifica tus cambios. La explicación y la guía corresponden a esa opción, incluso cuando no es la sección activa. En Ajustes, el icono de ayuda de **Ajustes externos** también ofrece su guía. Los iconos de ayuda utilizan el mismo símbolo de interrogación y se resaltan al pasar el puntero; los iconos de información siguen ofreciendo explicaciones breves sobre campos. Cierra el diálogo de ayuda con su botón de cierre, Escape o un clic fuera de él; el foco del teclado vuelve al icono de ayuda.

Las explicaciones breves siguen disponibles dentro de Velair en todos los idiomas admitidos por la interfaz, incluso sin conexión a Internet. Los enlaces a las guías utilizan tu idioma de Home Assistant cuando existe una traducción y recurren al inglés de forma independiente para cada guía. El enlace solo indica **En inglés** cuando se utiliza ese idioma por falta de traducción. Las guías traducidas muestran su estado de sincronización con el original y de revisión lingüística, con un enlace al original inglés cuando hay cambios pendientes. Las compilaciones publicadas abren la documentación de la etiqueta de versión correspondiente; las compilaciones de desarrollo abren la documentación actual de `main`. Los enlaces de documentación y comunidad abren GitHub en una pestaña nueva y solo requieren Internet al abrirlos; no suben automáticamente diagnósticos ni configuración local.

<a id="concepts"></a>

## Conceptos

Velair gestiona horarios para las entidades `climate.*` seleccionadas durante la configuración de la integración. Cada entidad seleccionada es una zona de climatización gestionada.

Un horario está formado por bloques de los días de la semana. Un bloque comienza a una hora concreta y puede:

- establecer una temperatura objetivo, opcionalmente con un modo HVAC y opciones de climatización compatibles, como modo de ventilador, modo preset, oscilación, oscilación horizontal o humedad objetivo;
- establecer una o varias opciones de climatización compatibles sin enviar una temperatura objetivo ni cambiar el modo HVAC;
- cambiar únicamente el modo HVAC y dejar el objetivo bajo el control del dispositivo;
- apagar la entidad de climatización.

Un bloque permanece activo hasta que comienza el siguiente bloque del horario semanal. Esto incluye la medianoche y los días vacíos: antes del primer bloque de un día, Velair mantiene el bloque más reciente de un día anterior. La línea temporal muestra por separado este periodo heredado para que quede claro dónde se configuró originalmente el bloque.

<a id="external-adjustments-and-manual-adjustment"></a>

## Ajustes externos y ajuste manual

Cada zona puede elegir qué hace Velair cuando su modo HVAC o consigna cambia fuera de Velair, por ejemplo desde una tarjeta de climatización de Home Assistant, un mando infrarrojo u otra automatización. Configura **Ajustes externos** en la fila de cada climatizador gestionado en **Ajustes**:

- **Mantener automático** es la opción predeterminada y vuelve a aplicar la intención actual de Velair.
- **Hasta el próximo bloque** respeta el ajuste hasta que comienza el siguiente bloque efectivo.
- **Durante un tiempo** reanuda tras el número de minutos configurado.
- **Hasta reanudar** espera una acción explícita.

Mientras cede el control, Resumen selecciona **Ajuste manual** en su control permanente Automático/Manual. Esto no es el Modo **Manual** de Velair: el Modo Manual describe cómo se seleccionaron los Perfiles, mientras que Ajuste manual describe quién controla actualmente un climatizador. Reanudar vuelve a aplicar el horario del Perfil activo, el horario Predeterminado u otra intención actual del planificador. Los demás motivos de pausa independientes siguen vigentes.

Resumen selecciona **Planificación automática** mientras Velair controla el climatizador. Selecciona **Ajuste manual** para mantener el estado actual sin cambiar primero el dispositivo; se utiliza la política manual ya guardada en Ajustes. Si está guardado **Mantener automático**, una acción manual explícita permanece en Manual hasta reanudar, sin cambiar ese ajuste. Para capturar el estado actual de calefacción, refrigeración, apagado o rango nativo con la política guardada, llama a `velair.enter_manual_adjustment` indicando solo el ID de la entidad de climatización.

Con **Mantener automático**, Room Assist recalcula y vuelve a aplicar su objetivo que determina Velair. Con una política manual, cede el control sin restaurar su corrección programada. Se admiten objetivos escalares y rangos nativos.

La guía completa explica los límites de detección, cada política, los ajustes repetidos, Perfiles y Modos, la prioridad de Refuerzo y las pausas, el comportamiento tras reiniciar, el YAML exacto de servicios y eventos, y líneas temporales de casos reales paso a paso. Consulta [Cambios externos y ajuste manual](manual-control.es.md).

Velair calcula los próximos eventos en el backend y programa callbacks precisos de una sola ejecución mediante Home Assistant. El frontend se suscribe a las actualizaciones del backend por WebSocket, por lo que no necesita consultas continuas.

Durante un episodio de Regreso a casa, Overview muestra un resumen compacto del hogar con origen semanal o puntual, proceso actual y hora de confirmación o llegada aplicable. Utiliza el fondo habitual de tarjeta del tema, con un borde violeta discreto y el icono principal de regreso; los demás iconos conservan el color del texto que los rodea. Un regreso futuro aceptado añade recuentos de preparación con iconos y ayuda con ratón, teclado y toque. Las salidas confirmadas muestran una línea temporal compacta de solo lectura con horas y Modos de salida/llegada, junto al resumen si cabe o debajo en contenedores estrechos. Su botón de navegación abre la pestaña Regreso a casa; el resumen no duplica los controles de salida. Una incidencia puede seguir visible aunque no haya ninguna salida en curso.

Cada climatizador afectado muestra una señal violeta de Regreso a casa cuando el backend indica que el modo de ausencia o la preparación de llegada tienen actualmente el control. Su estado operativo habitual y la información de Perfil y Room Assist siguen visibles. Las horas futuras de preparación son previsiones, no una señal de control activo. El control manual, Refuerzo, las pausas independientes, la programación detenida y la ejecución externa conservan su prioridad. Un climatizador que simplemente mantiene la programación Predeterminada bajo un Modo de ausencia personalizado no adquiere una señal de ausencia. El indicador describe la intención de control, no demuestra que una orden se haya entregado correctamente ni que la habitación haya alcanzado su objetivo.

La información de preparación del regreso está separada del indicador de autoridad de control: cada equipo puede mostrar su estado de espera, preparación, objetivo alcanzado, suspensión, no disponible o solo llegada, el inicio estimado, objetivo de llegada y motivo pertinente aunque aún siga Ausente. Las estimaciones que faltan no se sustituyen por horas inventadas. Los regresos inactivos no conservan una vista previa de preparación futura.

En **Ajustes → Equipos y grupos**, las filas aparecen contraídas al principio. Pulsa varios nombres para ver sus ajustes a la vez o usa **Desplegar todos** y **Contraer todos**. **Pasos de frenado Alto** aparece si Room Assist está activado en esa zona. Pulsa **Reordenar** para arrastrar las filas desde el asa o moverlas con las flechas. Velair guarda cada movimiento. Al pulsar **Hecho**, vuelven a desplegarse las filas que tenías abiertas.

Si tu centralita pone las órdenes en cola, despliega la zona y desactiva **Reintentos automáticos de entrega** en **Comportamiento**. La opción está activada por defecto en las zonas con control local. Los miembros de un grupo de habitación comparten el ajuste. Velair sigue comprobando la confirmación y muestra el resultado en [Diagnóstico](diagnostics.es.md). Consulta [Entrega resiliente de órdenes de climatización](resilient-climate-delivery.es.md) para saber qué ocurre al reconectar.

Cuando un climatizador gestionado no publica `target_temp_step`, su fila en **Ajustes** muestra **Paso de temperatura**. Velair utiliza `1` por defecto y permite indicar el paso positivo real del dispositivo. Velair recuerda el último paso válido comunicado por Home Assistant, por lo que una entidad que deja de publicarlo no invalida los objetivos decimales existentes. Un paso publicado actualmente siempre tiene prioridad. Guardar un valor manual mientras falta el atributo sustituye al valor recordado como alternativa. Si la entidad vuelve a publicar un paso, Velair recuerda esa nueva cuadrícula aunque la alternativa manual siga almacenada.

Si el termostato admite 68 °F pero Velair lo cambia a 68,1 °F, pulsa **Comparar ejemplos** en **Alineación del paso de temperatura** en **Ajustes → Equipos y grupos**. **Mínimo del dispositivo** mantiene el comportamiento anterior. **Cero** utiliza múltiplos del mismo paso. El selector solo aparece si las opciones dan resultados distintos. Consulta [Alineación del paso de temperatura](temperature-units.es.md#temperature-step-alignment).

La sección **Diagnóstico** del panel ofrece una instantánea de solo lectura del planificador y de cada zona, un historial limitado que solo existe durante la ejecución y un informe JSON anonimizado para adjuntarlo a incidencias. No añade consultas periódicas ni depende de Recorder. En escritorio, las columnas del registro pueden redimensionarse durante la sesión actual; sus anchos se restablecen al recargar el panel y nunca se guardan. En móvil, los mismos eventos utilizan un diseño compacto y adaptable en lugar de controles de redimensionamiento.

Diagnóstico también muestra el estado de Regreso a casa del hogar y la participación efectiva del climatizador seleccionado, su estimación de preparación y cualquier motivo de suspensión. Una rutina semanal desactivada es independiente de la disponibilidad de regresos puntuales. La categoría **Regreso planificado** del historial registra la planificación aceptada, la confirmación, la salida, los ajustes de llegada, los inicios de preparación, la finalización, la cancelación y los errores. Comparte el límite existente de 100 eventos y se borra al reiniciar; las preferencias de categorías permanecen guardadas. Actualizar cualquiera de las vistas no añade entradas al historial. Los informes incluyen este contexto, eliminando los identificadores de Modos y Perfiles incluso cuando se incluyen explícitamente los ID de entidades.

<a id="home-assistant-entities"></a>

## Entidades de Home Assistant

Velair crea entidades persistentes de Home Assistant que complementan sus eventos transitorios de automatización:

- **Próximo evento programado** es un sensor de fecha y hora para la primera acción pendiente de Velair. Sus atributos incluyen todos los eventos que comparten esa hora, la hora de aplicación calculada y la hora objetivo original cuando Anticipación adaptativa adelanta el inicio de un bloque.
- **Estado del planificador** describe si Velair está inactivo, programado, bajo una anulación o pausado. Sus atributos incluyen el modo global y el vencimiento de la pausa. Los detalles de próximos eventos y anulaciones por zona permanecen en sus sensores específicos para evitar duplicar el historial de Recorder.
- **Estado de diagnóstico** es un sensor de enumeración diagnóstica con estados `ok`, `warning` y `error`. Solo expone atributos compactos: estado del planificador, recuentos de equipos sin problemas, con advertencias o con errores, recuentos de problemas y códigos de problemas activos. Así, el estado actual está disponible para paneles y automatizaciones activadas por cambios de estado sin exponer texto de excepciones.
- **Temperatura objetivo activa** se crea una vez por climatizador gestionado. Expone el objetivo que Velair gestiona actualmente, incluidos los Refuerzos y los bloques ya iniciados por Anticipación adaptativa. Su unidad sigue la de esa entidad de climatización. Para un rango nativo, su estado escalar no está disponible porque no existe un único valor correcto; utiliza los atributos `target_temp_low` y `target_temp_high`.
- **Programación de zona** sigue el horario semanal durante las pausas, los ajustes manuales y el Refuerzo. Puedes usar [el bloque actual y el siguiente cambio](sensors.es.md#zone-schedule) en un panel o un controlador independiente.
- **Estado ambiental** se crea una vez por climatizador gestionado. Expone estados legibles como confortable, frío, húmedo o caluroso y húmedo. Mantiene la calidad de los datos y los ID de las entidades de origen como atributos compactos sin copiar las lecturas originales de temperatura o humedad.
- **Oportunidad de ventilación** se crea una vez por climatizador gestionado. Expone una enumeración conservadora y observacional que describe si el aire exterior puede acercar la habitación a su zona de Confort configurada. No abre ventanas ni controla el climatizador.
- **Calidad del aire** se crea una vez por climatizador gestionado y conserva la evaluación independiente de CO2: buena, elevada, mala, no disponible o no supervisada.
- **Anulación de zona** muestra si ese climatizador no tiene actualmente ninguna anulación, tiene un Refuerzo activo o una pausa de zona activa.
- **Control de zona** se crea una vez por climatizador gestionado y expone si el control local es `automatic`, hay un Ajuste manual activo o un proveedor de horarios externo controla la ejecución física. Sus atributos proporcionan el contexto actual del planificador, Perfil, Modo y ajuste manual. Una excepción de Perfil explícita añade `profile_override: true`.
- **Diagnóstico de entrega de zona** se crea una vez por climatizador gestionado como sensor diagnóstico desactivado por defecto. Expone el último resultado de entrega climática, que solo existe durante la ejecución, y el último objetivo cuya secuencia completa de servicios aceptó Home Assistant, sin texto de errores ni afirmaciones sobre lo que hizo el dispositivo físico.
- **Inicio de preparación** es un sensor de fecha y hora que contiene el inicio calculado del próximo bloque adelantado o del que está activo. Sus atributos incluyen la hora objetivo programada, el adelanto, la dirección, el origen del modelo, la temperatura objetivo y el modo HVAC.
- **Room Assist** expone el estado actual de ejecución de Room Assist y un contexto compacto del objetivo, sin duplicar las lecturas originales de la habitación y del climatizador.
- **Planificación automática** y **Modo** son las entidades que permiten modificar el control de Velair. Desactivar Planificación automática detiene indefinidamente la programación; activarla reanuda el horario activo. Seleccionar un Modo personalizado activa sus Perfiles asignados, mientras que **Predeterminado** vacía el conjunto activo. **Manual** indica que ningún Modo personalizado describe toda la selección efectiva. Si hay excepciones de zona, `base_mode_id` y `base_mode_name` conservan el Modo de base. Los atributos en vivo muestran también los ID de los Perfiles de base y efectivos y las excepciones que haya. Velair lo muestra en lugar de ofrecerlo como acción. Utiliza la acción `velair.pause` cuando necesites una pausa temporal con duración.

Estas entidades reutilizan instantáneas del backend, reciben actualizaciones del dispatcher y no consultan periódicamente Home Assistant. Los eventos sirven para reaccionar a transiciones; las entidades son útiles cuando una automatización o un panel necesita consultar el estado actual. Room Assist puede ajustar el objetivo enviado después del objetivo de control aceptado; utiliza el sensor específico **Room Assist** para el contexto de ese ajuste aplicado. Consulta [Referencia de sensores](sensors.es.md) para ver la lista completa de sensores de Velair con sus atributos principales y ejemplos. Consulta [Sensores de control y entrega de zona](zone-sensors.es.md) para conocer con más detalle los contratos de control, Confort, ventilación y entrega.

Cuando se elimina un climatizador de las opciones de la integración Velair, Velair elimina sus sensores de zona generados del registro de entidades de Home Assistant al recargar. Las entidades globales de Velair y las entidades de otras integraciones no se ven afectadas. Volver a añadir el climatizador recrea sus sensores con ID únicos deterministas.

Home Assistant elige los nombres traducidos de las entidades utilizando el idioma del backend cuando se crea por primera vez una entidad. Cambiar únicamente el idioma de interfaz de un usuario no renombra las entradas existentes del registro. Puedes renombrar manualmente las entidades existentes desde Home Assistant sin cambiar su comportamiento en Velair.

<a id="open-velair"></a>

## Abrir Velair

Tras la configuración, Velair aparece en la barra lateral de Home Assistant.

El panel lateral es la interfaz recomendada. La tarjeta Lovelace opcional resulta útil si quieres integrar paneles concretos de Velair en un panel existente.

En los paneles de tipo Secciones, las tarjetas de Velair usan altura automática para que los controles desplegados, las zonas adicionales y el texto en varias líneas reserven espacio sobre la tarjeta siguiente. Si una tarjeta existente sigue solapándose con otra después de actualizar, revisa su YAML del panel: elimina cualquier valor numérico de `grid_options.rows` o cámbialo a `auto`. Las opciones de diseño guardadas prevalecen sobre los valores predeterminados de la tarjeta:

```yaml
grid_options:
  columns: 12
  rows: auto
```

La lista de próximos eventos de Overview y las cards de próximos eventos muestran el siguiente cambio de control previsto de cada equipo gestionado, incluidas transiciones de preparación estimada y llegada durante un Regreso a casa confirmado. Todas las filas comparten una distribución compacta de nombre/origen/hora/acción/HVAC, sin subtítulo de estado bajo el nombre. La ayuda final explica la fase y, cuando el regreso tiene prioridad, muestra Modo de llegada, detalles de suspensión y referencia semanal actual. Las ayudas se abren con ratón, foco de teclado o toque. Las suspensiones explican los bloqueos de mayor prioridad sin prometer un inicio bloqueado. Los sensores existentes de próximo evento y las vistas específicas de anticipación semanal conservan su significado semanal. La previsión sirve para informar al usuario; no cambia la ejecución del programador ni confirma el envío al dispositivo.

El resumen de zonas utiliza cards compactas adaptativas para explicar qué hacen ahora Velair y el equipo de cada estancia. Cuando la entidad informa de `hvac_action`, el resumen utiliza su valor actual Calentando, Refrigerando, Secando, Ventilando, En espera, Apagado, Precalentando o Desescarchando como estado principal. Después identifica el estado de Velair —programado, manual, Boost, pausa, preacondicionamiento o apagado por automatización—, el modo HVAC comunicado y los tiempos pertinentes sin repetir la actividad como otra señal. Si `hvac_action` falta o no es válido y el equipo está en modo Calor o Frío, la tarjeta indica el modo solicitado y que no se ha informado de la actividad. El estado Apagado informado tiene prioridad sobre una actividad obsoleta. El encabezado muestra **Apagado · Room Assist**, **Apagado · Manual** o **Apagado · Horario** cuando los datos de control actuales permiten identificar la causa. Si no se conoce, muestra **Apagado** con el motivo sin identificar. Para el apagado de Room Assist se muestra el umbral de reactivación cuando está disponible. Con las protecciones de tiempo mínimo encendido o apagado aparece **Esperando para apagar** o **Esperando para reanudar** y el tiempo restante hasta que se pueda actualizar el control. Si el equipo sigue calentando o enfriando, la actividad se mantiene visible durante la espera. Estos tiempos reflejan la protección de los cambios de modo ordenados. El arranque del compresor depende del equipo. Cada card presenta primero el nombre e ID del equipo, después su Perfil activo y las señales ordenadas de Room Assist/Confort/aire/datos. En cards muy anchas, estas señales y el resumen compacto comparten el encabezado. En cards estrechas, incluidas las de móvil y Lovelace compactas, la identidad y el estado aparecen uno al lado del otro hasta que el ancho deja de ser suficiente. En ese caso, el estado pasa debajo de la identidad. Las señales de Perfil/Confort usan toda la fila inferior. Los chips de Perfil, regreso, Room Assist y Confort/aire/datos comparten tipografía compacta y un diseño separado de icono/etiqueta y valor. Regreso utiliza un acento púrpura discreto; Confort sigue distinguiendo estados normal, información, aviso y error. Los valores largos pueden abreviarse para conservar la altura compacta; su texto completo sigue accesible mediante ayuda con ratón, foco o toque. El resumen utiliza un icono coherente, texto equilibrado y un acento de actividad moderado sin encabezado fijo ni insignia exterior decorativa. Cuando Room Assist está activo o manteniendo, los detalles se agrupan en Temperatura (Equipo y después Sensor), Consigna (Equipo y después Programada) y Desfase según la dirección. Se omiten los valores ausentes. Las señales neutras son discretas; el color de aviso se reserva para condiciones que requieren atención.

Si un preset guardado de Velair define el objetivo actual, **Resumen** muestra un icono de termómetro junto a ese objetivo. El icono identifica un preset de la biblioteca de Velair, independiente del modo preset nativo del equipo. En **Diagnóstico**, dentro de **Configuración activa**, **Preset de Velair** reúne el nombre y la clave que puedes seleccionar para usarla en automatizaciones. Los bloques con ajustes directos no muestran el icono aunque su temperatura coincida con la de un preset guardado. Refuerzo, ajuste Manual, las pausas y la ejecución externa dejan de mostrar el preset programado anterior.

**Próximos eventos** y **Regreso a casa** muestran el mismo icono junto a cada objetivo futuro o acción. Su preset puede ser distinto del que está activo en ese momento. Un rango tiene un solo icono para ambos límites. La tarjeta de climatización no muestra el icono del preset de Velair.

Al pasar el ratón, tocar el icono o enfocarlo con el teclado se abre la ayuda habitual con **Preset: nombre completo**. El icono mantiene la proporción con el objetivo, no muestra el nombre junto a él y no se subraya al pasar el ratón. Pulsa Esc o fuera de la ayuda para cerrarla. Si la consigna ajustada de un Grupo de habitación difiere del objetivo nominal del preset, la ayuda también indica ese objetivo. Para objetivos de apagado, solo modo o solo opciones, junto al icono aparece la acción correspondiente. En Diagnóstico, el nombre se acorta a un máximo de 24 caracteres visibles, incluidos los puntos suspensivos. Debajo aparece la clave completa y seleccionable. La ayuda muestra el nombre completo. La presentación no modifica el nombre guardado ni la clave para automatizaciones.

La tarjeta Lovelace admite estos valores de `view`:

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
### Tarjeta de estado en directo del suministro

Elige la vista `supply-live` en el editor visual y selecciona por su nombre un suministro configurado en Control de suministro. La tarjeta integra el mismo monitor de consulta del panel lateral: lecturas del backend, objetivos, histéresis y demanda de calefacción o refrigeración, con un climate por fila y altura adaptada al contenido. Se suscribe a las actualizaciones en directo mientras está montada, incluso fuera del área visible; al retirar la tarjeta se cancela la suscripción. No modifica el suministro ni sus reglas.

El editor guarda el ID interno estable del suministro en `supply_id`. En este ejemplo, sustituye `boiler` por el ID guardado por el editor; no es un ID de entidad `switch.*` ni de grupo de habitación. No se selecciona ningún suministro automáticamente. Si se elimina el seleccionado, la tarjeta pide elegir otro en lugar de cambiar al primero disponible.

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

Las seis opciones de presentación tienen el valor `true` por defecto. Pon cualquiera en `false` para ocultar esa información habitual. El campo opcional `title` sustituye el título predeterminado cuando se muestra el encabezado.

| YAML | Información |
| --- | --- |
| `supply_show_header` | Encabezado |
| `supply_show_connection` | Indicador de conexión en directo |
| `supply_show_switch_state` | Estado del interruptor |
| `supply_show_room_count` | Número de habitaciones que solicitan suministro |
| `supply_show_legend` | Leyenda de la gráfica |
| `supply_show_demand_description` | Descripción habitual de demanda, como Demanda estimada |

La carga, los errores, la desconexión, la suspensión, el estado desconocido del interruptor o de la demanda y las esperas pendientes siguen visibles aunque se desactiven todas las opciones. Ocultar información habitual no oculta condiciones que afectan a la interpretación de las lecturas.

<a id="planned-return-card"></a>

### Tarjeta de Regreso a casa

Añade a cualquier panel los mismos controles de retorno del hogar que utiliza el panel lateral:

```yaml
type: custom:velair-card
view: planned-return
```

Para una salida pendiente normal, una fila de temporizador explica la comprobación de que la casa permanece vacía y muestra su plazo del backend en la hora local de Home Assistant. La configuración de ausencia solo se activa tras la confirmación si todas las fuentes siguen indicando ausencia. No hay cuenta atrás en directo ni línea temporal de salida antes de confirmar. Con **Aplicar configuración de ausencia ahora**, Ausencia y su línea temporal comienzan inmediatamente; la confirmación de salida habilita por separado el regreso automático por presencia mientras la preparación y la llegada programadas siguen activas.

El editor visual denomina esta vista **Regreso a casa**. Solo muestra los controles compactos de **Regreso puntual**, con recuentos de fuentes ocupadas, vacías y desconocidas arriba a la derecha del encabezado. El tiempo guardado de confirmación de ausencia solo aparece antes de una ausencia activa confirmada. Sin fuentes guardadas se omiten estos indicadores: **Programar regreso** confirma explícitamente la salida y activa Ausente inmediatamente, sin esperar. La llegada guardada sigue controlando la preparación y activación del destino; Velair no puede detectar la llegada física sin fuentes. Las fuentes configuradas desconocidas/no disponibles conservan su espera habitual salvo que se seleccione **Aplicar configuración de ausencia ahora**, y la rutina semanal requiere fuentes. Introduce una fecha y hora futuras antes de salir o cuando ya estés fuera. Un episodio activo solo ofrece **Cancelar** y **Cambiar llegada**. Cancelar detiene la automatización de regreso y restaura la selección anterior de Modo/Perfiles después de una salida confirmada o de aplicar Ausencia manual inmediata, incluso antes de confirmar la salida supervisada. La confirmación pendiente normal no cambia la selección. Por ejemplo, parte de Confort con cinco minutos de demora: cancelar tras dos minutos mantiene Confort activo; cancelar después de aplicar Ausente restaura Confort y sus Perfiles originales. Consulta [ejemplos de cancelación](planned-return.es.md#cancelling-a-return-examples), incluidos inicios sin sensores, ediciones de llegada y selecciones explícitas de Modo. Cuando el regreso termina o se cancela, la card muestra un formulario nuevo de fecha/hora aunque la presencia siga indicando que todos están fuera. **Programar regreso** permanece visible pero deshabilitado si la configuración guardada o el programador no están disponibles. El panel usa los mismos botones Cancelar/Cambiar llegada y el formulario nuevo. Solo los indicadores finales de ocupación/demora son específicos de la card; el panel conserva toda la configuración semanal, de presencia y preparación. Ambas superficies muestran un subtítulo compacto de fase unido al título, con ayuda contextual que explica la fase. Durante la confirmación, el encabezado del proceso aporta ese contexto. Antes de confirmar la salida, un icono accesible de llegada y **Llegada prevista** identifican el regreso guardado, alineados con el título/estado; el valor guardado es un chip compacto pulsable sin lápiz ni subrayado. El gráfico confirmado usa una superficie oscura de llegada editable, con la misma tipografía que la salida, sin lápiz ni subrayado. Ambas abren el mismo editor de llegada. El botón azul **Volver**, con flecha a la izquierda en la fila de acciones, descarta la edición y la cierra localmente, restaurando la última llegada guardada. Limpia el aviso y la protección de navegación; la configuración independiente de rutina sin guardar sigue protegida. Reabrir parte del valor guardado. Un cambio correcto cierra el editor; los fallos y actualizaciones en directo conservan el borrador. Salida y llegada usan la misma tipografía; Cancelar es una acción roja compacta con texto blanco a la izquierda bajo el episodio, visible solo cuando puede cancelarse un regreso activo y el editor está cerrado. Al editar, **Volver** cierra desde la izquierda y Cambiar llegada queda a la derecha con una superficie verde compacta. Volver y Cambiar llegada tienen superficies visibles de 32 píxeles dentro de objetivos táctiles de 44. Los indicadores de ocupación permanecen arriba a la derecha; el de demora desaparece tras confirmar la salida.

Configura las fuentes de ocupación, los modos, la confirmación de ausencia y la rutina semanal en la pestaña **Regreso a casa** del panel lateral. La tarjeta utiliza esa configuración guardada del hogar; no expone campos de configuración ni el interruptor de la rutina semanal. Los filtros de visualización de termostatos no limitan esta tarjeta del hogar. Los controles del panel y de la barra lateral actualizan el mismo episodio del backend; los borradores de llegada permanecen locales en cada tarjeta abierta hasta que se envían.

Durante una ausencia confirmada, las horas de salida guardada y llegada editable están sobre la línea temporal; debajo quedan los Modos Ausente y Retorno. La hora de salida, el icono de llegada y las ayudas de los Modos explican su significado con ratón, foco de teclado o toque. La fecha de llegada sigue siendo un botón de edición separado. Una marca vertical neutra de Ahora señala el tiempo UTC transcurrido y se alinea con el final de la barra coloreada. Se muestran fechas cuando los extremos caen en días distintos en la zona horaria de Home Assistant. Editar un borrador no mueve el extremo hasta aceptarlo. Los estados pendientes y finales, o la ausencia de una salida confirmada, no tienen línea temporal móvil. Un episodio activo con error y datos de salida válidos conserva su línea temporal y Cancelar. El reloj local se actualiza una vez por minuto mientras está visible y activo; no sondea Home Assistant.

Los equipos con preparación adaptativa compatible tienen puntos individuales de colores, leyendas con nombres e inicios estimados visibles y ayudas completas. Los puntos solapados comparten un círculo segmentado. Las estancias suspendidas, en objetivo, no disponibles y de solo llegada no reciben puntos. La leyenda de la card del hogar comienza en una fila; +N amplía el resto dentro de la card y Mostrar menos la contrae. Las actualizaciones normales conservan la expansión; cambiar la llegada guardada, destino o episodio la reinicia. Los indicadores de preparación del hogar conservan recuentos y detalles de llegada/primer inicio en sus ayudas. Los contadores de presencia, tiempo de confirmación y fase actual también tienen ayudas de teclado y móvil. La configuración semanal, lista de fuentes y detalle completo de preparación permanecen en el panel. La preparación estimada y el tiempo transcurrido no confirman actividad física HVAC ni progreso térmico.

<a id="everyday-climate-card"></a>
### Tarjeta de climatización de uso diario

En el editor de tarjetas de Velair, elige **Climatización: Uso diario**. Las cinco secciones resumen las opciones seleccionadas. Al abrir una, se cierra la anterior. Empieza por **Termostatos de esta tarjeta** para elegir y ordenar los equipos. En **Controles y comportamiento**, configura los permisos, los botones de temperatura y las acciones. En **Información e indicadores**, elige qué mostrar y ordena los iconos al final de la sección. En **Horario** y **Apariencia** puedes configurar la línea de tiempo, el próximo evento, el fondo y el pie de la tarjeta. Para cambiar las fuentes y los colores, consulta [Personalizar la tarjeta de uso diario con card-mod](#styling-everyday-with-card-mod).

El primero de la lista se abre por defecto. Si hay dos o más, la lista usa por defecto una sola fila desplazable. Si los nombres no caben, el termostato activo queda en el centro de la tarjeta. Desliza o arrastra la lista para seleccionar el termostato más cercano al centro cuando se detenga el desplazamiento, o usa las flechas para avanzar de uno en uno. En la distribución de varias filas, pulsa un nombre para elegir ese termostato.

Desliza el dedo horizontalmente o arrastra con el botón izquierdo del ratón por cualquier parte de la tarjeta, incluidos la línea de tiempo, los controles, los márgenes y el logotipo. Al soltar, cambias de termostato de uno en uno. Toca o haz clic en un bloque de la línea de tiempo para ver sus detalles. Los gestos verticales siguen desplazando el panel. El selector de termostatos, el panel desplegado de Refuerzo rápido, las ventanas emergentes, los menús abiertos y los diálogos conservan sus propios gestos.

Si solo hay uno, su nombre aparece por defecto centrado encima de la consigna. Si el panel ya muestra el nombre de la habitación, desactiva **Mostrar nombre del termostato** en **Termostatos de esta tarjeta** (`everyday_show_name: false`). La tarjeta conserva el nombre personalizado y siempre muestra el selector al añadir un segundo termostato.

Al arrancar, si la conexión tarda, la tarjeta muestra **Conectando con Velair…**. Una vez cargado el horario, espera hasta ocho segundos a que el primer termostato comunique su estado. Si indica que está apagado, ya está listo.

Si un termostato no está disponible, puedes elegir otra habitación. La tarjeta oculta los controles y las lecturas de la habitación afectada, pero conserva la línea de tiempo y el próximo evento si los conoce. Los controles vuelven al reconectarse el termostato. Si no se puede contactar con Velair o la solicitud inicial tarda más de diez segundos, pulsa **Reintentar** para volver a solicitar el horario.

Si hay dos o más termostatos, activa **Mostrar actividad junto a los nombres de los termostatos** para ver cuáles están calentando, enfriando o en espera sin seleccionarlos. Los puntos siguen la misma actividad del equipo que el halo de temperatura. Por defecto, el naranja indica calefacción o precalentamiento, el azul indica refrigeración y el gris indica espera. Un punto vacío indica que el termostato está apagado o no está disponible.

Si hay dos o más termostatos, encontrarás **Transición entre termostatos** junto a **Distribución de la lista de termostatos**. La opción predeterminada es **Arrastre continuo**. El termostato contiguo sigue el gesto. Para cambiar, desplaza al menos el 24 % del ancho del cuerpo de la tarjeta antes de soltar, o selecciona un nombre para mostrar el deslizamiento completo. Con **Deslizamiento cruzado**, los termostatos se desplazan en sentidos opuestos y su opacidad cambia gradualmente. Con **Escala suave**, el termostato seleccionado entra con un leve cambio de tamaño.

Con cualquiera de estas animaciones, el resaltado del nombre pasa a la nueva habitación al terminar el cambio. Si la lista es desplazable, el nombre seleccionado queda centrado. Los bloques del horario y el próximo evento aparecen gradualmente mientras la escala de tiempo permanece fija. Con **Sin animación** o con la reducción de movimiento activada en el dispositivo, el cambio es inmediato. Las tarjetas guardadas con **Sutil** o **Más visible** pasan a **Arrastre continuo**. Las guardadas con **Instantánea** pasan a **Sin animación**.

Usa **Nombres de los termostatos en esta tarjeta** para asignar un nombre más corto a cada termostato.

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

El número grande indica la temperatura objetivo. Las lecturas más pequeñas muestran la temperatura que comunica el termostato seleccionado y su lectura de humedad.

En **Temperatura, humedad y Confort**, abre **Sensores de humedad**. El **Origen de la humedad** es **Automático** por defecto para cada termostato. Cuando Confort supervisa la humedad de un termostato, la tarjeta usa esa misma fuente, incluido el respaldo si Confort está usándolo. En los demás casos usa la humedad que comunica el termostato. La opción **Automático** muestra el nombre y el ID de la fuente. El editor identifica el ID seleccionado como **Origen** encima de cada selector, al lado del nombre del termostato si hay varios. El botón de información junto a **Origen de la humedad** explica cómo se elige.

Selecciona un sensor de Home Assistant si quieres usarlo en esta tarjeta. La selección de un sensor tiene prioridad hasta que vuelvas a elegir **Automático**. Si la fuente no tiene una lectura válida, la tarjeta muestra un guion.

Si Confort está activado para el termostato seleccionado, aparece un icono de sofá de color junto a las lecturas. Pasa el puntero sobre el icono o tócalo para consultar el estado de Confort.

En **Temperatura, humedad y Confort**, elige qué lecturas mostrar y si quieres ver el icono de Confort. En **Indicadores de estado**, elige si quieres ver Room Assist, el preacondicionamiento, los errores y los cambios temporales activos. Pasa el puntero sobre un indicador o tócalo para consultar los detalles. Los indicadores de cada función aparecen cuando está activada para el termostato seleccionado y hay un estado que mostrar.

En **Ventanas y puertas**, abre **Visualización de ventanas** y elige **Ninguno**, **Ventanas abiertas**, **Ventanas cerradas** o **Ventanas abiertas y cerradas**. Abre **Configurar contactos** para elegir los contactos de ventana o puerta de cada termostato. **Ninguno** oculta la lista y conserva tu selección. Primero aparecen los contactos de su área de Home Assistant, con el nombre, el área y el ID de entidad. La tarjeta muestra un icono y un contador por cada grupo habilitado con contactos que coincidan. Pasa el puntero o toca el icono para ver los nombres. Los contactos no disponibles quedan fuera de ambos contadores. Los indicadores son informativos. Para pausar el termostato puedes usar una automatización aparte o la [plantilla de pausa por ventanas abiertas](blueprints/pause-zone-for-open-windows.es.md).

En **Información e indicadores**, usa **Distribución de la información** para ordenar las lecturas y los indicadores en filas para todos los termostatos de la tarjeta. Por defecto, la temperatura, la humedad, Confort y los contadores de ventanas habilitados comparten la primera fila. El resto de los indicadores aparece debajo. El modo del termostato permanece junto a **Controles** salvo que cambies **Visualización del modo**.

El editor muestra ejemplos de los elementos habilitados para que puedas colocar un aviso o un refuerzo aunque esté inactivo. Arrastra un elemento a otra posición o selecciónalo para ver las flechas de movimiento bajo la vista previa. También puedes usar las flechas del teclado. Para terminar, pulsa Esc o el botón de cierre.

**Añadir fila** crea una fila vacía. Puedes eliminarla con su botón de cierre. Selecciona un elemento y pulsa **Unir filas** para unir su fila con la anterior. La primera se une con la segunda. **Restablecer** recupera el orden predeterminado y conserva la visibilidad de los elementos y la visualización del modo. Al volver a activar un elemento oculto, recupera su posición. En el panel, los elementos se distribuyen según el espacio disponible y las filas vacías desaparecen.

El halo de la consigna sigue la actividad que indica el termostato seleccionado. El color de calefacción o refrigeración desaparece cuando el termostato está en espera o no indica actividad. El indicador y la hora de finalización mantienen visible el Refuerzo incluso cuando el termostato está en espera.

Activa **Animar el fondo** en **Apariencia** para ver ondas de calor lentas durante la calefacción y copos de nieve en movimiento durante la refrigeración. La animación está desactivada por defecto y respeta la preferencia del dispositivo de reducir el movimiento. El halo de pausa conserva su color ámbar y permanece estático.

**Controles** ofrece **Manual**, **Refuerzo** y **Pausar** por defecto. En **Controles y comportamiento**, abre **Menú de controles** para elegir qué comandos mostrar, añadir scripts de Home Assistant y ordenar las opciones del menú. Las acciones de script pueden tener nombre, icono, color y confirmación opcional. Si solo hay una acción habilitada, su botón sustituye a **Controles**. Cuando hay varias, **Controles** abre el menú. El logotipo monocromo de Velair está centrado en el pie de la tarjeta. Activa **Abrir el panel de Velair desde el logotipo del pie de la tarjeta** en **Apariencia** para usar el logotipo como acceso directo al panel. La opción está desactivada por defecto.

Manual, Refuerzo y Pausar abren un cuadro de diálogo sobre el panel, incluso cuando la tarjeta está dentro de una ventana emergente de Bubble Card. En pantallas con poca altura, los campos se desplazan dentro del diálogo y el título y los botones de acción permanecen visibles. Los desplegables se abren encima del formulario y sus opciones se pueden desplazar de forma independiente.

En un refuerzo o una pausa temporizada, puedes introducir la duración en horas o minutos. Elige **Consigna fija** para introducir una temperatura objetivo o **Ajuste relativo** para subir o bajar la consigna actual del equipo. En un termostato que admite un intervalo de temperaturas, un refuerzo relativo desplaza ambos límites juntos.

En **Pausa**, elige en **Durante la pausa** qué debe hacer el equipo. **Apagar y permitir ajustes externos** lo apaga una sola vez. Después puedes volver a encenderlo sin terminar la pausa. Las dos opciones de apagado solo están disponibles con **Control completo** y cuando la tarjeta permite **Apagado**.

En **Controles y comportamiento**, abre **Botones de temperatura (+ y −)** para elegir cómo funcionan en esta tarjeta. Puedes abrir el Refuerzo o el Refuerzo rápido aunque la acción Refuerzo esté oculta en el **Menú de controles**. La opción predeterminada es **Seguir la política del termostato**. En Automático, los botones siguen la política de [Ajustes externos](#external-adjustments-and-manual-adjustment). Si esta permite los ajustes, activan el control Manual. Con **Mantener automático**, los botones atenuados indican dónde cambiar la política.

Cuando es posible iniciar un refuerzo, **Abrir Refuerzo** lo abre con la consigna propuesta bajo cualquier política de ajustes externos. Elige la duración y pulsa **Aplicar**.

**Abrir Refuerzo rápido en la tarjeta** muestra la temperatura propuesta y la duración editable bajo los controles del termostato. En **Aplicar cambios**, elige cómo confirmar el ajuste.

- **Manualmente** es la opción predeterminada. Pulsa **+** y **−** para ajustar la temperatura propuesta. Pulsa **Aplicar** para confirmar o **Descartar** para volver a la consigna actual.
- **Automáticamente** envía un único cambio seis segundos después del último ajuste por defecto. En **Espera antes de aplicar (segundos)**, introduce un número entero de al menos 3. Mantén abierto el panel de Home Assistant hasta que termine la cuenta atrás. El temporizador espera mientras arrastras el deslizador o editas la duración. El círculo de **Aplicar** muestra el tiempo restante. Pulsa **Aplicar** para confirmar de inmediato o **Deshacer** para cancelar. Ambos botones siguen disponibles con el panel plegado. Pulsa la consigna o Esc para plegar el refuerzo sin interrumpir la cuenta atrás. Verás la temperatura propuesta junto a la hora de finalización o **Manual ∞**. Pulsa el resumen para volver a editar sin reiniciar la cuenta atrás. Si restableces ambos valores originales, también se cancela el cambio pendiente. Abrir el refuerzo rápido por sí solo no inicia un refuerzo.

Cada termostato conserva su ajuste pendiente mientras la tarjeta esté abierta. La cuenta atrás continúa al cambiar de habitación o abrir otro control. Al llegar a cero, Velair aplica el ajuste al termostato original. Si elegiste la confirmación manual, vuelve a ese termostato para **Aplicar** o **Descartar** el cambio. Si el termostato entra en un grupo de habitación, sale de él o cambian los integrantes del grupo, la tarjeta descarta el ajuste pendiente. Reordenar los mismos integrantes conserva el ajuste y la cuenta atrás.

Al abrir **Controles → Refuerzo**, se recuperan la temperatura y el temporizador pendientes si son compatibles. Cerrar el diálogo conserva el ajuste rápido. Confirmar otra acción para ese termostato sustituye el cambio pendiente.

Tras aplicar correctamente un cambio automático, el panel abierto muestra brevemente **Aplicado** y se pliega para mostrar el indicador activo. Si ya estaba plegado, aparece directamente el indicador. Si el cambio falla, el panel se abre para que puedas leer el mensaje y elegir **Reintentar** o **Deshacer**.

En **Opciones de duración**, **Solo temporizador** conserva el deslizador original. Para ofrecer ambas opciones, elige **Temporizador por defecto, permitir ∞** o **∞ por defecto, permitir temporizador**. La primera marca del extremo derecho indica la duración máxima. Arrastra más allá de esa marca o pulsa **∞** para mantener un ajuste manual indefinido. Vuelve a pulsar **∞** durante la edición para recuperar el temporizador anterior o arrastra hacia una duración concreta. La duración del refuerzo y la espera antes de aplicar son independientes.

**Manual ∞** mantiene la temperatura o el intervalo seleccionado hasta que reanudes el control automático, incluso con **Mantener automático**. La política de ajustes externos del termostato se conserva. Pulsa el indicador para editar el ajuste o el botón cuadrado para reanudar el horario actual. Con ∞ habilitado, puedes pasar directamente de un refuerzo a un ajuste manual indefinido explícito y viceversa. Los demás ajustes manuales conservan sus controles directos.

Con **Automáticamente** o ∞ habilitado, puedes seguir usando **+** y **−** durante un refuerzo activo. Si solo cambias la temperatura, se conserva la hora exacta de finalización. Si cambias la duración, el nuevo intervalo empieza cuando Velair acepta el ajuste. Por ejemplo, si un refuerzo termina a las 21:30 y subes la temperatura a las 21:15, seguirá terminando a las 21:30. Pulsa el botón cuadrado para cancelarlo. Mientras editas, la línea de tiempo y **Fin del refuerzo actual** siguen mostrando el refuerzo confirmado hasta que Velair acepte el cambio.

En **Presentación**, **Superpuesta** conserva el comportamiento anterior y cubre temporalmente las lecturas y la línea de tiempo. Elige **Desplegable** para mantenerlas visibles. Pulsa la consigna para abrir el refuerzo rápido sin cambiar la temperatura. Vuelve a pulsarla o pulsa Esc para plegarlo. Con **Manualmente**, si hay cambios sin guardar, la tarjeta muestra la consigna actual sobre un botón **Pendiente** con la temperatura propuesta y la duración o ∞. Si solo cambias la temperatura de un refuerzo activo, verás el tiempo restante. Si la duración no es válida, aparece **Cambios pendientes**. Pulsa el botón para revisar, aplicar o descartar el cambio.

Con **Desplegable** o **Automáticamente**, introduce un número entero de 1 a 300 segundos en **Cerrar tras inactividad**. El valor predeterminado es 10 segundos. Marca **Nunca** para desactivar el temporizador. Al desmarcar **Nunca**, se restablecen los 10 segundos. El plazo transcurre cuando la propuesta es válida y no hay cambios pendientes. Se interrumpe mientras escribes o arrastras el deslizador. Incluso con **Nunca**, el panel se pliega tras aplicar correctamente un cambio automático. Al cerrarlo, el refuerzo aplicado continúa activo.

Configura la **Duración inicial** en horas y minutos para esta tarjeta. Si ∞ es la opción predeterminada, **Duración predeterminada del temporizador** indica el tiempo que se ofrece al volver al temporizador. Cada temporizador nuevo comienza con la duración configurada, una hora por defecto. La tarjeta respeta los límites del deslizador sin redondear al paso. Por ejemplo, puedes empezar con 45 minutos aunque el paso sea de 10.

Configura el mínimo, el máximo y el paso del deslizador en minutos enteros. Deja el mínimo en blanco para usar **Automático**. El deslizador comienza en un paso o en el máximo si este es menor. Por defecto, va de 10 a 240 minutos en pasos de 10. Puedes escribir una duración desde 1 minuto. Las tarjetas existentes con un mínimo de cero usan **Automático**.

Introduce un mínimo positivo para aplicarlo tanto al deslizador como a las duraciones escritas. Con un mínimo de 5, un paso de 10 y un máximo de 32, el deslizador ofrece 5, 15, 25 y 32 minutos. Con límites iguales, la duración es fija y se desactivan los campos de duración inicial. Toca uno de los números para seleccionarlo e introducir una duración exacta, como **1 h 25 min**. Usa **↑** y **↓** para ajustar el campo activo una hora o un minuto. **Siguiente** o **Enter** pasa de horas a minutos. Puedes escribir una duración entre dos pasos. Una duración de cero o fuera de los límites impide la aplicación tanto manual como automática.

Por ejemplo, con una consigna de 21 °C y un paso de 0,5 °C, **+** propone 21,5 °C. Si el termostato usa un intervalo de 20–24 °C, **+** junto al límite inferior propone 20,5–24 °C. Cada botón respeta el paso y los límites del termostato. Para editar un Refuerzo activo, usa el indicador correspondiente. Usa el botón cuadrado del mismo indicador para cancelarlo.

Pulsa el nombre o la hora de fin de una pausa activa de la tarjeta para abrir su diálogo. El cuadrado rojo termina la pausa de la propia tarjeta o devuelve un ajuste manual al control automático. Si otra pausa sigue activa, el indicador permanece visible. El botón conserva las pausas de otras automatizaciones.

En **Controles y comportamiento**, abre **Modo del termostato** y elige **Visualización del modo**.

- **Junto a los controles** mantiene el modo actual junto a **Controles**. Es la opción predeterminada para las tarjetas nuevas y las existentes. Una flecha indica que puedes abrir el selector.
- **Como indicador** sitúa el icono del modo junto a las lecturas. Tócalo o pasa el cursor sobre él para ver el modo y la actividad que comunica el termostato. Puedes moverlo en **Distribución de la información**. La tarjeta recuerda su posición al cambiar de visualización.
- **Oculto** quita el modo de la vista principal. La tarjeta sigue indicando si el termostato está apagado, no está disponible o se controla externamente.

Sin el selector, la tarjeta centra el botón restante y oculta la fila de controles si no hay acciones. Cambiar la visualización conserva los permisos. Justo debajo encontrarás **Permisos de control**.

- **Solo visualización** (`everyday_mode_control: view`) muestra las lecturas y el estado. La tarjeta no permite cambiar la temperatura o el modo ni iniciar o detener ajustes.
- **Solo temperatura** (`everyday_mode_control: temperature`) permite cambiar la consigna en el modo activo con los botones configurados, incluidos el refuerzo rápido y ∞. Se sigue aplicando la política de ajustes del termostato. Si está apagado, pulsa un botón de temperatura bloqueado para ver la ayuda. En un grupo de habitación, todos los equipos deben estar encendidos en el mismo modo. La tarjeta oculta los cambios de modo, la pausa y los scripts personalizados. Al terminar el ajuste, el horario recupera el control y puede cambiar el modo.
- **Control completo** (predeterminado, `everyday_mode_control: change`) permite elegir los **Modos permitidos por termostato**. Desmarca los modos que quieras excluir. Los termostatos de un grupo de habitación comparten estos ajustes. Al cambiar de permisos, se conservan las exclusiones para cuando vuelvas a Control completo.

Las tarjetas existentes con `everyday_mode_control: show` mantienen su comportamiento. **Solo mostrar (anterior)** bloquea los cambios de modo y los nuevos refuerzos, aunque puede seguir permitiendo ajustes directos de temperatura. Elige **Solo visualización** para desactivarlos también. Los permisos se aplican a esta tarjeta. Los demás controles de Home Assistant son independientes.

En Control completo, la misma selección se aplica al Refuerzo y a su acceso mediante **+** y **−**. Si restringes los modos, el Refuerzo necesita uno permitido. Si el actual está excluido, la tarjeta lo sigue mostrando. Elige otro permitido en el diálogo de Refuerzo. Si **Apagado** está excluido, Pausa deja el equipo como está. Los scripts personalizados se ocultan en las tarjetas con restricciones porque pueden cambiar el modo por su cuenta. Al terminar una pausa o un Refuerzo, o volver a Automático, todavía se puede restaurar el horario activo.

Con **Mantener automático**, si eliges otro modo en el selector principal de la tarjeta, aparecen instrucciones para entrar en **Ajuste manual** o cambiar la política del termostato en **Ajustes externos**. El modo actual se mantiene. Si necesitas cambiar de modo durante un tiempo con esta política, abre **Refuerzo** y elige un modo compatible y una duración. Con una política que permite ajustes, al elegir un modo de calefacción o refrigeración en Automático se abre un cambio temporizado que indica el modo y muestra cuándo se reanudará el horario. En un grupo de habitación, los ajustes manuales usan los controles del grupo y las lecturas corresponden al termostato seleccionado.

La línea de tiempo muestra el horario efectivo de hoy. Una mano sobre un bloque dorado liso indica un ajuste manual. Un bloque a rayas con el icono de pausa indica que el horario está en pausa. Un cambio indefinido empieza al activarse y continúa más allá de la medianoche hasta que reanudes el horario. El indicador **∞** y el texto **Hasta reanudar** lo distinguen de un cambio temporizado. Selecciona un bloque para ver el inicio y el fin del cambio. Los bloques estrechos conservan el icono.

Abre **Horario** para configurar la línea de tiempo y el próximo evento por separado. Desactiva **Mostrar la hora actual** para ocultar la línea de la hora actual y su etiqueta. El marcador se muestra por defecto. **Etiquetas de los bloques de la línea temporal** ofrece **Temperatura**, **Modo** y **Temperatura y modo**. Si seleccionas ambas, los bloques estrechos dan prioridad a la consigna. Los bloques sin consigna muestran su acción. Selecciona un bloque para ver su intervalo horario, su acción y, si están definidos, el modo HVAC y la consigna. Si la temperatura no cabe entera, se oculta la etiqueta. Pulsa el bloque para ver el valor completo.

En **Colores de la línea de tiempo**, elige **Por preset** o **Por temperatura** para esta tarjeta. **Por preset** es la opción predeterminada en las tarjetas nuevas. Cada bloque usa el [color de su preset climático](linked-schedules.es.md#block-presets) si tiene uno configurado. En los demás casos se usan los colores habituales de Velair. **Por temperatura** usa los colores de los intervalos de la tarjeta. Las tarjetas que ya tienen los intervalos habilitados siguen usándolos. Al volver a **Por preset**, los intervalos se conservan para que puedas usarlos más adelante.

Con **Por temperatura**, abre **Intervalos de temperatura** para asignar colores a un máximo de 12 intervalos. Cada límite es común a los dos intervalos contiguos. Si una consigna coincide con un límite, se usa el intervalo inferior. Por ejemplo, con un límite de 17 °C, 17 °C usa el color inferior y 17,5 °C, el siguiente. Con **Añadir intervalo**, puedes dividir un intervalo existente con un límite nuevo. Si quitas un intervalo, puedes ver el resultado de la combinación y su color antes de confirmar. Elige un color por intervalo. La muestra junto al selector permite ver el borde y el relleno con el tema activo. Los bloques programados y de Refuerzo usan los mismos intervalos de temperatura. Si ambas consignas de una pareja están en el mismo intervalo, se usa su color. El rayo identifica el Refuerzo. Los ajustes manuales y las pausas conservan sus propios colores.

El resumen del próximo evento indica cuándo termina un cambio temporal y qué espera aplicar Velair en ese momento, cuando puede determinarlo.

<a id="styling-everyday-with-card-mod"></a>
#### Personalizar la tarjeta de uso diario con card-mod

Puedes cambiar la tipografía y los colores de una tarjeta de uso diario sin cambiar el tema del panel. Para usar estos ejemplos, instala y carga [card-mod](https://github.com/thomasloven/lovelace-card-mod) en Home Assistant. Velair también funciona sin él.

**Facilita la lectura en el móvil.** Abre el editor de código de la tarjeta. En una tarjeta existente, copia solo la sección `card_mod` con la misma sangría que `view`. En una nueva, sustituye `climate.living_room` por tu termostato.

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

Así se amplían las lecturas actuales y se reduce el grosor de la letra de la consigna. `10cqi` equivale al 10 % del ancho interior de la tarjeta. `clamp()` mantiene el resultado entre 28 y 42 píxeles. Si el termostato tiene dos consignas, prueba primero a omitir `target-size` para que Velair conserve el diseño más compacto de los intervalos.

**Adapta los colores a los del panel.** Usa un color fijo para cada actividad y deja que Home Assistant elija el color de las acciones cuando cambies de tema.

```yaml
card_mod:
  style: |
    ha-card {
      --velair-everyday-heat-color: #df7139;
      --velair-everyday-cool-color: #378bd5;
      --velair-everyday-accent-color: var(--primary-color);
    }
```

Para combinar los ejemplos, pega las líneas de color dentro del primer bloque `ha-card { ... }`. Usa una sola clave `card_mod` por tarjeta. Añade las variables de la tabla del mismo modo, terminando cada línea con un punto y coma. Elimina una línea para recuperar el valor predeterminado. Tras cambiar los tamaños de texto o los colores, comprueba el resultado en la columna más estrecha del panel y con los temas claro y oscuro.

| Variable | Qué cambia |
| --- | --- |
| `--velair-everyday-name-size` | Tamaño de letra del encabezado de la habitación o de los nombres en el selector de termostatos |
| `--velair-everyday-name-weight` | Grosor de la letra de esos nombres |
| `--velair-everyday-target-size` | Tamaño de la cifra de la consigna, incluidos ambos valores de un intervalo. La unidad cambia de tamaño en proporción |
| `--velair-everyday-target-weight` | Grosor de la letra de la consigna y su unidad |
| `--velair-everyday-target-color` | Color habitual de la consigna. La vista previa del Refuerzo rápido usa el color del Refuerzo |
| `--velair-everyday-reading-size` | Tamaño de la temperatura actual, la humedad y los indicadores de las filas de información |
| `--velair-everyday-heat-color` | Halo de calefacción, puntos de actividad e iconos de calefacción y temperatura |
| `--velair-everyday-cool-color` | Halo de refrigeración, puntos de actividad e iconos de refrigeración y humedad |
| `--velair-everyday-boost-color` | Indicadores de Refuerzo, vista previa del Refuerzo rápido, deslizador, cuenta atrás y color predeterminado del Refuerzo en la línea de tiempo |
| `--velair-everyday-accent-color` | Acciones destacadas, como el tono del botón **Aplicar** y el icono del próximo evento |

Usa longitudes CSS como `18px` o `1.125rem` para los tamaños, números sin unidad como `400` o `700` para el grosor y colores CSS o variables del tema para los colores. Velair combina los halos y los fondos de los botones con el fondo de la tarjeta. La línea de tiempo conserva los colores asignados por preset o intervalo de temperatura.

<a id="climate-status-and-control-card"></a>
### Card de estado y control climático

Elige **Climatización: Vista técnica** en el editor de tarjetas o usa `view: climate` para una tarjeta compacta dedicada a una entidad `climate.*` gestionada por Velair. Sigue el tema activo de Home Assistant mediante sus variables de color y superficie, y se adapta a diseños claros, oscuros, móviles, de tablet y de escritorio.

La tarjeta combina la temperatura, humedad, modo HVAC y `hvac_action` comunicados por el dispositivo con los datos actuales de control y ejecución de Velair. Reutiliza la misma línea temporal diaria efectiva, icono de Perfil y color de Perfil que la pestaña Resumen. La información de Modo, Perfil, Confort, Room Assist y preparación solo se muestra cuando está configurada y es relevante. Un climatizador de ejecución externa muestra el proveedor externo y el estado de publicación en lugar de funciones exclusivamente locales de Velair o acciones específicas del climatizador. La acción opcional de Regreso puntual controla el hogar y es independiente de quién controla el climatizador seleccionado.

Si el termostato pertenece a un grupo, la tarjeta conserva sus propias lecturas y Confort y utiliza los controles y la programación compartidos. Los controles de temperatura respetan los límites comunes del grupo. Una tercera fila del encabezado muestra el icono, el nombre del grupo y el botón de información debajo del estado existente, sin cambiar la alineación del icono del modo. La ayuda explica las acciones compartidas y enumera los miembros. **Mostrar grupo** está activado por defecto (`climate_show_group: true`), independientemente de **Mostrar nombre del termostato**. Desactivarlo solo oculta esta información. Un termostato sin grupo no muestra esa fila, aunque la opción esté activada.

Las tarjetas de Resumen, Línea temporal de hoy y Resumen de zonas mantienen un filtro por miembro limitado a ese termostato. Seleccionar un grupo incluye todos sus miembros.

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

La superficie de control de climatización combina acciones rápidas ordenadas con el selector Automático/Manual, configurable por separado, utilizando el mismo modelo de control que Resumen. Su panel inferior reúne el modo HVAC, el objetivo actual cuando el climatizador está encendido y un acceso al diálogo climático nativo de Home Assistant. Cada modo HVAC publicado se muestra con su icono. Los cambios directos permanecen en solo lectura mientras Velair controla el horario activo: selecciona primero **Manual**, espera a que se confirme el Ajuste manual y después utiliza los controles de objetivo y modo. Selecciona **Automático** para reanudar la programación. Refuerzo, las pausas independientes y los estados detenido y no disponible bloquean la edición directa con una explicación. La pausa interna que representa el propio Ajuste manual no bloquea estos controles. Las zonas de ejecución externa conservan el acceso nativo a Home Assistant; una acción de Regreso puntual activada puede seguir abriendo los controles de salida del hogar.

Se admiten objetivos escalares e intervalos nativos compatibles, incluidos intervalos en Calor, Frío y Auto en entidades que solo aceptan dos consignas. Los cambios de rango envían juntos ambos límites. Velair utiliza los valores `min_temp`, `max_temp` y `hvac_modes` publicados por la entidad de climatización. Los ajustes de objetivo utilizan `target_temp_step` cuando se publica. Si ese atributo desaparece, Velair sigue utilizando el último paso válido comunicado para que los objetivos decimales existentes sigan siendo válidos. Después se utiliza una alternativa manual por zona configurada en Ajustes, seguida de `1` cuando nunca se ha comunicado ni configurado un paso. No inventa modos HVAC.

Las tarjetas creadas antes de la lista ordenada de acciones utilizaban `climate_show_boost_action`, `climate_show_pause_action` y `climate_custom_actions`. Velair sigue leyendo esos campos antiguos, mientras el editor visual escribe `climate_actions` cuando cambia la lista de acciones.

**Regreso puntual** es otra acción proporcionada por Velair. Admite las mismas opciones de visibilidad, nombre oculto y ubicación automática/Más que Refuerzo y Pausa. El editor enumera primero las acciones proporcionadas: Refuerzo, Pausa y después Regreso puntual, incluidas las ocultas. Regreso puntual utiliza un acento violeta para distinguirse de Pausa. Al abrirlo sustituye el panel inferior de control por el formulario compacto de salida o por la línea temporal y controles del episodio actual. Cierra el panel con su X para volver a los controles climáticos; cerrarlo no cancela una salida activa. Las modificaciones de llegada sin guardar requieren confirmación antes de cerrar, y una acción pendiente debe terminar primero. Los ajustes y efectos de salida se aplican a todo el hogar, no solo al climatizador seleccionado.

Los paneles de Refuerzo, Pausa y Regreso puntual comparten el borde y la superficie de la barra de herramientas, como los controles normales del termostato. Las acciones directas que solo muestran un icono conservan su ancho compacto y centran el icono; abrir un panel añade espacio para su icono de cierre.

Las tarjetas existentes mantienen oculta esta acción salvo que se habilite explícitamente. Las tarjetas creadas mediante el selector de tarjetas de Home Assistant la incluyen habilitada en su lista inicial de acciones; esto también se aplica al cambiar la vista de esa tarjeta nueva a `climate`. Una tarjeta YAML sin una acción `planned-return` la mantiene oculta. Habilítala en el editor visual o añade la acción mostrada arriba.

El editor mantiene las acciones proporcionadas en su sección fija y ofrece controles de ordenación para las acciones personalizadas. Abrir el editor no reordena la lista de acciones guardada en el panel.

Por defecto, la humedad actual y su acceso al historial utilizan los atributos de la entidad de climatización seleccionada. Establece `climate_humidity_entity` para utilizar en su lugar el valor en directo y el historial nativo de Home Assistant de un sensor de humedad específico. Velair no infiere esta relación porque las integraciones de Home Assistant no la publican de manera uniforme.

Las entidades de temperatura exterior y ventanas son contexto opcional del panel. Velair no las descubre, gestiona ni automatiza mediante esta tarjeta. Los estados de ventanas son solo informativos, incluso cuando una automatización separada o el [blueprint de ventanas](blueprints/pause-zone-for-open-windows.es.md) de Velair utiliza esas entidades. Establece `climate_window_display` en `grouped` o `individual`; el editor visual ofrece casillas independientes para la lectura exterior y las ventanas, y no muestra ninguna sección hasta que se selecciona una entidad. Todo el encabezado Estado actual pliega el panel cuando está expandido. Sus lecturas y contexto compactos utilizan etiquetas que pasan a varias líneas en lugar de desplazamiento horizontal, de modo que todas las lecturas de los sensores habilitados permanecen visibles en espacios estrechos. Una evaluación de Confort disponible utiliza una fila descriptiva separada debajo del encabezado plegado, con su condición, indicación contextual de Confort, icono y acento de estado. El editor de tarjetas también puede mostrar en esa fila plegada las lecturas derivadas de Confort habilitadas; en caso contrario, esos valores permanecen en la fila expandida. La fila de Confort se omite cuando la evaluación no está disponible. El control de expansión permanece fijo mientras las etiquetas ocupan tantas filas compactas como requiera el ancho disponible. Este estado de presentación solo se conserva durante la sesión de la tarjeta. Estado actual comienza plegado por defecto. El editor visual puede hacer que comience expandido; cambiar ese valor inicial no impide plegarlo o expandirlo manualmente durante el uso.

El editor visual sigue el mismo orden de arriba abajo que la tarjeta. Puede ocultar por separado la barra de estado, el nombre del climatizador, el estado operativo, los controles y acciones individuales del termostato, la temperatura actual, la humedad, la lectura exterior, las ventanas, Confort, las lecturas opcionales de Confort plegadas, la línea temporal, Room Assist y la preparación. El nombre del climatizador también puede sustituirse por una etiqueta independiente local a la tarjeta, incluida una etiqueta vacía, y restablecerse al nombre descriptivo actual de la entidad. Si todos los elementos de Estado actual están desactivados, se omite todo el contenedor de Estado actual. Los valores de visibilidad omitidos se consideran visibles para que las tarjetas existentes conserven su presentación. Cada lectura visible de temperatura actual o humedad incluye un acceso compacto al historial nativo de Home Assistant de su fuente configurada; el acceso se omite junto con su lectura. Cada categoría de configuración puede plegarse, y las acciones de scripts personalizados permanecen plegadas hasta que necesitan editarse, manteniendo el editor práctico en pantallas estrechas. Seleccionar otro script actualiza el nombre de ese acceso a partir de la entidad script; después puede personalizarse de nuevo. El acceso del encabezado de Velair siempre está presente para que la tarjeta siga siendo identificable y ofrezca una forma coherente de volver a la integración. Cada acción directa puede ocultar su nombre visible y reducirse a un botón del tamaño del icono; se conservan su etiqueta accesible y su nombre completo dentro del menú Más.

Las acciones rápidas comparten la fila superior de la superficie de control de climatización con el selector Automático/Manual. Permanecen en un grupo independiente alineado al extremo opuesto de la misma fila con cualquier ancho de tarjeta. Si sus etiquetas superan el espacio disponible, cada etiqueta completa mantiene su ancho natural y ese grupo se desplaza horizontalmente en lugar de pasar a varias filas o truncarse. Abrir Refuerzo o Pausa sustituye el panel normal del termostato en el mismo lugar, y Cancelar o pulsar de nuevo la acción seleccionada vuelve a los controles normales. La barra de desplazamiento nativa permanece oculta. Cuando las acciones desbordan, los controles direccionales utilizan espacios exteriores fijos y solo se muestran mientras quedan acciones fuera de la pantalla, sin cubrir ni redimensionar la fila; cuando todas caben, esos espacios desaparecen por completo. La misma fila admite deslizamiento táctil y arrastre con ratón o lápiz sin ejecutar la acción utilizada para comenzar el arrastre. Las acciones de scripts confirman brevemente la ejecución aceptada o el fallo en el propio botón, y una acción abierta de Refuerzo o Pausa muestra un icono de cierre.

El encabezado climático utiliza la actividad operativa actual como señal visual principal y mantiene juntos la actividad, el origen de ejecución y el modo HVAC debajo del nombre del climatizador. Una firma compacta de Velair permanece disponible como acceso al panel principal, manteniendo el nombre del proyecto y el autor en dos líneas con cualquier ancho de tarjeta.

Las secciones de línea temporal y Room Assist reutilizan los gráficos correspondientes de Velair, incluido el desplazamiento horizontal en pantallas estrechas. Establece `climate_room_assist_display` en `text`, `chart` o `both` para elegir si se muestra la explicación breve de ejecución, el gráfico de temperatura o ambos. El estado de Room Assist siempre permanece junto al título, mientras la explicación utiliza una segunda línea cuando está habilitada. Solo las presentaciones que incluyen el gráfico pueden plegarse; el modo de solo texto permanece visible y no tiene un control de expansión engañoso.

`climate_preconditioning_display` sigue el mismo modelo `text`, `chart` o `both`. La preparación de un regreso aceptado se identifica por separado de la anticipación semanal, con estado de la estancia, inicio estimado, objetivo de llegada y motivo pertinente. Estos detalles describen el regreso guardado y la intención actual de control; no confirman actividad física del dispositivo. Los controles integrados de Regreso puntual muestran solo el punto compatible del equipo seleccionado, sin indicadores de preparación, y conservan su nombre e inicio estimado en la leyenda. Si no hay un punto actual, una explicación breve de estado/motivo sustituye el gráfico. La llegada guardada sigue editable y Cancelar continúa disponible; estas acciones siguen afectando al regreso del hogar. La línea temporal mide tiempo hacia la llegada, no progreso térmico. El encabezado de preacondicionamiento mantiene visible el estado programado o activo y su segunda línea opcional identifica objetivo e inicio calculado. El modo de solo gráfico conserva solo ese estado sobre la vista previa ampliable. Ambas secciones gráficas comienzan contraídas salvo configuración contraria; la opción de estado inicial solo se muestra en el editor cuando se selecciona un gráfico. El título de la línea temporal, Perfil activo y Modo activo conservan opciones de visibilidad propias; los chips de Modo y Perfil tienen menor altura específica de card. La expansión manual permanece local a la sesión activa.

Refuerzo abre un formulario dentro de la tarjeta para un objetivo absoluto o un rango y las opciones compatibles con el climatizador: duración, modo HVAC, ventilador, preset, oscilación, oscilación horizontal y humedad. En Pausa puedes elegir una duración limitada o indefinida y una [acción de pausa de zona](#velairpause_zone). Puedes dejar el equipo como está, mantenerlo apagado o apagarlo una sola vez y permitir ajustes externos. La tarjeta no expone `pause_id`, reservado para identificar motivos pertenecientes a automatizaciones. Cuando una pausa puede tener otro propietario o motivo, la tarjeta abre Velair en lugar de eliminar motivos implícitamente. Desde la tarjeta puede devolverse el control manual al automático. Estas acciones locales nunca se muestran para zonas de ejecución externa. Refuerzo y Pausa/Reanudar pueden ocultarse por separado y moverse dentro de la misma lista ordenada que los accesos a scripts. Velair proporciona su comportamiento, etiquetas, iconos y formularios, que no son personalizables.

La lista de acciones también puede contener entidades `script.*` de Home Assistant seleccionadas por el usuario. Cada acceso tiene un nombre local a la tarjeta, icono MDI, color y confirmación opcional. Velair solo almacena esos ajustes de presentación en la tarjeta Lovelace y ejecuta la entidad seleccionada mediante `script.turn_on`; Home Assistant sigue siendo el responsable del script, sus permisos y sus acciones. La tarjeta no acepta JavaScript arbitrario, plantillas, cargas de servicios ni secuencias de acciones integradas. Por tanto, los accesos a scripts deben poder ejecutarse sin campos de entrada obligatorios; define los valores necesarios dentro del script de Home Assistant o proporciona valores predeterminados allí. Cada acción puede utilizar `placement: auto` o `placement: more`. Las acciones automáticas utilizan las tres primeras posiciones directas disponibles y pasan a **Más** cuando esas posiciones están ocupadas. Las acciones asignadas a `more` permanecen siempre en ese menú, independientemente de su posición en la lista ordenada. El límite de tres posiciones es fijo, no otro ajuste de visualización. **Más** se omite cuando no contiene acciones; **Abrir Velair** sigue siendo su último elemento fijo y no hace aparecer el menú por sí solo. Los accesos a scripts siguen disponibles para zonas de ejecución externa porque son acciones independientes de Home Assistant, mientras las acciones exclusivas de Velair conservan sus restricciones normales de control y disponibilidad.

La línea fina superior es un indicador semántico del estado operativo, no de progreso. La calefacción y el precalentamiento utilizan un acento cálido, la refrigeración uno frío, la deshumidificación y el ventilador permanecen estables, el reposo es una forma atenuada del modo activo, apagado es neutro y no disponible utiliza un tratamiento discontinuo de error. El movimiento es una breve indicación de cambio de estado y se desactiva cuando se solicita movimiento reducido. Un modo HVAC `off` tiene prioridad sobre una actividad `idle` obsoleta, por lo que la tarjeta muestra **Apagado** con un icono de encendido; el reposo con un modo activo seleccionado utiliza un icono neutro de termostato y no se parece a una pausa de Velair.

Las tarjetas Lovelace basadas en zonas también pueden limitar qué termostatos muestran. Es solo un filtro de visualización del panel; no cambia los horarios almacenados de Velair ni el comportamiento del planificador. Las tarjetas globales como `overview-status` y `active-setup` no muestran selección de termostatos ni opciones de día de la semana en el editor, porque no están vinculadas a un termostato o editor de horarios concreto.

Añade `view: active-setup` independientemente de la tarjeta de estado del planificador. Utiliza el editor visual o `active_setup_controls` para elegir si Configuración activa puede cambiar `modes`, `profiles` o `both`:

```yaml
type: custom:velair-card
view: active-setup
active_setup_controls: profiles
```

La opción utiliza `both` por defecto y todas las variantes siguen mostrando **Base** y **Excepciones**, con la identidad real de Modo/Perfil/Predeterminado de la base y los grupos de excepción con recuentos de estancias. Base y su tipo comparten una línea pequeña sobre el nombre; los nombres largos se ajustan en teléfonos y cards estrechas. La base también indica cuántas zonas incluidas aún la heredan; se excluyen las excepciones y las zonas Predeterminadas fuera del ámbito de un Perfil. Las bases Predeterminadas incluyen todas las zonas gestionadas. Es cobertura de selección, no actividad del dispositivo. El desplegable **Distribución de la vivienda** bajo el resumen de base comienza cerrado. Selecciona su etiqueta para mostrar barra y leyenda juntas; vuelve a seleccionarla o pulsa Escape para contraerlas dejando el encabezado en su sitio. La barra cubre todas las zonas gestionadas y su etiqueta indica el total. La leyenda compacta usa colores de Perfil, iconos pequeños y una columna de recuentos alineada a la derecha. Los recuentos de excepciones coinciden con la lista, incluidas las zonas fuera de la base. Las zonas no cubiertas sin excepciones forman un segmento neutro Predeterminado. Este total de vivienda es distinto del denominador de cobertura propio de la base. Sin zonas gestionadas no hay barra. Los Perfiles base se identifican en la leyenda ampliada sin otra lista de componentes del Modo. Las distribuciones anchas dan más espacio a las excepciones y las estrechas conservan el resumen apilado. Pulsa cualquier parte de una fila de excepción para desplegar sus estancias debajo, manteniendo visibles todas las excepciones. Vuelve a pulsarla o pulsa Escape para contraerla; el encabezado y recuento seleccionados permanecen en su sitio mientras el contenido crece hacia abajo. Abrir otro grupo cierra el anterior. El resumen compacto no muestra los nombres de estancias y las listas largas se desplazan dentro del área desplegada. El detalle es de solo lectura en todas las variantes; Configuración activa no contiene otro menú de edición por zona. El control de solo Perfiles conserva una acción de horarios Predeterminados. Seleccionar directamente un Perfil reemplaza todos los Perfiles antes activos y cambia el Modo a Manual. Las zonas que deja de cubrir vuelven a sus horarios Predeterminados en lugar de conservar la configuración del Modo anterior. Utiliza un Modo cuando deban activarse juntos como base varios Perfiles sin solapamientos. El icono compacto de capas aplica un Perfil solo a sus zonas configuradas como excepciones y conserva las demás selecciones. Consulta [base y excepciones por zona](climate-profiles.es.md#a-base-with-independent-zone-exceptions).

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

Si se omite `entities`, las tarjetas basadas en zonas muestran todos los termostatos gestionados por Velair.

Para `view: sensors`, el editor de tarjetas puede ocultar el interruptor de encendido/apagado, el selector de sensor de habitación, la banda muerta de Room Assist, la desviación máxima de asistencia, el intervalo de actualización o la sección de estado en directo, de modo que una tarjeta del panel pueda ser solo informativa o más compacta.

Para `view: comfort`, el editor puede limitar la tarjeta a termostatos seleccionados y ocultar por separado la sección de configuración y los gráficos de temperatura, humedad o CO2. Son decisiones de visualización exclusivas del panel; no cambian los ajustes de Confort, sensores supervisados, umbrales, eventos ni entidades de Home Assistant generadas.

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

## Crear un horario diario

Al entrar en **Planificación**, Velair abre el día de la semana actual en hora local. Tu selección se conserva después al cambiar entre termostatos, horarios Predeterminados y de Perfiles, o datos actualizados del backend.

1. Selecciona el equipo de climatización que quieras configurar.
2. Elige una **Distribución de días** y después selecciona un día o grupo de días.
3. Utiliza **Programación propia** para bloques independientes o selecciona una plantilla con **Solo horarios** u **Horarios y ajustes**. Para bloques independientes, continúa a continuación.
4. Añade un bloque.
5. Elige la hora de inicio.
6. Elige un modo HVAC o deja `Mantener modo actual`.
7. Introduce una temperatura objetivo o un rango, o selecciona opciones del equipo sin objetivo.
8. Guarda.

En Ajustes adicionales, un **Preset de Velair** puede proporcionar la configuración de climatización del bloque manteniendo independiente su hora. Los días vinculados siguen el alcance elegido de la plantilla. Consulta [las reglas completas](linked-schedules.es.md) y [ejemplos prácticos del hogar](linked-schedule-examples.es.md) antes de elegir entre copiar y vincular.

Tras seleccionar explícitamente un modo HVAC distinto de apagado, utiliza el botón compacto de termómetro de la celda Objetivo para desactivar su entrada de temperatura. El campo gris muestra entonces un guion y el bloque solo llama al servicio `climate.set_hvac_mode` de Home Assistant, sin enviar un objetivo escalar ni un rango. Resulta útil para modos como `auto`, en los que la integración o el dispositivo pueden reanudar su propio programa, pero está disponible para todos los modos HVAC distintos de apagado comunicados por la entidad. Utiliza el mismo botón para habilitar de nuevo el campo; Velair restaura el objetivo anterior del borrador, que debe ser válido antes de guardar el horario. Los bloques existentes mantienen su comportamiento actual respecto al objetivo.

Los bloques de solo modo no ejecutan preparación ni Room Assist porque Velair no tiene una temperatura objetivo que alcanzar o ajustar. Los ajustes de climatización opcionales tampoco están disponibles para estos bloques, de modo que la acción guardada siga siendo un único cambio inequívoco de modo HVAC. Los proveedores de horarios externos deben anunciar explícitamente que admiten esta acción; Velair nunca la convierte en un bloque de temperatura.

Para programar un preset u otra opción climática sin temperatura objetivo, elige la opción en los controles adicionales del bloque y desactiva el campo Objetivo. El bloque puede combinar ajustes de preset, ventilador, oscilación, oscilación horizontal y humedad objetivo. Solo llama a los servicios de climatización correspondientes de Home Assistant; no envía `climate.set_temperature`, cambia el modo HVAC ni enciende un climatizador apagado. Un bloque debe contener al menos una opción compatible. Velair no restaura inmediatamente los cambios realizados directamente en esas opciones entre eventos programados. Los bloques de solo opciones no ejecutan preparación ni Room Assist. Cuando un bloque contiene varios controles, Home Assistant recibe llamadas de servicio separadas en secuencia. Si falla una llamada posterior, los controles anteriores pueden haber cambiado ya; Velair informa del fallo de entrega.

Cuando se aplica una plantilla o un Perfil a otro climatizador, Velair mantiene las opciones que ese climatizador admite. Si no queda ninguna en un bloque de solo opciones, se rechaza el horario de destino en lugar de guardar una acción vacía.

Velair utiliza las capacidades de la entidad de climatización seleccionada al editar un horario. Los modos no compatibles no se ofrecen para ese climatizador y las temperaturas se limitan al rango de su entidad.

En un bloque de temperatura, `Mantener modo actual` envía el objetivo y las opciones de climatización seleccionadas sin solicitar otro modo mientras el climatizador está encendido. Si está apagado, Velair lo inicia en el primer modo compatible con el objetivo. Un bloque Mantener puede guardarse cuando el climatizador anuncia al menos un modo distinto de apagado compatible con su tipo de objetivo; esto no garantiza que el modo en funcionamiento sea compatible cuando se ejecute el bloque. Si ese modo no acepta el objetivo, la entrega falla sin cambiar a otro modo. Algunas integraciones solo anuncian su función de objetivo de temperatura única después de iniciar un modo, por lo que Velair inicia el modo compatible antes de enviar el objetivo y deja que el servicio de Home Assistant informe de cualquier fallo específico del dispositivo. Los rangos nativos siguen requiriendo compatibilidad explícita, y Velair nunca convierte un objetivo único en un rango ni un rango en un objetivo único.

Elige **Solo temperatura** en el selector de modo del bloque para actualizar su objetivo sin pedir a Velair que encienda el equipo ni cambie su modo HVAC. Un equipo apagado sigue apagado cuando su integración acepta objetivos estando apagado; uno en marcha conserva su modo real. Es una opción independiente: **Mantener modo actual**, los modos explícitos y los horarios existentes conservan su comportamiento. Los bloques Solo temperatura no pueden incluir opciones adicionales como un preset, porque esas órdenes podrían cambiar el estado de funcionamiento.

La opción se aplica durante todo el bloque activo, incluidos los cambios manuales de modo HVAC, el arranque, la reanudación y la recuperación de envío. Cambiar solo el modo HVAC no inicia un Ajuste manual; cambiar la temperatura sigue la política configurada de cambios externos. Room Assist y la preparación anticipada no actúan mientras ese equipo Solo temperatura está apagado. Pueden reanudarse tras un encendido externo usando el modo compatible actual. Un Boost explícito sigue siendo una solicitud independiente que puede encender el equipo.

La compatibilidad depende de la integración del equipo. Algunas integraciones ocultan o rechazan objetivos estando apagadas o se encienden internamente al recibirlos. Velair no envía un cambio de modo ni un encendido como alternativa para un bloque Solo temperatura. Informa del fallo de actualización; no enciende brevemente el dispositivo para fijar su objetivo. Los rangos nativos requieren la capacidad de rango correspondiente. Los proveedores de horarios externos deben admitir explícitamente esta política de bloques.

El editor mantiene visibles las opciones de climatización seleccionadas en una línea compacta. Para un bloque con opciones, abre su control de opciones para ver qué enviará: el objetivo, si existe, cómo se gestiona el modo HVAC y las opciones seleccionadas. La explicación también aclara que una temperatura única no se convierte en un rango. Esto funciona en horarios, Perfiles y plantillas. El editor advierte, sin bloquear el guardado, si un bloque anterior de ese día selecciona un modo que podría no admitir el tipo de objetivo. Cuando ningún modo explícito anterior ni bloque de apagado determina el modo, utiliza el modo actual del climatizador para esta indicación. El modo puede cambiar antes de ejecutar el bloque, por lo que la advertencia es condicional.

Los bloques de temperatura contienen una temperatura objetivo única o un rango completo con objetivos inferior y superior. El editor utiliza las capacidades publicadas por la entidad de climatización y configura por defecto los nuevos bloques `heat_cool` como rango cuando es compatible. Un rango se muestra, por ejemplo, como `20–24 °C`. Velair nunca inventa un rango a partir de una temperatura y rechaza objetivos incompletos, invertidos o incompatibles antes de enviar una orden.

Las entidades que solo admiten intervalos usan ambos límites en los modos `heat`, `cool`, `auto` o `heat_cool` que declaran. El editor conserva esos valores al cambiar entre modos compatibles, **Mantener modo actual** y **Solo temperatura**. Ambos límites pueden ser iguales. En equipos con ambos formatos, el formato sigue la política por modo configurada en Ajustes. Para equipos de solo intervalo, Seco y Solo ventilador siguen siendo bloques de solo modo sin temperatura. En equipos con ambos formatos, la política determina el formato; la integración aún puede rechazar una operación no compatible.

Con una entidad de solo intervalo, Mantener inicia un equipo apagado en su primer modo compatible declarado; no evita un modo activo incompatible cambiándolo. Con entidades de ambos formatos, un bloque Mantener con intervalo conserva la preferencia por `heat_cool` al estar apagado. Solo temperatura puede enviar ambos límites mientras está apagado si declara soporte de intervalos y un modo de climatización compatible, sin encenderlo ni cambiar su modo. Una entidad conocida de solo intervalo no acepta un objetivo de temperatura única ni estando apagada.

El editor de intervalos usa **Límite inferior** y **Límite superior** en estas entidades. Son los dos valores aceptados por la integración; Velair no deduce que Auto tenga la banda automática de calefacción y refrigeración de `heat_cool`. Las mismas comprobaciones se aplican a Perfiles, presets, Refuerzo y plantillas copiadas o vinculadas. Plantillas y Presets usan los formatos configurados para sus posibles destinos. Velair valida cada destino real al aplicarlos. Si Refuerzo no tiene límites actuales utilizables, introduce ambos antes de aplicarlo.

Room Assist y el Preacondicionamiento adaptativo admiten intervalos nativos `heat_cool` e intervalos fijos de Calor o Frío con una consigna de referencia elegida en **Ajustes → Equipos y grupos**. Sin esa selección, el par nominal de modo fijo se aplica a su hora sin corrección Room Assist, adelanto ni aprendizaje térmico; Regreso a casa lo aplica a la llegada. Los intervalos Auto conservan esta limitación.

Cuando el climatizador seleccionado expone controles adicionales, el editor de bloques también los muestra. Por ejemplo, un aire acondicionado puede exponer modo de ventilador, modo preset, oscilación, oscilación horizontal o humedad. Velair solo guarda y envía opciones compatibles con el climatizador seleccionado; las opciones incompatibles se omiten en lugar de enviarse a ciegas.

Si un bloque utiliza `Off`, los campos de objetivo no se utilizan porque el bloque apaga la entidad de climatización.

**Distribuciones de días y edición de varios días**

El horario Predeterminado de cada equipo y cada horario de equipo dentro de un Perfil recuerdan su propia **Distribución de días**. Elige **Días individuales**, **Entre semana / Fin de semana** o **Todos los días** antes de seleccionar una pestaña de día. Los horarios existentes comienzan con Días individuales.

Todas las distribuciones conservan las mismas siete celdas en el orden de semana configurado. Días individuales selecciona una celda. Entre semana / Fin de semana selecciona lunes a viernes juntos o sábado y domingo juntos según el día pulsado. Con domingo primero, seleccionar sábado también selecciona domingo en el extremo opuesto. Todos los días selecciona todas las celdas, pulses la que pulses. Las celdas seleccionadas adyacentes se unen visualmente; las separadas conservan sus posiciones. Pulsar una celda del grupo ya seleccionado mantiene el borrador.

Seleccionar una distribución también conserva los bloques existentes. Guarda la selección con el horario Predeterminado o utiliza **Guardar Perfil** para un Perfil. Cada zona puede usar una distribución distinta. Las plantillas diarias siguen siendo listas diarias de bloques.

Cuando los días seleccionados tienen configuraciones guardadas idénticas, edita directamente su horario común. Si difieren, **Horarios diferentes** permite revisar los disponibles y elegir explícitamente una base. Los días con bloques y enlaces idénticos comparten una alternativa, con sus etiquetas de días visibles. Cada alternativa utiliza las barras compactas de Overview, con etiquetas de objetivo y modo dentro de los segmentos coloreados y sin lista permanente de bloques debajo. El icono de información abre el horario completo, incluidas horas, ajustes y referencias, con ratón, foco o toque. Consultarlo no selecciona la alternativa. Pulsa una alternativa para elegirla como base; su fondo y borde identifican la única configuración seleccionada. Con teclado se selecciona con flechas, Espacio o Intro. Las alternativas permanecen disponibles para cambiar de base antes de guardar. Con **Todos los días** o **Entre semana / Fin de semana**, selecciona una alternativa y guárdala primero para el grupo: siete días, cinco días laborables o dos de fin de semana. Seleccionarla y pulsar **Guardar** la aplica directamente, sin otra confirmación de reemplazo. El editor común de bloques solo se abre tras guardar correctamente; después puedes cambiar el horario compartido. Un fallo conserva la selección y comparación para reintentar. Las alternativas vacías muestran **Sin bloques propios** sin repetir un recuento de cero bloques. Su información explica que aplicarlas retira los bloques propios de los días elegidos; un día vacío no es una orden de apagado y puede seguir aplicándose la continuidad semanal. La distribución se adapta al móvil. Elegir una base no guarda nada. **Guardar** queda deshabilitado hasta seleccionar una base y aparece abajo alineado a la derecha. Un resumen junto a Guardar identifica el día de origen y los días que recibirán su horario. Al guardar se reemplazan los días del grupo por la configuración elegida y los demás quedan intactos. Las temperaturas visibles idénticas no implican configuraciones idénticas si difieren sus enlaces o referencias a presets. Si las alternativas parecen iguales por compartir ajustes efectivos, las etiquetas compactas de dependencias identifican plantilla y ámbito del enlace, nombres de presets o configuración independiente. Los detalles completos de referencias siguen disponibles desde información.

Añadir, quitar o mover bloques, aplicar una plantilla, cambiar su ámbito de enlace y desvincular se aplican a todos los días seleccionados al guardar. Los demás no cambian. **Guardar como plantilla** guarda una lista diaria reutilizable. Copiar a otros equipos afecta a los mismos días seleccionados y mantiene sus distribuciones propias. Para clonar de un día a otro, vuelve a Días individuales.

La línea temporal agrupada muestra los bloques comunes que estás editando, sin otro selector de vista previa ni segmento heredado específico de un día. Días individuales sigue mostrando la continuidad del día anterior. La continuidad semanal del programador no cambia; los bloques heredados nunca se copian a los guardados. Los límites del dispositivo se validan para cada día afectado antes de un guardado completo.

Las distribuciones sobreviven a reinicios de Home Assistant y exportaciones portátiles. Las exportaciones antiguas sin distribución se importan con Días individuales. Las referencias de distribuciones personalizadas anteriores también se abren como Días individuales, conservando los bloques y enlaces de cada día.

<a id="target-format-by-climate-and-mode"></a>
## Formato de temperatura por equipo y modo

Home Assistant informa de compatibilidad con temperaturas únicas e intervalos, pero no proporciona una tabla por modo HVAC. En **Ajustes → Termostatos gestionados**, cada equipo con ambos formatos tiene el desplegable **Modos con dos consignas**. Cerrado resume los modos seleccionados; ábrelo para marcar o desmarcar modos. Solo ofrece los declarados por el equipo, excepto Apagado. Calor/Frío se selecciona inicialmente si está disponible; los demás no se seleccionan automáticamente. Una selección vacía es válida. Los equipos con un solo formato lo usan sin selector. La ayuda junto a la etiqueta explica sus límites. Los cambios pasan por la revisión de incompatibilidades antes de aplicarse.

Este ajuste describe cómo debe enviar Velair los objetivos; no demuestra que el dispositivo físico acepte o utilice ambos valores. La integración puede rechazar o ignorar un parámetro. Velair muestra las incompatibilidades conocidas antes de guardar y los errores de entrega que recibe. No hay una prueba automática del dispositivo ni sondeos que cambien de modo.

Para los modos de dos consignas aparece **Consigna de referencia** en Calor y Frío, también en equipos que solo admiten intervalos. Elige **Consigna inferior** o **Consigna superior** según qué valor use el dispositivo en ese modo. **Sin configurar** conserva el envío de la programación, pero deshabilita Room Assist y Preacondicionamiento adaptativo para ese intervalo fijo. Configúralo una vez por equipo y modo; ambas funciones comparten esta selección del backend, incluida en exportación e importación. Cambiarla retira la asistencia y las observaciones de aprendizaje obsoletas. No cambia temperaturas ni formato del objetivo.

Room Assist calcula la histéresis de modo fijo alrededor del límite elegido y desplaza ambas consignas juntas, conservando su separación dentro de los límites físicos. El preacondicionamiento predice y aprende desde ese límite en la dirección del modo y envía el par original completo anticipadamente. `heat_cool` conserva el control de banda existente sin este selector. Los intervalos `auto` siguen sin admitir estas funciones.

**Predeterminado**, cada zona de **Perfiles**, **Refuerzo** y los controles climáticos usan esta política para mostrar uno o dos campos en un modo explícito. Cambiar de modo conserva borradores temporales separados para cada formato. Volver a un formato recupera los valores introducidos durante esa edición; hay que completar los ausentes. Velair no inventa un intervalo ni reduce dos límites a un objetivo único. Estos borradores alternativos no se guardan ni se recuperan tras recargar.

**Mantener modo actual** y **Solo temperatura** no indican un modo explícito. Si el equipo admite ambos formatos según el modo, elige el formato en Ajustes adicionales del bloque. Se vuelve a validar el modo real al ejecutar. Solo temperatura no activa ni cambia el modo HVAC.

<a id="formats-in-templates-and-presets"></a>
### Formatos en Plantillas y Presets

Para un modo explícito, Velair considera los equipos gestionados que lo declaran:

- Si todos usan una temperatura, el editor muestra un campo.
- Si todos usan dos consignas, muestra dos campos.
- Si existen ambos formatos, la primera acción de Ajustes adicionales alterna entre **Usar dos consignas** y **Usar una temperatura**. Los bloques nuevos empiezan con una temperatura, excepto Calor/Frío, que empieza con dos.
- Sin equipos compatibles o con capacidades inciertas, la elección sigue disponible en lugar de suponer coincidencia.

Mantener y Solo temperatura combinan los modos efectivos posibles. Calor/Frío también permite cambiar si los destinos reales usan formatos distintos. La acción usa el botón existente de ajustes en escritorio y móvil; no añade una columna junto a las temperaturas. Los valores vinculados de presets son de solo lectura hasta desvincularlos.

Las Plantillas y Presets existentes conservan sus valores guardados al cambiar los ajustes del dispositivo. Un formato que ahora es incompatible se identifica con una acción explícita para corregirlo; abrir un editor no convierte ni elimina sus valores. Asignar recursos y copiar horarios valida el formato para cada destino.

<a id="reviewing-changes-to-the-mode-policy"></a>
### Revisar cambios de política por modo

Cambiar la selección previsualiza primero los horarios de Predeterminado, todos los Perfiles y los usos de Plantillas o Presets compartidos afectados. Las correcciones se aplican localmente al día y equipo dentro de Predeterminado o su Perfil. Introduce los objetivos que falten; Velair no elige temperaturas sustitutivas. Si una corrección activa de Room Assist es incompatible con el nuevo formato, la revisión explica que guardar la terminará automáticamente. Sus ajustes se conservan para modos compatibles. Otros objetivos temporales incompatibles deben corregirse o finalizar antes de aplicar el cambio.

La revisión agrupa los días afectados bajo Predeterminado o su Perfil. Tras **Comprobar cambios**, los grupos y días se muestran plegados para consultar sus recuentos. Abre un día para editar sus bloques; solo hay un editor de día abierto a la vez. Las listas grandes se dividen en páginas. **Siguiente elemento por revisar** lleva a la siguiente corrección, incluso en otra página. Plegar una sección o cambiar de página conserva lo introducido. Antes de la primera revisión solo aparecen **Comprobar cambios** y Cancelar. Después, **Guardar** sustituye a Comprobar cambios. Completa los valores y guarda: Velair valida con el backend las correcciones y bloqueos actuales y solo guarda si esa validación pasa. No hace falta una segunda comprobación separada. Los errores de validación, conexión o almacenamiento conservan lo introducido.

Añadir o quitar un modo con dos consignas durante la edición vuelve a Comprobar cambios y oculta Guardar hasta revisar la nueva selección. Los borradores de temperaturas se conservan, incluidos los valores alternativos únicos o de intervalo al volver a un formato anterior. Solo se corrigen los bloques afectados por la selección actual; los que vuelven a ser compatibles conservan sus referencias originales.

No hay selector del alcance de corrección. Corregir un bloque que utiliza un Preset crea un valor local integrado en ese bloque. Corregir un día vinculado a una Plantilla elimina el vínculo de ese día; sus demás bloques conservan sus valores y referencias a Presets no afectadas. Los demás días conservan sus vínculos. La revisión explica la desvinculación antes de guardar. Plantillas, Presets y otros destinos no cambian: cada día afectado necesita sus correcciones completas. Las modificaciones futuras del recurso original dejan de actualizar los bloques o el día desvinculados.

La revisión mantiene la configuración actual intacta hasta poder guardar juntos la política y las correcciones. Una modificación concurrente exige revisar de nuevo. Un fallo de almacenamiento mantiene la configuración anterior. Si un equipo deja de declarar un modo guardado, Velair lo conserva y avisa, en lugar de borrarlo silenciosamente. Room Assist solo termina después de guardar correctamente, sin restaurar su consigna anterior. Velair aplica entonces el objetivo nominal programado actual; si falla la entrega usa la recuperación habitual. Un guardado fallido conserva la corrección y configuración anteriores.

Seleccionar dos consignas para Calor, Frío o Auto no habilita Room Assist ni el Preacondicionamiento adaptativo para ellos. La asistencia térmica de intervalos sigue limitada a Calor/Frío; Regreso a casa aplica el objetivo nominal a la llegada.

<a id="repairing-saved-temperatures"></a>
## Corrección de temperaturas guardadas

Si cambia el intervalo admitido, selecciona **Ver en Diagnóstico** en Planificación. [Incidencias de planificación](diagnostics.es.md) indica de dónde procede cada objetivo guardado y qué intervalo acepta el termostato. Aunque se guarden los cambios correctamente, puede aparecer un recuento de bloques pendientes de corregir en otros horarios.

En Predeterminado, corrige el día o grupo de días seleccionado. En un Perfil, corrige todos los bloques afectados de ese Perfil antes de guardar. Los presets compartidos deben ser compatibles con todos los termostatos que los utilizan. Los controladores externos reciben una semana completa, por lo que toda la semana debe ser válida antes de publicarla. Al arrancar, Velair omite los objetivos locales fuera de rango y no los envía.

<a id="timeline-editing"></a>

## Edición de la línea temporal

La línea temporal es una representación visual de 24 horas del día seleccionado.

- Arrastra un bloque para mover su hora de inicio.
- Arrastra el borde de un bloque para redimensionar el intervalo entre bloques adyacentes.
- Utiliza la lista de bloques para indicar valores exactos de hora, modo y temperatura.

<a id="preconditioning"></a>

## Preparación

Para ausencias basadas en ocupación con llegadas semanales o puntuales preconfiguradas, consulta [Regreso a casa](planned-return.es.md). Configura la rutina en la pestaña Regreso a casa y utiliza su estado en directo para conocer los estados de cada fuente y modificar llegadas puntuales sin editar la semana guardada. **Programar regreso** puede esperar a confirmar la salida con una hora puntual incluso si la rutina semanal automática está desactivada. Sin fuentes de ocupación guardadas, el inicio explícito aplica Ausencia inmediatamente; la preparación normal y la llegada guardada siguen ejecutándose.

Elige [Restaurar configuración anterior](planned-return.es.md#restore-previous-setup) como destino para preparar el regreso según los horarios que usabas antes de salir, incluidas las excepciones por habitación. **Predeterminado** desactiva los Perfiles activos y aplica el horario predeterminado de cada habitación. En ambos casos, las pausas y los refuerzos temporales conservan su hora de finalización original.

La preparación permite a Velair iniciar un objetivo de confort programado antes de la hora visible del bloque para un climatizador gestionado.

Cuando se habilita para un climatizador en la pestaña Preparación del confort, la hora del bloque representa la hora deseada de confort. Velair puede aplicar antes el objetivo utilizando su predicción adaptativa, manteniendo visible la hora objetivo original en los próximos eventos.

Si Velair recalcula cuando ya está dentro de la ventana de preparación, aplica inmediatamente el objetivo cuando la temperatura actual aún necesita calefacción o refrigeración.

La pestaña Preparación del confort enumera los climatizadores gestionados en el orden configurado en Ajustes. Para cada climatizador permite:

- activar o desactivar la preparación;
- establecer un adelanto máximo de hasta 1440 minutos;
- establecer los parámetros del modelo adaptativo y la diferencia mínima de temperatura;
- inspeccionar por separado el aprendizaje de calefacción y refrigeración;
- restaurar los parámetros de ajuste a sus valores predeterminados;
- reiniciar una dirección de aprendizaje sin afectar a la otra.

La configuración se agrupa en tiempos y límites, modelo de aprendizaje, historial y contexto exterior opcional. Cuando el contexto exterior está desactivado, también lo está su selector de sensor. Los climatizadores no disponibles no pueden habilitar la preparación, y la pestaña explica el motivo.

Cada control de ajuste incluye ayuda contextual compacta. Sitúa el puntero sobre su icono de información, selecciónalo con el teclado o tócalo para ver cómo aumentar, reducir o habilitar ese ajuste afecta a la preparación.

La preparación es adaptativa. Velair predice cada evento futuro a partir de la diferencia actual de temperatura, primero con un modelo inicial local y después con historial local similar cuando existen suficientes observaciones completas. Las predicciones históricas aprenden el tiempo necesario por grado de cambio térmico, de modo que cambios pequeños de temperatura del pasado pueden escalarse para diferencias futuras mayores y cambios grandes anteriores pueden reducirse para diferencias menores. Las observaciones más similares y recientes tienen mayor influencia.

Velair no adelanta el inicio de bloques `Off`. Si la temperatura actual ya está suficientemente cerca del objetivo, mantiene la hora normal del bloque.

Para rangos nativos `heat_cool`, Velair utiliza el límite inferior cuando la habitación necesita calefacción y el superior cuando necesita refrigeración. Se sigue aplicando por adelantado el rango completo, y el aprendizaje registra qué límite dirigió la sesión.

Los detalles de configuración y los ejemplos de calefacción, refrigeración, sensor exterior, automatización y Lovelace están documentados en [Anticipación adaptativa](adaptive-preconditioning.es.md).

Antes de que comience un inicio adelantado, Velair escucha los cambios relevantes de temperatura de los climatizadores gestionados con preparación habilitada. Por defecto utiliza el atributo `current_temperature` del propio termostato. Si Room Sensor Assist está habilitado para ese climatizador, Velair utiliza el sensor de la habitación seleccionado como temperatura efectiva para las decisiones y el aprendizaje de preparación. Cuando la temperatura cambia lo suficiente para afectar a la diferencia actual, Velair agrupa la actualización con un pequeño retardo y recalcula localmente la siguiente acción del planificador. Los paneles abiertos también agrupan los cambios relevantes de temperatura interior o exterior configurada en una única actualización, sin consultas continuas. Si cambia el inicio adelantado del mismo evento visible, su fila se resalta brevemente para que el ajuste pueda apreciarse sin un diálogo ni una notificación global.

<a id="room-assist"></a>

## Room Assist

La pestaña Room Assist enumera los climatizadores gestionados en el orden configurado en Ajustes. Para cada climatizador permite configurar Room Sensor Assist.

El sensor de temperatura de habitación seleccionado es útil para válvulas termostáticas o termostatos cuyo sensor integrado está demasiado cerca de un radiador, una salida de aire u otra fuente local de calor. Seleccionar un sensor por sí solo no cambia el control de Velair. Solo se convierte en la temperatura efectiva de la habitación cuando Room Sensor Assist está habilitado, porque entonces Velair también ajusta el objetivo del termostato para que el actuador siga calentando o enfriando tomando como referencia la lectura del sensor externo de la habitación.

Los ejemplos detallados de calefacción, refrigeración, automatización y Lovelace están documentados en [Room Assist](room-assist.es.md).

Room Sensor Assist es una opción avanzada que requiere un sensor de temperatura de habitación, pero no Anticipación adaptativa. Para un bloque fijo `heat` o `cool` con una banda muerta distinta de cero, Velair trata los bordes inferior y superior de la banda como límites de conmutación. Mantiene una fase de ejecución hasta que el sensor externo alcanza el borde opuesto y después invierte la dirección: la calefacción fija se inicia de forma segura hacia el borde inferior y la refrigeración fija hacia el superior. La desviación máxima de asistencia limita la corrección con signo desde el borde actualmente activo. Una banda muerta de `0` conserva la corrección con signo anterior alrededor del objetivo central. Los objetivos escalares `auto` y `heat_cool` conservan ese comportamiento neutro, y los rangos nativos `heat_cool` conservan su comportamiento estable de banda de mantenimiento, de modo que Velair no fuerza una unidad automática a alternar activamente entre calefacción y refrigeración. La banda muerta utiliza por defecto `0.3 °C` o `1 °F`, admite pasos de `0.1` grados desde `0` hasta `5 °C` o `9 °F`, y se aplica inmediatamente al guardar. La desviación máxima de asistencia utiliza por defecto `2 °C` o `4 °F` y puede configurarse en pasos de `0.1` grados hasta `10 °C` o `18 °F`. El objetivo o rango visible del horario no cambia, y siguen aplicándose la alineación al paso de temperatura, la protección del horario y los límites físicos del climatizador. La fase solo existe durante la ejecución y comienza de nuevo después de cambiar el bloque, objetivo o modo, limpiar Room Assist o recargar la integración. Room Assist normal influye mediante la consigna y no puede anular el firmware del dispositivo. Usa un bloque `Off` para una parada programada o activa el Apagado del equipo para una orden explícita de Apagado en el límite de retirada existente.

Los ajustes de Room Assist se agrupan en **Cuándo solicitar y retirar**, **Respuesta del termostato**, **Protección y actualizaciones** y **Apagado del equipo**, con resúmenes de los valores guardados. Los controles normales guardan inmediatamente. **Entender y probar** abre un borrador separado y un ciclo ilustrativo acotado de Calor/Frío con los mismos cálculos. No se envía ni guarda nada hasta **Aplicar cambios**; el ejemplo no predice tiempos físicos de calefacción o refrigeración. Consulta [el ejemplo guiado](room-assist.es.md#understand-and-try) para comparación, herencia, demora efectiva y referencias de intervalos fijos compatibles.

El [Apagado del equipo](room-assist.es.md#equipment-shutdown) opcional reutiliza los mismos umbrales de histéresis para enviar `off` al terminar la demanda y restaurar el modo Calor/Frío y el objetivo programados actuales cuando vuelve. Está desactivado por defecto; sus mínimos encendido y apagado valen cero segundos. Requiere banda de control positiva, referencia externa válida, bloque explícito Calor/Frío y compatibilidad declarada con Apagado. El gráfico separa la acción solicitada y la protección pendiente del [Control de suministro](shared-climate-supply.es.md#equipment-shutdown), cuyas esperas transcurren a la vez sin añadir otro ciclo térmico.

Velair sigue la unidad de temperatura configurada en Home Assistant. No hay un ajuste separado de Celsius o Fahrenheit. Ajustes muestra esa unidad de Home Assistant como valor de solo lectura para verificar el comportamiento activo; cámbiala desde los ajustes del sistema de unidades de Home Assistant. Los nuevos horarios, plantillas integradas, umbrales de Confort, límites de Room Assist y valores predeterminados de Anticipación adaptativa son físicamente equivalentes en ambas unidades. Los sensores externos de temperatura se convierten antes de comparar sus lecturas con un objetivo del equipo.

Velair almacena los valores térmicos sin transformar en la unidad registrada con sus datos. Si Home Assistant cambia de unidad, Velair detiene la programación y las escrituras térmicas, crea una notificación persistente y ofrece en Ajustes una migración explícita desde la unidad almacenada a la unidad actual de Home Assistant. Continúa únicamente cuando todos los valores almacenados sigan utilizando la unidad de origen mostrada; los valores que ya estén en la unidad de destino se convertirían incorrectamente. Los horarios, plantillas, objetivos activos y anteriores de anulación, límites de Confort, valores de Room Assist, ajustes y tasas de Anticipación adaptativa y observaciones de aprendizaje se migran de forma atómica.

La actualización única desde datos publicados de Velair que solo admitían Celsius es distinta. Si Home Assistant ya utiliza Fahrenheit, Velair supone sin preguntar que esos datos antiguos están en Celsius, mantiene detenido el planificador e indica utilizar **Restablecer Velair**. El restablecimiento descarta la configuración antigua y crea atómicamente valores predeterminados nuevos en Fahrenheit. Después de esa actualización, los cambios posteriores de unidad de Home Assistant utilizan la conversión explícita completa descrita arriba y conservan los datos.

Las exportaciones actuales del formato de intercambio v33 conservan los valores sin transformar y declaran su unidad. Las versiones anteriores de Velair no pueden importar exportaciones v33; utiliza una versión compatible con v33 para restaurarlas. Los archivos antiguos compatibles, incluidos v4, v5, v8 y v9, siguen siendo importables. Las importaciones convierten los datos térmicos seleccionados cuando difieren la unidad del archivo y la actual de Home Assistant. Los archivos antiguos sin unidad se consideran Celsius porque todas las versiones publicadas de Velair que los generaron almacenaban valores Celsius. La exportación sigue disponible mientras la programación está detenida para actualizar la unidad, por lo que puedes guardar una copia de referencia antes de restablecer e importarla después.

Si un climatizador no estaba disponible al migrar o importar los datos, Velair comprueba sus límites y su paso efectivo de temperatura. Un `target_temp_step` válido publicado por Home Assistant tiene prioridad sobre el último paso comunicado y después sobre la alternativa manual configurada por zona. El panel advierte cuando un objetivo de horario almacenado ya no es compatible para que pueda editarse antes de depender de ese horario.

El comportamiento completo de actualización, migración, copia de seguridad y recuperación está documentado en [Unidades de temperatura y migración](temperature-units.es.md).

Cuando Room Sensor Assist está habilitado, su gráfico en directo separa **Habitación**, **Objetivo**, **Equipo** y **Consigna** en etiquetas compactas conectadas verticalmente con sus posiciones de temperatura. Expande una etiqueta para ver los detalles. **Normal** muestra la solicitud actual, el siguiente umbral efectivo y cualquier extra de preparación; **Detallado** añade la diferencia de habitación, el ajuste total y el extra ya incluido en ese total. Las etiquetas se sitúan sobre sus líneas de medida cuando hay espacio y debajo en caso contrario. Una flecha continua representa demanda y una discontinua apunta a la reanudación durante la espera; ninguna representa una tendencia medida del sensor ni actividad física HVAC.

Una franja fina rayada encima del eje muestra la banda de control nominal, con su leyenda debajo. Los umbrales efectivos de frenado se mantienen separados. Un intervalo nativo `heat_cool` raya solo los márgenes exteriores de Room Assist. Para un intervalo fijo de Calor o Frío, la franja rodea la consigna de referencia elegida. Corchetes separados muestran las bandas nominal y aplicada completas; **Detallado** mide su desplazamiento común con signo cuando no es cero. Una banda muerta cero no dibuja zona rayada y la leyenda muestra cero. Ocultar `show_room_assist_deadband` oculta el ajuste, la franja y la leyenda.

El gráfico muestra la solicitud una sola vez en su insignia de estado y el umbral de parada o reanudación junto a la flecha. **Explicación** abre un contexto breve debajo del gráfico sin repetir esas etiquetas ni las lecturas de temperatura; **Datos técnicos** agrupa las consignas del equipo, los límites de control y el origen y momento en la misma zona. Solo puede abrirse un detalle a la vez. Selecciona su botón de nuevo o pulsa Escape para cerrarlo; estos controles de presentación no cambian la solicitud.

Las etapas de cálculo, solicitud y aplicación que coinciden comparten un único valor conservando los nombres de todas las etapas; los valores diferentes, la información de la consigna de referencia de un intervalo y los límites de preparación permanecen separados. Las lecturas permanecen en el gráfico, y los grupos de extra de preparación o protección solo aparecen cuando son pertinentes. La demanda desconocida sigue siendo desconocida. Los valores proceden de Home Assistant y del estado de ejecución de Velair, sin crear un historial nuevo. Sin un bloque de temperatura gestionado activo, la pestaña muestra un estado de espera. Un sensor seleccionado con Assist apagado sigue guardado y aparece como inactivo.

Room Sensor Assist responde a eventos. Velair no consulta periódicamente las temperaturas. Solo escucha el sensor de habitación configurado y la entidad de climatización mientras la asistencia está activa, agrupa los cambios utilizando el ajuste Intervalo de actualización de cada climatizador, alinea los objetivos temporales al paso efectivo publicado, último comunicado o configurado, ignora movimientos menores que ese paso y restaura el objetivo programado real cuando se pausa el planificador, se pausa una zona, comienza un Refuerzo, el bloque apaga, el sensor deja de ser utilizable o se desactiva la función. Limpiar ese estado de ejecución también elimina cualquier fase de histéresis de modo fijo. Si Anticipación adaptativa ya ha iniciado por adelantado un bloque futuro, Room Sensor Assist sigue ese objetivo futuro hasta la hora de confort programada en lugar de volver al bloque anterior.

Cuando se desactiva la preparación para un climatizador, Velair no registra suscripciones de temperatura para preparación, no programa callbacks de recálculo, no inicia sesiones de aprendizaje ni guarda observaciones nuevas para ese climatizador. Las muestras aprendidas anteriormente se conservan y pueden reutilizarse al habilitar de nuevo la preparación.

Velair también conserva un historial compacto local de aprendizaje para los intentos de preparación. Abre una sesión de aprendizaje durante la ejecución cuando aplica por adelantado un objetivo de confort, y después almacena una observación compacta cuando el climatizador alcanza el umbral objetivo o llega la hora de confort. Las sesiones interrumpidas por Refuerzo, pausas, detenciones del planificador o cambios de horario se descartan.

La pestaña Preparación del confort muestra el estado local de aprendizaje por climatizador. Calefacción y refrigeración se supervisan por separado, y una dirección no admitida por la entidad de climatización se muestra como no disponible. Cuando Velair dispone de suficientes observaciones completas para una dirección compatible, puede utilizar historial local similar en lugar del modelo inicial.

Cada dirección compatible tiene una tarjeta compacta de estado que muestra si el aprendizaje está preparado, qué origen del modelo está activo y las recuentos de muestras completas, parciales e inválidas.

La pestaña también ofrece una acción para reiniciar el aprendizaje de cada dirección compatible. Recalibra calefacción o refrigeración desde cero de forma independiente, manteniendo los horarios, ajustes de preparación e historial de aprendizaje de la otra dirección.

**Restablecer ajustes predeterminados** pone a cero las compensaciones de calefacción y refrigeración y restaura los demás ajustes de preacondicionamiento del termostato. Se mantienen el estado de activación y los ajustes del sensor de habitación. Velair solo borra el aprendizaje del modo cuya compensación cambia. Por ejemplo, si la compensación de calefacción era de +2 °C y la de refrigeración de 0 °C, se borran las muestras de calefacción y se conservan las de refrigeración.

Un intento incompleto puede adelantar un arranque futuro. Los días más suaves pueden necesitar menos margen y los más exigentes conservan la protección. Velair evalúa el confort a la hora programada por separado de la muestra de aprendizaje. [Ejemplos](adaptive-preconditioning.es.md#partial-and-invalid-observations).

Velair mantiene historiales compactos separados de calefacción y refrigeración para que el uso estacional de una dirección no pueda desplazar el aprendizaje de la otra.

Todos los ajustes y cálculos de preparación se ejecutan localmente dentro de Home Assistant. Velair no envía el historial climático ni los datos de horarios a ningún servicio externo.

Los detalles para desarrolladores sobre estados locales de aprendizaje, salida de API y reglas de predicción están documentados en [Funcionamiento interno de la preparación adaptativa](../developer/adaptive-preconditioning.md).

<a id="environmental-comfort"></a>

## Confort ambiental

La pestaña Confort enumera los climatizadores gestionados en el orden configurado en Ajustes. Para cada uno puede supervisar temperatura de habitación, humedad y CO2. También puede mostrar lecturas opcionales de punto de rocío, humedad absoluta y Humidex calculadas localmente a partir de la temperatura y humedad efectivas o proporcionadas por un sensor existente de Home Assistant.

Confort solo supervisa. No cambia bloques de horarios, objetivos de climatización, modos de ventilador, presets ni pausas. En su lugar, Velair describe la habitación con condiciones comprensibles como `Frío y húmedo`, mantiene separada la calidad del aire por CO2, indica si las lecturas están completas y emite eventos de automatización cuando cambia esa evaluación.

La temperatura puede utilizar un sensor específico de Confort, el sensor de temperatura de habitación de Room Assist cuando esté configurado o el atributo `current_temperature` de la propia entidad de climatización. La humedad puede utilizar un sensor seleccionado o `current_humidity` de la entidad de climatización cuando esté disponible. El CO2 solo se evalúa cuando se selecciona un sensor de CO2.

El modelo Simple de Confort, predeterminado, utiliza un rango rectangular de temperatura y humedad. El modo Guiado convierte una referencia de humedad en el punto medio en una curva psicrométrica dependiente de la temperatura. El modelo personalizado sensible a la temperatura permite que los límites de humedad difieran en los extremos de temperatura más frío y más cálido; Velair interpola el rango efectivo y muestra su área objetivo inclinada sin afirmar que sea un confort universal. Las zonas existentes permanecen en el modelo Simple salvo que se cambie explícitamente.

Estas lecturas adicionales están desactivadas por defecto y siguen siendo informativas: no cambian las clasificaciones de Confort ni el comportamiento climático. Cuando Confort está desactivado para un climatizador, Velair no registra suscripciones de sensores de confort para él. Cuando está habilitado, solo escucha los sensores seleccionados relevantes y la entidad de climatización. No hay consultas continuas.

Confort también puede comparar la habitación con sensores explícitos de temperatura exterior y humedad opcional. El bloque **Interior frente a exterior** muestra la diferencia de temperatura, las humedades absolutas interior y exterior, y la humedad relativa que tendría el aire exterior a la temperatura interior. Cuando el backend identifica una dirección útil o un conflicto, Velair muestra un único mensaje prudente de ventilación; nunca trata la comparación como una orden. La configuración se mantiene dentro del panel plegado de ajustes de Confort, y desactivar la comparación conserva los ID de sensores seleccionados. Los controles de **Orientación de ventilación** por climatizador permiten exigir diferencias mayores o menores de temperatura, humedad proyectada y humedad del aire antes de mostrar ese mensaje; los márgenes prudentes originales siguen siendo los valores predeterminados.

Los detalles de configuración y los ejemplos de calefacción, refrigeración, CO2, automatización y privacidad están documentados en [Confort ambiental](comfort.es.md).

<a id="templates"></a>

## Plantillas

Las plantillas son conjuntos diarios reutilizables de bloques. Sus ajustes pueden ser manuales o utilizar presets compartidos de Velair. La pestaña Plantillas también contiene la biblioteca de presets climáticos; un preset de Velair comparte ajustes de climatización sin compartir las horas de los bloques.

La pestaña Plantillas permite:

- crear una plantilla nueva;
- renombrar una plantilla;
- editar sus bloques;
- aplicar una plantilla a climatizadores y días seleccionados;
- eliminar plantillas que no tengan días vinculados.

En Horarios, selecciona una plantilla como origen de un día para vincular sus horas o toda su configuración. Copiar una plantilla sigue siendo una operación separada.

La pestaña Horarios también puede guardar el día actual como plantilla nueva.

Al copiar o vincular una plantilla a un climatizador, Velair valida sus modos HVAC, tipos de objetivo, límites de temperatura y restricciones del proveedor. Los objetivos fuera de rango y los modos incompatibles se rechazan. Los ajustes manuales se adaptan a los pasos de temperatura compatibles; los valores de presets compartidos se adaptan para cada destino sin cambiar la biblioteca. Los ajustes opcionales incompatibles se filtran siempre que el bloque siga teniendo una acción válida.

Copiar bloques crea horas independientes de la plantilla, pero conserva las referencias activas a presets. Los vínculos **Solo horarios** comparten horas con asignaciones climáticas independientes. Los vínculos **Horarios y ajustes** comparten toda la plantilla, con controles de solo lectura en el destino. Los cambios de plantilla validan todos los días vinculados, incluidos los Perfiles inactivos. La edición conserva la posición de la plantilla en la biblioteca.

Consulta [Presets climáticos y plantillas vinculadas](linked-schedules.es.md) para todas las reglas y [Ejemplos prácticos](linked-schedule-examples.es.md) para configuraciones completas, alternativas de bloques nuevos, conversiones de vínculos, recuentos de uso y resolución de problemas.

Las plantillas pueden incluir todos los ajustes de climatización opcionales disponibles entre los climatizadores gestionados. Esto permite utilizar una plantilla en instalaciones mixtas. Cuando se aplica a un climatizador concreto, Velair conserva solo las opciones compatibles con él. Por ejemplo, una plantilla puede contener `fan_mode: quiet` para un aire acondicionado, pero ese campo se elimina automáticamente al aplicar la misma plantilla a una válvula termostática que no exponga modos de ventilador.

<a id="climate-profiles"></a>

## Perfiles climáticos

Los Perfiles climáticos alternan varias zonas entre planes semanales coordinados sin sobrescribir sus horarios predeterminados. Cada Perfil puede asignar a una zona un horario semanal alternativo, pausarla o mantener su horario predeterminado. Las zonas omitidas conservan sus horarios predeterminados. En **Pausar**, selecciona **Apagar y permitir ajustes externos** para apagar el equipo solo al entrar en esa pausa. Después puedes manejarlo sin salir del Perfil. Consulta todas las opciones de pausa en [Perfiles climáticos](climate-profiles.es.md).

Un Modo puede activar varios Perfiles juntos cuando sus zonas configuradas no se solapan. La activación directa sustituye el conjunto activo por un Perfil y selecciona Manual. Las zonas cubiertas por el conjunto activo anterior pero no por ese Perfil vuelven a sus horarios Predeterminados. La activación aplica los bloques activos en la hora actual, incluidos los iniciados en un día anterior, y cancela los Refuerzos de las zonas afectadas. Las pausas globales y por zona mantienen su prioridad.

El panel lateral utiliza **Planificación** como espacio completo de planificación. Elige **Planificaciones predeterminadas** para editar el plan semanal habitual, o **Planificaciones de Perfiles** para crear un Perfil y configurar un termostato cada vez con **Planificación predeterminada**, **Planificación del Perfil** o **Pausa**. Ambos orígenes ofrecen la misma línea temporal, opciones de bloque, plantillas y herramientas de clonación, pero cada uno conserva su propia forma de guardar: un día Predeterminado se guarda directamente, mientras los metadatos del Perfil y el comportamiento de los termostatos se guardan atómicamente como un único Perfil. Sigue siendo posible activar directamente un Perfil desde su fila. La pestaña separada **Modos** combina Perfiles en configuraciones reutilizables y no duplica su editor de horarios. Mientras Velair procesa las zonas afectadas, una barra global de operación muestra la zona actual, el número procesado y el resultado final de éxito o error parcial en todas las pestañas del panel. En Lovelace solo aparece en la tarjeta Configuración activa, donde se realizan las activaciones de Modos y Perfiles. Procesado significa que Home Assistant y Velair han terminado de gestionar esa zona, incluidos los casos en que una pausa o anulación evita necesitar una orden climática. No significa que la habitación haya alcanzado ya su temperatura objetivo. Los resultados correctos desaparecen automáticamente tras una breve confirmación. Los resultados parciales y fallidos permanecen visibles hasta descartarlos. Las automatizaciones de Home Assistant pueden activar un Perfil mediante `velair.activate_profile` o seleccionar un valor configurable en la entidad nativa `select.velair_mode` de Velair.

Consulta [Perfiles climáticos](climate-profiles.es.md) para detalles de configuración, automatización, reinicio, interacciones y portabilidad.

<a id="external-schedule-execution"></a>

## Ejecución externa de horarios

Normalmente, Velair guarda el plan semanal de una zona y lo ejecuta mediante su entidad `climate.*` de Home Assistant. Cuando **Ajustes → Sistemas externos** detecta un controlador compatible, una zona elegible puede delegar la ejecución en ese sistema. Velair publica entonces la semana efectiva completa seleccionada por Predeterminado, un Perfil o un Modo. La zona debe tener primero un horario efectivo guardado con al menos un bloque de temperatura; de lo contrario, Velair mantiene la ejecución local y explica el requisito en Ajustes.

Una zona gestionada externamente sigue limitada a horarios. Velair no envía acciones climáticas directas para Refuerzo, pausa o reanudación, Ajuste manual, Room Assist ni Anticipación adaptativa. El comportamiento **Pausa** de un Perfil no está disponible, mientras **Planificación predeterminada** y **Planificación del Perfil** seleccionan la semana que se publica. Los límites específicos del controlador se muestran una vez por sistema en uso en Ajustes y también se aplican al editar horarios Predeterminados y de Perfiles compatibles. Cuando un controlador requiere un punto implícito de continuidad a medianoche, el editor lo incluye en el uso visible de puntos diarios de cambio.

Resumen solo informa de **Publicando**, **Publicado** o **Error** después de un intento en la ejecución actual de Home Assistant. **Publicado** significa que la integración externa aceptó la llamada al servicio; no confirma que el controlador físico haya aplicado el horario. La zona conserva su actividad habitual de programación y el próximo evento, mientras un indicador compacto **Externo** muestra el controlador y el estado de publicación. Velair no consulta periódicamente, relee ni reintenta automáticamente. Consulta [Ejecución externa de horarios](external-systems.es.md) para sistemas compatibles, límites, comportamiento de transferencia y estado actual de validación.

<a id="clone-schedules"></a>

## Clonar horarios

Debajo del editor, Velair puede clonar el día actual:

- a otros días de la semana del mismo climatizador;
- al mismo día de la semana de otros climatizadores gestionados.

Para clonar días, **Lun–Vie**, **Fin de semana**, **Todos los días** y **Borrar selección** permiten seleccionar rápidamente los destinos, manteniendo disponibles los días individuales. Estos accesos solo cambian los destinos seleccionados; **Clonar** sigue siendo una acción explícita y nunca se incluye el día de origen.

Las acciones de clonación guardan primero los cambios pendientes cuando es necesario. Copian la configuración de origen, incluida la plantilla, el tipo de vínculo, las asignaciones de solo horas y las referencias a presets. Clonar un día independiente elimina el vínculo del destino para ese día; los demás días conservan sus vínculos. Los destinos incompatibles rechazan la clonación sin cambiar ningún destino seleccionado. Utiliza **Desvincular** después de clonar cuando el nuevo día deba dejar de seguir su plantilla.

<a id="pause-stop-and-resume"></a>

## Pausar, detener y reanudar

Velair tiene controles globales del planificador:

- **Pausar** suspende la ejecución automática de horarios durante un tiempo en minutos.
- **Detener** suspende indefinidamente la ejecución automática de horarios.
- **Reanudar** devuelve el planificador al modo automático.

Cuando hay una pausa temporal activa, el resumen muestra el tiempo restante y el progreso. Cuando termina, Velair aplica el bloque vigente en ese momento a cada zona bajo control automático. Las pausas independientes de cada zona siguen activas.

Las duraciones de pausa y Refuerzo se introducen en minutos. La interfaz de servicios de Home Assistant permite valores de hasta 10080 minutos, que son siete días.

Una pausa de zona afecta a un equipo gestionado o a su [grupo de habitación](room-groups.es.md). Las demás zonas siguen sus horarios. En **Resumen**, busca los controles debajo de **Automático / Manual** o selecciona el bloque de pausa con rayas en la línea temporal de hoy.

**Resumen**, la **tarjeta de climatización** y la **tarjeta Everyday** muestran cómo afecta la pausa al equipo. Si coinciden varios motivos, **Mantener apagado** tiene prioridad sobre **Ajustes externos permitidos**, que a su vez tiene prioridad sobre **Clima sin cambios**. El detalle de la línea temporal muestra el mismo comportamiento.

- Si solo hay una pausa, **Reanudar** debajo de **Automático / Manual** inicia directamente la cuenta atrás. Una pausa de grupo afecta a todos sus miembros.
- Seleccionar una pausa de zona en la línea temporal siempre abre un diálogo. Si hay un único motivo, elige **Cancelar** para conservarlo o **Reanudar** para iniciar la cuenta atrás en el diálogo. Si otro control impide aplicar el horario, **Eliminar** solo quita la pausa de zona y mantiene ese control.
- Si hay varios motivos activos, pulsa **Gestionar**. Elige el que quieras eliminar y confirma. La cuenta atrás aparece junto a ese motivo y los demás siguen visibles. El diálogo se cierra cuando solo queda un motivo. Una automatización puede volver a añadir el suyo la próxima vez que se active.

En Resumen y su línea temporal dispones de cinco segundos para pulsar **Deshacer**. Velair solo envía la solicitud de eliminación al terminar la cuenta atrás. Si cierras el diálogo de pausas o la tarjeta de origen durante la cuenta atrás, también se cancela la solicitud. Deshacer no puede recuperar una pausa que ya haya vencido. Las acciones de reanudación propias de las tarjetas de climatización y Everyday tienen efecto inmediato.

Al eliminar un motivo, los demás permanecen activos. Al terminar el último, Velair aplica el bloque actual si hay uno activo y la programación está permitida. En caso contrario, deja el equipo como está. El selector Automático/Manual controla por separado el [ajuste manual](manual-control.es.md).

<a id="boost"></a>

## Refuerzo

Refuerzo se aplica por zona climática. Anula temporalmente el horario de una entidad de climatización y deja que las demás zonas funcionen normalmente.

Cuando comienza un Refuerzo, Velair captura el estado del equipo de climatización actual restaurable de esa zona, incluido el modo HVAC y su objetivo único o rango completo cuando Home Assistant los expone. La instantánea también puede incluir opciones compatibles del dispositivo, como su preset, el modo del ventilador, los ajustes de oscilación y la humedad objetivo. Esta instantánea solo se utiliza para decidir qué debe suceder al finalizar el Refuerzo.

Al restaurar el estado guardado, Velair evita reenviar modos HVAC y opciones del dispositivo que ya coinciden. Si una opción necesita cambiar, la aplica antes de la temperatura o el rango final para que un preset del dispositivo no sustituya el objetivo de retorno previsto por una temperatura anterior. El efecto del preset del dispositivo sobre su programación nativa o la duración de su anulación sigue dependiendo de la integración de Home Assistant.

Refuerzo está disponible mediante servicios, scripts, automatizaciones y controles del panel de Home Assistant. Así, el editor principal de horarios se centra en su función mientras se permiten automatizaciones avanzadas como:

- iniciar un Refuerzo en una habitación desde un botón;
- iniciar un Refuerzo tras detectar movimiento;
- iniciar un Refuerzo desde un asistente de voz;
- iniciar un Refuerzo con un modo HVAC preferido.

Cuando vence o se cancela un Refuerzo, Velair resuelve la zona afectada en este orden:

1. Si hay un bloque activo de horario con un modo HVAC explícito, Velair aplica ese objetivo programado.
2. Si hay un bloque activo que apaga el climatizador, Velair lo apaga.
3. Si no hay ningún bloque activo, Velair restaura el estado capturado antes del Refuerzo.
4. Si el bloque de temperatura activo utiliza `Keep`, Velair aplica la temperatura o el rango completo actual de ese bloque con el modo HVAC guardado antes del Refuerzo. Se restauran las opciones guardadas del dispositivo salvo que el bloque actual seleccione otro valor. Si el modo guardado era apagado, Keep utiliza su primer modo compatible distinto de apagado habitual. Los modos guardados incompatibles o ausentes se notifican como errores de entrega en lugar de adivinarlos.

Por ejemplo, un equipo en Frío a 24 °C puede activar temporalmente un Refuerzo en Calor a 22 °C. Si el bloque activo es Mantener modo actual a 20 °C cuando termina el Refuerzo, Velair vuelve a Frío a 20 °C, sin enviar primero los antiguos 24 °C. Los bloques de solo temperatura, modo explícito, solo modo, solo opciones y apagado conservan su comportamiento habitual. Esta regla específica del retorno no modifica Keep al aplicar normalmente la programación.

Velair guarda un retorno pendiente antes de retirar el Refuerzo. Si Home Assistant se reinicia antes de confirmar la entrega, ese retorno se reanuda con el bloque vigente en ese momento, incluso cuando **Aplicar la planificación activa al arrancar** está desactivado. Esto completa un retorno ya iniciado; no reactiva el Refuerzo ni aplica la programación de todas las zonas. Una indisponibilidad temporal del dispositivo utiliza la recuperación de entrega existente. Un nuevo control manual, un Refuerzo, una pausa, un cambio de Perfil o Modo Velair, o la deshabilitación o reasignación de la zona sustituye al retorno anterior.

<a id="startup-behavior"></a>

## Comportamiento al iniciar

Por defecto, Velair restaura el estado guardado del planificador después de iniciar Home Assistant, pero no fuerza los equipos de climatización a un objetivo de horario.

Desde Ajustes puedes habilitar **Aplicar la planificación activa al arrancar**. Cuando está habilitado, Velair aplica el bloque activo actual a los climatizadores gestionados después de iniciar Home Assistant, siempre que el planificador esté en modo automático. Un bloque que comenzó en un día anterior sigue considerándose activo hasta que comienza el siguiente bloque semanal. Se respetan los Refuerzos activos.

Un retorno de Refuerzo pendiente se recupera independientemente de este ajuste, como se explica en [Refuerzo](#boost).

<a id="automation-blueprints"></a>

## Blueprints de automatización

Velair proporciona blueprints opcionales de Home Assistant mediante su documentación:

- alternar entre acciones elegidas de Casa/Ausencia desde una entidad consolidada de ocupación;
- pausar uno o varios climatizadores gestionados mientras alguna ventana o puerta seleccionada permanezca abierta;
- seleccionar Modos estacionales u otras acciones una sola vez tras confirmar un nuevo rango estacional, con notificaciones inmediatas para lecturas inválidas.

Utilizan eventos de estado de Home Assistant y retardos configurables, no consultas periódicas. El blueprint de ocupación puede informar cuando su grupo consolidado, sensor de plantilla o ayudante sigue no disponible, sin ejecutar acciones de Casa ni de Ausencia. El blueprint de ventanas identifica la pausa que crea, por lo que cerrar una ventana no puede eliminar una pausa manual ni una pausa perteneciente a otra automatización. Si un contacto sigue desconocido o no disponible, Home Assistant muestra una única notificación diagnóstica retardada para el conjunto de termostatos y la descarta automáticamente tras recuperarse; el contacto afectado sigue bloqueando la reanudación. Consulta [Blueprints de automatización](blueprints.es.md) para configuración, ejemplos, comportamiento al iniciar y la regla de una automatización por zona para contactos de ventanas.

El [blueprint estacional](blueprints/seasonal-climate-selection.es.md) confirma un nuevo rango estacional durante 30 minutos por defecto. Los cambios dentro de ese rango conservan el plazo original; las acciones se ejecutan una sola vez por cada entrada en el rango. Las comprobaciones al iniciar son únicamente diagnósticas. Utiliza su editor normal de acciones de Home Assistant para seleccionar Modos de Velair. Configura un Modo real de pausa y apagado si el tiempo templado debe detener la climatización; las acciones vacías dejan sin cambios el funcionamiento actual.

<a id="portability"></a>

## Portabilidad

La pestaña Ajustes puede exportar e importar un archivo JSON con versión.

El archivo puede contener:

- horarios de termostatos;
- plantillas;
- presets compartidos de bloques;
- ajustes del panel;
- aprendizaje de preparación adaptativa;
- definiciones de Perfiles climáticos;
- definiciones de Modos.

Las exportaciones conservan los dos tipos de vínculo de plantillas, referencias a presets, relaciones de Maestro de preacondicionamiento, políticas de formato y referencia del objetivo, pertenencia a grupos y configuración compartida. Los ajustes de zona también conservan las programaciones opcionales de sensores de Room Assist, el nivel de frenado seleccionado, el número de pasos de frenado Alto por zona, los márgenes mínimos independientes de solicitud y retirada y el límite opcional del objetivo programado, independientemente de las programaciones de temperatura y los Perfiles. Las referencias de ejecución aceptada del maestro permanecen locales y no se exportan. Exportar programaciones o Perfiles incluye las plantillas y presets necesarios como secciones adicionales seleccionadas. Si hay datos de grupo, se incluyen también los grupos, programaciones y Perfiles necesarios, incluso al partir de una exportación de aprendizaje. Las importaciones validan la configuración combinada, incluidos consumidores existentes de recursos sustituidos. Los presets se combinan por clave estable: las coincidentes se sustituyen y los presets locales ausentes permanecen. Los ajustes de zona también conservan el Apagado del equipo y sus tiempos mínimos encendido/apagado, independientemente de los horarios térmicos y los Perfiles.

Las exportaciones que incluyan un Perfil con **Apagar y permitir ajustes externos** requieren el modelo portátil 40. Para las demás, el modelo depende del contenido seleccionado.

Incluye **Ajustes** y **Planificación de termostatos** para transferir los ID de los sensores exteriores globales y las selecciones que los usan. Si solo exportas las zonas, las selecciones globales usarán los sensores del destino. Las exportaciones que incluyen sensores exteriores globales o referencias a ellos requieren como mínimo el modelo portátil 39.

Exporta **Ajustes** para incluir los grupos de compatibilidad HVAC y sus preferencias de notificación. Los archivos con estos grupos requieren el modelo portátil 38. La instalación de destino debe gestionar todos los equipos seleccionados. Las copias omiten los detalles de los incidentes.

En los demás casos, las exportaciones que incluyen alguna zona con **Reintentos automáticos de entrega** desactivados usan el modelo 37. Las copias anteriores de las zonas mantienen los reintentos activados por defecto. En los demás casos, las exportaciones que incluyen Regreso a casa con **Restaurar configuración anterior** usan el modelo 36 y requieren un importador compatible con ese destino. En los demás casos, las exportaciones que incluyen una zona con alineación **Cero** usan el modelo 35 y requieren un importador compatible con la alineación del paso de temperatura. Las copias anteriores de las zonas usan **Mínimo del dispositivo**. En los demás casos, las exportaciones usan el modelo 34 cuando incluyen una fuente de demanda configurada para un suministro compartido o un termostato. Esos archivos requieren Velair 1.9.3-beta.11 o una versión posterior compatible. Las exportaciones sin ninguno de estos ajustes usan el modelo 33, que se puede importar desde Velair 1.9.3-beta.9 y versiones posteriores compatibles. Las importaciones antiguas compatibles usan histéresis si no se ha configurado una fuente de demanda. Si faltan los ajustes de Apagado del equipo, este queda desactivado con ambos tiempos mínimos a cero. Si necesitas volver a una versión anterior, conserva una exportación de esa versión. Consulta [el ejemplo de copia](linked-schedule-examples.es.md#back-up-the-whole-setup).

Al importar, Velair permite elegir qué secciones sobrescribir. La importación sustituye los datos seleccionados, así que exporta primero si necesitas un punto de recuperación. Las definiciones de Perfiles y Modos se pueden exportar e importar, pero su selección activa no. Velair conserva los ID de Perfiles activos que sigan existiendo y solo vuelve a los horarios predeterminados cuando no queda ninguno.

Cada exportación nueva registra su unidad de temperatura. Al importar un archivo del otro sistema de unidades, Velair convierte los valores térmicos seleccionados a la unidad actual de Home Assistant. Los valores vinculados a un climatizador disponible se alinean con su paso efectivo de objetivo; los valores independientes utilizan una precisión segura cuando no hay un paso común de dispositivo. La alternativa manual por zona se puede exportar e importar, mientras que el último paso observado de una entidad de climatización local se excluye deliberadamente de la exportación. Las exportaciones antiguas sin unidad registrada se anuncian en la pantalla de importación y se interpretan como Celsius.

El aprendizaje de Preacondicionamiento adaptativo se vincula al ID exacto de la unidad de control: ID de entidad de Home Assistant para un equipo independiente o ID interno estable de grupo. El aprendizaje sin unidad coincidente se muestra antes de importar y se omite. Para unidades coincidentes, sustituye la calibración; el aprendizaje local ausente del archivo permanece. Los historiales del grupo no se reparten entre los miembros. Consulta [Grupos de habitación](room-groups.es.md#learning-and-membership-changes) antes de quitar miembros o disolverlo.

Restaurar una copia del aprendizaje de grupo restaura también la pertenencia y las secciones de configuración compartida necesarias. Revisa esas dependencias en la vista previa; no es una restauración aislada de calibración que deje intactos los miembros.

Los valores de configuración de preparación ya están incluidos en **Horarios de termostatos**. La sección separada **Aprendizaje de preparación** contiene el historial de calibración local costoso de obtener.

<a id="maintenance"></a>

## Mantenimiento

La pestaña Ajustes muestra información técnica de versiones:

- compilación del frontend;
- versión del formato de exportación;
- versión de almacenamiento/modelo;
- versión de la integración.

También incluye una acción de restablecimiento. Restablecer elimina los datos de planificación guardados en Velair, incluidos horarios, plantillas, preferencias de visualización de zonas, Refuerzo y pausas activos, políticas de ajustes externos por climatizador y Ajustes manuales activos, ajustes de Confort y Room Assist, ajustes y aprendizaje de Anticipación adaptativa y comportamiento al iniciar. Después recrea valores predeterminados según la unidad para los climatizadores gestionados actualmente. Se conservan las categorías seleccionadas en Diagnóstico y su registro actual de ejecución. Tu cuenta de Home Assistant conserva sus preferencias de navegación. Si quieres recuperar las pestañas predeterminadas, usa **Restablecer pestañas** en el editor del menú. Velair solicita confirmación antes de restablecer los datos de planificación.

<a id="services"></a>

## Servicios

Velair expone servicios de Home Assistant para automatizaciones y scripts:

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

Los servicios dirigidos a una entidad solo funcionan con climatizadores seleccionados durante la configuración. Si se proporciona una entidad de climatización no gestionada, Velair rechaza la llamada al servicio antes de cambiar nada.

<a id="velairupdate_block_preset"></a>

### `velair.update_block_preset`

Actualiza un preset compartido guardado utilizando su `preset_key` estable. Las actualizaciones parciales conservan los campos omitidos; una sustitución explícita puede cambiar su acción. Los cambios afectan a todas las referencias y utilizan la validación normal, la prioridad de las anulaciones y el recálculo de Preparación. Consulta [Automatizaciones de presets](preset-automations.es.md) para la referencia de campos y los ejemplos de temperatura exterior, rango, opciones del dispositivo y apagado/restauración. Este servicio cambia una definición compartida; no selecciona otro preset para un bloque.

<a id="velairactivate_profile"></a>

### `velair.activate_profile`

Activa un Perfil climático guardado y aplica inmediatamente el comportamiento efectivo actual. Sustituye todo el conjunto activo de Perfiles; las zonas que no cubra el Perfil seleccionado vuelven a sus horarios Predeterminados. Utiliza el ID estable del Perfil mostrado por Velair en lugar de su nombre visible editable. Una activación directa establece el selector de Modo en `manual`. Omitir `profile_id` sigue devolviendo a los horarios predeterminados por compatibilidad; las automatizaciones nuevas deben utilizar explícitamente `velair.deactivate_profile`.

```yaml
action: velair.activate_profile
data:
  profile_id: vacation
```

<a id="velairdeactivate_profile"></a>

### `velair.deactivate_profile`

Desactiva todos los Perfiles activos y devuelve inmediatamente cada zona a su horario predeterminado.

```yaml
action: velair.deactivate_profile
```

<a id="velairset_temperature"></a>

### `velair.set_temperature`

Establece una entidad de climatización gestionada en una temperatura única o en un rango de objetivos inferior y superior. `hvac_mode` es opcional.

Es un servicio práctico limitado al ámbito de Velair, no un sustituto de `climate.set_temperature` de Home Assistant. Las diferencias son:

- solo acepta entidades de climatización gestionadas por Velair;
- valida el objetivo con las capacidades y límites de temperatura conocidos por Velair;
- utiliza las reglas alternativas de modo HVAC de Velair cuando se proporciona un modo o cuando es necesario encender el climatizador.

Utiliza los servicios de climatización nativos de Home Assistant para un control de climatización genérico. Utiliza `velair.set_temperature` cuando una automatización deba actuar únicamente sobre climatizadores gestionados por Velair.

También pueden proporcionarse los campos opcionales `fan_mode`, `preset_mode`, `swing_mode`, `swing_horizontal_mode` y `humidity`. Velair solo aplica los campos compatibles con el climatizador de destino.

```yaml
action: velair.set_temperature
data:
  entity_id: climate.living_room
  temperature: 21
  hvac_mode: heat
  fan_mode: quiet
```

Para un rango, omite `temperature` y proporciona ambos límites:

```yaml
action: velair.set_temperature
data:
  entity_id: climate.living_room
  target_temp_low: 20
  target_temp_high: 24
  hvac_mode: heat_cool
```

`temperature` y los campos de rango son mutuamente excluyentes. Los dos límites del rango deben proporcionarse juntos.

<a id="velairset_hvac_mode"></a>

### `velair.set_hvac_mode`

Establece un modo HVAC anunciado distinto de apagado sin enviar una temperatura objetivo. Velair solo acepta climatizadores gestionados cuya ejecución es local, valida el modo con la entidad y registra la orden como una acción propia de Velair para no confundirla con un ajuste externo.

```yaml
action: velair.set_hvac_mode
data:
  entity_id: climate.living_room
  hvac_mode: auto
```

Utiliza este servicio cuando una automatización de Velair deba cambiar únicamente el modo HVAC. Velair no incluye un objetivo escalar ni un rango en la llamada; la integración climática o el dispositivo aún pueden ajustar internamente su propio estado al cambiar de modo. Una entrega correcta desactiva Room Assist activo porque Velair ya no controla una temperatura objetivo para esa orden. Una entrega fallida deja Room Assist sin cambios y no emite ningún evento de objetivo aplicado correctamente.

Utiliza el servicio nativo `climate.set_hvac_mode` de Home Assistant para el control genérico fuera de Velair. El modo `off` se rechaza deliberadamente; utiliza la pausa, horario o acción climática adecuada de Velair para esa intención separada.

<a id="velairapply_schedule"></a>

### `velair.apply_schedule`

Aplica inmediatamente el bloque de horario activo. Si se omite `entity_id`, Velair aplica el bloque activo a todos los climatizadores gestionados.

```yaml
action: velair.apply_schedule
data:
  entity_id: climate.living_room
```

<a id="velairboost"></a>

### `velair.boost`

Anula temporalmente una entidad de climatización. Cuando vence el Refuerzo, Velair aplica el objetivo explícito del horario activo si existe, o restaura el estado del equipo de climatización capturado antes del Refuerzo cuando no hay un objetivo explícito que aplicar.

```yaml
action: velair.boost
data:
  entity_id: climate.living_room
  temperature: 22
  duration_minutes: 45
  hvac_mode: heat
  fan_mode: high
```

Velair captura el estado del equipo de climatización restaurable antes de aplicar el Refuerzo. El Refuerzo se rechaza cuando el climatizador no está disponible y ese estado no puede capturarse con seguridad.

Por defecto, iniciar un refuerzo requiere `duration_minutes` y sustituye cualquier refuerzo existente. Para evitar sobrescribir un ajuste de otra persona, usa el campo opcional `expected_boost_start`.

- Envía la cadena `"none"` y una duración para iniciar el refuerzo solo si no hay otro activo.
- Para editar un refuerzo, indica la cadena exacta de `started_at` de `active_overrides` en la respuesta de planificación de Velair. Omite `duration_minutes` para conservar la hora de finalización original o proporciona otra duración para cambiarla. Si omites el modo HVAC o las opciones del climatizador, se conservan. Consulta el nuevo `started_at` antes de volver a editar.

Velair rechaza el cambio si el refuerzo ya ha vencido, se ha cancelado o se ha sustituido. Todo refuerzo tiene una hora de finalización.

Un Refuerzo de rango utiliza `target_temp_low` y `target_temp_high` en lugar de `temperature`, siguiendo las mismas reglas que `velair.set_temperature`.

Como alternativa, indica `temperature_offset` en lugar de `temperature` o de un intervalo de temperaturas objetivo. Velair lee el objetivo actual que comunica el equipo de climatización antes de retirar las correcciones de Room Assist o de preparación, suma una sola vez el desplazamiento con su signo e inicia un Refuerzo normal con un objetivo fijo. No utiliza ni sigue el objetivo programado. El desplazamiento usa la unidad de temperatura configurada en Home Assistant, también en grupos cuyos dispositivos tienen unidades nativas distintas: un valor negativo reduce el objetivo y uno positivo lo aumenta, también en refrigeración.

Por ejemplo, para reducir en tres grados el objetivo actual del equipo:

```yaml
action: velair.boost
data:
  entity_id: climate.living_room
  temperature_offset: -3
  duration_minutes: 60
```

Para aumentarlo en dos grados:

```yaml
action: velair.boost
data:
  entity_id: climate.living_room
  temperature_offset: 2
  duration_minutes: 30
```

Si el objetivo calculado supera los límites efectivos del climatizador en Velair, el Refuerzo relativo utiliza el objetivo compatible más cercano e informa del objetivo solicitado, el objetivo aplicado y el límite alcanzado en una única notificación persistente de Home Assistant. El redondeo normal al paso de temperatura del equipo no genera esa advertencia. Por ejemplo, `28 °C + 5 °C` con un máximo de `30 °C` inicia un Refuerzo a `30 °C`. En los intervalos, ambos límites se desplazan juntos y conservan su amplitud: `20–24 °C + 3 °C` con un máximo de `25 °C` se convierte en `21–25 °C`. Un desplazamiento bloqueado por completo por un límite sigue iniciando un Refuerzo con el objetivo sin cambios.

Un Refuerzo relativo requiere un objetivo comunicado válido y un formato de objetivo y un modo HVAC compatibles. Se rechazan los estados ausentes, no válidos o no disponibles; Velair no los sustituye por la temperatura ambiente ni por un objetivo programado. Los grupos requieren un objetivo común comunicado por los equipos. Cada nueva llamada al servicio vuelve a leer el objetivo y puede acumular desplazamientos; los reintentos de entrega y los reinicios reutilizan el objetivo absoluto almacenado. La duración, la cancelación, la sustitución y el comportamiento de retorno son los mismos que en otros Refuerzos. Los formularios del panel y de las tarjetas siguen aceptando objetivos absolutos.

La notificación de límite se crea después de que Home Assistant acepte el Refuerzo limitado; un fallo de la notificación no bloquea el control de climatización. La advertencia termina con su Refuerzo o con una sustitución correcta. Al iniciar la integración se borran las advertencias anteriores sin recalcular el desplazamiento ni recrear la advertencia. El evento `boost_started` informa del objetivo absoluto resuelto, como de costumbre.

<a id="velaircancel_boost"></a>

### `velair.cancel_boost`

Cancela anticipadamente un Refuerzo activo. Utiliza el mismo comportamiento de retorno que el vencimiento normal: un bloque de temperatura con `Keep` combina su objetivo actual con el modo HVAC anterior al Refuerzo, mientras que los bloques explícitos conservan su comportamiento habitual. Sin un bloque programado aplicable, Velair restaura el estado guardado del equipo, incluidas las opciones compatibles del dispositivo. Llamarlo cuando no hay un Refuerzo activo no tiene efecto.

```yaml
action: velair.cancel_boost
data:
  entity_id: climate.living_room
```

<a id="velairenable_room_sensor_assist"></a>

### `velair.enable_room_sensor_assist`

Habilita Room Sensor Assist para un climatizador gestionado. El climatizador debe tener ya un sensor de temperatura de habitación configurado en la pestaña Room Assist.

```yaml
action: velair.enable_room_sensor_assist
data:
  entity_id: climate.living_room
```

<a id="velairdisable_room_sensor_assist"></a>

### `velair.disable_room_sensor_assist`

Desactiva Room Sensor Assist para un climatizador gestionado. Si Velair estaba aplicando un objetivo asistido, restaura el objetivo programado actual.

```yaml
action: velair.disable_room_sensor_assist
data:
  entity_id: climate.living_room
```

<a id="velairpause"></a>

### `velair.pause`

Pausa la ejecución automática de horarios. Omite `duration_minutes` para detener indefinidamente la ejecución automática.

```yaml
action: velair.pause
data:
  duration_minutes: 60
```

<a id="velairresume"></a>

### `velair.resume`

Reanuda la ejecución automática de horarios y aplica el horario actual.

```yaml
action: velair.resume
```

<a id="velairpause_zone"></a>

### `velair.pause_zone`

Pausa la ejecución automática de horarios para una entidad de climatización gestionada mientras el resto de Velair sigue funcionando. Omite tanto `duration_minutes` como `until_next_block` para pausar esa zona indefinidamente.

Usa `until_next_block: true` para terminar esta pausa al inicio del siguiente bloque del horario efectivo de la zona. Se usa la hora nominal del bloque, no el inicio anticipado de preacondicionamiento. El vencimiento se fija al llamar al servicio y sobrevive a reinicios; los cambios posteriores del horario no lo desplazan. No se puede combinar con `duration_minutes`, y la llamada falla sin cambiar la zona si no existe ningún bloque futuro. Los demás motivos de pausa mantienen la zona pausada hasta que también finalicen.

```yaml
action: velair.pause_zone
data:
  entity_id: climate.guest_room
  pause_id: external_control
  action: none
  until_next_block: true
```

El campo opcional `action` determina cómo responde el equipo.

| Acción | Al comenzar la pausa | Si alguien enciende el equipo durante la pausa |
| --- | --- | --- |
| `none` (predeterminada del servicio) | Lo deja como está. | Lo deja encendido. |
| `turn_off` | Lo apaga. | Vuelve a apagarlo. |
| `turn_off_once` | Lo apaga una vez. | Lo deja encendido. |

Usa **Apagar y permitir ajustes externos** (`turn_off_once`) para que alguien pueda volver a encender la calefacción o la refrigeración desde Home Assistant o el termostato sin reanudar la programación. El cambio no inicia un ajuste manual ni modifica el vencimiento de la pausa. Si otro motivo activo exige `turn_off`, el equipo permanece apagado.

Con `turn_off_once`, Velair solo solicita el apagado una vez. Si el equipo no está disponible, la programación se pausa igualmente. Velair omite los reintentos al reconectarse y tras un reinicio para respetar los cambios externos posteriores. Renovar la misma pausa identificada con `turn_off_once` tampoco modifica el estado del equipo.

Las automatizaciones también pueden enviar un `pause_id` opcional con entre 1 y 128 letras, números, puntos, guiones bajos, dos puntos o guiones, comenzando por una letra o un número. Una pausa identificada añade un motivo sin sustituir los motivos con otros ID. Reutilizar el ID actualiza únicamente ese motivo; repetir exactamente la misma llamada no tiene efecto. Las llamadas sin `pause_id` sustituyen las pausas independientes de zona por una única pausa manual. El motivo de [ajuste manual](manual-control.es.md) se gestiona por separado.

Usa `expected_unpaused: true` para rechazar la solicitud si ya hay algún motivo de pausa activo en la zona, incluido el ajuste manual. Las tarjetas de climatización y Everyday utilizan esta comprobación para conservar las pausas que hayan comenzado mientras el formulario estaba abierto. Funciona con o sin `pause_id` y solo comprueba los motivos de esta zona. Omite el campo o usa `false` para mantener el comportamiento predeterminado descrito anteriormente.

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

Reanuda la ejecución automática de horarios para una entidad de climatización gestionada. Por defecto, Velair aplica el bloque de horario actualmente activo para ese climatizador cuando existe. Si no se aplica ningún bloque en ese momento, deja el climatizador sin cambios.

Cuando se proporciona `pause_id`, Velair elimina únicamente ese motivo. Los demás motivos mantienen pausada la zona y el horario solo se aplica cuando termina el último. Utiliza `resume_all: true` para eliminar explícitamente todas las pausas independientes de la zona. Se conserva el ajuste manual. Omitir ambos campos conserva el comportamiento antiguo de reanudar todo. Los campos no pueden combinarse, y se rechaza `resume_all: false` sin un ID.

Los motivos vencen de forma independiente. Si alguno de los motivos restantes utiliza `turn_off`, la acción efectiva de pausa sigue siendo apagar. Los Refuerzos se rechazan mientras una zona está pausada.

```yaml
action: velair.resume_zone
data:
  entity_id: climate.guest_room
  apply_current_schedule: true
  pause_id: window_guard
```

<a id="velairset_daily_schedule"></a>

### `velair.set_daily_schedule`

Sustituye el horario de un día de la semana para un climatizador gestionado.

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

Los bloques pueden incluir valores opcionales de `fan_mode`, `preset_mode`, `swing_mode`, `swing_horizontal_mode` y `humidity`. Los valores no compatibles con el climatizador de destino se eliminan antes de guardar o aplicar el horario.

Utiliza `action: set_climate_options` con uno o varios de estos campos y sin temperatura ni `hvac_mode` para llamar únicamente a sus servicios de Home Assistant. Por ejemplo:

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

Copia un día Predeterminado guardado, incluidos su vínculo de plantilla y referencias a presets, a los días seleccionados. Omite `target_entity_ids` para copiar dentro del climatizador de origen, o proporciona esa lista para copiar a otros climatizadores gestionados. Cada combinación seleccionada de climatizador/día se valida y guarda en una única transacción.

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

Para copiar la misma configuración del lunes a otros termostatos:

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

El servicio copia el último origen guardado bajo el bloqueo de configuración. El campo opcional `expected_revision` rechaza la operación si la configuración ha cambiado; el panel proporciona automáticamente su revisión actual. Los Perfiles se editan y guardan mediante su propio flujo de Perfil completo. Copiar un día independiente guardado elimina los vínculos de plantilla de los días de destino seleccionados; los demás días se conservan.

<a id="velairclear_schedule"></a>

### `velair.clear_schedule`

Vacía el horario de un día de la semana. Omite `weekday` para vaciar todos los días de ese climatizador gestionado.

```yaml
action: velair.clear_schedule
data:
  entity_id: climate.living_room
  weekday: sunday
```

<a id="automation-events"></a>

## Eventos de automatización

Velair también emite eventos de Home Assistant que pueden utilizarse como disparadores de automatización. Estos eventos son transitorios; no se almacenan como configuración ni sustituyen a las entidades diagnósticas.

Todos los eventos de ejecución utilizan el mismo tipo de evento de Home Assistant:

```text
velair_event
```

El campo `event` de la carga identifica los cambios del conjunto de Perfiles, los cambios de modo del planificador, los objetivos aplicados, los planes y observaciones de Anticipación adaptativa, los cambios de Confort ambiental, los cambios de estado y objetivo de Room Assist, los Refuerzos y las pausas de zona.

Consulta [Eventos de automatización](automation-events.es.md) para las reglas exactas de emisión, el comportamiento de deduplicación, los campos disponibles y un ejemplo completo de carga para cada tipo de evento.
