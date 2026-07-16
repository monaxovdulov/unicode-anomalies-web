# U+FFFD — stages 0–1

TypeScript-монорепозиторий и изолированный Visual Lab для GPU-рендера Unicode-глифов. Реализованы только этапы 0–1: React/Vite web, Fastify server, Glyph Registry, MSDF-атласы и PixiJS v8 renderer с WebGL2 baseline.

## Требования

- Node.js `>=22.12.0`
- pnpm `10.27.0` (версия зафиксирована в `packageManager`)
- для browser-тестов: браузеры Playwright; в Linux также `xvfb-run` для Firefox WebGL2

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm exec playwright install chromium firefox webkit
```

Локальные переменные можно скопировать из `.env.example` в `.env`. Секретов для этапов 0–1 нет.

## Запуск

```bash
# Web http://127.0.0.1:5173 и server http://127.0.0.1:3001
pnpm dev

# По отдельности
pnpm dev:web
pnpm dev:server

# Health endpoint
curl http://127.0.0.1:3001/health

# Storybook Visual Lab http://127.0.0.1:6006
pnpm storybook
```

`pnpm dev:web` перед запуском воспроизводимо пересобирает оба атласа. Исходный JuliaMono проверяется по SHA-256, поэтому незаметная подмена шрифта завершает команду ошибкой.

## Проверки и сборка

```bash
pnpm typecheck
pnpm test:unit
pnpm test:visual
pnpm test:e2e
pnpm test:browser
pnpm build
```

- `test:unit` проверяет health/env, словарь, Unicode metadata, bounds, cell geometry и чистые effect recipes.
- `test:visual` сравнивает reduced-motion reference и пиксельно проверяет bloom isolation в Chromium.
- `test:e2e` проверяет WebGL2, ASCII fallback и reduced motion в Chromium, Firefox и WebKit. В Linux Firefox запускается headed под Xvfb, потому что его headless-режим может запрещать WebGL2 без GPU.
- `build` генерирует атласы, собирает packages/server/web и статический Storybook.

## Устройство Visual Lab

Visual Lab использует фиксированную сетку `30 × 18` с клеткой `48 × 56`. Атласный контракт — `72 × 88`, advance каждого primary и fallback glyph равен `38`. В стенде представлены:

- ровно 20 утверждённых Unicode-глифов;
- tone: cobalt, amber, green, rust, white, ash;
- brightness `0–4`;
- glow: hidden, ember, shine, flash;
- corruption `0–4` с заменой на U+FFFD на последнем уровне;
- фазы намерения, принудительный ASCII fallback и glyph particles;
- профили standard, deuteranopia, protanopia и tritanopia;
- live-параметры Tweakpane для outline, emissive threshold, bloom, Порчи, частиц, shake и шума.

Поток renderer намеренно разделён:

```text
Glyph Registry ──> primary/fallback MSDF atlas ──> crisp base glyph pass ──> screen
                                      └──────────> emissive-only pass ──> blur/bloom ─┘
```

Bloom получает только half-resolution emissive texture. Несветящиеся символы никогда не попадают в его input; base glyph pass композится отдельно и остаётся резким. Диагностический `/?fixture=bloom` рендерит несветящийся `@` рядом со светящейся `✦` для pixel gate.

### Glyph Registry

Словарь зафиксирован и не расширяется до следующего этапа:

```text
@  �  ◇  ◈  ◆  ⟡  ◌  →  ≠  §  ♟  ♞  🜄  ✦  ✚  ≡  ▣  …  ⇒  ↺
```

Единственный источник metadata и atlas regions — `@ufffd/glyph-catalog`. Неизвестный semantic id разрешается в `replacement` (U+FFFD), а принудительный fallback выбирает отдельный ASCII atlas без изменения клеточных координат.

### Доступность

- `prefers-reduced-motion: reduce` останавливает ticker и показывает финальный читаемый кадр эффектов.
- Tone, brightness, glow и corruption имеют нецветовые маркеры: формы, рамки, кольца, лучи и штрихи.
- Canvas снабжён текстовой альтернативой; рядом есть DOM-описание секций и всех 20 глифов.
- Inspector переезжает под canvas на узком viewport и не зависит от hover.

## WebGPU feature flag

WebGPU не является автоматическим fallback. Он включается только сочетанием build-time flag и явного query parameter:

```bash
VITE_ENABLE_WEBGPU=1 pnpm dev:web
# открыть http://127.0.0.1:5173/?renderer=webgpu
```

Без обоих условий renderer создаёт явный `webgl2` context. WebGPU остаётся экспериментальным сравнительным режимом PixiJS.

## Атлас и лицензия

- исходник: JuliaMono Regular `0.63.0`;
- лицензия: SIL Open Font License 1.1;
- SHA-256: `9c2063aa0db8578e95e93ac8650443bd2afcb20ce5aab899644f95076fa3df7c`;
- генератор: `@assetpack/core` MSDF pipeline;
- сгенерированные `.fnt`, `.png` и registry manifest хранятся в репозитории, чтобы build не зависел от скачивания шрифта.

Ручная пересборка:

```bash
pnpm atlas:generate
```

## Границы этапа

Здесь намеренно нет Game Core, LLM, PostgreSQL/event store, карт, боя, контентных пакетов и полноценного gameplay. PostgreSQL из полного MVP-плана отложен явным ограничением текущего этапа. Следующий этап нельзя начинать до отдельной команды.

Оставшаяся аппаратная проверка после автоматического gate — производительность на физическом среднем мобильном GPU. Browser matrix использует desktop/software renderers и не заменяет этот замер.
