import { ACTION_SET_CLIMATE_OPTIONS, ACTION_SET_HVAC_MODE, ACTION_TURN_OFF } from "../constants";
import type { ScheduleEvent } from "../types";
import type { SupportedLanguage } from "../translations";

export function dateLocale(language: SupportedLanguage): string {
  const locales: Record<string, string> = {
    de: "de-DE",
    en: "en",
    es: "es-ES",
    fr: "fr-FR",
    it: "it-IT",
    nl: "nl-NL",
    pl: "pl-PL",
    "pt-br": "pt-BR",
    "pt-pt": "pt-PT",
    ru: "ru-RU",
  };
  return locales[language] ?? "en";
}

function timeOptions(timeFormat?: string): Intl.DateTimeFormatOptions {
  const normalizedTimeFormat = String(timeFormat ?? "").toLowerCase();
  const hour12 = normalizedTimeFormat === "12"
    ? true
    : normalizedTimeFormat === "24"
      ? false
      : undefined;
  return {
    hour: "numeric",
    minute: "2-digit",
    ...(hour12 === undefined ? {} : { hour12 }),
  };
}

export function formatDateTime(
  value: string,
  locale: string,
  timeFormat?: string,
  timeZone?: string,
): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  const options: Intl.DateTimeFormatOptions = {
    ...timeOptions(timeFormat),
    weekday: "short",
  };
  if (timeZone) {
    try { return date.toLocaleString(locale, { ...options, timeZone }); }
    catch { /* An invalid Home Assistant timezone falls back to local formatting. */ }
  }
  return date.toLocaleString(locale, options);
}

export function formatDiagnosticDateTime(
  value: string,
  locale: string,
  timeFormat?: string,
): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString(locale, {
    ...timeOptions(timeFormat),
    day: "2-digit",
    month: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: 3,
    year: "numeric",
  });
}

export function formatScheduleTime(
  value: string,
  locale: string,
  timeFormat?: string,
): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) {
    return value;
  }

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return value;
  }

  const date = new Date(2000, 0, 1, hour, minute);
  return date.toLocaleTimeString(locale, timeOptions(timeFormat));
}

export function formatRemaining(valueMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(valueMs / 1000));
  if (totalSeconds < 60) {
    return `${totalSeconds} s`;
  }

  const totalMinutes = Math.floor(totalSeconds / 60);
  if (totalMinutes < 60) {
    return `${totalMinutes} min`;
  }

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes ? `${hours} h ${minutes} min` : `${hours} h`;
}

export function formatTemperature(value: number, unit: string): string {
  return `${value.toFixed(value % 1 === 0 ? 0 : 1)} ${unit}`;
}

export function formatTemperatureRange(low: number, high: number, unit: string): string {
  const formatValue = (value: number) => value.toFixed(value % 1 === 0 ? 0 : 1);
  return `${formatValue(low)}–${formatValue(high)} ${unit}`;
}

export function temperatureUnit(entityUnit?: string, systemUnit?: string): string {
  return entityUnit ?? systemUnit ?? "\u00b0C";
}

export function formatEventAction(
  event: ScheduleEvent,
  labels: { off: string; setTemperature: string; deviceControlled?: string; climateOptionsOnly?: string },
  formatEventTemperature: (value: number, entityId?: string) => string,
): string {
  if (event.action === ACTION_TURN_OFF) {
    return labels.off;
  }
  if (event.action === ACTION_SET_HVAC_MODE) {
    return labels.deviceControlled ?? labels.setTemperature;
  }
  if (event.action === ACTION_SET_CLIMATE_OPTIONS) {
    const values = [event.preset_mode, event.fan_mode, event.swing_mode, event.swing_horizontal_mode,
      event.humidity == null ? undefined : `${event.humidity}%`].filter(Boolean);
    return [labels.climateOptionsOnly ?? labels.setTemperature, ...values].join(" · ");
  }
  if (event.temperature == null) {
    if (event.target_temp_low != null && event.target_temp_high != null) {
      const low = formatEventTemperature(Number(event.target_temp_low), event.entity_id).replace(/\s+[^\s]+$/, "");
      const high = formatEventTemperature(Number(event.target_temp_high), event.entity_id);
      return `${low}–${high}`;
    }
    return labels.setTemperature;
  }

  return formatEventTemperature(Number(event.temperature), event.entity_id);
}

export function formatEventMode(
  event: ScheduleEvent,
  labels: { keepMode: string; temperatureOnly?: string },
  modeLabel: (mode: string) => string,
): string {
  if (event.temperature_only) return labels.temperatureOnly ?? "Temperature only";
  if (event.hvac_mode) {
    return modeLabel(event.hvac_mode);
  }
  if (event.action === ACTION_TURN_OFF) {
    return modeLabel("off");
  }
  if (event.action === ACTION_SET_CLIMATE_OPTIONS) {
    return "";
  }
  return labels.keepMode;
}
