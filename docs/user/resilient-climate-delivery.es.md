<a id="resilient-climate-delivery"></a>

# Entrega resiliente de órdenes de climatización
<!-- velair-docs:start -->
Traducciones: [Original en inglés](resilient-climate-delivery.md) · [Español](resilient-climate-delivery.es.md) · [Français](resilient-climate-delivery.fr.md) · [Deutsch](resilient-climate-delivery.de.md) · [Italiano](resilient-climate-delivery.it.md) · [Nederlands](resilient-climate-delivery.nl.md) · [Polski](resilient-climate-delivery.pl.md) · [Português (Brasil)](resilient-climate-delivery.pt-br.md) · [Português (Portugal)](resilient-climate-delivery.pt-pt.md) · [Русский](resilient-climate-delivery.ru.md) · [Estado de las traducciones](../translation-status.md)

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

Velair conserva la intención de control del programador cuando un termostato gestionado está reconectándose temporalmente.

Si una entidad pasa a `unknown` o `unavailable`, Velair espera a que Home Assistant vuelva a indicar que está disponible. Se basa en cambios de estado; no consulta periódicamente el dispositivo. Cuando se reconecta, Velair comprueba qué debe estar activo *ahora*. No repite la orden que estaba vigente antes de la desconexión.

Por ejemplo, supón que un Perfil Ausente solicitaba 17 °C mientras un termostato estaba desconectado. Si se selecciona el Modo En casa antes de que se reconecte, Velair calcula y envía el objetivo actual de En casa, no los datos obsoletos de 17 °C. La misma regla se aplica a Modos, Refuerzo, Pausa, Room Assist y al inicio anticipado del Preacondicionamiento adaptativo.

<a id="automatic-delivery-retries"></a>

## Reintentos automáticos de entrega

En **Ajustes → Equipos y grupos**, despliega una zona con control local. En **Comportamiento**, la opción **Reintentos automáticos de entrega** está activada por defecto. Los miembros de un grupo de habitación comparten este ajuste.

Si tu centralita ya pone las órdenes en cola, desactiva la opción. Velair hará un solo intento por cada nueva solicitud, aunque Home Assistant rechace la llamada. Si la acepta, Velair espera hasta 5 segundos para confirmar la consigna y sigue reconociendo las confirmaciones que lleguen más tarde. Al desactivar la opción se cancelan los reintentos pendientes y se deja terminar la llamada en curso. Guardar este ajuste no envía ninguna orden al equipo.

Si la zona estaba desconectada antes del primer intento, Velair enviará la solicitud vigente cuando se reconecte. Con los reintentos desactivados, volver a conectarse después de un intento no provoca otro envío. Un grupo configurado para enviar a todos sus miembros hace su intento en cuanto hay al menos uno disponible. Los miembros desconectados en ese momento se perderán la orden si los reintentos están desactivados.

Con los reintentos activados, si Home Assistant rechaza una llamada o el equipo sigue comunicando una consigna distinta, Velair hace hasta dos intentos adicionales. Espera unos 2 segundos antes del primero y unos 10 segundos más antes del segundo. Tras el último intento aceptado, espera 5 segundos para confirmar la consigna. Si el equipo comunica antes el valor solicitado, Velair lo confirma y deja de reintentar el envío.

La recuperación es independiente para cada zona gestionada. Si varios equipos independientes cambian de bloque a la vez, solo se reintenta el que mantiene un objetivo distinto. Los demás no se retrasan ni reciben otra vez sus órdenes. Estas comprobaciones utilizan los estados comunicados por Home Assistant y los listeners de cambios de estado existentes, sin lecturas periódicas del dispositivo.

Antes de reintentar, Velair comprueba de nuevo la intención actual, incluido cualquier bloque, Refuerzo o pausa nuevos. Una intención más reciente o detener o descargar Velair cancela el trabajo pendiente obsoleto de ese equipo. Diagnóstico muestra si la confirmación está pendiente, completada, recuperada tras un reintento o sigue sin confirmar. Un fallo silencioso recuperado también permanece en el historial limitado de entrega de órdenes.

Con los reintentos activados, al reconectarse se conservan el plazo de confirmación pendiente y los reintentos restantes. Si no había ninguna recuperación pendiente, se inicia un nuevo ciclo de entrega para la consigna actual. Las actualizaciones de estado habituales no restablecen el límite de reintentos. Si más tarde el equipo comunica la consigna solicitada, la discrepancia desaparece sin enviar otra orden.

Cuando Home Assistant se detiene o se reinicia, Velair cancela las tareas de recuperación y los temporizadores de confirmación pendientes sin esperar a los equipos desconectados.

Las acciones manuales de temperatura se ejecutan una sola vez. Velair no aplica posteriormente un objetivo manual antiguo cuando el dispositivo se reconecta.

Con **Apagar y permitir ajustes externos** (`turn_off_once`), Velair también hace un único intento, incluso si los reintentos están activados. Si el equipo estaba desconectado, la pausa de zona o de Perfil sigue activa. Al reconectarse, Velair omite el apagado para respetar cualquier cambio externo posterior.

Un evento de aplicación de Velair significa que Home Assistant aceptó la secuencia completa de llamadas de climatización, incluido el modo solicitado y las opciones compatibles. No confirma que el equipo físico haya alcanzado la temperatura. Utiliza el estado de la entidad de climatización y el diagnóstico de la integración del dispositivo para observar su funcionamiento físico.

Este comportamiento admite calefacción, refrigeración, temperaturas objetivo únicas, intervalos nativos `heat_cool`, acciones de apagado y opciones compatibles de ventilador, preset, oscilación y humedad. Los bloques de solo opciones utilizan el mismo criterio de entrega sin establecer un objetivo ni un modo HVAC. Sus llamadas de servicio se ejecutan en secuencia: si falla una llamada posterior, una opción anterior puede haber cambiado ya, pero Velair no informa de que el bloque completo se haya aplicado.
