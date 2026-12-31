import { LitElement, css, html, nothing, svg, type PropertyValues, type TemplateResult } from "lit";
import { fontSize, fontWeight, typographyBase } from "../styles/typography";
import { property, state } from "lit/decorators.js";
import { appliedAssistRange, roomAssistDeadbandZone, roomAssistScheduledProtection, scheduledAssistRange, type RoomAssistScheduledProtection } from "../domain/room-assist";
import { controlUnitId, controlUnitState } from "../domain/control-units";
import { equipmentShutdownReasonKey, equipmentShutdownSetpointRetained, equipmentShutdownStatusKey } from "../domain/equipment-shutdown";
import { formatTemperatureRange } from "../domain/formatters";
import { layoutRoomAssistChips, layoutRoomAssistExampleChips, roomAssistGraphDomain, roomAssistRailLabelPlacement } from "../domain/room-assist-graph";
import type { VelairViewHost } from "../host-types";
import type { PreconditioningSettings, RoomSensorAssistStatus, RoomAssistPreviewFrame, RoomAssistPreviewContext, RoomAssistPreviewField } from "../types";
import type { TranslationKey } from "../translations";
import { inlineHelpStyles } from "../styles/inline-help-styles";
import { dismissInlineHelpWithin, inlineHelpAnchorHandlers, renderInlineHelp, renderInlineHelpTooltip } from "../views/inline-help";

type Value = number | [number, number];
type Role = { id: string; label: string; value: Value; color: string; help: TranslationKey };
type Rail = { id: string; from: number; to: number; y: number; text: string; color: string; arrow?: boolean; wait?: boolean; brake?: boolean; info?: string; hidden?: boolean };
type Intent = Omit<NonNullable<RoomSensorAssistStatus["control_intent"]>, "active" | "valid"> & { available: boolean };
type Readings = Partial<RoomSensorAssistStatus>;
type MotionGeometry = { kind:"point"; x:number; y:number; radius?:number } | { kind:"line"; from:number; to:number; y:number };
type ExampleMotion = { animation:Animation; from:MotionGeometry; to:MotionGeometry; duration:number };
const values = (value: Value) => typeof value === "number" ? [value] : value;
const center = (value: Value) => values(value).reduce((sum, item) => sum + item, 0) / values(value).length;
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** Presentation only. Never advances a phase or sends an action while rendering. */
export class VelairRoomAssistGraph extends LitElement {
  @property({ attribute: false }) host?: VelairViewHost;
  @property({ attribute: false }) status?: RoomSensorAssistStatus;
  @property({ attribute: false }) example?: { frame: RoomAssistPreviewFrame; context: RoomAssistPreviewContext };
  @property({ attribute: false }) exampleDomain?: { low: number; high: number };
  @property({ attribute:false }) protection?: RoomAssistScheduledProtection|null;
  @property({ type:Number }) exampleTransitionMs = 0;
  @property({ type:Boolean }) exampleGuided = false;
  @property() highlight?: RoomAssistPreviewField;
  @property({ attribute: false }) settings?: PreconditioningSettings;
  @property() entityId = "";
  @property() language = "";
  @property({ type: Boolean }) showDeadband = true;
  @state() private detailed = false;
  @state() private detailView: "explanation" | "data" | null = null;
  @state() private width = 800;
  @state() private sizes: Record<string, { width: number; height: number }> = {};
  private observer?: ResizeObserver;
  private measureFrame?: number;
  private exampleMotions = new Map<string,ExampleMotion>();
  private pendingExampleMotion?: { before:Map<string,MotionGeometry>; duration:number; paused:boolean };
  private exampleMotionPaused = false;
  private finishedExampleFrame?: RoomAssistPreviewFrame;
  private exampleMotionPreference?: MediaQueryList;
  private renderedExampleScale?: { low:number; high:number; width:number };
  private lastExampleTemplate?: TemplateResult;
  private heldExampleTemplate?: TemplateResult;
  private heldExampleUnit?: string;
  private heldExampleFrame?: RoomAssistPreviewFrame;
  private heldExampleLabels: { node:Node; text:string }[] = [];
  private heldExampleWidths: { node:HTMLElement; width:string }[] = [];
  private exampleMotionPreferenceChanged = (event:MediaQueryListEvent) => { if(event.matches)this.finishExampleMotion(); };

  static styles = [typographyBase, inlineHelpStyles, css`
    :host { display:block; min-width:0; color:var(--primary-text-color); --ra-room:var(--success-color,#43864a); --ra-target:var(--error-color,#ba5047); --ra-applied:var(--primary-color,#148cac); --ra-muted:var(--secondary-text-color,#666); --ra-adjust:var(--success-color,#5c9064); --ra-paper:var(--card-background-color,#fff); --ra-fill:var(--secondary-background-color,#eee); --ra-rule:var(--divider-color,#ccc); }
    :host { container-type:inline-size; --ra-compact-height:24px; --ra-compact-line-height:16px; }
    * { box-sizing:border-box; }
    .graph { min-width:0; border:1px solid var(--ra-rule); border-radius:8px; padding:10px 12px; background:var(--ra-fill); }
    .toolbar { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px 8px; margin-bottom:12px; }
    .status { display:flex; flex-wrap:wrap; gap:6px; font-size: ${fontSize.compact}; min-width:0; }
    .status span { border:1px solid var(--ra-rule); border-radius:14px; padding:3px 8px; min-height:var(--ra-compact-height); line-height:var(--ra-compact-line-height); }
    .status .extra { color:var(--ra-applied); border-color:color-mix(in srgb,var(--ra-applied) 40%,var(--ra-rule)); }
    .modes { display:inline-flex; height:var(--ra-compact-height); margin-inline-start:auto; gap:1px; padding:1px; border:1px solid var(--ra-rule); border-radius:5px; background:var(--ra-paper); }
    button { font:inherit; color:inherit; cursor:pointer; }
    .modes button { position:relative; display:inline-flex; align-items:center; justify-content:center; height:calc(var(--ra-compact-height) - 4px); min-height:calc(var(--ra-compact-height) - 4px); font-size: ${fontSize.action}; font-weight: ${fontWeight.medium}; line-height:var(--ra-compact-line-height); white-space:nowrap; border:0; border-radius:3px; padding:0 8px; background:transparent; color:var(--ra-muted); }
    .modes button[aria-pressed=true] { color:var(--primary-color); background:color-mix(in srgb,var(--primary-color) 12%,var(--ra-paper)); }
    .toolbar[data-example-rows] { display:grid; grid-template-columns:minmax(0,1fr) auto; grid-template-rows:24px; min-height:24px; }
    .toolbar[data-example-rows="2"] { grid-template-columns:minmax(0,1fr); grid-template-rows:24px 24px; min-height:60px; }
    .toolbar[data-example-rows] .status { flex-wrap:nowrap; min-width:0; }
    .toolbar[data-example-rows] .status span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .toolbar[data-example-rows] .modes { justify-self:end; margin-inline-start:0; }
    .canvas { position:relative; min-width:0; isolation:isolate; }
    .canvas:has(.inline-help-tooltip.visible) { z-index:3; }
    .canvas>svg { position:absolute; inset:0; width:100%; height:100%; overflow:visible; pointer-events:none; }
    .tag { position:absolute; z-index:2; }
    .tag:has(.inline-help-tooltip.visible),.rail-label:has(.inline-help-tooltip.visible) { z-index:3; }
    .chip { position:relative; display:flex; align-items:center; gap:5px; white-space:nowrap; border:1px solid color-mix(in srgb,var(--family) 35%,var(--ra-rule)); border-left:3px solid var(--family); background:var(--ra-paper); border-radius:6px; padding:0 6px; height:var(--ra-compact-height); min-height:var(--ra-compact-height); font-size: ${fontSize.compact}; line-height:var(--ra-compact-line-height); max-width:100%; }
    .chip strong { font-size: ${fontSize.secondary}; font-weight: ${fontWeight.semibold}; }
    .chip small { font-size: ${fontSize.compact}; color:var(--ra-muted); }
    .tag[data-highlighted=true] .chip { outline:2px solid color-mix(in srgb,var(--primary-color) 45%,transparent); outline-offset:2px; }
    [data-highlighted=true] rect { stroke:var(--primary-color); stroke-width:1; }
    .rail-label { position:absolute; z-index:1; max-width:100%; white-space:normal; padding:0 4px; font-size: ${fontSize.compact}; line-height:18px; text-align:center; color:var(--rail-color); background:var(--ra-fill); border:1px solid transparent; border-radius:12px; }
    .rail-text { display:inline-block; }
    .rail-label.inline { white-space:nowrap; border-color:var(--rail-color); padding:2px 8px; background:color-mix(in srgb,var(--ra-paper) 32%,var(--ra-fill)); }
    .rail-label.control { color:var(--ra-muted); }
    .rail-label.control.inline { border-color:color-mix(in srgb,var(--rail-color) 28%,var(--ra-rule)); background:color-mix(in srgb,var(--ra-paper) 65%,var(--ra-fill)); }
    .rail-label .inline-help-wrapper { vertical-align:middle; }
    .rail-label .inline-help { width:20px; height:20px; min-width:20px; }
    .rail-label .inline-help ha-icon { --mdc-icon-size:14px; }
    .tag[data-retained=true] { opacity:.55; }
    .shutdown { display:grid; gap:6px; margin:12px 0 4px; padding:10px 12px; border:1px solid var(--ra-rule); border-radius:8px; font-size: ${fontSize.secondary}; line-height:1.5; }
    .shutdown p { margin:0; }
    .shutdown strong { font-weight: ${fontWeight.semibold}; }
    .shutdown-reading,.shutdown-source { color:var(--ra-muted); overflow-wrap:anywhere; }
    .legend { display:flex; gap:5px; align-items:center; flex-wrap:wrap; font-size: ${fontSize.compact}; line-height:18px; color:var(--ra-muted); margin-top:6px; }
    .hatch-key { width:20px; height:8px; background-color:color-mix(in srgb,var(--primary-color) 15%,transparent); background-image:repeating-linear-gradient(135deg,transparent 0 3px,color-mix(in srgb,var(--primary-color) 75%,transparent) 3px 4.25px); border-bottom:1px solid var(--primary-color); }
    .explanation { padding:8px 2px 2px; font-size: ${fontSize.body}; line-height:1.5; }
    .detail-actions { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:4px; }
    .detail-toggle { display:inline-flex; align-items:center; justify-content:center; gap:7px; color:var(--ra-muted); background:transparent; border:0; border-radius:8px; padding:8px 10px; font-size: ${fontSize.action}; font-weight: ${fontWeight.medium}; line-height:20px; min-height:36px; }
    .detail-toggle:hover { color:var(--primary-text-color); background:color-mix(in srgb,var(--primary-text-color) 4%,transparent); }
    .detail-toggle[aria-expanded=true] { color:var(--primary-text-color); background:color-mix(in srgb,var(--primary-text-color) 6%,transparent); }
    .detail-icon,.data-chevron { display:inline-flex; align-items:center; justify-content:center; line-height:0; }
    .detail-icon { flex:0 0 18px; width:18px; height:18px; --mdc-icon-size:18px; }
    .data-chevron { flex:0 0 16px; width:16px; height:16px; --mdc-icon-size:16px; }
    .detail-toggle[aria-expanded=true] .data-chevron { transform:rotate(180deg); }
    .detail-panel { border-top:1px solid var(--ra-rule); padding-top:16px; margin-top:12px; }
    [hidden] { display:none!important; }
    .human-explanation { max-width:var(--ra-explanation-max-width,76ch); }
    .human-explanation p { margin:0; }
    .human-explanation p+p { margin-top:10px; }
    .data { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:20px 28px; }
    .data section { min-width:0; }
    h4 { font-size: ${fontSize.section}; font-weight: ${fontWeight.semibold}; margin:0 0 10px; }
    dl { display:grid; grid-template-columns:minmax(0,1.4fr) minmax(0,1fr); gap:8px 16px; margin:0; font-size: ${fontSize.secondary}; }
    dt { color:var(--ra-muted); }
    dd { margin:0; text-align:end; overflow-wrap:anywhere; font-variant-numeric:tabular-nums; }
    .data-reference { color:var(--ra-muted); font-size: ${fontSize.secondary}; margin:12px 0 8px; }
    .data-origin { grid-column:1/-1; border-top:1px solid var(--ra-rule); padding-top:16px; }
    .data-origin-fields { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px 28px; }
    .data-origin-fields dl { grid-template-columns:1fr; gap:4px; }
    .data-origin-fields dd { text-align:start; }
    .data-origin code { font:inherit; font-family:var(--code-font-family,monospace); overflow-wrap:anywhere; }
    button:focus-visible { outline:2px solid var(--primary-color); outline-offset:2px; }
    @container(max-width:650px) { .data,.data-origin-fields { grid-template-columns:1fr; } }
    @media(max-width:650px) { .data,.data-origin-fields { grid-template-columns:1fr; } .detail-actions { justify-content:flex-start; } .detail-toggle { gap:5px; padding-inline:6px; } .detail-icon { flex-basis:16px; width:16px; height:16px; --mdc-icon-size:16px; } .data-chevron { flex-basis:14px; width:14px; height:14px; --mdc-icon-size:14px; } }
    @media(pointer:coarse) { .detail-toggle { min-height:44px; } .modes button::before { content:""; position:absolute; inset:-12px 0; } .chip::before { content:""; position:absolute; inset:-5px -1px; } }
  `];

