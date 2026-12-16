import { html, noChange } from "lit";
import { AsyncDirective, directive, type ElementPart } from "lit/async-directive.js";

const viewportGap = 8;
const minimumViewportHeight = 380;
const clearanceProperty = "--velair-draft-action-clearance";

function composedAncestors(element: Element): HTMLElement[] {
  const ancestors: HTMLElement[] = [];
  let current: Element | null = element;
  while (current) {
    const root: Node = current.getRootNode();
    current = current.assignedSlot ?? current.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
    if (current instanceof HTMLElement) ancestors.push(current);
  }
  return ancestors;
}

class DraftActionAnchor extends AsyncDirective {
  private anchor?: HTMLElement;
  private footer?: HTMLElement;
  private card?: HTMLElement;
  private scrollports: HTMLElement[] = [];
  private pending = false;
  private frame?: number;
  private listeners?: AbortController;
  private observer?: ResizeObserver;
  private focusTarget?: HTMLElement;

  render(_pending: boolean) { return noChange; }

  update(part: ElementPart, [pending]: [boolean]) {
    if (!(part.element instanceof HTMLElement)) return noChange;
    this.anchor = part.element;
    this.pending = pending;
    if (pending) this.schedule();
    else this.stop();
    return noChange;
  }

  protected disconnected() { this.stop(); }
  protected reconnected() { if (this.pending) this.schedule(); }

  private schedule = () => {
    const view = this.anchor?.ownerDocument.defaultView;
    if (!this.isConnected || this.frame !== undefined || !view?.requestAnimationFrame) return;
    this.frame = view.requestAnimationFrame(() => {
      this.frame = undefined;
      this.measure();
    });
  };

  private observe(anchor: HTMLElement, footer: HTMLElement, view: Window) {
    const { document } = view;
    const ancestors = composedAncestors(footer);
    this.card = ancestors.find(element => element.classList.contains("card"));
    this.scrollports = ancestors.filter(element => element !== document.body && element !== document.documentElement
      && /^(auto|scroll|overlay|hidden)$/.test(view.getComputedStyle(element).overflowY));
    this.listeners = new AbortController();
    const options = { signal: this.listeners.signal, passive: true };
    for (const target of [view, ...this.scrollports]) target.addEventListener("scroll", this.schedule, options);
    view.addEventListener("resize", this.schedule, options);
    view.visualViewport?.addEventListener("resize", this.schedule, options);
    view.visualViewport?.addEventListener("scroll", this.schedule, options);
    anchor.parentElement?.addEventListener("focusin", event => {
      const target = event.composedPath()[0];
      if (target instanceof HTMLElement && !footer.contains(target)) {
        this.focusTarget = target;
        this.schedule();
      }
    }, options);
    if (typeof ResizeObserver !== "undefined") {
      this.observer = new ResizeObserver(this.schedule);
      for (const element of new Set([anchor.parentElement, this.card, ...this.scrollports])) {
        if (element) this.observer.observe(element);
      }
    }
  }

  private measure() {
    const anchor = this.anchor;
    const view = anchor?.ownerDocument.defaultView;
    const footer = anchor?.previousElementSibling;
    const editor = anchor?.parentElement;
    if (!this.pending || !anchor?.isConnected || !view || !editor || !(footer instanceof HTMLElement)) return;
    if (!this.listeners) this.observe(anchor, footer, view);
    this.footer = footer;

    const visual = view.visualViewport;
    let top = visual?.offsetTop ?? 0;
    let bottom = top + (visual?.height ?? view.innerHeight);
    let left = visual?.offsetLeft ?? 0;
    let right = left + (visual?.width ?? (view.document.documentElement.clientWidth || view.innerWidth));
    let stickyBottom = view.document.documentElement.clientHeight || view.innerHeight;
    for (const [index, port] of this.scrollports.entries()) {
      const bounds = port.getBoundingClientRect();
      const portTop = bounds.top + port.clientTop;
      const portLeft = bounds.left + port.clientLeft;
      const portBottom = portTop + port.clientHeight;
      if (index === 0) stickyBottom = portBottom;
      top = Math.max(top, portTop);
      bottom = Math.min(bottom, portBottom);
      left = Math.max(left, portLeft);
      right = Math.min(right, portLeft + port.clientWidth);
    }

    const bounds = footer.getBoundingClientRect();
    const inset = Math.max(0, stickyBottom - bottom) + viewportGap;
    const editorTop = editor.getBoundingClientRect().top;
    const layout = view.getComputedStyle(editor);
    // A following grid or column-flex item starts after the row gap.
    const stacked = layout.display.includes("grid") || (layout.display.includes("flex") && layout.flexDirection === "column");
    const rowGap = stacked ? Number.parseFloat(layout.rowGap) || 0 : 0;
    const naturalBottom = anchor.getBoundingClientRect().top - rowGap;
    const floating = bottom - top >= minimumViewportHeight
      && bottom - Math.max(top, editorTop) >= bounds.height + viewportGap
      && naturalBottom > bottom;
    const entered = floating && !footer.hasAttribute("data-floating");
    const bleed = Math.max(0, Math.min(12, bounds.left - left, right - bounds.right));
    if (floating) {
      footer.style.setProperty("--velair-draft-action-inset", `${inset}px`);
      footer.style.setProperty("--velair-draft-action-bleed", `${bleed}px`);
    }
    footer.toggleAttribute("data-floating", floating);
    this.card?.style.setProperty(clearanceProperty, `${Math.ceil(bounds.height + viewportGap)}px`);

    const focus = this.focusTarget ?? (entered ? footer.getRootNode() : undefined);
    const target = focus instanceof ShadowRoot || focus instanceof Document ? focus.activeElement : focus;
    this.focusTarget = undefined;
    if (floating && target instanceof HTMLElement && editor.contains(target) && !footer.contains(target)) {
      const focused = target.getBoundingClientRect();
      const strip = footer.getBoundingClientRect();
      if (focused.bottom > strip.top && focused.top < strip.bottom) {
        target.scrollIntoView({ block: "center", inline: "nearest" });
      }
    }
  }

  private stop() {
    if (this.frame !== undefined) this.anchor?.ownerDocument.defaultView?.cancelAnimationFrame(this.frame);
    this.frame = undefined;
    this.listeners?.abort();
    this.listeners = undefined;
    this.observer?.disconnect();
    this.observer = undefined;
    this.footer?.removeAttribute("data-floating");
    this.footer = undefined;
    this.card?.style.removeProperty(clearanceProperty);
    this.card = undefined;
    this.scrollports = [];
    this.focusTarget = undefined;
  }
}

const draftActionAnchor = directive(DraftActionAnchor);

/** Render the same controls in normal flow and while the pending draft footer floats. */
export function renderDraftActionFooter({ pending, content, className = "" }: {
  pending: boolean;
  content: unknown;
  className?: string;
}) {
  return html`<footer class=${`draft-action-footer ${className}`}>${content}</footer><span class="draft-action-footer-anchor" aria-hidden="true" ${draftActionAnchor(pending)}></span>`;
}
