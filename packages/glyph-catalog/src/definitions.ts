export type AtlasKind = "primary" | "fallback";

export type AtlasRegion = {
  readonly atlas: AtlasKind;
  readonly page: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly xOffset: number;
  readonly yOffset: number;
  readonly xAdvance: number;
};

export type GlyphSeed = {
  readonly id: string;
  readonly grapheme: string;
  readonly unicodeCodePoint: `U+${string}`;
  readonly unicodeName: string;
  readonly asciiFallback: string;
  readonly semanticLabel: string;
  readonly textPresentation: boolean;
  readonly allowedAnimationFrames: readonly string[];
};

export const GLYPH_SEEDS = [
  { id: "player", grapheme: "@", unicodeCodePoint: "U+0040", unicodeName: "COMMERCIAL AT", asciiFallback: "@", semanticLabel: "Сборщик", textPresentation: true, allowedAnimationFrames: [] },
  { id: "replacement", grapheme: "�", unicodeCodePoint: "U+FFFD", unicodeName: "REPLACEMENT CHARACTER", asciiFallback: "?", semanticLabel: "Порча", textPresentation: true, allowedAnimationFrames: [] },
  { id: "zero-follow", grapheme: "◇", unicodeCodePoint: "U+25C7", unicodeName: "WHITE DIAMOND", asciiFallback: "o", semanticLabel: "Зеро следует", textPresentation: true, allowedAnimationFrames: ["zero-interact", "zero-secret"] },
  { id: "zero-secret", grapheme: "◈", unicodeCodePoint: "U+25C8", unicodeName: "WHITE DIAMOND CONTAINING BLACK SMALL DIAMOND", asciiFallback: "O", semanticLabel: "Зеро обнаружил секрет", textPresentation: true, allowedAnimationFrames: ["zero-follow"] },
  { id: "zero-protect", grapheme: "◆", unicodeCodePoint: "U+25C6", unicodeName: "BLACK DIAMOND", asciiFallback: "#", semanticLabel: "Зеро защищает", textPresentation: true, allowedAnimationFrames: ["zero-follow"] },
  { id: "zero-interact", grapheme: "⟡", unicodeCodePoint: "U+27E1", unicodeName: "WHITE CONCAVE-SIDED DIAMOND", asciiFallback: "*", semanticLabel: "Зеро взаимодействует", textPresentation: true, allowedAnimationFrames: ["zero-secret", "zero-follow"] },
  { id: "zero-damaged", grapheme: "◌", unicodeCodePoint: "U+25CC", unicodeName: "DOTTED CIRCLE", asciiFallback: ".", semanticLabel: "Зеро поврежден", textPresentation: true, allowedAnimationFrames: [] },
  { id: "redirect", grapheme: "→", unicodeCodePoint: "U+2192", unicodeName: "RIGHTWARDS ARROW", asciiFallback: ">", semanticLabel: "Перенаправление", textPresentation: true, allowedAnimationFrames: [] },
  { id: "not-equal", grapheme: "≠", unicodeCodePoint: "U+2260", unicodeName: "NOT EQUAL TO", asciiFallback: "!", semanticLabel: "Отмена свойства", textPresentation: true, allowedAnimationFrames: [] },
  { id: "contract", grapheme: "§", unicodeCodePoint: "U+00A7", unicodeName: "SECTION SIGN", asciiFallback: "S", semanticLabel: "Договор", textPresentation: true, allowedAnimationFrames: [] },
  { id: "enemy-pawn", grapheme: "♟", unicodeCodePoint: "U+265F", unicodeName: "BLACK CHESS PAWN", asciiFallback: "p", semanticLabel: "Рядовой враг", textPresentation: true, allowedAnimationFrames: [] },
  { id: "enemy-knight", grapheme: "♞", unicodeCodePoint: "U+265E", unicodeName: "BLACK CHESS KNIGHT", asciiFallback: "N", semanticLabel: "Командир", textPresentation: true, allowedAnimationFrames: [] },
  { id: "water", grapheme: "🜄", unicodeCodePoint: "U+1F704", unicodeName: "ALCHEMICAL SYMBOL FOR WATER", asciiFallback: "~", semanticLabel: "Вода", textPresentation: true, allowedAnimationFrames: [] },
  { id: "heat", grapheme: "✦", unicodeCodePoint: "U+2726", unicodeName: "BLACK FOUR POINTED STAR", asciiFallback: "*", semanticLabel: "Тепло и свет", textPresentation: true, allowedAnimationFrames: [] },
  { id: "health", grapheme: "✚", unicodeCodePoint: "U+271A", unicodeName: "HEAVY GREEK CROSS", asciiFallback: "+", semanticLabel: "Здоровье", textPresentation: true, allowedAnimationFrames: [] },
  { id: "stability", grapheme: "≡", unicodeCodePoint: "U+2261", unicodeName: "IDENTICAL TO", asciiFallback: "=", semanticLabel: "Стабильность", textPresentation: true, allowedAnimationFrames: [] },
  { id: "archive", grapheme: "▣", unicodeCodePoint: "U+25A3", unicodeName: "WHITE SQUARE CONTAINING BLACK SMALL SQUARE", asciiFallback: "#", semanticLabel: "Архив", textPresentation: true, allowedAnimationFrames: [] },
  { id: "planning", grapheme: "…", unicodeCodePoint: "U+2026", unicodeName: "HORIZONTAL ELLIPSIS", asciiFallback: ".", semanticLabel: "Планирование", textPresentation: true, allowedAnimationFrames: ["resolve"] },
  { id: "resolve", grapheme: "⇒", unicodeCodePoint: "U+21D2", unicodeName: "RIGHTWARDS DOUBLE ARROW", asciiFallback: ">", semanticLabel: "Исполнение намерения", textPresentation: true, allowedAnimationFrames: [] },
  { id: "changed", grapheme: "↺", unicodeCodePoint: "U+21BA", unicodeName: "ANTICLOCKWISE OPEN CIRCLE ARROW", asciiFallback: "R", semanticLabel: "Условия изменились", textPresentation: true, allowedAnimationFrames: [] }
] as const satisfies readonly GlyphSeed[];

export type GlyphId = (typeof GLYPH_SEEDS)[number]["id"];
export type GlyphDefinition = Omit<GlyphSeed, "id" | "allowedAnimationFrames"> & {
  readonly id: GlyphId;
  readonly atlasRegion: AtlasRegion;
  readonly asciiFallbackRegion: AtlasRegion;
  readonly allowedAnimationFrames: readonly GlyphId[];
};

export const ASCII_FALLBACK_GRAPHEMES = Array.from(new Set(GLYPH_SEEDS.map((glyph) => glyph.asciiFallback))).join("");
export const PRIMARY_GRAPHEMES = GLYPH_SEEDS.map((glyph) => glyph.grapheme).join("");
