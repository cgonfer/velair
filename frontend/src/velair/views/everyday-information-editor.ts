import { fontSize, fontWeight } from "../styles/typography";
import { css, html, nothing } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { climateCardModeIcon } from "../domain/climate-card";
import {
  everydayInformationRows, informationItemEnabled, savedInformationRows,
  MAX_INFORMATION_ROWS, mergeInformationRow, moveInformationItem,
} from "../domain/everyday-information";
import type { TranslationKey } from "../translations";
import type { EverydayInformationItem as Item, VelairCardConfig } from "../types";
import { renderInlineHelp } from "./inline-help";
import { WINDOW_ICON_PATHS } from "./everyday-window-icons";

type Editor = {
  config: VelairCardConfig;
  t: (key: TranslationKey, values?: Record<string, string | number>) => string;
  fahrenheit: boolean;
  mode?: string;
  selected?: Item;
  select: (item?: Item) => void;
  update: (next: VelairCardConfig, focus?: string) => void;
};

const examples = {
  mode: ["everydayThermostatMode", "mdi:thermostat"],
  temperature: ["currentTemperature", "mdi:thermometer"],
  humidity: ["currentHumidity", "mdi:water-percent"],
  comfort: ["comfort", "mdi:sofa"],
  room_assist: ["roomSensorAssistBadge", "mdi:thermometer-auto"],
  preconditioning: ["preconditioning", "mdi:clock-fast"],
  diagnostics: ["diagnostics", "mdi:alert-circle-outline"],
  override: ["everydayInformationOverride", "mdi:lightning-bolt"],
  windows_open: ["everydayShowOpenWindows", "open"],
  windows_closed: ["everydayShowClosedWindows", "closed"],
} as const satisfies Record<Item, readonly [TranslationKey, string]>;

const moves = {
  left: ["ArrowLeft", "everydayInformationEarlier"],
  right: ["ArrowRight", "everydayInformationLater"],
  up: ["ArrowUp", "moveUp"],
  down: ["ArrowDown", "moveDown"],
} as const;
type Move = keyof typeof moves;
const directions = Object.keys(moves) as Move[];
const dragType = "application/x-velair-information";

function dropTarget(event: DragEvent) {
  const tile = (event.target as Element).closest<HTMLElement>("[data-item]");
  const rect = tile?.getBoundingClientRect();
  const after = rect && event.clientX > rect.left + rect.width / 2;
  return { tile, after };
}

function clearDropTarget(event: DragEvent) {
  const row = event.currentTarget as HTMLElement;
  row.removeAttribute("data-drop");
  row.querySelector("[data-drop]")?.removeAttribute("data-drop");
}

function previewDrop(event: DragEvent) {
  if (!event.dataTransfer?.types.includes(dragType)) return;
  event.preventDefault();
  const { tile, after } = dropTarget(event);
  clearDropTarget(event);
  const target = tile ?? event.currentTarget as HTMLElement;
  target.dataset.drop = after ? "after" : "before";
}

function example(item: Item, { t, fahrenheit, mode }: Editor) {
  const icon = item === "mode" && mode ? climateCardModeIcon(mode) : examples[item][1];
  if (icon === "open" || icon === "closed") {
    return html`<svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d=${WINDOW_ICON_PATHS[icon]}></path>
    </svg>${icon === "open" ? 1 : 2}`;
  }
  const value = item === "temperature" ? (fahrenheit ? "70 °F" : "21 °C")
    : item === "humidity" ? "54 %" : item === "override" ? `${t("boost")} 12:45` : nothing;
  return html`<ha-icon icon=${icon} aria-hidden="true"></ha-icon>${value}`;
}

