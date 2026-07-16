import { describe, expect, it } from "vitest";
import {
  BRIGHTNESS_LEVELS,
  EFFECT_RECIPES,
  GLOW_MODES,
  colorForTone,
  emissionForState
} from "./effect-recipes.js";

describe("visual effect recipes", () => {
  it("never sends a hidden or brightness-zero glyph into emissive output", () => {
    for (const brightness of BRIGHTNESS_LEVELS) {
      expect(emissionForState(brightness, "hidden")).toBe(0);
    }
    for (const glow of GLOW_MODES) {
      expect(emissionForState(0, glow)).toBe(0);
    }
  });

  it("raises emission monotonically across brightness 0–4", () => {
    const values = BRIGHTNESS_LEVELS.map((brightness) => emissionForState(brightness, "flash"));
    expect(values).toEqual([...values].sort((left, right) => left - right));
    expect(values[0]).toBe(0);
    expect(values.at(-1)).toBe(1);
  });

  it("provides a non-color final-frame fallback for every animated recipe", () => {
    expect(EFFECT_RECIPES.length).toBeGreaterThan(0);
    for (const recipe of EFFECT_RECIPES) {
      expect(recipe.reducedMotionFallback).toBe("final-frame");
      expect(recipe.glyphIds.length).toBeGreaterThan(0);
    }
  });

  it("changes palettes without changing semantic state inputs", () => {
    const standard = colorForTone("green", 3, "standard");
    expect(colorForTone("green", 3, "deuteranopia")).not.toBe(standard);
    expect(colorForTone("green", 3, "protanopia")).not.toBe(standard);
    expect(colorForTone("green", 3, "tritanopia")).not.toBe(standard);
  });
});
