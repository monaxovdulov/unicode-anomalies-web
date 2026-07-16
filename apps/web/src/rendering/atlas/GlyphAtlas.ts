import { Assets, Cache } from "pixi.js";
import { atlasManifest, type GlyphDefinition } from "@ufffd/glyph-catalog";

let atlasPromise: Promise<void> | undefined;

export function loadGlyphAtlases(): Promise<void> {
  atlasPromise ??= Promise.all([
    Assets.load(atlasManifest.primary.fontFile),
    Assets.load(atlasManifest.fallback.fontFile)
  ]).then(() => {
    for (const family of [atlasManifest.primary.fontFamily, atlasManifest.fallback.fontFamily]) {
      if (!Cache.has(`${family}-bitmap`)) {
        throw new Error(`MSDF bitmap font ${family} was loaded but not registered`);
      }
    }
  });
  return atlasPromise;
}

export type GlyphRenderSelection = {
  readonly grapheme: string;
  readonly fontFamily: string;
  readonly fallback: boolean;
};

export function selectGlyphRender(definition: GlyphDefinition, forceFallback: boolean): GlyphRenderSelection {
  if (forceFallback) {
    return {
      grapheme: definition.asciiFallback,
      fontFamily: atlasManifest.fallback.fontFamily,
      fallback: true
    };
  }

  return {
    grapheme: definition.grapheme,
    fontFamily: atlasManifest.primary.fontFamily,
    fallback: false
  };
}
