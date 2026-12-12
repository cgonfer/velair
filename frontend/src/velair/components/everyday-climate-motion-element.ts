import { LitElement, css, html, nothing } from "lit";
import { property, state } from "lit/decorators.js";

const SNOW_DELAYS = [-.45, 1.65, 3.8, 5.3, .55, 2.4, 6.1];
const WAVE_PROFILES = [
  { x: .36, initialAge: 2.2, width: 3.2, boostOnly: false },
  { x: .63, initialAge: 4.7, width: 3.5, boostOnly: false },
  { x: .49, initialAge: 0, width: 2.7, boostOnly: true },
];
const WAVE_FRAME_DELAY = 1000 / 24;
const WAVE_TOP_FADE = 22;

function randomBetween(minimum: number, maximum: number): number {
  return minimum + Math.random() * (maximum - minimum);
}

function createWave(profile: typeof WAVE_PROFILES[number], start: number) {
  const duration = profile.boostOnly ? randomBetween(5.6, 7.4) : randomBetween(7.7, 9.5);
  return {
    start,
    duration,
    restart: start + duration + (profile.boostOnly ? randomBetween(12, 19) : randomBetween(2.4, 5.4)),
    x: profile.x + randomBetween(-.042, .042),
    length: randomBetween(62, 79),
    bend: randomBetween(.35, .59),
    offset: randomBetween(0, Math.PI * 2),
    rise: randomBetween(5.7, 6.6),
    width: profile.width * randomBetween(.86, 1.14),
  };
}

export class VelairEverydayMotion extends LitElement {
  static styles = css`
    :host { display: block; pointer-events: none; }
    canvas { display: block; width: 100%; height: 100%; color: var(--motion-wave-color); filter: blur(.95px); }
    .snow { position: absolute; inset: 0; overflow: hidden; color: var(--motion-snow-color); }
    .snow[data-boost] { --flake-opacity: 1; }
    .snow[data-preparing] { --flake-opacity: .72; }
    .snow[data-preparing] .flake:nth-child(even) {
      color: color-mix(in srgb, var(--violet) 38%, var(--motion-snow-color));
    }
    .flake {
      position: absolute;
      left: var(--flake-x);
      top: var(--flake-start);
      width: var(--flake-size);
      height: var(--flake-size);
      opacity: 0;
      animation: velair-snow-drift var(--flake-cycle) linear var(--flake-delay) infinite both;
    }
    .flake ha-icon {
      display: block;
      --mdc-icon-size: var(--flake-size);
      width: var(--flake-size);
      height: var(--flake-size);
    }
    @keyframes velair-snow-drift {
      0% { transform: translate(0, 0) rotate(-17deg); opacity: 0; }
      10% { opacity: var(--flake-opacity, .86); }
      23% {
        transform: translate(calc(var(--flake-drift) * -.32), calc(var(--flake-distance) * .49)) rotate(13deg);
        opacity: calc(var(--flake-opacity, .86) * .84);
      }
      46%, 100% { transform: translate(var(--flake-drift), var(--flake-distance)) rotate(var(--flake-turn)); opacity: 0; }
    }
    @media (prefers-reduced-motion: reduce) {
      :host { visibility: hidden; }
      .flake { animation: none; }
    }
  `;

  @property({ attribute: false }) direction: "heat" | "cool" = "heat";
  @property({ attribute: false }) boost = false;
  @property({ attribute: false }) preparing = false;
  @state() private active = false;

  private view?: Window;
  private reducedMotion?: MediaQueryList;
  private intersection?: IntersectionObserver;
  private resize?: ResizeObserver;
  private inView = false;
  private waveContext?: CanvasRenderingContext2D;
  private waveSize?: { width: number; height: number; ratio: number };
  private waveColor = "";
  private waveFrame?: number;
  private waveTimer?: number;
  private waveStart?: number;
  private waves: (ReturnType<typeof createWave> | undefined)[] = [];

  connectedCallback(): void {
    super.connectedCallback();
    const view = this.ownerDocument.defaultView;
    if (!view || typeof IntersectionObserver !== "function") return;
    this.view = view;
    this.reducedMotion = view.matchMedia?.("(prefers-reduced-motion: reduce)");
    this.reducedMotion?.addEventListener?.("change", this.syncActivity);
    this.ownerDocument.addEventListener("visibilitychange", this.syncActivity);
    this.intersection = new IntersectionObserver(([entry]) => {
      if (!entry || !this.isConnected) return;
      this.inView = entry.isIntersecting;
      this.syncActivity();
    });
    this.intersection.observe(this);
  }

  disconnectedCallback(): void {
    this.intersection?.disconnect();
    this.intersection = undefined;
    this.reducedMotion?.removeEventListener?.("change", this.syncActivity);
    this.reducedMotion = undefined;
    this.ownerDocument.removeEventListener("visibilitychange", this.syncActivity);
    this.inView = false;
    this.active = false;
    this.stopWaves();
    this.view = undefined;
    super.disconnectedCallback();
  }

  private readonly syncActivity = (): void => {
    this.active = this.inView && !this.ownerDocument.hidden && !this.reducedMotion?.matches;
    if (!this.active) this.stopWaves();
  };

  protected render() {
    if (!this.active) return nothing;
    if (this.direction === "heat") return html`<canvas></canvas>`;
    return html`<div class="snow" ?data-boost=${this.boost} ?data-preparing=${this.preparing}
      @animationiteration=${this.onSnowIteration}>
      ${SNOW_DELAYS.slice(0, this.boost ? 7 : 4).map(() => html`<span class="flake"><ha-icon icon="mdi:snowflake"></ha-icon></span>`)}
    </div>`;
  }

