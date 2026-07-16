import type { AtlasKind, AtlasRegion } from "./definitions.js";

export type AtlasPageManifest = {
  readonly kind: AtlasKind;
  readonly fontFamily: string;
  readonly fontFile: string;
  readonly textureFiles: readonly string[];
  readonly width: number;
  readonly height: number;
  readonly lineHeight: number;
  readonly baseline: number;
  readonly distanceRange: number;
  readonly regions: Readonly<Record<string, AtlasRegion>>;
};

export type AtlasManifest = {
  readonly version: 1;
  readonly generator: "@assetpack/core";
  readonly sourceFont: {
    readonly family: "JuliaMono";
    readonly version: "0.63.0";
    readonly sha256: string;
    readonly license: "SIL OFL 1.1";
  };
  readonly cell: {
    readonly width: 72;
    readonly height: 88;
  };
  readonly primary: AtlasPageManifest;
  readonly fallback: AtlasPageManifest;
};
