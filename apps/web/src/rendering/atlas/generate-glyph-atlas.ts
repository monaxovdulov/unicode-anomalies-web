import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AssetPack } from "@assetpack/core";
import { msdfFont } from "@assetpack/core/webfont";
import { ASCII_FALLBACK_GRAPHEMES, GLYPH_SEEDS, PRIMARY_GRAPHEMES } from "@ufffd/glyph-catalog/definitions";
import type { AtlasKind, AtlasRegion } from "@ufffd/glyph-catalog/definitions";
import type { AtlasManifest, AtlasPageManifest } from "@ufffd/glyph-catalog/atlas-manifest";

const SOURCE_FONT_SHA256 = "9c2063aa0db8578e95e93ac8650443bd2afcb20ce5aab899644f95076fa3df7c";
const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const webRoot = resolve(scriptDirectory, "../../..");
const repositoryRoot = resolve(webRoot, "../..");
const sourceFont = join(webRoot, "assets/fonts/JuliaMono-Regular.ttf");
const workRoot = join(webRoot, ".atlas-work");
const outputRoot = join(webRoot, "public/atlas");
const manifestPath = join(repositoryRoot, "packages/glyph-catalog/src/generated/atlas-regions.json");

await verifySourceFont();
await rm(workRoot, { force: true, recursive: true });
await mkdir(workRoot, { recursive: true });

try {
  const primary = await generateAtlas("primary", PRIMARY_GRAPHEMES, "UfffdPrimary");
  const fallback = await generateAtlas("fallback", ASCII_FALLBACK_GRAPHEMES, "UfffdFallback");
  const manifest: AtlasManifest = {
    version: 1,
    generator: "@assetpack/core",
    sourceFont: {
      family: "JuliaMono",
      version: "0.63.0",
      sha256: SOURCE_FONT_SHA256,
      license: "SIL OFL 1.1"
    },
    cell: { width: 72, height: 88 },
    primary,
    fallback
  };

  await mkdir(dirname(manifestPath), { recursive: true });
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  console.info(`Generated ${GLYPH_SEEDS.length} primary glyphs and ${ASCII_FALLBACK_GRAPHEMES.length} ASCII fallback forms.`);
} finally {
  await rm(workRoot, { force: true, recursive: true });
}

async function verifySourceFont(): Promise<void> {
  const fontBuffer = await readFile(sourceFont).catch(() => {
    throw new Error(`Missing source font at ${sourceFont}. See apps/web/assets/fonts/README.md.`);
  });
  const actualHash = createHash("sha256").update(fontBuffer).digest("hex");
  if (actualHash !== SOURCE_FONT_SHA256) {
    throw new Error(`JuliaMono source font hash mismatch: expected ${SOURCE_FONT_SHA256}, received ${actualHash}`);
  }
}

async function generateAtlas(kind: AtlasKind, charset: string, family: string): Promise<AtlasPageManifest> {
  const entry = join(workRoot, kind);
  const cacheLocation = join(workRoot, `${kind}-cache`);
  const output = join(outputRoot, kind);
  const taggedFont = join(entry, `${kind}{msdf}.ttf`);

  await mkdir(entry, { recursive: true });
  await copyFile(sourceFont, taggedFont);

  const pack = new AssetPack({
    entry,
    output,
    cache: false,
    cacheLocation,
    strict: true,
    logLevel: "info",
    pipes: [
      msdfFont({
        font: {
          charset: Array.from(charset),
          fontSize: 64,
          textureSize: [256, 256],
          texturePadding: 6,
          border: 4,
          distanceRange: 8,
          roundDecimal: 0,
          smartSize: true,
          pot: true,
          square: true,
          rot: false
        }
      })
    ]
  });

  await pack.run();

  const files = await readdir(output);
  const fntName = files.find((file) => file.endsWith(".fnt"));
  if (!fntName) {
    throw new Error(`AssetPack did not emit a BMFont file for ${kind}`);
  }

  const fntPath = join(output, fntName);
  const originalXml = await readFile(fntPath, "utf8");
  const normalizedXml = originalXml.replace(/face="[^"]*"/, `face="${family}"`);
  await writeFile(fntPath, normalizedXml, "utf8");

  return parseBitmapFont(kind, family, `/atlas/${kind}/${fntName}`, normalizedXml);
}

function parseBitmapFont(kind: AtlasKind, fontFamily: string, fontFile: string, xml: string): AtlasPageManifest {
  const common = parseAttributes(requireTag(xml, "common"));
  const distanceField = parseAttributes(requireTag(xml, "distanceField"));
  const pageMatches = Array.from(xml.matchAll(/<page\s+([^>]+?)\s*\/?\s*>/g));
  const textureFiles = pageMatches.map((match) => `/atlas/${kind}/${parseAttributes(match[1] ?? "").file}`);
  const regions: Record<string, AtlasRegion> = {};

  // BMFont may legally place a literal `>` inside the quoted `char` attribute.
  // Match the generator's one-tag-per-line output instead of stopping at that value.
  for (const match of xml.matchAll(/^\s*<char\s+(.+?)\s*\/?>\s*$/gm)) {
    const attributes = parseAttributes(match[1] ?? "");
    const grapheme = decodeXml(attributes.char ?? attributes.letter ?? "");
    if (!grapheme) {
      continue;
    }
    regions[grapheme] = {
      atlas: kind,
      page: numberAttribute(attributes, "page"),
      x: numberAttribute(attributes, "x"),
      y: numberAttribute(attributes, "y"),
      width: numberAttribute(attributes, "width"),
      height: numberAttribute(attributes, "height"),
      xOffset: numberAttribute(attributes, "xoffset"),
      yOffset: numberAttribute(attributes, "yoffset"),
      xAdvance: numberAttribute(attributes, "xadvance")
    };
  }

  return {
    kind,
    fontFamily,
    fontFile,
    textureFiles,
    width: numberAttribute(common, "scaleW"),
    height: numberAttribute(common, "scaleH"),
    lineHeight: numberAttribute(common, "lineHeight"),
    baseline: numberAttribute(common, "base"),
    distanceRange: numberAttribute(distanceField, "distanceRange"),
    regions
  };
}

function requireTag(xml: string, tag: string): string {
  const match = xml.match(new RegExp(`<${tag}\\s+([^>]+?)\\s*\\/?\\s*>`));
  if (!match?.[1]) {
    throw new Error(`BMFont XML is missing <${tag}>`);
  }
  return match[1];
}

function parseAttributes(source: string): Record<string, string> {
  return Object.fromEntries(Array.from(source.matchAll(/([\w-]+)="([^"]*)"/g), (match) => [match[1]!, match[2]!]));
}

function numberAttribute(attributes: Record<string, string>, key: string): number {
  const value = Number(attributes[key]);
  if (!Number.isFinite(value)) {
    throw new Error(`BMFont attribute ${key} is missing or invalid`);
  }
  return value;
}

function decodeXml(value: string): string {
  return value
    .replaceAll("&gt;", ">")
    .replaceAll("&lt;", "<")
    .replaceAll("&quot;", "\"")
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}
