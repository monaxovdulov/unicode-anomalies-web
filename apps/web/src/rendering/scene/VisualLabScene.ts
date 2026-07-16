import {
  Application,
  BitmapText,
  Container,
  Graphics,
  RendererType,
  UPDATE_PRIORITY,
  type Renderer
} from "pixi.js";
import { CELL_GEOMETRY, getGlyph, glyphDefinitions, type GlyphId } from "@ufffd/glyph-catalog";
import { loadGlyphAtlases, selectGlyphRender } from "../atlas/GlyphAtlas.js";
import {
  BRIGHTNESS_LEVELS,
  COLOR_VISION_MODES,
  CORRUPTION_LEVELS,
  DEFAULT_VISUAL_PRESET,
  GLOW_MODES,
  TONES,
  colorForTone,
  corruptionColor,
  emissionForState,
  type Brightness,
  type ColorVisionMode,
  type CorruptionLevel,
  type GlowMode,
  type Tone,
  type VisualPreset
} from "../effects/effect-recipes.js";
import { BloomPass } from "../passes/BloomPass.js";
import { EmissivePass } from "../passes/EmissivePass.js";

export type VisualLabFixture = "overview" | "bloom";
export type RendererBackend = "webgl2" | "webgpu";

export type VisualLabSceneOptions = {
  readonly fixture: VisualLabFixture;
  readonly forceFallback: boolean;
  readonly reducedMotion: boolean;
  readonly colorVisionMode: ColorVisionMode;
};

export type VisualLabDebug = {
  readonly backend: RendererBackend;
  readonly webGpuFeatureEnabled: boolean;
  readonly width: number;
  readonly height: number;
  readonly grid: { readonly columns: 30; readonly rows: 18 };
  readonly registryGlyphs: 20;
  readonly primaryCells: number;
  readonly fallbackCells: number;
  readonly nonColorMarkers: number;
  readonly particleCount: number;
  readonly reducedMotion: boolean;
  readonly frameCount: number;
  readonly passGraph: {
    readonly baseGlyphPass: "screen-crisp";
    readonly emissivePass: "half-resolution-render-texture";
    readonly bloomInput: "emissive-pass-only";
    readonly nonEmissiveInBloom: false;
  };
};

type GlyphCellOptions = {
  readonly id: GlyphId;
  readonly x: number;
  readonly y: number;
  readonly tone: Tone;
  readonly brightness: Brightness;
  readonly glow: GlowMode;
  readonly corruption?: CorruptionLevel;
  readonly forceFallback?: boolean;
  readonly showMarker?: boolean;
};

type Particle = {
  readonly base: BitmapText;
  readonly emissive: BitmapText;
  readonly angle: number;
  readonly phase: number;
  readonly radius: number;
};

const GRID_COLUMNS = 30 as const;
const GRID_ROWS = 18 as const;
const CELL_WIDTH = 48;
const CELL_HEIGHT = 56;
const OVERVIEW_WIDTH = GRID_COLUMNS * CELL_WIDTH;
const OVERVIEW_HEIGHT = GRID_ROWS * CELL_HEIGHT;
const BLOOM_WIDTH = 480;
const BLOOM_HEIGHT = 240;
const PARCHMENT = 0xece5d3;
const INK = 0x171713;
const MARKER_LIGHT = 0xf6f0df;

export class VisualLabScene {
  readonly app: Application<Renderer>;
  readonly backend: RendererBackend;
  readonly width: number;
  readonly height: number;

  private readonly backgroundLayer = new Container({ label: "parchment-pass" });
  private readonly baseLayer = new Container({ label: "crisp-glyph-pass" });
  private readonly markerLayer = new Container({ label: "non-color-state-markers" });
  private readonly particleLayer = new Container({ label: "particle-pass" });
  private readonly emissivePass: EmissivePass;
  private readonly bloomPass: BloomPass;
  private options: VisualLabSceneOptions;
  private preset: VisualPreset = { ...DEFAULT_VISUAL_PRESET };
  private particles: Particle[] = [];
  private elapsedMs = 0;
  private frameCount = 0;
  private primaryCells = 0;
  private fallbackCells = 0;
  private destroyed = false;

