import { NOTICE_AUTO_DISMISS_MS } from "../constants";

export type SuccessNoticeCountdown = Readonly<{ message: string }>;

type NoticeHost = {
  _error?: string;
  _saveMessage?: string;
  _successNoticeCountdown?: SuccessNoticeCountdown;
  _successNoticeTimeout?: number;
};

export function asNoticeHost(host: unknown): NoticeHost {
  return host as NoticeHost;
}

export function dismissNotice(host: NoticeHost, type: "error" | "success"): void {
  if (type === "error") {
    host._error = undefined;
  }
  if (type === "success") {
    host._saveMessage = undefined;
    clearSuccessNoticeTimer(host);
  }
}

export function showSuccess(host: NoticeHost, message: string): void {
  clearSuccessNoticeTimer(host);
  host._saveMessage = message;
  host._successNoticeCountdown = { message };
  host._successNoticeTimeout = window.setTimeout(() => {
    if (host._saveMessage === message) host._saveMessage = undefined;
    clearSuccessNoticeTimer(host);
  }, NOTICE_AUTO_DISMISS_MS);
}

export function clearSuccessNoticeTimer(host: NoticeHost): void {
  window.clearTimeout(host._successNoticeTimeout);
  host._successNoticeTimeout = undefined;
  host._successNoticeCountdown = undefined;
}
