import rawManifest from "./generated/atlas-regions.json" with { type: "json" };
import type { AtlasManifest } from "./atlas-manifest.js";
import { GLYPH_SEEDS, type GlyphDefinition, type GlyphId } from "./definitions.js";
import { validateAtlasManifest, validateGlyphSeeds } from "./validate.js";

export const atlasManifest = rawManifest as AtlasManifest;
validateGlyphSeeds();
validateAtlasManifest(atlasManifest);

export const glyphRegistry = Object.freeze(Object.fromEntries(
  GLYPH_SEEDS.map((seed) => {
    const definition: GlyphDefinition = Object.freeze({
      ...seed,
      id: seed.id,
      atlasRegion: atlasManifest.primary.regions[seed.grapheme]!,
      asciiFallbackRegion: atlasManifest.fallback.regions[seed.asciiFallback]!,
      allowedAnimationFrames: seed.allowedAnimationFrames as readonly GlyphId[]
    });
    return [seed.id, definition];
  })
)) as Readonly<Record<GlyphId, GlyphDefinition>>;

export const glyphDefinitions = Object.freeze(GLYPH_SEEDS.map((seed) => glyphRegistry[seed.id]));
export const CELL_GEOMETRY = Object.freeze(atlasManifest.cell);

export function isGlyphId(value: string): value is GlyphId {
  return Object.hasOwn(glyphRegistry, value);
}

export function getGlyph(id: GlyphId): GlyphDefinition {
  return glyphRegistry[id];
}

export function resolveGlyph(id: string): GlyphDefinition {
  return isGlyphId(id) ? glyphRegistry[id] : glyphRegistry.replacement;
}