  private constructor(app: Application<Renderer>, backend: RendererBackend, options: VisualLabSceneOptions) {
    this.app = app;
    this.backend = backend;
    this.options = options;
    this.width = options.fixture === "bloom" ? BLOOM_WIDTH : OVERVIEW_WIDTH;
    this.height = options.fixture === "bloom" ? BLOOM_HEIGHT : OVERVIEW_HEIGHT;
    this.emissivePass = new EmissivePass(this.width, this.height);
    this.bloomPass = new BloomPass(this.emissivePass.texture, this.preset.bloomRadius, this.preset.bloomStrength);

    this.app.stage.addChild(
      this.backgroundLayer,
      this.bloomPass.sprite,
      this.baseLayer,
      this.markerLayer,
      this.particleLayer
    );

    this.app.ticker.add(this.tick, this, UPDATE_PRIORITY.HIGH);
  }

  static async create(canvas: HTMLCanvasElement, options: VisualLabSceneOptions): Promise<VisualLabScene> {
    const width = options.fixture === "bloom" ? BLOOM_WIDTH : OVERVIEW_WIDTH;
    const height = options.fixture === "bloom" ? BLOOM_HEIGHT : OVERVIEW_HEIGHT;
    const background = options.fixture === "bloom" ? 0x000000 : PARCHMENT;
    const webGpuFeatureEnabled = isWebGpuRequested();
    const { app, backend } = await createApplication(canvas, width, height, background, webGpuFeatureEnabled);
    await loadGlyphAtlases();

    const scene = new VisualLabScene(app, backend, options);
    scene.rebuild();
    scene.renderOnce();
    return scene;
  }

  get debug(): VisualLabDebug {
    return {
      backend: this.backend,
      webGpuFeatureEnabled: isWebGpuRequested(),
      width: this.width,
      height: this.height,
      grid: { columns: GRID_COLUMNS, rows: GRID_ROWS },
      registryGlyphs: glyphDefinitions.length as 20,
      primaryCells: this.primaryCells,
      fallbackCells: this.fallbackCells,
      nonColorMarkers: this.markerLayer.children.length,
      particleCount: this.particles.length,
      reducedMotion: this.options.reducedMotion,
      frameCount: this.frameCount,
      passGraph: {
        baseGlyphPass: "screen-crisp",
        emissivePass: "half-resolution-render-texture",
        bloomInput: this.bloomPass.inputLabel,
        nonEmissiveInBloom: false
      }
    };
  }

  updatePreset(preset: VisualPreset): void {
    this.preset = { ...preset };
    this.bloomPass.update(preset.bloomRadius, preset.bloomStrength);
    this.rebuild();
    this.renderOnce();
  }

  updateOptions(options: VisualLabSceneOptions): void {
    if (options.fixture !== this.options.fixture) {
      throw new Error("Changing a Visual Lab fixture requires a new scene");
    }
    this.options = { ...options };
    this.rebuild();
    this.setVisible(document.visibilityState === "visible");
    this.renderOnce();
  }

  renderOnce(): void {
    if (this.destroyed) {
      return;
    }
    this.emissivePass.render(this.app.renderer);
    this.app.renderer.render(this.app.stage);
  }

  setVisible(visible: boolean): void {
    if (visible && !this.options.reducedMotion) {
      this.app.ticker.start();
    } else {
      this.app.ticker.stop();
      this.renderOnce();
    }
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.app.ticker.remove(this.tick, this);
    this.bloomPass.sprite.removeFromParent();
    this.bloomPass.destroy();
    this.emissivePass.destroy();
    this.app.destroy({ removeView: false }, { children: true, texture: false, textureSource: false });
  }

