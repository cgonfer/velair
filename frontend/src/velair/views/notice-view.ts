import { html, nothing } from "lit";
import { keyed } from "lit/directives/keyed.js";
import { repeat } from "lit/directives/repeat.js";
import type { VelairViewHost } from "../host-types";

type NoticeViewHost = Pick<VelairViewHost, "_t" | "_dismissNotice" | "_successNoticeCountdown">;

export interface NoticeStackEntry {
  id: string;
  type: "error" | "success";
  message: string;
  phase?: "entering" | "active" | "leaving";
}

export function renderContextualNoticeStack(entries: NoticeStackEntry[]) {
  return html`
    <div class="notice-stack contextual" aria-live="polite" aria-relevant="additions text">
      ${repeat(entries, (entry) => entry.id, (entry) => renderNoticeRow(undefined, entry, true))}
    </div>
  `;
}

export function renderNoticeStack(
  host: NoticeViewHost,
  entries: readonly NoticeStackEntry[],
) {
  if (!entries.length) return nothing;
  return html`
    <div class="notice-stack floating">
      ${repeat(entries, (entry) => entry.id, (entry) => renderNoticeRow(host, entry, false))}
    </div>
  `;
}

function renderNoticeRow(host: NoticeViewHost | undefined, entry: NoticeStackEntry, contextual: boolean) {
  const countdown = host?._successNoticeCountdown;
  return html`
    <div class=${`notice-row ${entry.phase ?? "active"}`} data-notice-id=${entry.id}>
      <div
        class=${`notice ${entry.type}`}
        role=${contextual ? nothing : entry.type === "error" ? "alert" : "status"}
      >
        ${contextual ? nothing : html`
          <div class="notice-mark" aria-hidden="true">
            <ha-icon icon=${entry.type === "success" ? "mdi:check" : "mdi:alert"}></ha-icon>
          </div>
        `}
        <span>${entry.message}</span>
        ${contextual || !host ? nothing : html`
          <button class="notice-close" type="button" aria-label=${host._t("dismiss")} @click=${() => host._dismissNotice(entry.type)}>
            <ha-icon icon="mdi:close" aria-hidden="true"></ha-icon>
          </button>
        `}
        ${!contextual && entry.type === "success" && entry.phase !== "leaving" && countdown?.message === entry.message
          ? keyed(countdown, html`
              <div class="notice-progress-track" aria-hidden="true">
                <div class="notice-progress-fill"></div>
              </div>
            `)
          : nothing}
      </div>
    </div>
  `;
}
