<a id="velair-sensor-reference"></a>

# Referencia de sensores de Velair
<!-- velair-docs:start -->
Traducciones: [Original en inglés](sensors.md) · [Español](sensors.es.md) · [Français](sensors.fr.md) · [Deutsch](sensors.de.md) · [Italiano](sensors.it.md) · [Nederlands](sensors.nl.md) · [Polski](sensors.pl.md) · [Português (Brasil)](sensors.pt-br.md) · [Português (Portugal)](sensors.pt-pt.md) · [Русский](sensors.ru.md) · [Estado de las traducciones](../translation-status.md)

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

Velair crea entidades de Home Assistant para que los paneles y las automatizaciones puedan consultar el contexto actual del programador, el confort, el envío de órdenes y cada equipo sin abrir el panel de Velair.

Los ID de entidad que aparecen aquí son ejemplos. Home Assistant puede añadir sufijos o permitirte renombrar las entidades, por lo que debes utilizar los ID reales de tu propio registro de entidades.

<a id="quick-guide"></a>

## Guía rápida

| Entidad | Se crea para | Uso recomendado |
| --- | --- | --- |
| **Próximo evento programado** | Integración de Velair | Mostrar la próxima acción prevista de Velair. |
| **Estado del planificador** | Integración de Velair | Comprobar si la programación está inactiva, programada, pausada o bajo un control temporal. |
| **Estado de diagnóstico** | Integración de Velair | Avisar sobre el estado de funcionamiento de Velair. |
| **Conflicto de modos HVAC** | Cada grupo de compatibilidad HVAC activado | Detectar modos opuestos en equipos que comparten unidad exterior. |
| **Temperatura objetivo activa** | Cada equipo gestionado | Mostrar el objetivo actual controlado por Velair. |
| **Programación de zona** | Cada equipo gestionado | Consultar el bloque actual y el siguiente cambio incluso durante una pausa. |
| **Estado ambiental** | Cada equipo gestionado | Consultar el estado de Confort, la calidad de los datos, las métricas derivadas y el contexto exterior. |
| **Oportunidad de ventilación** | Cada equipo gestionado | Automatizar o mostrar oportunidades prudentes de abrir ventanas. |
| **Calidad del aire** | Cada equipo gestionado | Mostrar la evaluación de CO2 independientemente del Confort térmico. |
| **Anulación de zona** | Cada equipo gestionado | Mostrar Refuerzos o pausas activos. |
| **Control de zona** | Cada equipo gestionado | Saber quién controla el equipo: Velair, ajuste manual o ejecución externa. |
| **Diagnóstico de entrega de zona** | Cada equipo gestionado, desactivado por defecto | Investigar problemas o automatizar según el último resultado de envío local. |
| **Inicio de preacondicionamiento** | Cada equipo gestionado | Mostrar cuándo prevé comenzar antes el Preacondicionamiento adaptativo. |
| **Control por temperatura ambiente (Room Assist)** | Cada equipo gestionado | Mostrar el estado de ejecución de Room Assist y el contexto del objetivo aplicado. |