  private rebuild(): void {
    clearContainer(this.backgroundLayer);
    clearContainer(this.baseLayer);
    clearContainer(this.markerLayer);
    clearContainer(this.particleLayer);
    this.emissivePass.clear();
    this.particles = [];
    this.primaryCells = 0;
    this.fallbackCells = 0;
    this.buildBackground();

    if (this.options.fixture === "bloom") {
      this.buildBloomFixture();
    } else {
      this.buildOverview();
    }
  }

  private buildBackground(): void {
    const backgroundColor = this.options.fixture === "bloom" ? 0x000000 : PARCHMENT;
    this.backgroundLayer.addChild(new Graphics().rect(0, 0, this.width, this.height).fill(backgroundColor));

    if (this.options.fixture === "bloom") {
      return;
    }

    const grid = new Graphics();
    for (let column = 0; column <= GRID_COLUMNS; column += 1) {
      grid.moveTo(column * CELL_WIDTH, 0).lineTo(column * CELL_WIDTH, this.height);
    }
    for (let row = 0; row <= GRID_ROWS; row += 1) {
      grid.moveTo(0, row * CELL_HEIGHT).lineTo(this.width, row * CELL_HEIGHT);
    }
    grid.stroke({ color: INK, alpha: 0.055, width: 1 });
    this.backgroundLayer.addChild(grid);

    const noise = new Graphics();
    const count = Math.round(280 * this.preset.parchmentNoise);
    let seed = 0x00fffd;
    for (let index = 0; index < count; index += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = (seed / 0xffffffff) * this.width;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const y = (seed / 0xffffffff) * this.height;
      noise.circle(x, y, index % 5 === 0 ? 1.2 : 0.7).fill({ color: INK, alpha: 0.08 });
    }
    this.backgroundLayer.addChild(noise);
  }

  private buildBloomFixture(): void {
    this.addGlyphCell({
      id: "player",
      x: 140,
      y: 120,
      tone: "white",
      brightness: 4,
      glow: "hidden",
      showMarker: false
    });
    this.addGlyphCell({
      id: "heat",
      x: 340,
      y: 120,
      tone: "amber",
      brightness: 4,
      glow: "flash",
      showMarker: false
    });
  }

  private buildOverview(): void {
    glyphDefinitions.forEach((glyph, index) => {
      this.addGlyphCell({
        id: glyph.id,
        x: cellX(1 + (index % 10)),
        y: cellY(1 + Math.floor(index / 10)),
        tone: TONES[index % TONES.length]!,
        brightness: 2,
        glow: "hidden",
        forceFallback: this.options.forceFallback
      });
    });

    TONES.forEach((tone, index) => {
      this.addGlyphCell({ id: "archive", x: cellX(1 + index), y: cellY(4), tone, brightness: 2, glow: "hidden" });
    });

    BRIGHTNESS_LEVELS.forEach((brightness, index) => {
      this.addGlyphCell({
        id: "player",
        x: cellX(1 + index),
        y: cellY(6),
        tone: "cobalt",
        brightness,
        glow: brightness >= 3 ? "shine" : "ember"
      });
    });

    GLOW_MODES.forEach((glow, index) => {
      this.addGlyphCell({ id: "heat", x: cellX(1 + index), y: cellY(8), tone: "amber", brightness: 4, glow });
    });

    CORRUPTION_LEVELS.forEach((corruption, index) => {
      this.addGlyphCell({
        id: "enemy-knight",
        x: cellX(1 + index),
        y: cellY(10),
        tone: "rust",
        brightness: 2,
        glow: "ember",
        corruption
      });
    });

    const intentIds: readonly GlyphId[] = ["planning", "redirect", "resolve", "changed"];
    intentIds.forEach((id, index) => {
      this.addGlyphCell({ id, x: cellX(1 + index), y: cellY(12), tone: "cobalt", brightness: 3, glow: "ember" });
    });

    glyphDefinitions.forEach((glyph, index) => {
      this.addGlyphCell({
        id: glyph.id,
        x: cellX(1 + (index % 10)),
        y: cellY(14 + Math.floor(index / 10)),
        tone: "ash",
        brightness: 2,
        glow: "hidden",
        forceFallback: true
      });
    });

    this.addGlyphCell({ id: "enemy-knight", x: cellX(21), y: cellY(13), tone: "rust", brightness: 3, glow: "ember" });
    this.addGlyphCell({ id: "heat", x: cellX(25), y: cellY(13), tone: "amber", brightness: 4, glow: "flash" });
    this.createParticles(cellX(23), cellY(14));
  }

