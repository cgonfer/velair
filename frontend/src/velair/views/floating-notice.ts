import { LitElement } from "lit";
import { property, state } from "lit/decorators.js";
import { asNoticeHost, dismissNotice, showSuccess, type SuccessNoticeCountdown } from "../controllers/notice-actions";
import { NoticeTransitions } from "../controllers/notice-transitions";
import { translate } from "../i18n";
import { noticeStyles } from "../styles/notice-styles";
import { typographyBase } from "../styles/typography";
import type { SupportedLanguage } from "../translations";
import { renderNoticeStack } from "./notice-view";

/** Mount outside the catalog and editors so notices survive panel navigation. */
export class VelairFloatingNotice extends LitElement {
  static styles = [typographyBase, noticeStyles];

  @property({ attribute: false }) public language: SupportedLanguage = "en";
  @state() private _saveMessage?: string;
  @state() private _successNoticeCountdown?: SuccessNoticeCountdown;
  private readonly _notices = new NoticeTransitions(() => this.requestUpdate());

  public showSuccess(message: string): void {
    showSuccess(asNoticeHost(this), message);
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    dismissNotice(asNoticeHost(this), "success");
    this._notices.dispose();
  }

  protected willUpdate(): void {
    this._notices.sync(this._saveMessage ? [{ id: "success", message: this._saveMessage }] : []);
  }

  protected render() {
    return renderNoticeStack({
      _t: key => translate(this.language, key),
      _dismissNotice: type => dismissNotice(asNoticeHost(this), type),
      _successNoticeCountdown: this._successNoticeCountdown,
    }, this._notices.entries.map(entry => ({ ...entry, type: "success" })));
  }
}

if (!customElements.get("velair-floating-notice")) {
  customElements.define("velair-floating-notice", VelairFloatingNotice);
}