export function renderInformationEditor(editor: Editor) {
  const { config, t, selected, select, update } = editor;
  const rows = everydayInformationRows(config);
  const visible = rows.map(row => row.filter(item => informationItemEnabled(config, item)));
  const activeRow = selected ? visible.findIndex(row => row.includes(selected)) : -1;
  const save = (next: Item[][], focus?: string) => update({
    ...config, everyday_information_layout: "custom", everyday_information_rows: next,
  }, focus);
  const reset = () => {
    const next = { ...config };
    delete next.everyday_information_layout;
    delete next.everyday_information_rows;
    select();
    update(next, ".information-matrix [data-item]");
  };
  const name = (item: Item) => t(examples[item][0]);
  const move = (item: Item, row: number, direction: Move) => {
    const column = visible[row].indexOf(item);
    const horizontal = direction === "left" || direction === "right";
    const delta = direction === "left" || direction === "up" ? -1 : 1;
    const destination = horizontal ? row : row + delta;
    const anchor = horizontal ? visible[row][column + delta] : undefined;
    if (!rows[destination] || (horizontal && !anchor)) return;
    select(item);
    save(moveInformationItem(rows, item, destination, anchor, direction === "right"), `[data-item="${item}"]`);
  };
  const drop = (event: DragEvent, index: number) => {
    clearDropTarget(event);
    const id = event.dataTransfer?.getData(dragType);
    const item = visible.flat().find(key => key === id);
    if (!item) return;
    event.preventDefault();
    const { tile, after } = dropTarget(event);
    const anchor = visible[index].find(key => key === tile?.dataset.item);
    if (anchor === item) return;
    select(item);
    save(moveInformationItem(rows, item, index, anchor, after), `[data-item="${item}"]`);
  };
  const tile = (item: Item, index: number) => {
    return html`<button type="button" class="information-tile" data-item=${item}
      aria-label=${name(item)} title=${name(item)} aria-pressed=${selected === item} draggable="true"
      @click=${() => select(selected === item ? undefined : item)}
      @keydown=${(event: KeyboardEvent) => {
        const direction = directions.find(key => moves[key][0] === event.key);
        if (!direction || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        move(item, index, direction);
      }}
      @dragstart=${(event: DragEvent) => {
        if (!event.dataTransfer) return;
        event.dataTransfer.setData(dragType, item);
        event.dataTransfer.effectAllowed = "move";
      }}>${example(item, editor)}</button>`;
  };
  const removeRow = (index: number) => {
    if (rows.length === 1) return nothing;
    const label = t(rows[index].length ? "everydayInformationRemove" : "everydayInformationRemoveEmpty", {
      number: index + 1, other: index || 2,
    });
    return html`<button type="button" class="icon-button" data-remove-row
      title=${label} aria-label=${label}
      @click=${() => save(mergeInformationRow(rows, index), selected && activeRow >= 0 ? `[data-item="${selected}"]` : "[data-add-row]")}>
      <ha-icon icon=${rows[index].length ? "mdi:table-merge-cells" : "mdi:close"} aria-hidden="true"></ha-icon>
      ${rows[index].length ? t("everydayInformationMerge") : nothing}
    </button>`;
  };
  const dismiss = (event: Event) => {
    const matrix = (event.currentTarget as HTMLElement).closest(".information-matrix");
    matrix?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    select();
  };
  const controls = (item: Item, index: number) => {
    const position = visible[index].indexOf(item) + 1;
    const disabled = { left: position === 1, right: position === visible[index].length, up: index === 0, down: index === rows.length - 1 };
    return html`<div class="information-move">
      <div class="information-selection">
        <span role="status">${t("everydayInformationPosition", {
          item: name(item), row: index + 1, position, total: visible[index].length,
        })}</span>
        <button type="button" class="icon-button" data-dismiss-selection
          aria-label=${t("close")} title=${t("close")} @click=${dismiss}>
          <ha-icon icon="mdi:close" aria-hidden="true"></ha-icon>
        </button>
      </div>
      <div class="information-tools">
        <div class="row-actions">${directions.map(direction => html`
          <button type="button" class="icon-button" data-move=${direction} ?disabled=${disabled[direction]}
            title=${t(moves[direction][1])} aria-label=${t(moves[direction][1])}
            @click=${() => move(item, index, direction)}>
            <ha-icon icon=${`mdi:arrow-${direction}`} aria-hidden="true"></ha-icon>
          </button>`)}</div>
        ${removeRow(index)}
      </div>
    </div>`;
  };
  const rowTemplate = (row: Item[], index: number) => html`
    <div class="information-row" role="group" tabindex="-1"
      aria-label=${t("everydayInformationRow", { number: index + 1 })}
      @dragover=${previewDrop} @dragleave=${clearDropTarget}
      @drop=${(event: DragEvent) => drop(event, index)}>
      <div class="information-items">
        ${row.length ? repeat(row, item => item, item => tile(item, index))
          : html`<small>${t("everydayInformationEmpty")}</small>${removeRow(index)}`}
      </div>
    </div>`;
  if (!visible.some(row => row.length)) {
    return html`<small class="option-description">${t("everydayInformationNoItems")}</small>`;
  }
  return html`
    <div class="information-hint">
      <small>${t("everydayInformationHelp")}</small>
      ${renderInlineHelp("everyday-information-help", t("everydayInformationLayout"), t("everydayInformationExamples"))}
    </div>
    <div class="information-matrix" @keydown=${(event: KeyboardEvent) => {
      if (event.key === "Escape" && activeRow >= 0) {
        event.stopPropagation();
        event.preventDefault();
        dismiss(event);
      }
    }}>
      ${visible.map(rowTemplate)}
      ${selected && activeRow >= 0 ? controls(selected, activeRow) : nothing}
    </div>
    <div class="information-actions">
      <button type="button" data-add-row ?disabled=${rows.length >= MAX_INFORMATION_ROWS}
        @click=${() => save([...rows.map(row => [...row]), []], `.information-row:nth-child(${rows.length + 1})`)}>
        <ha-icon icon="mdi:plus" aria-hidden="true"></ha-icon>${t("everydayInformationAdd")}
      </button>
      <button type="button" data-reset-rows ?disabled=${!savedInformationRows(config)} @click=${reset}
        title=${t("everydayInformationReset")} aria-label=${t("everydayInformationReset")}>
        <ha-icon icon="mdi:restore" aria-hidden="true"></ha-icon>${t("everydayInformationRestore")}
      </button>
    </div>`;
}