  private addGlyphCell(options: GlyphCellOptions): void {
    const corruption = options.corruption ?? 0;
    const requestedDefinition = getGlyph(options.id);
    const definition = corruption === 4 ? getGlyph("replacement") : requestedDefinition;
    const forceFallback = options.forceFallback ?? false;
    const render = selectGlyphRender(definition, forceFallback);
    const color = corruptionColor(
      colorForTone(options.tone, options.brightness, this.options.colorVisionMode),
      corruption
    );
    const emission = emissionForState(options.brightness, options.glow);
    const fontSize = this.options.fixture === "bloom" ? 84 : 40;
    const displacementSign = requestedDefinition.id.length % 2 === 0 ? 1 : -1;
    const displacement = corruption * this.preset.corruptionDisplacement * 0.34 * displacementSign;

    const base = createBitmapGlyph(
      render.grapheme,
      render.fontFamily,
      color,
      fontSize,
      this.preset.glyphOutline,
      options.x + displacement,
      options.y
    );
    base.rotation = corruption * 0.007 * displacementSign;
    this.baseLayer.addChild(base);

    if (render.fallback) {
      this.fallbackCells += 1;
    } else {
      this.primaryCells += 1;
    }

    if (emission > this.preset.emissiveThreshold) {
      const emissive = createBitmapGlyph(
        render.grapheme,
        render.fontFamily,
        color,
        fontSize,
        0,
        options.x + displacement,
        options.y
      );
      emissive.alpha = emission * this.preset.lightFalloff;
      emissive.rotation = base.rotation;
      this.emissivePass.scene.addChild(emissive);
    }

    if (options.showMarker !== false) {
      this.markerLayer.addChild(createStateMarker(options.x, options.y, options.tone, options.brightness, options.glow));
      if (corruption > 0) {
        this.markerLayer.addChild(createCorruptionMarker(options.x, options.y, corruption, this.preset.corruptionDisplacement));
      }
    }
  }

  private createParticles(originX: number, originY: number): void {
    const particleGlyphs: readonly GlyphId[] = ["heat", "redirect", "replacement"];
    for (let index = 0; index < 18; index += 1) {
      const definition = getGlyph(particleGlyphs[index % particleGlyphs.length]!);
      const render = selectGlyphRender(definition, false);
      const color = colorForTone(index % 5 === 0 ? "rust" : "amber", 4, this.options.colorVisionMode);
      const base = createBitmapGlyph(render.grapheme, render.fontFamily, color, 22, 0, originX, originY);
      const emissive = createBitmapGlyph(render.grapheme, render.fontFamily, color, 22, 0, originX, originY);
      emissive.alpha = 0.8;
      this.particleLayer.addChild(base);
      this.emissivePass.scene.addChild(emissive);
      this.particles.push({
        base,
        emissive,
        angle: (Math.PI * 2 * index) / 18 + (index % 3) * 0.08,
        phase: index / 18,
        radius: 42 + (index % 4) * 17
      });
    }
    this.positionParticles(this.options.reducedMotion ? 1 : 0);
  }

  private tick(): void {
    if (this.destroyed) {
      return;
    }
    const deltaMs = this.app.ticker.deltaMS;
    this.elapsedMs += deltaMs * this.preset.intentSpeed;
    this.frameCount += 1;

    if (!this.options.reducedMotion && this.particles.length > 0) {
      const progress = (this.elapsedMs % this.preset.particleLifetime) / this.preset.particleLifetime;
      this.positionParticles(progress);
      const shake = Math.sin(this.elapsedMs * 0.04) * this.preset.cameraShake;
      this.app.stage.position.set(shake, -shake * 0.5);
    } else {
      this.app.stage.position.set(0, 0);
    }

    this.emissivePass.render(this.app.renderer);
  }