Velair también crea entidades modificables, como **Planificación automática** y **Modo**. Son controles, no sensores; consulta la [guía de uso](usage.es.md#home-assistant-entities).

<a id="hvac-mode-conflict"></a>
## Conflicto de modos HVAC

Crea en [Ajustes](usage.es.md) un grupo para las unidades interiores que comparten una unidad exterior. Busca su sensor binario **Conflicto de modos HVAC** en Home Assistant. Supervisa el modo seleccionado incluso cuando una unidad interior indica que está en reposo. Nunca modifica el funcionamiento de los equipos ni pausa una programación.

| Estado | Significado |
| --- | --- |
| `on` | Al menos un miembro indica `heat` y otro `cool`, aunque un tercero no esté disponible. |
| `off` | Todos los miembros indican `heat`, `cool` u `off` y no hay modos opuestos. |
| `unknown` | No se puede confirmar un conflicto y falta al menos un modo o hay algún modo distinto de esos tres, como `auto`, `heat_cool`, `fan_only` o `dry`. |
| `unavailable` | Se ha desactivado la supervisión tras crear el sensor. Al eliminar el grupo también se elimina el sensor. |

El atributo `velair_hvac_group_id` vincula el sensor con su grupo en Ajustes aunque cambies el nombre de la entidad. Recorder excluye este identificador.

Durante un conflicto, `heating_entities` y `cooling_entities` enumeran los miembros actuales de cada lado. `conflict_started_at` y `conflict_updated_at` indican cuándo se detectó el conflicto y cuándo cambió por última vez su composición. Si Velair observa un cambio de modo, `trigger_entity`, `previous_mode` y `new_mode` lo describen sin identificar quién lo realizó. Por ejemplo, una automatización puede vigilar el sensor con un disparador de estado sin `from` ni `to` y comprobar en una condición que el estado sea `on`. Así también detecta cuándo otra unidad se suma al conflicto.

Al resolverse el conflicto, los campos de la última instantánea del conflicto llevan el prefijo `last_` y se añade `last_conflict_resolved_at`. Un estado desconocido no confirma la resolución. Estos datos se guardan en memoria y se excluyen de los atributos que almacena Recorder. Los cambios del sensor aún pueden generar registros de estado. La instantánea se borra al reiniciar o recargar Velair, desactivar la supervisión o cambiar los miembros del grupo.

**Notificaciones persistentes** envía una instantánea independiente cuando un cambio de modo crea un conflicto o añade otra unidad al conflicto. Si una unidad deja de participar, no se envía ningún aviso. Velair nunca modifica ni descarta los avisos anteriores, incluso si se resuelve el conflicto o desactivas las notificaciones. Consulta el sensor para conocer el estado actual. La configuración inicial, la recarga y una reconexión que comunica el mismo modo no repiten los avisos. Las notificaciones son independientes del registro de datos y pueden acumularse hasta que las descartes o se reinicie Home Assistant.

<a id="global-sensors"></a>

## Sensores globales

<a id="next-climate-event"></a>

### Próximo evento climático

Ejemplo de ID de entidad:

```text
sensor.velair_next_scheduled_event
```

Atributos principales:

| Atributo | Significado |
| --- | --- |
| `entity_id` | Entidad de climatización del primer evento de esta hora. |
| `action` | `set_temperature`, `set_hvac_mode` o `turn_off`. |
| `hvac_mode` | Modo HVAC que Velair prevé utilizar, cuando procede. |
| `temperature` | Objetivo único, cuando procede. |
| `target_temp_low` / `target_temp_high` | Intervalo objetivo, cuando procede. |
| `weekday` / `start` | Origen del bloque del horario. |
| `when` | Hora real de aplicación. |
| `target_when` | Hora original del objetivo de confort cuando el preacondicionamiento comienza antes. |
| `event_count` | Número de eventos con la misma hora de aplicación. |
| `events` | Lista serializada de todos los eventos con la misma hora de aplicación. |

Ejemplo:

```yaml
{{ state_attr('sensor.velair_next_scheduled_event', 'action') == 'turn_off' }}
```

<a id="current-schedule-state"></a>

### Estado actual del horario

Ejemplo de ID de entidad:

```text
sensor.velair_current_schedule_state
```

Estados:

```text
paused
override_active
scheduled
idle
temperature_migration_required
```

Atributos principales:

| Atributo | Significado |
| --- | --- |
| `global_mode` | Modo global actual del programador. |
| `paused_started_at` | Momento de inicio de la pausa global, cuando procede. |
| `paused_until` | Vencimiento previsto de la pausa global, cuando procede. |

<a id="diagnostics-status"></a>

### Estado de diagnóstico

Ejemplo de ID de entidad:

```text
sensor.velair_diagnostics_status
```

Estados:

```text
ok
warning
error
```

Atributos principales:

| Atributo | Significado |
| --- | --- |
| `scheduler_mode` / `scheduler_status` | Contexto compacto del programador. |
| `units_ok` / `units_warning` / `units_error` | Recuento de equipos por estado de funcionamiento. |
| `issue_count` | Total de incidencias activas de ejecución. |
| `warning_count` / `error_count` | Recuento de incidencias activas por gravedad. |
| `issue_codes` | Códigos de incidencia estables adecuados para automatizaciones. |

Ejemplo de disparador:

```yaml
triggers:
  - trigger: state
    entity_id: sensor.velair_diagnostics_status
    to: error
```

<a id="per-climate-sensors"></a>

## Sensores por equipo de climatización

Para un equipo gestionado como `climate.living_room`, Home Assistant suele crear ID nuevos de entidades relacionadas como `sensor.velair_living_room_control`. Los ID ya registrados se conservan. Los administradores pueden revisarlos de forma opcional en **Ajustes → Mantenimiento → Revisar IDs de entidad de los sensores**, como se explica en la [guía de uso](usage.es.md#sensor-entity-ids). Utiliza los ID reales de tu registro en paneles y automatizaciones.

<a id="zone-active-target-temperature"></a>

### Temperatura objetivo activa de zona

Atributos principales:

| Atributo | Significado |
| --- | --- |
| `action` | Acción del objetivo activo de Velair. |
| `hvac_mode` | Modo HVAC seleccionado por el bloque o control temporal activo. |
| `temperature` | Objetivo único activo. |
| `target_temp_low` / `target_temp_high` | Intervalo objetivo activo para modos con intervalo nativo. |
| `weekday` / `start` | Origen en el horario del bloque activo. |
| `when` | Hora de aplicación del objetivo activo. |
| `target_when` | Hora del objetivo de confort cuando el preacondicionamiento adelantó la aplicación. |

Para objetivos de intervalo nativo, el estado del sensor no está disponible porque no hay un único valor correcto. Consulta `target_temp_low` y `target_temp_high` en su lugar.

<a id="zone-schedule"></a>

### Programación de zona

Con `sensor.velair_living_room_schedule` puedes seguir la programación semanal aunque otro controlador maneje el equipo. Cada miembro de un grupo muestra el horario del grupo. El sensor sigue el Perfil efectivo, las excepciones de zona, los preajustes y las plantillas vinculadas. Mantiene las horas originales durante las pausas de zona o globales, el Refuerzo, el ajuste manual, Room Assist y la preparación anticipada. Consultarlo nunca envía órdenes al equipo.

El estado es la acción actual, `set_temperature`, `set_hvac_mode`, `set_climate_options`, `turn_off`, `no_schedule`. Una zona deshabilitada, una semana vacía o un Perfil que pausa sin modificar el equipo dan `no_schedule`. Un Perfil con `turn_off_once` también da `no_schedule`, ya que solo pide el apagado al entrar en la pausa. Un Perfil con `turn_off` da `turn_off` sin hora de bloque. Si no se puede determinar la programación, el sensor no está disponible.

| Atributos en vivo | Significado |
| --- | --- |
| `scheduled_weekday`, `scheduled_start` | Día y hora local de inicio originales, aunque el bloque venga de un día anterior. |
| `scheduled_hvac_mode` | Modo explícito, incluido `off` al apagar. Se omite si el bloque no especifica modo. |
| `scheduled_temperature` | Consigna única en la unidad del equipo. |
| `scheduled_target_temp_low`, `scheduled_target_temp_high` | Los dos límites de una consigna de intervalo. Se omite la consigna única. |
| `scheduled_temperature_only` | Solo aparece con valor verdadero si el bloque debe escribir únicamente la temperatura. |
| `scheduled_fan_mode`, `scheduled_swing_mode`, `scheduled_swing_horizontal_mode`, `scheduled_preset_mode`, `scheduled_humidity` | Opciones de este bloque. |
| `scheduled_next_change`, `scheduled_next_action` | Fecha y hora local en formato ISO con desfase UTC y acción del siguiente cambio en el plazo de una semana. |
| `scheduled_next_hvac_mode`, `scheduled_next_temperature`, `scheduled_next_target_temp_low`, `scheduled_next_target_temp_high`, `scheduled_next_temperature_only` | Campos aplicables a ese cambio. |

Cada bloque actualiza los datos actuales. El próximo cambio omite repeticiones y bloques de solo opciones. Cuenta cualquier cambio de modo, consigna, intervalo, acción o política de solo temperatura. Si a las 07:00 hay calefacción a 21 °C, a las 10:00 cambia el ventilador y a mediodía se repiten los 21 °C, el siguiente cambio puede ser a 19 °C a las 18:00. A las 10:00 el sensor muestra la orden del ventilador sin añadir temperatura y sigue apuntando a las 18:00. Si no hay cambio, se omiten todos los atributos `scheduled_next_*`.

Usa `state_attr` para los valores opcionales. Este ejemplo muestra la próxima consigna simple en un panel.

```jinja
{% set zone = 'sensor.velair_living_room_schedule' %}
{% set at = state_attr(zone, 'scheduled_next_change') %}
{% set target = state_attr(zone, 'scheduled_next_temperature') %}
{% if at and target is not none %}
  {{ target }}° at {{ as_local(as_datetime(at)).strftime('%H:%M') }}
{% endif %}
```

Recorder guarda la acción y, si los hay, el modo HVAC y la consigna simple o de intervalo actuales. Los demás atributos solo están disponibles en vivo. Sus cambios pueden generar filas en el historial. Vigila los atributos pertinentes en las automatizaciones porque la acción puede seguir siendo `set_temperature` entre bloques consecutivos.

<a id="zone-environmental-condition"></a>

### Estado ambiental de zona

Estados:

```text
monitoring_off
no_readings
temperature_comfortable
humidity_comfortable
comfortable
cold
hot
dry
humid
cold_and_dry
cold_and_humid
hot_and_dry
hot_and_humid
```

Atributos principales:

| Atributo | Significado |
| --- | --- |
| `data_quality` | `complete`, `unverified`, `partial`, `stale` o `unavailable`. |
| `data_issues` | Códigos estables de lecturas ausentes, desactualizadas, no válidas o utilizables cuya vigencia no se ha verificado. |
| `range_summary` | Resultado actual del intervalo de Confort y su conciliación con Humidex. |
| `ventilation_opportunity` | Datos completos de la oportunidad de ventilación. |
| `comfort_zone` | Modelo de Confort seleccionado e intervalo efectivo de humedad. |
| `temperature_source` / `humidity_source` | Entidades de origen utilizadas para las lecturas interiores. |
| `derived_metrics` | Datos de Humidex, punto de rocío y humedad absoluta habilitados. |
| `outdoor` | Comparación opcional entre interior y exterior. |
| `insights` | Observaciones ordenadas con códigos estables. |

Ejemplo:

```yaml
{% set insights =
   state_attr('sensor.velair_climate_living_room_environmental_condition',
              'insights') or [] %}
{{ insights
   | selectattr('code', 'eq', 'ventilation_may_help_cool')
   | list | count > 0 }}
```

Consulta [Confort ambiental](comfort.es.md) y [Sensores de control y entrega de zona](zone-sensors.es.md#environmental-condition) para los datos completos de Confort.

<a id="zone-ventilation-opportunity"></a>

### Oportunidad de ventilación de zona

Estados:

```text
unavailable
no_opportunity
may_help
comfort_possible
trade_off
already_comfortable
```

Atributos principales:

| Atributo | Significado |
| --- | --- |
| `evaluation_scope` | Indica si Velair evaluó temperatura, humedad o ambas. |
| `reason` | Código de motivo estable interpretable por máquinas. |
| `data_quality` / `data_issues` | Calidad de la comparación exterior. |
| `outdoor_temperature_source` | Entidad de origen de la temperatura exterior. |
| `outdoor_humidity_source` | Entidad de origen de la humedad exterior, si está configurada. |
| `potential_effects` | Efectos que Velair prevé que pueda tener el aire exterior. |
| `blocked_by` | Condiciones que impiden un resultado más favorable de oportunidad. |

Ejemplo:

```yaml
{{ is_state('sensor.velair_living_room_ventilation_opportunity',
            'comfort_possible') }}
```

Este sensor es observacional. Velair nunca abre ventanas ni cambia el control climático basándose en él.

<a id="zone-air-quality"></a>

### Calidad del aire de zona

Estados:

```text
not_monitored
unavailable
good
elevated
poor
```

Atributos principales:

| Atributo | Significado |
| --- | --- |
| `availability` | Disponibilidad de la lectura actual de CO2. |
| `co2_source` | Sensor de CO2 utilizado para la evaluación. |

<a id="zone-override-state"></a>

### Estado de anulación de zona

Estados:

```text
none
boost
paused
disabled
```

Atributos principales:

| Atributo | Significado |
| --- | --- |
| `started_at` | Momento de inicio del control temporal activo. |
| `until` | Vencimiento previsto del control temporal, cuando procede. |
| `action` | Acción del control temporal, cuando procede. En una pausa de zona, `turn_off_once` permite cambios externos posteriores y `turn_off` mantiene el equipo apagado. |
| `pause_id` | Identificador de la pausa activa cuando hay una sola pausa. |
| `pause_count` / `pause_ids` | Contexto compacto de varias pausas. |
| `manual` | Indica si la pausa es un ajuste manual. |

Utiliza este sensor para el estado de Refuerzos y pausas. Utiliza **Control de zona** para saber si el control es automático, manual o externo.

<a id="zone-control"></a>

### Control de zona

Estados:

```text
automatic
manual
external
```

Atributos principales:

| Atributo | Significado |
| --- | --- |
| `runtime_state` | `idle`, `scheduled`, `preconditioning`, `boost`, `paused`, `stopped`, `externally_managed` o `temperature_migration_required`. |
| `schedule_source` | `default`, `profile` o `profile_pause`. |
| `profile_id` / `profile_name` | Perfil que controla efectivamente la zona, cuando procede. |
| `profile_override` | Verdadero si hay una excepción explícita de zona o grupo, incluido Predeterminado. Se omite al heredar la base. |
| `mode_id` / `mode_name` | Modo seleccionado, cuando procede. |
| `manual_source` | `explicit`, `external_change` u `other`, solo en estado manual. |
| `manual_started_at` | Momento de inicio del ajuste manual. |
| `manual_until` | Vencimiento previsto del ajuste manual, cuando procede. |
| `manual_policy` | `until_next_block`, `for_duration` o `until_resumed`. |

Ejemplo:

```yaml
{{ is_state('sensor.velair_living_room_control', 'automatic')
   and state_attr('sensor.velair_living_room_control', 'runtime_state')
       == 'scheduled' }}
```

<a id="zone-delivery-diagnostics"></a>

### Diagnóstico de entrega de zona

Esta entidad de diagnóstico está desactivada por defecto. Actívala desde el registro de entidades de Home Assistant cuando un panel o automatización necesite evidencia de entrega de órdenes durante la ejecución.

Estados:

```text
idle
success
failed
retrying
exhausted
invalid_intent
cancelled
unavailable
```

Atributos principales:

| Atributo | Significado |
| --- | --- |
| `updated_at` | Última actualización del estado de envío. |
| `retry_count` | Intento representado por el estado actual. |
| `last_error_at` / `last_error_code` | Último error de envío, sin datos sensibles. |
| `last_accepted_at` | Última vez que Home Assistant aceptó una secuencia completa de servicios de Velair. |
| `last_accepted_source` | `automatic`, `manual`, `boost` o `automatic_reassertion`. |
| `last_accepted_action` | `set_temperature`, `set_hvac_mode`, `turn_off` u `other`. |
| `last_accepted_hvac_mode` | Modo HVAC aceptado por Home Assistant. |
| `last_accepted_temperature_unit` | Unidad registrada con el objetivo aceptado. |
| `last_accepted_temperature` | Objetivo único aceptado, cuando procede. |
| `last_accepted_target_temp_low` / `last_accepted_target_temp_high` | Intervalo objetivo aceptado, cuando procede. |

Ejemplo:

```yaml
triggers:
  - trigger: state
    entity_id: sensor.velair_living_room_delivery_diagnostics
    to: exhausted
```

`success` significa que Home Assistant aceptó la secuencia de servicios. No demuestra que el dispositivo físico haya alcanzado el objetivo.

<a id="zone-preconditioning-start"></a>

### Inicio de preacondicionamiento de zona

Atributos principales:

| Atributo | Significado |
| --- | --- |
| `status` | `planned` o `active`. |
| `scheduled_for` | Hora original de confort del bloque. |
| `lead_minutes` | Minutos que Velair adelantó el inicio. |
| `direction` | Dirección de calefacción o refrigeración. |
| `target_kind` / `target_boundary` | Contexto de predicción de objetivo único o límite de intervalo. |
| `boundary_temperature` | Límite utilizado para la predicción. |
| `model_source` | Origen de predicción seleccionado por Velair. |
| `target_temperature` | Objetivo único, cuando procede. |
| `target_temp_low` / `target_temp_high` | Intervalo objetivo, cuando procede. |
| `hvac_mode` | Modo HVAC utilizado por el evento de preacondicionamiento. |

<a id="zone-room-assist-state"></a>

### Estado del control por temperatura ambiente de zona (Room Assist)

Estados:

```text
unavailable
not_configured
disabled
blocked
idle
holding
assisting
ready
```

Atributos principales:

| Atributo | Significado |
| --- | --- |
| `room_temperature_entity_id` | Sensor de origen de la habitación. |
| `target_temperature` | Objetivo visible del horario o control temporal. |
| `applied_temperature` | Objetivo que Room Assist aplicó al equipo. |
| `applied_offset` | Compensación aplicada actualmente. |
| `calculated_temperature` | Objetivo calculado antes de aplicar los límites. |
| `assist_delta` | Incremento activo de asistencia cuando es mayor que cero. |
| `scheduled_target_guard` | Protección que impide cambios de objetivo inseguros. |
| `hysteresis_phase` / `hysteresis_target` | Fase de ejecución de la banda de mantenimiento. |
| `deadband_low` / `deadband_high` | Banda efectiva de mantenimiento. |
| `target_temp_low` / `target_temp_high` | Intervalo objetivo nativo visible. |
| `applied_target_temp_low` / `applied_target_temp_high` | Intervalo nativo enviado tras la asistencia. |
| `climate_target_temp_low` / `climate_target_temp_high` | Intervalo nativo comunicado actualmente por el equipo. |
| `range_shift` | Desplazamiento actual del intervalo, cuando procede. |
| `direction` | Dirección de calefacción o refrigeración. |
| `hvac_mode` | Modo HVAC del objetivo asistido. |
| `active_from` / `target_when` | Contexto temporal del bloque asistido. |

<a id="choosing-the-right-surface"></a>

## Elegir la entidad adecuada

| Pregunta | Utiliza |
| --- | --- |
| ¿Qué prevé hacer Velair a continuación? | **Próximo evento programado** |
| ¿Velair está pausado globalmente o programado? | **Estado del planificador** |
| ¿Velair funciona correctamente? | **Estado de diagnóstico** |
| ¿Qué objetivo controla Velair ahora? | **Temperatura objetivo activa** |
| ¿La habitación está confortable, tiene datos desactualizados o carece de lecturas? | **Estado ambiental** |
| ¿Podría ayudar el aire exterior? | **Oportunidad de ventilación** |
| ¿El CO2 está bien o mal? | **Calidad del aire** |
| ¿Este equipo tiene un Refuerzo o está pausado? | **Anulación de zona** |
| ¿Quién controla este equipo ahora? | **Control de zona** |
| ¿Home Assistant aceptó la última orden de Velair? | **Diagnóstico de entrega de zona** |
| ¿Cuándo comenzará el preacondicionamiento? | **Inicio de preacondicionamiento** |
| ¿Qué está aplicando Room Assist? | **Control por temperatura ambiente (Room Assist)** |

Los eventos son más adecuados cuando una automatización necesita reaccionar a una transición y saber qué ha cambiado. Los sensores son más adecuados cuando un panel o automatización necesita el estado actual, incluso después de un reinicio.