export const informationEditorStyles = css`
  .information-hint, .information-actions, .information-selection, .information-tools, .information-items {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    min-width: 0;
  }
  .information-hint, .information-matrix, .information-actions {
    color: var(--secondary-text-color);
    line-height: 1.4;
    overflow-wrap: anywhere;
  }
  .information-hint { margin-block: -6px; }
  .information-matrix {
    min-width: 0;
    background: var(--card-background-color);
    border: 1px solid var(--divider-color);
    border-radius: 12px;
    padding: 6px;
  }
  .information-row {
    border-radius: 8px;
    padding: 2px;
  }
  .information-row[data-drop] {
    outline: 2px solid var(--primary-color);
    background: color-mix(in srgb, var(--primary-color) 8%, transparent);
  }
  .information-items, .information-tools, .information-actions { flex-wrap: wrap; }
  .information-items { justify-content: center; gap: 2px; min-height: 44px; }
  .information-tile, .information-actions button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 44px;
    min-height: 44px;
    max-width: 100%;
    box-sizing: border-box;
    background: transparent;
    color: inherit;
    border: 0;
    border-radius: 10px;
    padding: 4px 9px;
    font: inherit;
    font-size: ${fontSize.body};
    font-weight: ${fontWeight.medium};
    overflow-wrap: anywhere;
    --mdc-icon-size: 17px;
  }
  .information-tile {
    position: relative;
    cursor: grab;
    font-variant-numeric: tabular-nums;
  }
  .information-tile:active { cursor: grabbing; }
  .information-tile[data-drop="before"] { box-shadow: -3px 0 var(--primary-color); }
  .information-tile[data-drop="after"] { box-shadow: 3px 0 var(--primary-color); }
  .information-tile[aria-pressed=true] {
    outline: 2px solid var(--primary-color);
    outline-offset: -2px;
    background: color-mix(in srgb, var(--primary-color) 10%, transparent);
  }
  .information-tile svg { width: 1em; height: 1em; flex-shrink: 0; }
  .information-tile ha-icon { color: var(--tone, var(--secondary-text-color)); }
  .information-tile:is([data-item="temperature"], [data-item="humidity"])[aria-pressed=false]
    + .information-tile:is([data-item="temperature"], [data-item="humidity"])[aria-pressed=false]::after {
    content: "";
    position: absolute;
    inset-inline-start: -1px;
    height: 1.25em;
    border-inline-start: 1px solid var(--divider-color);
  }
  [data-item="temperature"] { --tone: var(--deep-orange-color, #e3703c); }
  [data-item="humidity"] { --tone: var(--blue-color, #3585d5); }
  [data-item="comfort"] { --tone: var(--success-color, #4baa6d); }
  [data-item="room_assist"] { --tone: var(--primary-color); }
  [data-item="preconditioning"] { --tone: var(--purple-color, #9868d1); }
  [data-item="diagnostics"] { --tone: var(--error-color); }
  [data-item="windows_open"] svg { color: var(--warning-color, #d29d30); }
  .information-tile[data-item="override"] {
    --tone: color-mix(in srgb, var(--warning-color, #d29d30) 62%, var(--primary-text-color));
    color: var(--tone);
    font-size: ${fontSize.action};
    padding-inline: 12px;
  }
  .information-tile:is([data-item="room_assist"], [data-item="preconditioning"],
    [data-item="diagnostics"], [data-item="mode"], [data-item="override"])::before {
    content: "";
    position: absolute;
    inset: 6px;
    background: color-mix(in srgb, var(--tone, var(--secondary-text-color)) 14%, transparent);
    border-radius: 999px;
  }
  .information-tile[data-item="override"]::before { inset-inline: 2px; }
  .information-move {
    margin-top: 5px;
    padding: 0 6px 6px 10px;
    background: color-mix(in srgb, var(--primary-color) 6%, transparent);
    border-radius: 8px;
  }
  .information-selection { color: var(--primary-text-color); font-weight: ${fontWeight.medium}; font-size: ${fontSize.action}; }
  .information-matrix .icon-button {
    flex: none;
    width: 44px;
    height: 44px;
    border: none;
    background: transparent;
    color: var(--secondary-text-color);
    --mdc-icon-size: 19px;
  }
  .information-tools .row-actions {
    gap: 0;
    flex-wrap: wrap;
    background: var(--card-background-color);
    border-radius: 8px;
  }
  .information-tools .icon-button[data-move] { color: var(--primary-text-color); }
  .information-matrix [data-remove-row] {
    width: auto;
    min-width: 44px;
    max-width: 100%;
    gap: 5px;
    font: inherit;
    font-size: ${fontSize.action};
    font-weight: ${fontWeight.medium};
    overflow-wrap: anywhere;
  }
  .information-actions { margin-block: -6px; }
  .information-actions button {
    font-size: ${fontSize.action};
    color: var(--primary-color);
    cursor: pointer;
  }
  .information-actions button:disabled { color: var(--secondary-text-color); opacity: .6; cursor: default; }
  @media (hover: hover) {
    .information-matrix button:enabled:hover, .information-actions button:enabled:hover {
      background: color-mix(in srgb, var(--primary-color) 10%, transparent);
    }
  }
`;