  private positionParticles(progress: number): void {
    const originX = cellX(23);
    const originY = cellY(14);
    for (const particle of this.particles) {
      const localProgress = this.options.reducedMotion ? 1 : (progress + particle.phase) % 1;
      const radius = particle.radius * Math.min(1, localProgress * 1.5) * (this.preset.particleSpeed / 0.085);
      const x = originX + Math.cos(particle.angle) * radius;
      const y = originY + Math.sin(particle.angle) * radius;
      particle.base.position.set(x, y);
      particle.emissive.position.set(x, y);
      particle.base.rotation = particle.angle + localProgress * 0.7;
      particle.emissive.rotation = particle.base.rotation;
      const alpha = this.options.reducedMotion ? 0.68 : Math.max(0.15, 1 - localProgress);
      particle.base.alpha = alpha;
      particle.emissive.alpha = alpha * 0.8;
    }
  }
}

async function createApplication(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  background: number,
  requestWebGpu: boolean
): Promise<{ app: Application<Renderer>; backend: RendererBackend }> {
  if (requestWebGpu) {
    const app = new Application<Renderer>();
    await app.init({
      canvas,
      width,
      height,
      background,
      preference: "webgpu",
      powerPreference: "high-performance",
      antialias: true,
      autoDensity: false,
      resolution: 1,
      preserveDrawingBuffer: true
    });
    return {
      app,
      backend: app.renderer.type === RendererType.WEBGPU ? "webgpu" : "webgl2"
    };
  }

  const context = canvas.getContext("webgl2", {
    alpha: false,
    antialias: true,
    depth: false,
    stencil: true,
    preserveDrawingBuffer: true,
    premultipliedAlpha: true,
    powerPreference: "high-performance"
  });
  if (!context) {
    throw new Error("WebGL2 is required for the production renderer baseline");
  }

  const app = new Application<Renderer>();
  await app.init({
    canvas,
    context,
    width,
    height,
    background,
    preference: "webgl",
    preferWebGLVersion: 2,
    powerPreference: "high-performance",
    antialias: true,
    autoDensity: false,
    resolution: 1,
    preserveDrawingBuffer: true
  });
  return { app, backend: "webgl2" };
}

function createBitmapGlyph(
  grapheme: string,
  fontFamily: string,
  color: number,
  fontSize: number,
  outline: number,
  x: number,
  y: number
): BitmapText {
  const glyph = new BitmapText({
    text: grapheme,
    anchor: 0.5,
    position: { x, y },
    roundPixels: true,
    style: {
      fontFamily,
      fontSize,
      fill: color,
      ...(outline > 0 ? { stroke: { color: INK, width: outline } } : {})
    }
  });
  glyph.label = `glyph-${grapheme}`;
  return glyph;
}

