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

## Визуальные референсы

Концепты будущей статичной локации «Пепельная низина» хранятся отдельно от production-ассетов:

- [открыть папку со всеми картинками](docs/assets/visual-references/ashen-lowland/);
- [первая версия — четыре направления](docs/assets/visual-references/ashen-lowland/ashen-lowland-moodboard-v1.png);
- [вторая версия — выбранная композиция](docs/assets/visual-references/ashen-lowland/ashen-lowland-direction-v2.png);
- [раунд 2 — шесть спокойных вариантов без визуального шума](docs/assets/visual-references/ashen-lowland/round-2/);
- [раунд 3 — три направления в стиле ASCII-art](docs/assets/visual-references/ashen-lowland/round-3-ascii/);
- [раунд 4 — четыре варианта чистого терминального стиля](docs/assets/visual-references/ashen-lowland/round-4-terminal-variants/).

Картинки используются только как визуальные ориентиры. Итоговая сцена должна собираться кодом из утверждённых 20 глифов.

## Production-деплой

Постоянный публичный адрес проекта:

```text
https://unicode-anomalies.apps.botops.ru
```

Сейчас в production публикуется только готовый web-интерфейс из `apps/web/dist`. Fastify-сервер остаётся локальным: Visual Lab не обращается к нему, поэтому открывать сервер в интернет пока не нужно.

### Что означает «деплой»

Деплой — это публикация новой версии сайта. Скрипт сначала проверяет проект и собирает web. Затем он сохраняет сборку в отдельном каталоге — артефакте — и только после HTTPS-проверки переключает публичный адрес на эту версию.

Старая версия не удаляется. Если новая версия не отвечает после переключения, скрипт автоматически возвращает предыдущую.

### Что проверить перед запуском

Деплой рассчитан на текущий учебный сервер и запускается из:

```text
/home/devuser/unicode-anomalies-web
```

Перед публикацией должны выполняться условия:

1. Выбрана ветка `main`.
2. Все нужные изменения закоммичены.
3. Локальная `main` уже отправлена на GitHub и совпадает с `origin/main`.
4. Установлены Node.js и pnpm из раздела «Требования».
5. Общий router, Caddy и каталог `/home/devuser/codex-vibe-data` доступны на этом сервере.

Проверить состояние Git можно командой:

```bash
git status --short --branch
```

Чистый и синхронизированный результат выглядит примерно так:

```text
## main...origin/main
```

### Безопасная проба без публикации

Сначала рекомендуется выполнить dry run:

```bash
pnpm deploy:prod:dry-run
```

Dry run выполняет установку по lock-файлу, генерацию атласов, typecheck, unit-тесты и production-сборку web. Он не создаёт артефакт и не переключает публичный сайт.

На время команды создаётся только общий lock — служебный файл, запрещающий двум деплоям идти одновременно. После завершения lock удаляется.

### Публикация

Если dry run прошёл, выполнить:

```bash
pnpm deploy:prod
```

Команда сама:

1. Проверит чистую и синхронизированную `main`.
2. Установит зависимости без изменения `pnpm-lock.yaml`.
3. Создаст атласы и запустит typecheck с unit-тестами.
4. Соберёт web с выключенным production-флагом WebGPU.
5. Сохранит неизменяемый артефакт.
6. Проверит его по временному HTTPS preview-адресу.
7. Переключит production одной файловой операцией.
8. Проверит постоянный адрес.
9. Вернёт старую версию, если финальная проверка не пройдёт.

При успехе в терминале будут напечатаны URL, Git commit и `build id`. Build id — это имя сохранённой версии, например:

```text
b20260716213000e4ac85c
```

### Проверка через настоящий браузер

После публикации выполнить:

```bash
pnpm test:prod:smoke
```

Тест открывает именно публичный сайт в Chromium и проверяет WebGL2, все 20 глифов, ASCII fallback, нецветовые маркеры и разделение base/emissive/bloom passes.

Также сайт можно просто открыть по адресу:

```text
https://unicode-anomalies.apps.botops.ru
```

### Возврат к сохранённой версии

Для отката нужен build id нужной версии:

```bash
pnpm rollback:prod -- b20260716213000e4ac85c
```

Rollback не собирает проект заново. Он проверяет существующий артефакт, переключает production-ссылку и делает HTTPS-проверку. Если выбранная версия не отвечает, исходная production-ссылка автоматически возвращается.

### Частые ошибки

| Сообщение | Что оно означает | Что сделать |
| --- | --- | --- |
| Деплой разрешён только из `main` | Выбрана рабочая ветка | Сначала слить изменения в `main` |
| Найдены незакоммиченные файлы | Git видит локальные изменения | Проверить `git status`, затем закоммитить нужное |
| `main` не совпадает с `origin/main` | Локальная и GitHub-версии различаются | Выполнить безопасную синхронизацию и push |
| Деплой уже выполняется | Другой процесс держит lock | Дождаться его завершения |
| Preview не прошёл проверку | Новая сборка недоступна по HTTPS | Production не менялся; изучить ошибку в терминале |
| Выполнен автоматический откат | Новая версия не ответила после переключения | Старая версия уже возвращена; проверить router и артефакт |
| Артефакт не найден | Указан неверный build id | Скопировать id из вывода успешного деплоя |

### Где лежат опубликованные файлы

Общий механизм использует:

```text
/home/devuser/codex-vibe-data/artifacts  # сохранённые сборки
/home/devuser/codex-vibe-data/previews   # временные ссылки для проверки
/home/devuser/codex-vibe-data/live       # ссылки постоянных сайтов
/home/devuser/codex-vibe-data/tmp        # deploy lock
```

Не нужно вручную менять эти ссылки. Команды деплоя и отката сначала проверяют пути, используют атомарное переключение и не трогают live-ссылки других проектов.

Код общего механизма в `/home/devuser/student-share-codex` и файл `state/projects.json` этим деплоем не изменяются.

Подробный дизайн и пошаговый план:

- [Production-only deployment design](docs/superpowers/specs/2026-07-16-production-only-deployment-design.md)
- [Production-only deployment implementation plan](docs/superpowers/plans/2026-07-16-production-only-deployment-implementation-plan.md)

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
