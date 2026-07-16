import type { AtlasManifest } from "./atlas-manifest.js";
import { GLYPH_SEEDS, type GlyphSeed } from "./definitions.js";

const combiningMarkPattern = /\p{Mark}/u;
const forbiddenSequencePattern = /[\u200D\uFE0E\uFE0F]/u;

export function codePointLabel(grapheme: string): `U+${string}` {
  const codePoint = grapheme.codePointAt(0);
  if (codePoint === undefined) {
    throw new Error("Glyph grapheme cannot be empty");
  }
  return `U+${codePoint.toString(16).toUpperCase().padStart(4, "0")}`;
}

export function validateGlyphSeeds(seeds: readonly GlyphSeed[] = GLYPH_SEEDS): void {
  if (seeds.length !== 20) {
    throw new Error(`Glyph Registry must contain exactly 20 semantic glyphs; received ${seeds.length}`);
  }

  const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });
  const ids = new Set<string>();
  const graphemes = new Set<string>();

  for (const seed of seeds) {
    const segments = Array.from(segmenter.segment(seed.grapheme));
    if (segments.length !== 1 || segments[0]?.segment !== seed.grapheme) {
      throw new Error(`Glyph ${seed.id} must contain exactly one grapheme`);
    }
    if (combiningMarkPattern.test(seed.grapheme) || forbiddenSequencePattern.test(seed.grapheme)) {
      throw new Error(`Glyph ${seed.id} contains a forbidden combining, ZWJ, or variation sequence`);
    }
    if (codePointLabel(seed.grapheme) !== seed.unicodeCodePoint) {
      throw new Error(`Glyph ${seed.id} metadata does not match its code point`);
    }
    if (!/^[\x20-\x7E]$/.test(seed.asciiFallback)) {
      throw new Error(`Glyph ${seed.id} fallback must be one printable ASCII character`);
    }
    if (ids.has(seed.id) || graphemes.has(seed.grapheme)) {
      throw new Error(`Glyph ${seed.id} is duplicated`);
    }
    ids.add(seed.id);
    graphemes.add(seed.grapheme);
  }

  for (const seed of seeds) {
    for (const frameId of seed.allowedAnimationFrames) {
      if (!ids.has(frameId)) {
        throw new Error(`Glyph ${seed.id} references unknown animation frame ${frameId}`);
      }
    }
  }
}

export function validateAtlasManifest(manifest: AtlasManifest): void {
  if (manifest.version !== 1 || manifest.cell.width !== 72 || manifest.cell.height !== 88) {
    throw new Error("Atlas manifest has an unsupported version or cell geometry");
  }

  for (const seed of GLYPH_SEEDS) {
    const primary = manifest.primary.regions[seed.grapheme];
    const fallback = manifest.fallback.regions[seed.asciiFallback];
    if (!primary || !fallback) {
      throw new Error(`Atlas manifest is missing ${seed.id} or its ASCII fallback`);
    }
    assertRegionWithinAtlas(primary, manifest.primary.width, manifest.primary.height, seed.id);
    assertRegionWithinAtlas(fallback, manifest.fallback.width, manifest.fallback.height, seed.id);
  }
}

function assertRegionWithinAtlas(region: { x: number; y: number; width: number; height: number }, atlasWidth: number, atlasHeight: number, id: string): void {
  if (region.width <= 0 || region.height <= 0 || region.x < 0 || region.y < 0 || region.x + region.width > atlasWidth || region.y + region.height > atlasHeight) {
    throw new Error(`Atlas region for ${id} is outside the texture`);
  }
}
