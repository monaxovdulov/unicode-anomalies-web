import { describe, expect, it } from "vitest";
import {
  ASCII_FALLBACK_GRAPHEMES,
  CELL_GEOMETRY,
  GLYPH_SEEDS,
  atlasManifest,
  getGlyph,
  glyphDefinitions,
  resolveGlyph
} from "./index.js";
import { codePointLabel, validateGlyphSeeds } from "./validate.js";

describe("Glyph Registry", () => {
  it("contains exactly the approved 20 semantic glyphs", () => {
    expect(glyphDefinitions).toHaveLength(20);
    expect(glyphDefinitions.map((glyph) => glyph.grapheme)).toEqual([
      "@", "�", "◇", "◈", "◆", "⟡", "◌", "→", "≠", "§",
      "♟", "♞", "🜄", "✦", "✚", "≡", "▣", "…", "⇒", "↺"
    ]);
    expect(() => validateGlyphSeeds([...GLYPH_SEEDS, GLYPH_SEEDS[0]!])).toThrow(/exactly 20/);
  });

  it("keeps Unicode metadata and one-grapheme invariants aligned", () => {
    for (const glyph of glyphDefinitions) {
      expect(codePointLabel(glyph.grapheme)).toBe(glyph.unicodeCodePoint);
      expect(glyph.unicodeName).toMatch(/^[A-Z0-9 -]+$/);
      expect(glyph.semanticLabel.length).toBeGreaterThan(0);
      expect(Array.from(new Intl.Segmenter("en", { granularity: "grapheme" }).segment(glyph.grapheme))).toHaveLength(1);
    }
  });

  it("uses printable, atlas-backed ASCII fallback forms", () => {
    expect(ASCII_FALLBACK_GRAPHEMES).toMatch(/^[\x20-\x7E]+$/);
    for (const glyph of glyphDefinitions) {
      expect(glyph.asciiFallback).toMatch(/^[\x20-\x7E]$/);
      expect(glyph.asciiFallbackRegion.atlas).toBe("fallback");
      expect(glyph.asciiFallbackRegion.xAdvance).toBe(glyph.atlasRegion.xAdvance);
    }
  });

  it("keeps every primary and fallback region inside a fixed cell contract", () => {
    expect(CELL_GEOMETRY).toEqual({ width: 72, height: 88 });
    const advances = new Set<number>();
    for (const glyph of glyphDefinitions) {
      advances.add(glyph.atlasRegion.xAdvance);
      for (const region of [glyph.atlasRegion, glyph.asciiFallbackRegion]) {
        const atlas = region.atlas === "primary" ? atlasManifest.primary : atlasManifest.fallback;
        expect(region.width).toBeGreaterThan(0);
        expect(region.height).toBeGreaterThan(0);
        expect(region.x + region.width).toBeLessThanOrEqual(atlas.width);
        expect(region.y + region.height).toBeLessThanOrEqual(atlas.height);
      }
    }
    expect([...advances]).toEqual([38]);
  });

  it("resolves unknown ids to U+FFFD without mutating registry entries", () => {
    expect(resolveGlyph("outside-scope")).toBe(getGlyph("replacement"));
    expect(Object.isFrozen(resolveGlyph("outside-scope"))).toBe(true);
  });
});