  connectedCallback() {
    super.connectedCallback();
    if (typeof ResizeObserver !== "undefined") {
      this.observer = new ResizeObserver((entries) => {
        const width = entries[0]?.contentRect.width;
        if (width && Math.abs(width - this.width) > .5) this.width = width;
      });
    }
    void this.updateComplete.then(() => {
      if (this.isConnected) {
        const canvas = this.renderRoot.querySelector(".canvas");
        if (canvas) this.observer?.observe(canvas);
        this.requestUpdate();
      }
    });
    if (typeof document.fonts?.ready?.then === "function") void document.fonts.ready.then(() => { if (this.isConnected) this.requestUpdate(); });
  }

  protected firstUpdated() {
    const canvas = this.renderRoot.querySelector(".canvas");
    if (canvas) {
      // Fit the initial HTML labels before the first ResizeObserver delivery.
      const width = canvas.clientWidth;
      if (width > 0) this.width = width;
      this.observer?.observe(canvas);
    }
  }

  protected willUpdate(changed:PropertyValues) {
    if (this.heldExampleTemplate) {
      if (this.example && !changed.has("width") && !changed.has("entityId") && !changed.has("language")
        && !changed.has("detailed") && !changed.has("detailView")
        && !changed.has("exampleGuided") && this.example.context.temperature_unit === this.heldExampleUnit && !this.exampleMotionPreference?.matches
        && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
      this.finishExampleMotion(); return;
    }
    if (!this.example || !Number.isFinite(this.exampleTransitionMs) || this.exampleTransitionMs <= 0
      || this.exampleMotionPreference?.matches || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      this.finishExampleMotion(); return;
    }
    if (changed.has("width") || changed.has("entityId") || changed.has("exampleGuided") || changed.has("exampleDomain")) { this.finishExampleMotion(); return; }
    const previous=changed.get("example") as typeof this.example;
    const nextFrame=changed.has("example") && previous?.frame && previous.frame !== this.example.frame;
    if (nextFrame && this.finishedExampleFrame === this.example.frame) return;
    const remeasure=changed.has("sizes") && this.exampleMotions.size>0;
    if (!nextFrame && !remeasure) return;
    const before=this.pendingExampleMotion?.before ?? this.captureExampleGeometry(true),paused=this.exampleMotionPaused;
    const duration=nextFrame ? Math.min(5000,this.exampleTransitionMs)
      : Math.max(0,...[...this.exampleMotions.values()].map(motion=>motion.duration*(1-this.exampleProgress(motion))));
    this.cancelExampleAnimations();
    this.pendingExampleMotion={before,duration,paused};
  }

  private exampleProgress(motion:ExampleMotion) {
    const progress=motion.animation.effect?.getComputedTiming().progress;
    return typeof progress === "number" ? Math.max(0,Math.min(1,progress)) : 0;
  }

  private captureExampleGeometry(visual=false):Map<string,MotionGeometry> {
    const result=new Map<string,MotionGeometry>();
    for (const element of this.renderRoot.querySelectorAll<HTMLElement|SVGElement>("[data-motion-key]")) {
      const key=element.getAttribute("data-motion-key")!;
      const y=Number(element.getAttribute("data-motion-y"));
      let geometry:MotionGeometry=element.hasAttribute("data-motion-from")
        ? {kind:"line",from:Number(element.getAttribute("data-motion-from")),to:Number(element.getAttribute("data-motion-to")),y}
        : {kind:"point",x:Number(element.getAttribute("data-motion-x")),y,
          ...(element.hasAttribute("data-motion-radius") ? {radius:Number(element.getAttribute("data-motion-radius"))} : {})};
      const motion=visual ? this.exampleMotions.get(key) : undefined;
      if (motion && motion.from.kind === geometry.kind && motion.to.kind === geometry.kind) {
        const progress=this.exampleProgress(motion),mix=(from:number,to:number)=>from+(to-from)*progress;
        if (geometry.kind === "point" && motion.from.kind === "point" && motion.to.kind === "point") {
          geometry={kind:"point",x:mix(motion.from.x,motion.to.x),y:mix(motion.from.y,motion.to.y),
            ...(motion.from.radius !== undefined && motion.to.radius !== undefined ? {radius:mix(motion.from.radius,motion.to.radius)} : {})};
        } else if (geometry.kind === "line" && motion.from.kind === "line" && motion.to.kind === "line") {
          geometry={kind:"line",from:mix(motion.from.from,motion.to.from),to:mix(motion.from.to,motion.to.to),y:mix(motion.from.y,motion.to.y)};
        }
      }
      if (Object.values(geometry).every(value=>typeof value !== "number" || Number.isFinite(value))) result.set(key,geometry);
    }
    return result;
  }

  private startExampleMotion() {
    const pending=this.pendingExampleMotion;
    this.pendingExampleMotion=undefined;
    if (!pending || !this.example || pending.duration <= 0 || !this.isConnected) return;
    const after=this.captureExampleGeometry();
    for (const element of this.renderRoot.querySelectorAll<HTMLElement|SVGElement>("[data-motion-key]")) {
      const key=element.getAttribute("data-motion-key")!,from=pending.before.get(key),to=after.get(key);
      if (!from || !to || from.kind !== to.kind || typeof element.animate !== "function") continue;
      let dx=0,dy=from.y-to.y,scale=1,scaleY=1;
      if (from.kind === "point" && to.kind === "point") {
        dx=from.x-to.x;
        if (from.radius !== undefined && to.radius !== undefined && to.radius > 0) scale=scaleY=from.radius/to.radius;
      }
      else if (from.kind === "line" && to.kind === "line") {
        dx=from.from-to.from;
        if (Math.abs(to.to-to.from)>.001) scale=(from.to-from.from)/(to.to-to.from);
      }
      if (Math.abs(dx)<.001 && Math.abs(dy)<.001 && Math.abs(scale-1)<.001) continue;
      element.style.transformBox=element instanceof SVGElement ? "view-box" : "border-box";
      element.style.transformOrigin=to.kind === "line" ? `${to.from}px ${to.y}px`
        : to.radius !== undefined ? `${to.x}px ${to.y}px` : "0 0";
      const animation=element.animate([
        {transform:`translate(${dx}px, ${dy}px) scaleX(${scale})${scaleY !== 1 ? ` scaleY(${scaleY})` : ""}`},
        {transform:"translate(0px, 0px) scaleX(1)"},
      ],{duration:pending.duration,easing:"linear",fill:"none"});
      const motion={animation,from,to,duration:pending.duration};
      this.exampleMotions.set(key,motion);
      animation.onfinish=()=>{if(this.exampleMotions.get(key)?.animation===animation)this.exampleMotions.delete(key);};
      // Cancellation is normal on seek, remeasure and close.
      if (animation.finished) void animation.finished.catch(()=>undefined);
      if (pending.paused || this.exampleMotionPaused) animation.pause();
    }
  }

  private cancelExampleAnimations() {
    for (const motion of this.exampleMotions.values()) motion.animation.cancel();
    this.exampleMotions.clear();
  }

  public pauseExampleMotion() {
    this.exampleMotionPaused=true;
    if (this.pendingExampleMotion) this.pendingExampleMotion.paused=true;
    for (const motion of this.exampleMotions.values()) {
      // Native pause can be pending until the next frame. Pin the click time
      // now, rather than allowing a final compositor advance.
      const time=motion.animation.currentTime;
      motion.animation.pause();
      if (time !== null && time !== undefined) motion.animation.currentTime=time;
    }
  }

  /** Keep the complete illustrative view unchanged across a readonly rebase. */
  public holdExampleMotion() {
    if (!this.example) return;
    this.pauseExampleMotion();
    if (this.heldExampleTemplate) return;
    this.heldExampleTemplate=this.lastExampleTemplate;
    this.heldExampleUnit=this.example.context.temperature_unit;
    this.heldExampleFrame=this.example.frame;
    for (const role of ["room","setpoint"]) {
      const tag=this.renderRoot.querySelector<HTMLElement>(`[data-motion-key="chip-${role}"]`);
      for (const node of [tag,tag?.querySelector<HTMLElement>(".chip")]) {
        const width=node?.getBoundingClientRect().width;
        if (!node || !width) continue;
        this.heldExampleWidths.push({node,width:node.style.width});
        node.style.width=`${width}px`;
      }
    }
    // Change text nodes only: replacing a parent textContent would remove Lit
    // part markers and break the next normal render.
    const room=[...this.renderRoot.querySelector('[data-measure="room"] strong')?.childNodes ?? []]
      .find(node=>node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
    const reading=this.displayedExampleRoomTemperature();
    if (room && reading !== undefined) {
      this.heldExampleLabels.push({node:room,text:room.textContent!});
      room.textContent=`${reading.toLocaleString(this.language || "en",{maximumFractionDigits:2})} ${this.heldExampleUnit}`;
      const blocks=this.chipTooltip("room")?.querySelectorAll(".inline-help-tooltip-block") ?? [];
      blocks.forEach((block,index)=>{
        const node=[...block.childNodes].find(child=>child.nodeType === Node.TEXT_NODE);
        if (!node) return;
        this.heldExampleLabels.push({node,text:node.textContent!});
        // Sensor differences belong to the last computed sample, not the
        // illustrative in-between cursor. Do not retain that stale comparison.
        node.textContent=index === 0 ? `${this.t("raGraphRoom")} ${this.format(reading)}. ${this.t("roomAssistPreviewReadingsHelp")}` : "";
      });
    }

  }

  private chipTooltip(role: string) {
    const id=this.renderRoot.querySelector(`[data-measure="${role}"]`)?.getAttribute("aria-controls");
    return id ? this.renderRoot.querySelector<HTMLElement>(`[id="${id}"]`) : null;
  }

  private restoreHeldExampleLabels() {
    for (const {node,text} of this.heldExampleLabels) node.textContent=text;
    this.heldExampleLabels=[];
    for (const {node,width} of this.heldExampleWidths) node.style.width=width;
    this.heldExampleWidths=[];
  }

  public resumeExampleMotion() {
    if (!this.example || this.exampleMotionPreference?.matches) return;
    if (this.heldExampleTemplate) {
      const unchanged=this.example.frame === this.heldExampleFrame;
      const before=unchanged ? undefined : this.captureExampleGeometry(true);
      this.restoreHeldExampleLabels();
      this.heldExampleTemplate=undefined;
      this.heldExampleUnit=undefined;
      this.heldExampleFrame=undefined;
      if (before) {
        this.cancelExampleAnimations();
        this.pendingExampleMotion={before,duration:Math.min(5000,Math.max(0,this.exampleTransitionMs)),paused:false};
      }
      this.requestUpdate();
    }
    this.exampleMotionPaused=false;
    if (this.pendingExampleMotion) this.pendingExampleMotion.paused=false;
    for (const motion of this.exampleMotions.values()) motion.animation.play();
  }

  public finishExampleMotion() {
    const held=Boolean(this.heldExampleTemplate);
    this.restoreHeldExampleLabels();
    this.heldExampleTemplate=undefined;
    this.heldExampleUnit=undefined;
    this.heldExampleFrame=undefined;
    this.finishedExampleFrame=this.example?.frame;
    this.pendingExampleMotion=undefined; this.exampleMotionPaused=false; this.cancelExampleAnimations();
    if (held) {
      this.requestUpdate();
      this.dispatchEvent(new CustomEvent("room-assist-example-motion-released",{bubbles:true,composed:true}));
    }
  }

  /** One read of the currently displayed illustrative marker, including paused motion. */
  public displayedExampleRoomTemperature():number|undefined {
    if (!this.example || !this.renderedExampleScale) return undefined;
    const position=this.captureExampleGeometry(true).get("point-room");
    if (!position || position.kind !== "point") return undefined;
    const {low,high,width}=this.renderedExampleScale;
    if (width <= 28 || !Number.isFinite(position.x)) return undefined;
    return Math.round((low+(position.x-14)/(width-28)*(high-low))*1e6)/1e6;
  }

  protected updated(changed: PropertyValues) {
    if (this.example && !this.exampleMotionPreference && typeof window.matchMedia === "function") {
      this.exampleMotionPreference=window.matchMedia("(prefers-reduced-motion: reduce)");
      this.exampleMotionPreference.addEventListener?.("change",this.exampleMotionPreferenceChanged);
    } else if (!this.example && this.exampleMotionPreference) {
      this.exampleMotionPreference.removeEventListener?.("change",this.exampleMotionPreferenceChanged);
      this.exampleMotionPreference=undefined;
    }
    if (this.heldExampleTemplate) return;
    this.startExampleMotion();
    if (changed.has("status") || changed.has("example") || changed.has("entityId")) dismissInlineHelpWithin(this);
    if (changed.has("entityId")) this.detailView = null;
    if (changed.has("status") || changed.has("example")) {
      const canvas = this.renderRoot.querySelector(".canvas");
      if (canvas) this.observer?.observe(canvas);
    }
    if (this.measureFrame !== undefined) return;
    this.measureFrame = requestAnimationFrame(() => {
      this.measureFrame = undefined;
      const next: typeof this.sizes = {};
      for (const item of this.renderRoot.querySelectorAll<HTMLElement>("[data-measure]")) {
        const bounds = item.getBoundingClientRect();
        const text = item.querySelector<HTMLElement>(".rail-text");
        next[item.dataset.measure!] = text ? { width: Math.ceil(Math.min(this.width - 8, text.getBoundingClientRect().width + (item.querySelector(".inline-help-wrapper") ? 24 : 0) + 20)), height: Math.ceil(bounds.height) } : { width: Math.ceil(bounds.width), height: Math.ceil(bounds.height) };
      }
      if (JSON.stringify(next) !== JSON.stringify(this.sizes)) this.sizes = next;
    });
  }

  disconnectedCallback() {
    this.finishExampleMotion();
    this.exampleMotionPreference?.removeEventListener?.("change",this.exampleMotionPreferenceChanged);
    this.exampleMotionPreference=undefined;
    this.observer?.disconnect();
    if (this.measureFrame !== undefined) cancelAnimationFrame(this.measureFrame);
    this.measureFrame = undefined;
    dismissInlineHelpWithin(this);
    super.disconnectedCallback();
  }

  private t(key: TranslationKey, params?: Record<string, string>) { return this.host!._t(key, params); }
  private format(value: number) { return this.example ? `${Number(value.toFixed(6)).toLocaleString(this.language || "en", { maximumFractionDigits:6 })} ${this.example.context.temperature_unit}` : this.host!._formatTemperature(value, this.entityId); }
  private formatValue(value: Value) { return typeof value === "number" ? this.format(value) : this.example ? `${this.format(value[0])} – ${this.format(value[1])}` : formatTemperatureRange(value[0], value[1], this.host!._temperatureUnit(this.entityId)); }
  private formatChipValue(role: Role) {
    if (this.example && role.id === "room" && typeof role.value === "number") {
      return `${role.value.toLocaleString(this.language || "en", { maximumFractionDigits:2 })} ${this.example.context.temperature_unit}`;
    }
    return this.formatValue(role.value);
  }
  private signed(value: number) { return `${value > 0 ? "+" : value < 0 ? "−" : ""}${this.format(Math.abs(value))}`; }

  private get readings(): Readings | undefined {
    if (!this.example) return this.status;
    const { frame, context } = this.example;
    return { ...frame, hysteresis_phase: frame.phase, target_boundary: context.reference,
      hvac_mode: context.hvac_mode, effective_hvac_mode: context.hvac_mode, target_temp_step: context.step };
  }

  private get presentationIntent(): Intent | undefined {
    if (this.example) {
      const frame = this.example.frame;
      return { available: true, demand: frame.demand, direction: frame.direction, source: "normal",
        thresholds: { [frame.direction]: frame.thresholds } };
    }
    const intent = this.status?.control_intent;
    return intent ? { available: intent.valid === true, demand: intent.demand, direction: intent.direction,
      source: intent.source, thresholds: intent.thresholds } : undefined;
  }

  protected render() {
    if (this.heldExampleTemplate) return this.heldExampleTemplate;
    if (!this.host || !this.readings) return nothing;
    const s = this.readings;
    const shutdown = s.equipment_shutdown;
    const retainedSetpoint = equipmentShutdownSetpointRetained(shutdown);
    const intent = this.presentationIntent;
    const valid = intent?.available === true;
    const direction = valid ? intent.direction : null;
    const threshold = direction ? intent?.thresholds?.[direction] : undefined;
    const demand = valid ? intent.demand : null;
    const prep = valid && intent.source === "preconditioning";
    const next = threshold && demand !== null ? demand ? threshold.stop_temperature : threshold.start_temperature : undefined;
    const scheduled = scheduledAssistRange(s);
    const applied = appliedAssistRange(s);
    const nativeRange = Boolean(scheduled && !s.target_boundary);
    const configuredBand=this.settings?.room_sensor_assist_deadband;
    // Live rendering retains its accepted runtime bounds. An example's strip
    // describes the selected configuration; stop/resume arrows use its frame.
    const marginReadings=this.example && finite(configuredBand) ? {...s,deadband_low:undefined,deadband_high:undefined} : s;
    const margin = this.showDeadband ? roomAssistDeadbandZone(marginReadings, configuredBand ?? 0) : undefined;
    const offset = s.preconditioning_offset;
    const braking = s.braking;
    const evidence = s.reference_setpoint ?? s;
    const equipmentStep = finite(evidence.target_temp_step) ? evidence.target_temp_step
      : this.host._entityTemperatureStep?.(controlUnitId(this.host._data, this.entityId));
    const brakeStop = valid && !prep && braking?.effective_level !== "default" && !braking?.reason && finite(braking?.stop_temperature);
    const protection=this.protection === undefined ? roomAssistScheduledProtection(s,{computed:Boolean(this.example),direction,demand,target:threshold?.target,preparation:prep}) : this.protection ?? undefined;
    const guardEffect=protection?.kind === "braking" && !protection.laterCause;
    const protectionTag=protection?.kind === "default" && !protection.laterCause;
    const roles: Role[] = [];
    const add = (id: string, label: TranslationKey, value: Value | undefined, color: string, help: TranslationKey) => {
      if (value !== undefined && values(value).every(finite)) roles.push({ id, label: this.t(label), value, color, help: this.example ? "roomAssistPreviewReadingsHelp" : help });
    };
    add("room", "raGraphRoom", finite(s.room_temperature) ? s.room_temperature : undefined, "var(--ra-room)", "raGraphRoomHelp");
    add("target", "raGraphTarget", scheduled ? [scheduled.low, scheduled.high] : finite(s.target_temperature) ? s.target_temperature : undefined, "var(--ra-target)", "raGraphTargetHelp");
    add("equipment", "raGraphEquipment", finite(s.climate_temperature) ? s.climate_temperature : undefined, "var(--ra-muted)", "raGraphEquipmentHelp");
    const accepted = Boolean(this.example) || s.status === "assisting" || s.status === "holding";
    const scalarApplied = accepted ? finite(s.applied_temperature) ? s.applied_temperature : s.climate_target_temperature : finite(s.climate_target_temperature) ? s.climate_target_temperature : s.applied_temperature;
    add("setpoint", retainedSetpoint ? "equipmentShutdownRetainedSetpoint" : "raGraphSetpoint", applied ? [applied.low, applied.high] : finite(scalarApplied) ? scalarApplied : undefined, "var(--ra-applied)", this.example ? "roomAssistPreviewReadingsHelp" : valid ? "raGraphSetpointHelp" : "raGraphPendingHelp");
    if (!roles.length) return this.renderShutdown();
    const physicalSide = s.limited_by ?? (offset?.limited_by === "maximum" || offset?.limited_by === "minimum" ? offset.limited_by : undefined);
    const attrs = this.example ? { min_temp: this.example.context.minimum, max_temp: this.example.context.maximum } : controlUnitState(this.host._data, this.host.hass, controlUnitId(this.host._data, this.entityId))?.attributes;
    const physicalValue = finite(s.limit_temperature) ? s.limit_temperature : physicalSide === "maximum" ? attrs?.max_temp : physicalSide === "minimum" ? attrs?.min_temp : undefined;
    const temperatures = roles.flatMap((role) => values(role.value));
    if (margin) temperatures.push(margin.low, margin.high);
    if (finite(next)) temperatures.push(next);
    if (finite(physicalValue)) temperatures.push(physicalValue);
    const domain = this.example && this.exampleDomain ? this.exampleDomain : roomAssistGraphDomain(temperatures);
    const width = Math.max(200, this.width);
    this.renderedExampleScale=this.example ? {...domain,width} : undefined;
    const x = (value: number) => 14 + (value - domain.low) / (domain.high - domain.low) * (width - 28);
    const layout = (this.example ? layoutRoomAssistExampleChips : layoutRoomAssistChips)(roles.map((role) => ({ id: role.id, x: x(center(role.value)), width: this.sizes[role.id]?.width ?? 135, height: this.sizes[role.id]?.height ?? 24, below: role.id === "setpoint" && Array.isArray(role.value) })), width);
    const axis = layout.axis;
    const rails: Rail[] = [];
    const color = "color-mix(in srgb,var(--primary-color,#148cac) 25%,var(--ra-muted))";
    const expectedTravel = direction === "heat" ? 1 : -1;
    const canDrawDemand = demand !== true || (finite(next) && finite(s.room_temperature) && (next - s.room_temperature) * expectedTravel > .000001);
    const nextLabel = shutdown?.enabled && shutdown.applicable ? demand ? "equipmentShutdownThresholdOff" : "equipmentShutdownThresholdOn" : prep ? "raGraphFinish" : demand ? brakeStop ? "raGraphBrake" : "raGraphStop" : "raGraphResume";
    const controlText = finite(next) ? `${this.t(nextLabel)} · ${this.format(next)}` : this.t(valid && demand === false ? "raGraphNoDemand" : "raGraphUnknown");
    const info = prep && threshold && finite(next) ? this.t("raGraphPreparationHelp", { threshold: this.format(next), target: this.format(threshold.target), operation: direction === "cool" ? "+" : "−", margin: this.format(Math.abs(threshold.target - next)) }) : undefined;
    if (finite(s.room_temperature) && finite(next)) rails.push({ id: "control", from: canDrawDemand ? x(s.room_temperature) : x(next), to: x(next), hidden: !canDrawDemand, y: axis + 23, text: controlText, color: demand ? color : "var(--ra-muted)", arrow: true, wait: demand === false, brake: Boolean(demand && brakeStop), info });
    const targetRole = roles.find((role) => role.id === "target");
    const appliedRole = roles.find((role) => role.id === "setpoint");
    const guided=Boolean(this.example && this.exampleGuided);
    const additionalStart = this.example ? 77 : scheduled ? 138 : 77;
    if (this.detailed && !guided) {
      const room = s.room_temperature;
      const target = scheduled && s.target_boundary ? scheduled[s.target_boundary] : scheduled ? finite(room) && room < scheduled.low ? scheduled.low : finite(room) && room > scheduled.high ? scheduled.high : undefined : s.target_temperature;
      if (finite(room) && finite(target)) {
        const delta = room - target;
        rails.push({ id: "gap", from: x(room), to: x(target), y: axis + additionalStart, text: Math.abs(delta) < .000001 ? this.t("raGraphAtTarget") : this.t(delta < 0 ? "raGraphBelow" : "raGraphAbove", { value: this.format(Math.abs(delta)) }), color: "var(--ra-muted)" });
      }
      const from = scheduled ? targetRole && center(targetRole.value) : s.climate_temperature;
      const to = appliedRole && center(appliedRole.value);
      if (finite(from) && finite(to) && Math.abs(to - from) > .000001) rails.push({ id: "total", from: x(from), to: x(to), y: axis + additionalStart + 43, text: this.t(scheduled ? "raGraphBandShift" : "raGraphTotal", { value: this.signed(to - from) }), color: "var(--ra-adjust)" });
      if (offset && appliedRole && Math.abs(offset.applied) > .000001) {
        const base = offset.base_target;
        const initial = "temperature" in base ? base.temperature : (base.target_temp_low + base.target_temp_high) / 2;
        rails.push({ id: "extra", from: x(initial), to: x(center(appliedRole.value)), y: axis + additionalStart + 86, text: `${this.t("raGraphExtra", { value: this.signed(offset.applied) })} · ${this.t("raGraphIncluded")}`, color: "var(--ra-applied)" });
      }
    }
    const lastRail = rails.length ? Math.max(...rails.map((rail) => rail.y)) : axis + 16;
    let height = this.example ? axis+(this.detailed && !guided ? 210 : 120) : Math.max(lastRail + 48, scheduled ? axis + 108 : axis + 62);
    const sections = margin ? nativeRange && scheduled ? [[margin.low, scheduled.low], [scheduled.high, margin.high]] : [[margin.low, margin.high]] : [];
    const displayedMargin = margin ? nativeRange && scheduled
      ? Math.max(0, scheduled.low - margin.low, margin.high - scheduled.high)
      : (margin.high - margin.low) / 2 : 0;
    const bound = finite(physicalValue) && physicalSide ? { value: physicalValue, text: this.t(physicalSide === "maximum" ? "raGraphMaximum" : "raGraphMinimum", { value: this.format(physicalValue) }) } : undefined;
    // Reserve a separate lane after every chip and relation, especially on mobile.
    const physicalLabelY = this.example ? axis+(this.detailed && !guided ? 168 : 78) : height + 4;
    const physicalLabelWidth = this.sizes.physical?.width ?? 130;
    if (bound && !this.example) height += (this.sizes.physical?.height ?? 22) + 12;
    const correctionRespectsBound = this.correctionRespectsBound(s, intent);
    const requestLabel = this.t(demand === true ? direction === "cool" ? "raGraphCool" : "raGraphHeat" : demand === false ? "raGraphNoDemand" : "raGraphUnknown");
    const detailId = `ra-detail-${this.entityId.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
    const sensorDifference = finite(s.room_temperature) && finite(s.climate_temperature)
      ? Math.round((s.climate_temperature - s.room_temperature) * 1e6) / 1e6 : undefined;
    const roleDetails = new Map<string, string[]>();
    for (const role of roles) {
      const detail = [`${role.label} ${this.formatValue(role.value)}. ${this.t(role.help)}`];
      if ((role.id === "room" || role.id === "equipment") && finite(sensorDifference)) {
        detail.push(this.t("raGraphSensorDifference", { value: this.signed(sensorDifference) }));
      }
      if (role.id === "target") {
        if (margin) detail.push(this.t(nativeRange ? "raGraphOuterMargin" : "raGraphMargin", { value: this.format(displayedMargin) }));
        if (prep && finite(next)) detail.push(`${this.t("raGraphFinish")} · ${this.format(next)}`);
      }
      if (role.id === "setpoint") {
        if (protection) {
          detail.push(this.protectionText(protection));
          if (protection.requested !== undefined && Math.abs(protection.requested-protection.final)>.000001)
            detail.push(`${this.t("raGraphDataRequested")}: ${this.format(protection.requested)}`);
        }
        if (s.target_limit?.active) detail.push(this.t("roomSensorAssistTargetLimitApplied"));
        if (offset) {
          const base = offset.base_target;
          detail.push([
            this.t("preconditioningOffsetBase", { value: this.formatValue("temperature" in base ? base.temperature : [base.target_temp_low, base.target_temp_high]) }),
            this.t("preconditioningOffsetRequested", { value: this.signed(offset.requested) }),
            this.t("preconditioningOffsetApplied", { value: this.signed(offset.applied) }),
          ].join(" · "));
        }
        if (finite(equipmentStep)) detail.push(`${this.t("raGraphStep")}: ${this.format(equipmentStep)}`);
        if (bound) detail.push(bound.text);
      }
      roleDetails.set(role.id, detail);
    }
    const template=html`
      <div class="graph">
        <div class="toolbar" data-example-rows=${this.example && !guided ? width <= 480 ? "2" : "1" : nothing}><div class="status">${this.example ? html`<span data-example-badge>${this.t("roomAssistPreviewExample")}</span>` : nothing}<span>${requestLabel}${finite(next) && !rails.some(rail => rail.id === "control") ? ` · ${controlText}` : ""}</span>${offset ? html`<span class="extra">${this.t("raGraphExtra", { value: this.signed(offset.applied) })}${offset.limited_by ? ` / ${this.signed(offset.requested)} · ${this.t("raGraphLimited")}` : ""}</span>` : nothing}</div>${guided ? nothing : html`<div class="modes" aria-label=${this.t("roomSensorTemperatureScale")}>${[false, true].map((detail) => html`<button type="button" aria-pressed=${String(this.detailed === detail)} @click=${() => { dismissInlineHelpWithin(this); this.detailed = detail; }}>${this.t(detail ? "raGraphDetailed" : "raGraphNormal")}</button>`)}</div>`}</div>
        <div class="canvas" style=${`height:${height}px`} role="group" aria-label=${this.t("roomSensorTemperatureScale")}>
          <svg viewBox=${`0 0 ${width} ${height}`} aria-hidden="true">
            <defs><pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="5" height="5" fill="color-mix(in srgb,var(--primary-color) 15%,transparent)"/><line x1="0" x2="0" y1="0" y2="5" stroke="var(--primary-color)" stroke-width="1.25" opacity=".75"/></pattern></defs>
            ${sections.filter(([low, high]) => high > low).map(([low, high]) => svg`<g data-room-assist-margin data-highlighted=${Boolean(this.example && this.highlight === "room_sensor_assist_deadband")}><rect x=${x(low)} y=${axis - 8} width=${x(high) - x(low)} height="8" fill="url(#hatch)"/></g>`)}
            <line data-main-axis x1="4" x2=${width - 4} y1=${axis} y2=${axis} stroke="var(--ra-rule)" stroke-width="3"/>
            ${bound ? svg`<line data-physical-limit x1=${x(bound.value)} x2=${x(bound.value)} y1=${axis - 14} y2=${physicalLabelY - 3} stroke="var(--ra-muted)" stroke-width="1" opacity=".6"/>` : nothing}
            ${roles.map((role) => {
              const chip = layout.chips.find((item) => item.id === role.id)!;
              const range = Array.isArray(role.value) ? role.value : undefined;
              const below = !this.example && role.id === "setpoint" && range;
              const connectorEnd = range ? below ? axis + 45 : axis - 14 : axis - 6;
              return svg`<line data-motion-key=${this.example ? `stem-${role.id}` : nothing} data-motion-x=${chip.x} data-motion-y=${axis} data-chip-stem=${role.id} x1=${chip.x} x2=${chip.x} y1=${below ? chip.top : chip.top + chip.height} y2=${connectorEnd} stroke=${role.color} stroke-width="1" opacity=".6"/>
                ${range ? svg`<g data-motion-key=${this.example ? `range-${role.id}` : nothing} data-motion-from=${x(range[0])} data-motion-to=${x(range[1])} data-motion-y=${axis}><line x1=${x(range![0])} x2=${x(range![1])} y1=${connectorEnd} y2=${connectorEnd} stroke=${role.color} stroke-width="1.5"/>${range!.map((value) => svg`<line x1=${x(value)} x2=${x(value)} y1=${connectorEnd} y2=${axis} stroke=${role.color} stroke-width="1"/><rect x=${x(value) - 3} y=${axis - 3} width="6" height="6" fill="var(--ra-paper)" stroke=${role.color} stroke-width="1.5"/>`)}</g>` : nothing}`;
            })}
            ${this.renderPoints(roles, x, axis)}
            ${rails.map((rail) => this.renderRail(rail))}
          </svg>
          ${roles.map((role) => {
            const chip = layout.chips.find((item) => item.id === role.id)!;
            const id = `ra-${role.id}-${this.entityId.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
            const tooltip=renderInlineHelpTooltip(id, `${id}-trigger`, roleDetails.get(role.id)!);
            return html`<span class="tag" data-retained=${String(role.id === "setpoint" && retainedSetpoint)} data-motion-key=${this.example ? `chip-${role.id}` : nothing} data-motion-x=${chip.left} data-motion-y=${chip.top} data-highlighted=${Boolean(this.example && this.highlight && (this.highlight === "room_sensor_assist_deadband" ? role.id === "target" : role.id === "setpoint"))} style=${`left:${chip.left}px;top:${chip.top}px;max-width:${width - 8}px;--family:${role.color}`}><button class="chip" data-measure=${role.id} id=${`${id}-trigger`} type="button" aria-controls=${id} aria-describedby=${id} aria-expanded="false" @pointerenter=${inlineHelpAnchorHandlers.pointerenter} @pointerleave=${inlineHelpAnchorHandlers.pointerleave} @focus=${inlineHelpAnchorHandlers.focus} @focusout=${inlineHelpAnchorHandlers.focusout} @click=${inlineHelpAnchorHandlers.click} @keydown=${inlineHelpAnchorHandlers.keydown}>${role.label}<strong>${this.formatChipValue(role)}</strong>${role.id === "setpoint" && (guardEffect || protectionTag || s.target_limit?.active) ? html`<small>· ${this.t(s.target_limit?.active ? "roomSensorAssistTargetLimitShort" : protectionTag ? "roomAssistProtectionShort" : "raGraphBraked")}</small>` : nothing}</button>${this.example ? nothing : tooltip}</span>${this.example ? tooltip : nothing}`;
          })}
          ${rails.map((rail) => this.renderRailLabel(rail, width))}
          ${bound ? html`<span class="rail-label physical" data-measure="physical" style=${`left:${Math.max(0, Math.min(width - physicalLabelWidth, x(bound.value) - physicalLabelWidth / 2))}px;top:${physicalLabelY}px;--rail-color:var(--ra-muted)`}>${bound.text}</span>` : nothing}
        </div>
        ${margin ? html`<div class="legend" title=${this.t("raGraphBandHelp")}><span class="hatch-key" aria-hidden="true"></span>${this.t(nativeRange ? "raGraphOuterMargin" : "raGraphMargin", { value: this.format(displayedMargin) })}</div>` : nothing}
      </div>
      ${this.renderShutdown()}
      ${guided ? nothing : html`<div class="explanation" @keydown=${(event: KeyboardEvent) => {
        if (event.key !== "Escape" || !this.detailView) return;
        const view = this.detailView;
        this.detailView = null;
        this.renderRoot.querySelector<HTMLButtonElement>(`[data-detail-toggle="${view}"]`)?.focus();
        event.stopPropagation();
      }}>
        <div class="detail-actions">
          ${(["explanation", "data"] as const).map(view => html`<button class="detail-toggle" data-detail-toggle=${view} id=${`${detailId}-${view}-trigger`} type="button" aria-controls=${`${detailId}-${view}`} aria-expanded=${String(this.detailView === view)} @click=${() => { this.detailView = this.detailView === view ? null : view; }}><ha-icon class="detail-icon" icon=${view === "explanation" ? "mdi:text-box-outline" : "mdi:format-list-bulleted-square"} aria-hidden="true"></ha-icon><span>${this.t(view === "explanation" ? "raGraphViewExplanation" : "raGraphTechnicalData")}</span><ha-icon class="data-chevron" icon="mdi:chevron-down" aria-hidden="true"></ha-icon></button>`)}
        </div>
        <div class="detail-panel" ?hidden=${this.detailView === null}>
          <div id=${`${detailId}-explanation`} role="region" aria-labelledby=${`${detailId}-explanation-trigger`} ?hidden=${this.detailView !== "explanation"}>${this.renderExplanation(roles, intent, next, guardEffect, correctionRespectsBound, bound?.value, protection)}</div>
          <div id=${`${detailId}-data`} role="region" aria-labelledby=${`${detailId}-data-trigger`} ?hidden=${this.detailView !== "data"}>${this.renderData(roles, intent, guardEffect, correctionRespectsBound, equipmentStep, protection)}</div>
        </div>
      </div>`}
    `;
    this.lastExampleTemplate=this.example ? template : undefined;
    return template;
  }

  private protectionText(protection:RoomAssistScheduledProtection) {
    return (protection.reference ? `${this.t(protection.reference === "low" ? "raGraphDataReferenceLow" : "raGraphDataReferenceHigh")}: ` : "")
      +this.t("roomAssistProtectionExplanation",{protection:this.t(protection.kind === "braking" ? "raGraphBraked" : "roomAssistProtectionShort"),setpoint:this.t("raGraphSetpoint"),calculated:this.format(protection.calculated),boundary:this.format(protection.boundary),boundaryLabel:this.t(protection.kind === "braking" ? "raGraphGuard" : "raGraphTarget"),finalLabel:this.t(protection.reference && !protection.finalRange ? protection.reference === "low" ? "raGraphDataReferenceLow" : "raGraphDataReferenceHigh" : "raGraphSetpoint"),final:protection.finalRange ? this.formatValue([protection.finalRange.low,protection.finalRange.high]) : this.format(protection.final)})
      +(protection.laterCause ? ` ${this.t("roomAssistProtectionLater",{setpoint:this.t("raGraphSetpoint")})}` : "");
  }
  private renderExplanation(roles: Role[], intent: Intent | undefined, next: number | undefined, guardEffect: boolean | undefined, correctionRespectsBound: boolean | undefined, physicalLimit: number | undefined, protection?:RoomAssistScheduledProtection) {
    const s = this.readings!;
    if (this.example) return html`<div class="human-explanation"><p>${this.t("roomAssistPreviewReadingsHelp")}</p>
      ${protection ? html`<p>${this.protectionText(protection)}</p>` : nothing}
      ${s.target_limit?.active ? html`<p>${this.t("roomSensorAssistTargetLimitApplied")}</p>` : nothing}</div>`;
    const parts: string[] = [];
    if (!intent?.available || intent.demand === null) {
      return html`<div class="human-explanation"><p>${this.t("raGraphContextUnconfirmed")}</p></div>`;
    }
    if (intent.source === "preconditioning") parts.push(this.t("raGraphContextPreparation"));
    else if (intent.demand === false) parts.push(this.t(finite(next) ? "raGraphContextPaused" : "raGraphContextNeutral"));
    else if (s.hysteresis_phase && intent.direction && finite(s.room_temperature) && finite(next)) {
      const target = intent.thresholds?.[intent.direction]?.target;
      const sign = intent.direction === "heat" ? 1 : -1;
      if (finite(target) && (s.room_temperature - target) * sign >= 0 && (next - s.room_temperature) * sign > .000001) parts.push(this.t("raGraphContextTargetReached"));
    }
    const accepted = (s.status === "assisting" || s.status === "holding") && roles.some(role => role.id === "setpoint");
    if (accepted && finite(s.room_temperature) && finite(s.climate_temperature)) {
      const difference = s.climate_temperature - s.room_temperature;
      parts.push(this.t(Math.abs(difference) < .000001 ? "raGraphContextSensorsAgree" : difference > 0 ? "raGraphContextEquipmentWarmer" : "raGraphContextEquipmentCooler"));
    }
    if (!parts.length) parts.push(this.t(finite(s.room_temperature) ? "raGraphContextRoomReference" : "raGraphContextMissingReadings"));
    const limits: string[] = [];
    if (protection?.kind === "default" || protection?.laterCause) limits.push(this.protectionText(protection));
    if (s.minimum_margin && s.minimum_margin.configured > 0) {
      parts.push(this.t(s.minimum_margin.active ? "roomSensorAssistMinimumMarginActive" : "roomSensorAssistMinimumMarginInactive"));
      if (s.minimum_margin.active && s.minimum_margin.limited_by) limits.push(this.t("roomSensorAssistMinimumMarginLimited"));
    }
    if (s.target_limit?.active) limits.push(this.t("roomSensorAssistTargetLimitApplied"));
    if (guardEffect) limits.push(this.t("raGraphContextBrakingApplied"));
    else if (correctionRespectsBound) limits.push(this.t("raGraphExplainCompliant"));
    if (finite(physicalLimit)) limits.push(this.t("raGraphContextPhysicalLimit"));
    else if (s.preconditioning_offset?.limited_by === "step") limits.push(this.t("raGraphContextStep"));
    return html`<div class="human-explanation"><p>${parts.join(" ")}</p>${limits.length ? html`<p>${limits.join(" ")}</p>` : nothing}</div>`;
  }

  private renderPoints(roles: Role[], x: (value: number) => number, axis: number) {
    const groups = new Map<number, Role[]>();
    for (const role of roles) if (typeof role.value === "number") groups.set(role.value, [...(groups.get(role.value) ?? []), role]);
    // Keep each example marker whole while it moves. Concentric sizes reveal
    // coincident roles without sending pre-cut pie fragments across the axis.
    if (this.example) return roles.filter(role=>typeof role.value === "number").map(role=>{
      const value=role.value as number,group=groups.get(value)!,index=group.indexOf(role);
      const radius=group.length === 1 ? 6 : 4+(group.length-index-1)*2.5;
      return svg`<g data-motion-key=${`point-${role.id}`} data-motion-x=${x(value)} data-motion-y=${axis} data-motion-radius=${radius}>
        <circle data-temperature-point=${role.id} cx=${x(value)} cy=${axis} r=${radius} fill=${role.id === "target" ? role.color : "var(--ra-paper)"} stroke=${role.color} stroke-width="2" vector-effect="non-scaling-stroke"/>
      </g>`;
    });
    return [...groups].map(([value, group]) => group.length === 1 ? svg`<circle data-temperature-point=${group[0].id} cx=${x(value)} cy=${axis} r="6" fill=${group[0].id === "target" ? group[0].color : "var(--ra-paper)"} stroke=${group[0].color} stroke-width="2"/>` : svg`<circle cx=${x(value)} cy=${axis} r="7" fill="var(--ra-paper)"/>${group.map((role, index) => {
      const start = (-90 + index * 360 / group.length) * Math.PI / 180;
      const end = (-90 + (index + 1) * 360 / group.length) * Math.PI / 180;
      return svg`<path data-temperature-point=${role.id} d=${`M ${x(value)} ${axis} L ${x(value) + 6 * Math.cos(start)} ${axis + 6 * Math.sin(start)} A 6 6 0 0 1 ${x(value) + 6 * Math.cos(end)} ${axis + 6 * Math.sin(end)} Z`} fill=${role.color}/>`;
    })}<circle cx=${x(value)} cy=${axis} r="3" fill="var(--ra-paper)"/>`);
  }

  private renderRail(rail: Rail) {
    if (rail.hidden) return svg`<line data-motion-key=${this.example ? `threshold-${rail.id}` : nothing} data-motion-x=${rail.to} data-motion-y=${rail.y} data-control-threshold x1=${rail.to} x2=${rail.to} y1=${rail.y - 4} y2=${rail.y + 4} stroke=${rail.color} stroke-width="1.4"/>`;
    const sign = Math.sign(rail.to - rail.from);
    // Leave room for the stop bars without moving a short arrow behind its origin.
    const stopGap = rail.brake ? Math.min(5, Math.abs(rail.to - rail.from) / 2) : 0;
    const tip = rail.to - sign * stopGap;
    const head = Math.min(6, Math.abs(tip - rail.from) / 2);
    return svg`<g data-label-rail=${rail.id}><line data-motion-key=${this.example ? `rail-${rail.id}` : nothing} data-motion-from=${rail.from} data-motion-to=${rail.arrow ? tip : rail.to} data-motion-y=${rail.y} vector-effect=${this.example ? "non-scaling-stroke" : nothing} data-demand=${rail.arrow ? String(!rail.wait) : nothing} x1=${rail.from} x2=${rail.arrow ? tip : rail.to} y1=${rail.y} y2=${rail.y} stroke=${rail.color} stroke-width=${rail.arrow && !rail.wait ? "1.4" : "1.2"} stroke-linecap="round" stroke-dasharray=${rail.wait ? "3 4" : nothing}/>
      ${rail.arrow ? svg`<path data-motion-key=${this.example ? `head-${rail.id}` : nothing} data-motion-x=${tip} data-motion-y=${rail.y} d=${`M ${tip - sign * head} ${rail.y - 3} L ${tip} ${rail.y} L ${tip - sign * head} ${rail.y + 3}`} fill="none" stroke=${rail.color} stroke-width=${rail.wait ? "1.2" : "1.4"} stroke-linecap="round" stroke-linejoin="round"/>` : [rail.from, rail.to].map((point,index) => svg`<line data-motion-key=${this.example ? `tick-${rail.id}-${index}` : nothing} data-motion-x=${point} data-motion-y=${rail.y} x1=${point} x2=${point} y1=${rail.y - 3} y2=${rail.y + 3} stroke=${rail.color} stroke-width="1"/>`)}
      ${rail.brake ? [-1.5, 1.5].map((offset,index) => svg`<line data-motion-key=${this.example ? `brake-${rail.id}-${index}` : nothing} data-motion-x=${rail.to+offset} data-motion-y=${rail.y} data-brake-stop x1=${rail.to + offset} x2=${rail.to + offset} y1=${rail.y - 5} y2=${rail.y + 5} stroke=${rail.color} stroke-width="1.4"/>`) : nothing}</g>`;
  }

  private renderRailLabel(rail: Rail, width: number) {
    const measured = this.sizes[`rail-${rail.id}`];
    const labelWidth = measured?.width ?? Math.min(240, width - 8);
    const placement = roomAssistRailLabelPlacement(rail.from, rail.to, labelWidth);
    const labelHeight = measured?.height ?? (placement.inline ? 24 : 20);
    const left = Math.max(0, Math.min(width - labelWidth, placement.center - labelWidth / 2));
    const top=placement.inline ? rail.y-labelHeight/2 : rail.y+8;
    return html`<span data-motion-key=${this.example ? `label-${rail.id}` : nothing} data-motion-x=${left} data-motion-y=${top} class=${`rail-label ${rail.id}${placement.inline ? " inline" : ""}`} data-placement=${placement.inline ? "inline" : "below"} data-measure=${`rail-${rail.id}`} style=${`left:${left}px;width:${labelWidth}px;top:${top}px;--rail-color:${rail.color}`}><span class="rail-text">${rail.text}</span>${rail.info ? renderInlineHelp(`ra-preparation-${this.entityId.replace(/[^a-zA-Z0-9_-]/g, "-")}`, this.t("raGraphFinish"), rail.info) : nothing}</span>`;
  }

  private correctionRespectsBound(s: Readings, intent?: Intent) {
    const evidence = s.reference_setpoint ?? s;
    const brake = s.braking;
    return !s.target_limit?.active && intent?.available === true && intent?.source !== "preconditioning" && brake?.active && !brake.reason && brake.effective_level !== "default"
      && finite(brake.setpoint_bound) && finite(evidence.calculated_temperature)
      && ((s.effective_hvac_mode ?? s.hvac_mode) === "cool"
        ? evidence.calculated_temperature >= brake.setpoint_bound
        : evidence.calculated_temperature <= brake.setpoint_bound);
  }

  private renderExampleData(protection?:RoomAssistScheduledProtection) {
    const { frame, context } = this.example!;
    const output = frame.applied_temperature ?? (frame.applied_target_temp_low !== null && frame.applied_target_temp_low !== undefined
      && frame.applied_target_temp_high !== null && frame.applied_target_temp_high !== undefined
      ? [frame.applied_target_temp_low, frame.applied_target_temp_high] as [number, number] : undefined);
    const row = (key: TranslationKey, value: unknown) => value === undefined || value === null ? nothing : html`<dt>${this.t(key)}</dt><dd>${value}</dd>`;
    return html`<div class="data" data-preview-data><section><h4>${this.t("roomAssistPreviewExample")}</h4><dl>
      ${row("raGraphSetpoint", output === undefined ? undefined : this.formatValue(output))}
      ${row("raGraphDataCalculated", finite(frame.calculated_temperature) ? this.format(frame.calculated_temperature) : undefined)}
      ${row("raGraphDataRequested", finite(frame.requested_temperature) ? this.format(frame.requested_temperature) : undefined)}
      ${row("raGraphStep", context.step === null ? undefined : this.format(context.step))}
      ${protection ? row("raGraphDataProtection",this.protectionText(protection)) : nothing}
    </dl></section><section><h4>${this.t("raGraphDataControl")}</h4><dl>
      ${row("raGraphStop", this.format(frame.thresholds.stop_temperature))}
      ${row("raGraphResume", this.format(frame.thresholds.start_temperature))}
      ${row("roomSensorAssistRequestMargin", this.format(frame.minimum_margin?.request ?? this.settings?.room_sensor_assist_minimum_margin ?? 0))}
      ${row("roomSensorAssistWithdrawalMargin", this.format(frame.minimum_margin?.withdrawal ?? this.settings?.room_sensor_assist_withdrawal_margin ?? this.settings?.room_sensor_assist_minimum_margin ?? 0))}
      ${frame.target_limit?.active ? row("roomSensorAssistTargetLimitState", this.t("roomSensorAssistTargetLimitApplied")) : nothing}
    </dl></section></div>`;
  }

  private renderShutdown() {
    const status = this.readings?.equipment_shutdown;
    if (!status?.enabled) return nothing;
    const deadline = status.pending_until && Number.isFinite(Date.parse(status.pending_until))
      ? this.host!._formatDateTime(status.pending_until) : undefined;
    const supplyKeys: Record<string, TranslationKey> = {
      demand: "equipmentShutdownSupplyReady", idle: "equipmentShutdownSupplyIdle",
      waiting_for_room: "equipmentShutdownSupplyWaitingRoom", minimum_on: "equipmentShutdownSupplyMinimumOn",
      on_delay: "sharedDemandWaitingOnDelay", minimum_off: "sharedDemandWaitingMinimumOff", off_delay: "sharedDemandWaitingOffDelay",
      suspended: "sharedDemandControlSuspended", unavailable: "sharedDemandUnavailable", delivery_failed: "equipmentShutdownDeliveryFailed",
      disabled: "roomSensorStatusDisabled",
    };
    const mode = (value:string|null) => value ? this.host!._modeLabel(value) : this.t("raGraphUnavailable");
    return html`<section class="shutdown" data-equipment-shutdown aria-label=${this.t("equipmentShutdown")}>
      <p><strong>${this.t("equipmentShutdown")} · ${this.t(equipmentShutdownStatusKey(status))}</strong></p>
      ${!status.applicable && status.reason ? html`<p>${this.t(equipmentShutdownReasonKey(status.reason))}</p>` : nothing}
      <p>${this.t("equipmentShutdownRequestedMode")}: ${mode(status.requested_hvac_mode)}</p>
      <p class="shutdown-reading">${this.example ? this.t("equipmentShutdownNoReadback") : `${this.t("equipmentShutdownReportedMode")}: ${mode(status.observed_hvac_mode)}`}</p>
      ${deadline ? html`<p>${this.t("equipmentShutdownUntil",{time:deadline})}</p>` : nothing}
      ${this.example && finite(status.pending_seconds) ? html`<p>${this.t("equipmentShutdownRemaining",{seconds:String(status.pending_seconds)})}</p>` : nothing}
      ${status.supplies?.map(source=>html`<p class="shutdown-source" data-shutdown-supply=${source.id}>
        <strong>${this.t("equipmentShutdownSupply")} · ${source.name}</strong> · ${this.t(supplyKeys[source.status] ?? "sharedDemandWaiting")}
        · ${this.t("equipmentShutdownSourceState",{state:source.output_state === "on" ? this.t("sharedDemandOn") : source.output_state === "off" ? this.t("sharedDemandOff") : this.t("sharedDemandUnavailable")})}
        ${source.pending_until && Number.isFinite(Date.parse(source.pending_until)) ? html` · ${this.t("equipmentShutdownUntil",{time:this.host!._formatDateTime(source.pending_until)})}` : nothing}
      </p>`)}
    </section>`;
  }

  private renderData(roles: Role[], intent: Intent | undefined, guardEffect: boolean | undefined, correctionRespectsBound: boolean | undefined, equipmentStep: number | undefined, protection?:RoomAssistScheduledProtection) {
    const s = this.readings!;
    if (this.example) return this.renderExampleData(protection);
    const confirmed = intent?.available === true && intent.demand !== null;
    const accepted = confirmed && (s.status === "assisting" || s.status === "holding");
    const evidence = s.reference_setpoint ?? s;
    const same = (a: Value, b: Value) => values(a).length === values(b).length && values(a).every((value, index) => Math.abs(value - values(b)[index]) < .000001);
    const rowText = (label: string, value: unknown) => value === undefined || value === null ? nothing : html`<dt>${label}</dt><dd>${value}</dd>`;
    const row = (label: TranslationKey, value: unknown) => rowText(this.t(label), value);
    const temp = (value: unknown) => finite(value) ? this.format(value) : undefined;
    type Stage = { label: TranslationKey; value: Value };
    const stages = (items: Stage[]) => {
      const groups: { labels: TranslationKey[]; value: Value }[] = [];
      for (const item of items) {
        const last = groups.at(-1);
        if (last && same(last.value, item.value)) last.labels.push(item.label);
        else groups.push({ labels: [item.label], value: item.value });
      }
      return groups.map(group => rowText(group.labels.map(label => this.t(label)).join(" · "), this.formatValue(group.value)));
    };
    const output = roles.find(role => role.id === "setpoint")?.value;
    const reported: Value | undefined = finite(s.climate_target_temp_low) && finite(s.climate_target_temp_high)
      ? [s.climate_target_temp_low, s.climate_target_temp_high] : finite(s.climate_target_temperature) ? s.climate_target_temperature : undefined;
    const rangeStages: Stage[] = [];
    const scalarStages: Stage[] = [];
    if (accepted) {
      if (finite(s.requested_target_temp_low) && finite(s.requested_target_temp_high)) rangeStages.push({ label: "raGraphRequestedRange", value: [s.requested_target_temp_low, s.requested_target_temp_high] });
      if (Array.isArray(output)) rangeStages.push({ label: "raGraphDataAppliedRange", value: output });
      if (!Array.isArray(output) || s.reference_setpoint) {
        for (const [label, value] of [
          ["raGraphDataCalculated", evidence.calculated_temperature], ["raGraphDataRequested", evidence.requested_temperature],
          ["raGraphBeforeStep", evidence.pre_step_temperature], ["raGraphDataApplied", evidence.applied_temperature],
        ] as const) if (finite(value)) scalarStages.push({ label, value });
      }
    }
    const thresholdRows: (ReturnType<typeof html> | typeof nothing)[] = [];
    const boundaries: number[] = [];
    if (confirmed) for (const [side, threshold] of Object.entries(intent.thresholds ?? {})) {
      if (!threshold || (intent.direction && intent.direction !== side)) continue;
      const points: Stage[] = [];
      if (finite(threshold.stop_temperature)) { points.push({ label: "raGraphStop", value: threshold.stop_temperature }); boundaries.push(threshold.stop_temperature); }
      if (finite(threshold.start_temperature)) { points.push({ label: "raGraphResume", value: threshold.start_temperature }); boundaries.push(threshold.start_temperature); }
      if (!intent.direction) thresholdRows.push(html`<dt class="data-direction">${this.host!._modeLabel(side)}</dt><dd></dd>`);
      thresholdRows.push(...stages(points));
    }
    const uniqueBoundary = (value: unknown) => {
      if (!finite(value) || boundaries.some(boundary => same(boundary, value))) return undefined;
      boundaries.push(value);
      return this.format(value);
    };
    const braking = s.braking;
    const level = (value: string) => this.t(value === "high" ? "roomSensorAssistBrakingHigh" : value === "moderate" ? "roomSensorAssistBrakingModerate" : "roomSensorAssistBrakingDefault");
    const brakingState = !confirmed ? this.t("raGraphUnavailable") : intent.source === "preconditioning" ? this.t("raGraphBrakingDeferred")
      : braking?.reason ? this.t("roomSensorAssistBrakingInactive") : braking?.effective_level !== "default" && braking ? this.t(braking.active ? "roomSensorBrakingActive" : "roomSensorBrakingWaiting") : undefined;
    const scheduled = scheduledAssistRange(s);
    const runtimeMargin = finite(s.deadband_low) && finite(s.deadband_high)
      ? scheduled && !s.target_boundary ? Math.max(0, scheduled.low - s.deadband_low, s.deadband_high - scheduled.high) : (s.deadband_high - s.deadband_low) / 2 : undefined;
    const configuredMargin = this.settings?.room_sensor_assist_deadband;
    const offset = s.preconditioning_offset;
    const margin = s.minimum_margin;
    const targetLimit = s.target_limit;
    const requestMargin = margin?.request ?? this.settings?.room_sensor_assist_minimum_margin ?? margin?.configured ?? 0;
    const withdrawalMargin = margin?.withdrawal ?? this.settings?.room_sensor_assist_withdrawal_margin ?? requestMargin;
    const withdrawalInherited = margin?.withdrawal_inherited ?? this.settings?.room_sensor_assist_withdrawal_margin == null;
    const limitTarget = (value: NonNullable<RoomSensorAssistStatus["target_limit"]>["requested_target"]) =>
      value ? this.formatValue("temperature" in value ? value.temperature : [value.target_temp_low, value.target_temp_high]) : undefined;
    const marginLimitKey = margin?.limited_by === "step" ? "roomSensorAssistMinimumMarginStep"
      : margin?.limited_by === "minimum" ? "roomSensorAssistMinimumMarginMinimum"
      : margin?.limited_by === "maximum" ? "roomSensorAssistMinimumMarginMaximum"
      : "roomSensorAssistMinimumMarginRange";
    const base = offset?.base_target;
    const baseValue: Value | undefined = base ? "temperature" in base ? base.temperature : [base.target_temp_low, base.target_temp_high] : undefined;
    const extras: Stage[] = offset ? [{ label: "raGraphDataRequested", value: offset.requested }, { label: "raGraphDataApplied", value: offset.applied }] : [];
    const extraRows = (() => {
      if (!offset) return nothing;
      return same(offset.requested, offset.applied) ? row("raGraphDataRequestedApplied", this.signed(offset.applied))
        : extras.map(item => row(item.label, this.signed(item.value as number)));
    })();
    const eligibleBrake = confirmed && !targetLimit?.active && intent.source !== "preconditioning" && braking && !braking.reason && braking.effective_level !== "default";
    const hasLimits = Boolean(protection) || (eligibleBrake && finite(braking.setpoint_bound)) || (confirmed && (guardEffect || correctionRespectsBound)) || finite(s.limit_temperature) || offset?.limited_by;
    const origin = s.room_temperature_entity_id || s.active_from || s.start || s.target_when;
    return html`<div class="data">
      ${rangeStages.length || scalarStages.length || output !== undefined || finite(equipmentStep) ? html`<section data-group="command"><h4>${this.t("raGraphDataCommand")}</h4><dl>
        ${stages(rangeStages)}
        ${!accepted ? row("raGraphDataReported", reported === undefined ? this.t("raGraphUnavailable") : this.formatValue(reported))
          : !rangeStages.length && !scalarStages.length ? row("raGraphDataReported", output === undefined ? undefined : this.formatValue(output)) : nothing}
        ${!rangeStages.length ? stages(scalarStages) : nothing}
        ${row("raGraphStep", temp(equipmentStep))}
      </dl>${rangeStages.length && scalarStages.length ? html`<p class="data-reference">${this.t(s.reference_setpoint?.boundary === "high" ? "raGraphDataReferenceHigh" : "raGraphDataReferenceLow")}</p><dl>${stages(scalarStages)}</dl>` : nothing}</section>` : nothing}
      <section data-group="control"><h4>${this.t("raGraphDataControl")}</h4><dl>
        ${row("raGraphSource", this.t(confirmed ? intent.source === "preconditioning" ? "raGraphPreparing" : "raGraphOrdinary" : "raGraphUnavailable"))}
        ${row("raGraphMode", s.effective_hvac_mode || s.hvac_mode ? this.host!._modeLabel(s.effective_hvac_mode || s.hvac_mode!) : undefined)}
        ${thresholdRows}
        ${row("raGraphPhase", confirmed && s.hysteresis_phase ? this.t(s.hysteresis_phase === "towards_lower" ? "raGraphDataTowardsLower" : "raGraphDataTowardsUpper") : undefined)}
        ${row("raGraphDataCycleTarget", confirmed ? uniqueBoundary(s.hysteresis_target) : undefined)}
        ${row("raGraphLowMargin", uniqueBoundary(s.deadband_low))}${row("raGraphHighMargin", uniqueBoundary(s.deadband_high))}
        ${braking ? braking.configured_level !== braking.effective_level
          ? html`${row("raGraphBrakingLevel", level(braking.configured_level))}${row("raGraphBrakingState", `${level(braking.effective_level)}${brakingState ? ` · ${brakingState}` : ""}`)}`
          : row("raGraphDataBraking", `${level(braking.configured_level)}${brakingState ? ` · ${brakingState}` : ""}`) : nothing}
        ${row("raGraphDataConfiguredMargin", finite(configuredMargin) && (!finite(runtimeMargin) || !same(configuredMargin, runtimeMargin)) ? this.format(configuredMargin) : undefined)}
        ${row("roomSensorAssistMaxDelta", temp(this.settings?.room_sensor_assist_max_delta))}
        ${row("roomSensorAssistRequestMargin", temp(requestMargin))}
        ${row("roomSensorAssistWithdrawalMargin", `${this.format(withdrawalMargin)}${withdrawalInherited ? ` · ${this.t("roomSensorAssistWithdrawalInheritedState")}` : ""}`)}
        ${row("roomSensorAssistMarginSelection", margin?.selected ? this.t(margin.selected === "request" ? "roomSensorAssistMarginRequest" : margin.selected === "withdrawal" ? "roomSensorAssistMarginWithdrawal" : "roomSensorAssistMarginNeutral") : undefined)}
        ${row("roomSensorAssistMinimumMarginState", margin && margin.configured > 0
          ? !confirmed ? this.t("raGraphUnavailable") : !margin.active ? this.t("roomSensorAssistMinimumMarginInactive")
            : targetLimit?.active ? this.t("roomSensorAssistMarginBeforeLimit")
            : this.t(margin.limited_by ? marginLimitKey : "roomSensorAssistMinimumMarginApplied")
          : undefined)}
      </dl></section>
      ${targetLimit?.enabled ? html`<section data-group="target-limit"><h4>${this.t("roomSensorAssistTargetLimit")}</h4><dl>
        ${row("roomSensorAssistTargetLimitState", this.t(targetLimit.applicable
          ? !confirmed ? "raGraphUnavailable" : targetLimit.active ? "roomSensorAssistTargetLimitApplied"
            : targetLimit.reason === "within_limit" ? "roomSensorAssistTargetLimitReady" : "raGraphUnavailable"
          : targetLimit.reason === "unsupported_mode" ? "roomSensorAssistTargetLimitUnsupported" : "roomSensorAssistTargetLimitInactive"))}
        ${row("roomSensorAssistTargetLimitBoundary", temp(targetLimit.boundary))}
        ${targetLimit.active ? html`${row("roomSensorAssistTargetLimitBefore", limitTarget(targetLimit.requested_target))}${row("roomSensorAssistTargetLimitAfter", limitTarget(targetLimit.applied_target))}` : nothing}
        ${row("roomSensorAssistTargetLimitExtra", finite(targetLimit.absorbed_extra) && targetLimit.absorbed_extra !== 0 ? this.signed(targetLimit.absorbed_extra) : undefined)}
      </dl></section>` : nothing}
      ${offset ? html`<section data-group="preparation"><h4>${this.t("raGraphDataExtra")}</h4><dl>
        ${row("raGraphBase", baseValue !== undefined && (output === undefined || !same(baseValue, output)) ? this.formatValue(baseValue) : undefined)}
        ${extraRows}
      </dl></section>` : nothing}
      ${hasLimits ? html`<section data-group="limits"><h4>${this.t("raGraphDataLimits")}</h4><dl>
        ${row("raGraphDataProtection", protection ? this.protectionText(protection) : undefined)}
        ${row("raGraphGuard", eligibleBrake ? temp(braking.setpoint_bound) : undefined)}
        ${row("raGraphDataBrakingEffect", confirmed && (guardEffect || correctionRespectsBound) ? this.t(guardEffect ? "raGraphGuardEffect" : "raGraphNoAdditionalBrake") : undefined)}
        ${row(s.limited_by === "minimum" ? "raGraphMinimumLabel" : "raGraphMaximumLabel", temp(s.limit_temperature))}
        ${row("raGraphDataExtraLimit", offset?.limited_by && (offset.limited_by !== s.limited_by || !finite(s.limit_temperature)) ? this.t(offset.limited_by === "target_limit" ? "preconditioningOffsetTargetLimit" : offset.limited_by === "step" ? "preconditioningOffsetStep" : offset.limited_by === "minimum" ? "preconditioningOffsetMinimum" : "preconditioningOffsetMaximum") : undefined)}
      </dl></section>` : nothing}
      ${origin ? html`<section class="data-origin" data-group="origin"><h4>${this.t("raGraphDataOrigin")}</h4><div class="data-origin-fields">
        ${s.room_temperature_entity_id ? html`<dl>${row("roomSensorTemperatureEntity", html`<code>${s.room_temperature_entity_id}</code>`)}</dl>` : nothing}
        ${s.active_from ? html`<dl>${row("raGraphActiveSince", this.host!._formatDateTime(s.active_from))}</dl>` : s.start ? html`<dl>${row("raGraphSchedule", this.host!._formatScheduleTime(s.start))}</dl>` : nothing}
        ${s.target_when && s.target_when !== s.active_from ? html`<dl>${row("raGraphPreparationTarget", this.host!._formatDateTime(s.target_when))}</dl>` : nothing}
      </div></section>` : nothing}
    </div>`;
  }
}

if (!customElements.get("velair-room-assist-graph")) customElements.define("velair-room-assist-graph", VelairRoomAssistGraph);

export function renderRoomAssistGraph(host: VelairViewHost, entityId: string, status: RoomSensorAssistStatus, settings?: PreconditioningSettings, showDeadband = true) {
  return html`<velair-room-assist-graph .host=${host} .entityId=${entityId} .status=${status} .settings=${settings} .showDeadband=${showDeadband} .language=${host._language?.() ?? ""}></velair-room-assist-graph>`;
}