function createStateMarker(x: number, y: number, tone: Tone, brightness: Brightness, glow: GlowMode): Graphics {
  const marker = new Graphics({ label: `state-marker-${tone}-${brightness}-${glow}` });
  marker.rect(x - CELL_WIDTH / 2 + 2, y - CELL_HEIGHT / 2 + 2, CELL_WIDTH - 4, CELL_HEIGHT - 4)
    .stroke({ color: INK, alpha: 0.2, width: 1 });

  const markerX = x - CELL_WIDTH / 2 + 9;
  const markerY = y + CELL_HEIGHT / 2 - 10;
  switch (tone) {
    case "cobalt":
      marker.moveTo(markerX - 5, markerY).bezierCurveTo(markerX - 2, markerY - 4, markerX + 2, markerY + 4, markerX + 5, markerY)
        .stroke({ color: MARKER_LIGHT, width: 2 });
      break;
    case "amber":
      marker.moveTo(markerX - 5, markerY).lineTo(markerX + 5, markerY)
        .moveTo(markerX, markerY - 5).lineTo(markerX, markerY + 5)
        .stroke({ color: MARKER_LIGHT, width: 2 });
      break;
    case "green":
      marker.moveTo(markerX - 4, markerY + 4).lineTo(markerX, markerY - 4).lineTo(markerX + 4, markerY + 4)
        .stroke({ color: MARKER_LIGHT, width: 2 });
      break;
    case "rust":
      marker.moveTo(markerX - 4, markerY - 4).lineTo(markerX + 4, markerY + 4)
        .moveTo(markerX + 4, markerY - 4).lineTo(markerX - 4, markerY + 4)
        .stroke({ color: MARKER_LIGHT, width: 2 });
      break;
    case "white":
      marker.circle(markerX, markerY, 5).stroke({ color: MARKER_LIGHT, width: 2 });
      break;
    case "ash":
      marker.circle(markerX - 3, markerY, 1.5).circle(markerX + 3, markerY, 1.5).fill(MARKER_LIGHT);
      break;
  }

  if (brightness >= 3) {
    marker.circle(x, y, 19).stroke({ color: MARKER_LIGHT, alpha: 0.58, width: 1.3 });
  }
  if (brightness === 4) {
    marker.circle(x, y, 23).stroke({ color: MARKER_LIGHT, alpha: 0.72, width: 1.1 });
  }

  if (glow === "ember") {
    for (let index = 0; index < 4; index += 1) {
      const angle = (Math.PI * 2 * index) / 4;
      marker.circle(x + Math.cos(angle) * 21, y + Math.sin(angle) * 21, 1.2).fill({ color: MARKER_LIGHT, alpha: 0.75 });
    }
  } else if (glow === "shine") {
    marker.circle(x, y, 25).stroke({ color: MARKER_LIGHT, alpha: 0.6, width: 1.2 });
  } else if (glow === "flash") {
    marker.moveTo(x - 29, y).lineTo(x - 22, y)
      .moveTo(x + 22, y).lineTo(x + 29, y)
      .moveTo(x, y - 29).lineTo(x, y - 22)
      .moveTo(x, y + 22).lineTo(x, y + 29)
      .stroke({ color: MARKER_LIGHT, alpha: 0.86, width: 2 });
  }

  return marker;
}

function createCorruptionMarker(x: number, y: number, corruption: CorruptionLevel, displacement: number): Graphics {
  const marker = new Graphics({ label: `corruption-${corruption}` });
  const sliceCount = corruption + 1;
  for (let index = 0; index < sliceCount; index += 1) {
    const offset = ((index % 2 === 0 ? -1 : 1) * displacement * corruption) / 2;
    const lineY = y - 16 + index * 8;
    marker.moveTo(x - 15 + offset, lineY).lineTo(x + 15 + offset, lineY)
      .stroke({ color: corruption >= 3 ? 0xb33b22 : INK, alpha: 0.36 + corruption * 0.1, width: 1 + corruption * 0.25 });
  }
  return marker;
}

function clearContainer(container: Container): void {
  for (const child of container.removeChildren()) {
    child.destroy({ children: true });
  }
}

function cellX(column: number): number {
  return column * CELL_WIDTH + CELL_WIDTH / 2;
}

function cellY(row: number): number {
  return row * CELL_HEIGHT + CELL_HEIGHT / 2;
}

function isWebGpuRequested(): boolean {
  const buildFlag = import.meta.env.VITE_ENABLE_WEBGPU === "1";
  const queryFlag = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("renderer") === "webgpu";
  return buildFlag && queryFlag;
}

export const VISUAL_LAB_GEOMETRY = Object.freeze({
  atlasCell: CELL_GEOMETRY,
  gridCell: { width: CELL_WIDTH, height: CELL_HEIGHT },
  overview: { width: OVERVIEW_WIDTH, height: OVERVIEW_HEIGHT },
  bloomFixture: { width: BLOOM_WIDTH, height: BLOOM_HEIGHT },
  colorVisionModes: COLOR_VISION_MODES
});
