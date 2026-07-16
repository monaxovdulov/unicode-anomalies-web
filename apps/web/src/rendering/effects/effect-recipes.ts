import rawPreset from "./visual-preset.json" with { type: "json" };

export const TONES = ["cobalt", "amber", "green", "rust", "white", "ash"] as const;
export const BRIGHTNESS_LEVELS = [0, 1, 2, 3, 4] as const;
export const GLOW_MODES = ["hidden", "ember", "shine", "flash"] as const;
export const CORRUPTION_LEVELS = [0, 1, 2, 3, 4] as const;
export const COLOR_VISION_MODES = ["standard", "deuteranopia", "protanopia", "tritanopia"] as const;

export type Tone = (typeof TONES)[number];
export type Brightness = (typeof BRIGHTNESS_LEVELS)[number];
export type GlowMode = (typeof GLOW_MODES)[number];
export type CorruptionLevel = (typeof CORRUPTION_LEVELS)[number];
export type ColorVisionMode = (typeof COLOR_VISION_MODES)[number];

export type VisualPreset = {
  glyphOutline: number;
  emissiveThreshold: number;
  bloomRadius: number;
  bloomStrength: number;
  lightFalloff: number;
  parchmentNoise: number;
  corruptionDisplacement: number;
  particleLifetime: number;
  particleSpeed: number;
  cameraShake: number;
  intentSpeed: number;
};

export type EffectRecipe = {
  readonly id: string;
  readonly glyphIds: readonly string[];
  readonly tone: Tone;
  readonly trajectory: "radial" | "line" | "static";
  readonly durationMs: number;
  readonly emission: number;
  readonly shake: number;
  readonly reducedMotionFallback: "final-frame";
};

export const DEFAULT_VISUAL_PRESET: Readonly<VisualPreset> = Object.freeze({ ...rawPreset });

export const EFFECT_RECIPES: readonly EffectRecipe[] = Object.freeze([
  {
    id: "combat-flash",
    glyphIds: ["heat", "redirect", "replacement"],
    tone: "amber",
    trajectory: "radial",
    durationMs: 920,
    emission: 0.9,
    shake: 0.18,
    reducedMotionFallback: "final-frame"
  },
  {
    id: "intent-path",
    glyphIds: ["planning", "redirect", "resolve"],
    tone: "cobalt",
    trajectory: "line",
    durationMs: 680,
    emission: 0.45,
    shake: 0,
    reducedMotionFallback: "final-frame"
  }
]);

const STANDARD_COLORS: Record<Tone, number> = {
  cobalt: 0x2167d4,
  amber: 0xd98624,
  green: 0x47734a,
  rust: 0xb33b22,
  white: 0xf4efd9,
  ash: 0x77756d
};

const COLOR_VISION_COLORS: Record<Exclude<ColorVisionMode, "standard">, Record<Tone, number>> = {
  deuteranopia: { cobalt: 0x2864c7, amber: 0xd89a24, green: 0x4d7f91, rust: 0xaa5a20, white: 0xf4efd9, ash: 0x74736e },
  protanopia: { cobalt: 0x2c6ac8, amber: 0xc79b33, green: 0x3f7f88, rust: 0x9a6634, white: 0xf4efd9, ash: 0x74736e },
  tritanopia: { cobalt: 0x3b7c93, amber: 0xd06b5d, green: 0x4f7a56, rust: 0xb33b4d, white: 0xf4efd9, ash: 0x74736e }
};

const BRIGHTNESS_MIX: Record<Brightness, number> = { 0: 0.34, 1: 0.52, 2: 0.72, 3: 0.9, 4: 1 };
const BRIGHTNESS_EMISSION: Record<Brightness, number> = { 0: 0, 1: 0.04, 2: 0.16, 3: 0.62, 4: 1 };
const GLOW_EMISSION: Record<GlowMode, number> = { hidden: 0, ember: 0.26, shine: 0.68, flash: 1 };

export function colorForTone(tone: Tone, brightness: Brightness, mode: ColorVisionMode): number {
  const color = mode === "standard" ? STANDARD_COLORS[tone] : COLOR_VISION_COLORS[mode][tone];
  return mixRgb(0x171713, color, BRIGHTNESS_MIX[brightness]);
}

export function emissionForState(brightness: Brightness, glow: GlowMode): number {
  return BRIGHTNESS_EMISSION[brightness] * GLOW_EMISSION[glow];
}

export function corruptionColor(color: number, corruption: CorruptionLevel): number {
  return mixRgb(color, 0x77756d, corruption * 0.17);
}

export function clonePreset(preset: Readonly<VisualPreset> = DEFAULT_VISUAL_PRESET): VisualPreset {
  return { ...preset };
}

function mixRgb(from: number, to: number, amount: number): number {
  const clamped = Math.max(0, Math.min(1, amount));
  const red = Math.round(((from >> 16) & 0xff) * (1 - clamped) + ((to >> 16) & 0xff) * clamped);
  const green = Math.round(((from >> 8) & 0xff) * (1 - clamped) + ((to >> 8) & 0xff) * clamped);
  const blue = Math.round((from & 0xff) * (1 - clamped) + (to & 0xff) * clamped);
  return (red << 16) | (green << 8) | blue;
}