  protected updated(): void {
    if (!this.isConnected || !this.active) return;
    if (this.direction === "heat") {
      this.startWaves();
    } else {
      this.stopWaves();
      this.renderRoot.querySelectorAll<HTMLElement>(".flake").forEach((flake, index) => {
        if (flake.style.getPropertyValue("--flake-cycle")) return;
        this.varyFlake(flake);
        flake.style.setProperty("--flake-delay", `${SNOW_DELAYS[index] + randomBetween(-.28, .34)}s`);
        flake.style.setProperty("--flake-cycle", `${randomBetween(11, 17)}s`);
      });
    }
  }

  private varyFlake(flake: HTMLElement): void {
    flake.style.setProperty("--flake-x", `${randomBetween(26, 74)}%`);
    flake.style.setProperty("--flake-start", `${randomBetween(10, 23)}px`);
    flake.style.setProperty("--flake-size", `${randomBetween(6, 10)}px`);
    flake.style.setProperty("--flake-drift", `${randomBetween(-19, 19)}px`);
    flake.style.setProperty("--flake-distance", `${randomBetween(64, 83)}px`);
    flake.style.setProperty("--flake-turn", `${randomBetween(12, 42)}deg`);
  }

  private onSnowIteration(event: AnimationEvent): void {
    if (this.active && event.animationName === "velair-snow-drift" && event.target instanceof HTMLElement) {
      this.varyFlake(event.target);
    }
  }

  private startWaves(): void {
    if (this.waveContext) return;
    const canvas = this.renderRoot.querySelector("canvas");
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !this.view) return;
    this.waveContext = context;
    this.measureWaves();
    if (typeof ResizeObserver === "function") {
      this.resize = new ResizeObserver(this.measureWaves);
      this.resize.observe(canvas);
    }
  }

  private readonly measureWaves = (): void => {
    const canvas = this.waveContext?.canvas;
    if (!canvas || !this.view) return;
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) {
      this.waveSize = undefined;
      return;
    }
    const ratio = Math.min(1.5, this.view.devicePixelRatio || 1);
    const pixelWidth = Math.round(width * ratio);
    const pixelHeight = Math.round(height * ratio);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    this.waveSize = { width, height, ratio };
    if (this.waveFrame === undefined && this.waveTimer === undefined) {
      this.waveFrame = this.view.requestAnimationFrame(this.drawWaves);
    }
  };

  private readonly drawWaves = (now: number): void => {
    this.waveFrame = undefined;
    const context = this.waveContext;
    const view = this.view;
    const size = this.waveSize;
    if (!context || !view || !size) return;
    this.waveStart ??= now;
    const elapsed = (now - this.waveStart) / 1000;
    const { width, height, ratio } = size;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    context.lineCap = "round";
    const emphasis = this.boost ? .44 : this.preparing ? .26 : .34;
    for (const [index, profile] of WAVE_PROFILES.entries()) {
      if (profile.boostOnly && !this.boost) {
        this.waves[index] = undefined;
        continue;
      }
      let wave = this.waves[index];
      if (!wave || elapsed >= wave.restart) {
        // Pick a new shape and a rest interval once per appearance.
        const start = wave ? elapsed : profile.boostOnly ? elapsed + randomBetween(2, 4)
          : elapsed - profile.initialAge + randomBetween(-.8, .8);
        wave = this.waves[index] = createWave(profile, start);
        this.waveColor = view.getComputedStyle(context.canvas).color;
      }
      const age = elapsed - wave.start;
      const progress = age / wave.duration;
      if (progress <= 0 || progress >= 1) continue;
      const bottom = height - 12 - age * wave.rise;
      const top = Math.max(bottom - wave.length, WAVE_TOP_FADE);
      if (top >= bottom) continue;
      const opacity = Math.sin(progress * Math.PI) * emphasis * (profile.boostOnly ? .7 : 1);
      const highlight = context.createLinearGradient(0, top, 0, bottom);
      highlight.addColorStop(0, "transparent");
      highlight.addColorStop(.46, this.waveColor);
      highlight.addColorStop(.62, this.waveColor);
      highlight.addColorStop(1, "transparent");
      context.strokeStyle = highlight;
      context.beginPath();
      for (let dot = 0; dot <= 24; dot++) {
        const t = dot / 24 * (bottom - top) / wave.length;
        const x = width * wave.x + Math.sin(t * 6.1 + elapsed * wave.bend + wave.offset) * (4 + 2.5 * t)
          + Math.sin(t * 9.8 - elapsed * .22) * 1.5;
        const y = bottom - t * wave.length;
        if (dot === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.globalAlpha = opacity * .30;
      context.lineWidth = wave.width * 3;
      context.stroke();
      context.globalAlpha = opacity * .80;
      context.lineWidth = wave.width;
      context.stroke();
    }
    this.waveTimer = view.setTimeout(() => {
      this.waveTimer = undefined;
      this.waveFrame = view.requestAnimationFrame(this.drawWaves);
    }, WAVE_FRAME_DELAY);
  };

  private stopWaves(): void {
    if (this.waveFrame !== undefined) this.view?.cancelAnimationFrame(this.waveFrame);
    if (this.waveTimer !== undefined) this.view?.clearTimeout(this.waveTimer);
    this.resize?.disconnect();
    this.resize = undefined;
    this.waveContext = undefined;
    this.waveSize = undefined;
    this.waveFrame = undefined;
    this.waveTimer = undefined;
    this.waveStart = undefined;
    this.waves.length = 0;
  }
}
