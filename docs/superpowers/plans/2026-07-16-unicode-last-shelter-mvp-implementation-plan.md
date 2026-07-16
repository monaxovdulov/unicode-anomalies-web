# U+FFFD: Последний приют - план реализации MVP

Дата: 2026-07-16

Статус: готов к реализации

Исходная спецификация: [2026-07-16-unicode-last-shelter-design.md](../specs/2026-07-16-unicode-last-shelter-design.md)

## 1. Цель плана

Сначала создать доказательный вертикальный срез продолжительностью 45-60 минут, затем расширить его до MVP из продуктовой спецификации.

Вертикальный срез должен доказать одну причинно связанную историю:

~~~text
дефицит воды в Кодексе
→ конфликт Мары и Рука
→ подготовка экспедиции
→ исследование Брайльской цистерны
→ применение света и глифов
→ возвращение и распределение ресурсов
→ самостоятельное ночное решение обделенного актора
→ изменившаяся атака на ворота
~~~

Главный критерий успеха:

> Игрок понимает не только что сделал актор, но и почему тот сделал это после предыдущего решения игрока.

## 2. Технологические решения

| Область | Решение |
| --- | --- |
| Runtime | Node.js 22.12 или новее, ESM |
| Язык | TypeScript в strict-режиме |
| Монорепозиторий | pnpm workspaces |
| Web | React и Vite |
| Game renderer | PixiJS v8 на WebGL2, WebGPU feature flag |
| Glyph rendering | Предсобранный MSDF-атлас |
| Server | Fastify |
| Транспорт | HTTP-команды и Server-Sent Events |
| Схемы | TypeBox и Ajv |
| База | PostgreSQL, Kysely и pg |
| UI state | XState v5 |
| Floating panels | Floating UI и React Aria primitives |
| Map authoring | LDtk IntGrid и Entities |
| Visual development | Storybook и Tweakpane |
| Unit/integration | Vitest |
| Property tests | fast-check |
| Browser/E2E | Playwright |
| Database tests | Testcontainers |
| LLM | Provider-neutral ActorModel, mock и первый реальный адаптер |
| Стили | CSS Modules и общие CSS variables без UI-фреймворка |
| Логи | Структурированные логи Fastify/Pino |

Причины выбора:

- React/Vite подходят для отдельного интерактивного клиента и не навязывают серверную модель рендеринга.
- HTTP-команды дают идемпотентность и понятные ошибки, а SSE обеспечивает простой replay пропущенных событий.
- Чистое TypeScript-ядро можно запускать без браузера, PostgreSQL и LLM.
- TypeBox дает одну JSON Schema для HTTP, SSE и структурированного ответа модели.
- Kysely оставляет event store явным и не скрывает транзакции за ORM-моделью.
- PixiJS дает GPU-batching, render textures, emissive masks и фильтры, а React сохраняет обычный доступный DOM для интерфейса.
- Ограниченный MSDF-атлас дает резкие масштабируемые глифы и предсказуемую геометрию без полного Unicode-шрифта на GPU.

Справочные документы:

- [Vite Getting Started](https://vite.dev/guide/)
- [Fastify Getting Started](https://fastify.dev/docs/latest/Guides/Getting-Started/)
- [Fastify Testing](https://fastify.dev/docs/latest/Guides/Testing/)
- [Kysely Getting Started](https://kysely.dev/docs/getting-started)
- [Vitest Browser Mode](https://vitest.dev/guide/browser/)
- [Playwright](https://playwright.dev/docs/intro)

## 3. Структура репозитория

~~~text
apps/
  web/
    src/
      app/
      game/
        actions/
        codex/
        decode/
        grid/
        hud/
        light/
        mobile/
      state/
      styles/
      accessibility/
      rendering/
        atlas/
        effects/
        lab/
        passes/
        scene/
      ui-machine/
  server/
    src/
      application/
      http/
        routes/
        sse/
      infra/
        llm/
        postgres/
      workers/
      main.ts

packages/
  contracts/
    src/
      commands.ts
      events.ts
      llm.ts
      schemas.ts
      views.ts
  game-core/
    src/
      actors/
      checkpoints/
      commands/
      events/
      memory/
      model/
      projection/
      quests/
      reducer/
      rng/
      rules/
      scheduler/
  glyph-catalog/
    src/
      definitions.ts
      registry.ts
      validate.ts
  content/
    src/
      actors/
      glyphs/
      maps/
      quests/
      scenario/
  testkit/
    src/
      builders.ts
      deterministic-actor-model.ts
      simulation-driver.ts

db/
  migrations/

docs/
  architecture/
  content/

tests/
  e2e/
  visual/
~~~

Зависимости направлены только вниз:

~~~text
web → contracts + glyph-catalog
server → contracts + game-core + content
content → game-core + glyph-catalog
game-core → contracts
testkit → contracts + game-core + content
~~~

Клиент не импортирует WorldState и не получает скрытую информацию. Сервер отдает только PlayerView и SceneView.

## 4. Ключевые архитектурные границы

### 4.1. Чистое игровое ядро

Game Core предоставляет две главные операции:

~~~ts
decide(state, command, context) -> WorldEvent[]
reduce(state, event) -> WorldState
~~~

Game Core не импортирует:

- HTTP и Fastify.
- PostgreSQL и Kysely.
- React.
- LLM SDK.
- Date.now.
- Math.random.

Время и seeded RNG передаются явно.

### 4.2. Авторитетный сервер

Клиент отправляет команду с expectedVersion и idempotencyKey. Сервер:

1. Загружает текущую голову кампании.
2. Проверяет версию и схему.
3. Вызывает чистый decide.
4. Добавляет события в append-only event store.
5. Обновляет проекцию в одной транзакции.
6. Отправляет безопасный PlayerView patch через SSE.

### 4.3. LLM как выбор намерения

Rules Engine сначала вычисляет доступные actor actions. Модель получает только наблюдения актора и whitelist actionId.

Допустимый ответ:

~~~json
{
  "actionId": "offer_quest:bring_water",
  "utterance": "Без воды лазарет погаснет раньше печи.",
  "publicIntent": "Ищет воду для пациента"
}
~~~

Модель не может создавать ресурс, наносить урон, менять отношение или объявлять контракт выполненным.

### 4.4. Glyph Registry

Glyph Registry является единственным источником отображаемого grapheme, Unicode-кода, официального имени, ASCII fallback и допустимых кадров анимации.

Game Core оперирует glyphId. Клиент не выводит произвольную Unicode-строку из состояния мира.

## 5. Состояние и протокол

### 5.1. Основные команды вертикального среза

| Команда | Назначение |
| --- | --- |
| StartCampaign | Создать кампанию |
| Move | Переместить Сборщика |
| SelectContextAction | Выполнить доступное действие |
| SetGlowMode | Сменить режим свечения |
| ApplyGlyph | Применить →, ≠ или § |
| ChooseDialogueOption | Выбрать реплику или решение |
| AcceptQuest | Принять контракт |
| AllocateResource | Распределить воду или яркость |
| SetCompanionMode | Сменить режим Зеро |
| ReturnToCodex | Завершить экспедицию |
| AdvanceNight | Подтвердить ночной такт |
| RestoreMorning | Откатить неудачную экспедицию |

### 5.2. Сообщения сервера

| Сообщение | Назначение |
| --- | --- |
| SceneSnapshot | Полное безопасное представление сцены |
| EventsApplied | Список наблюдаемых последствий |
| ScenePatch | Измененные клетки и панели |
| ActorPlanning | Неблокирующий индикатор намерения |
| CommandRejected | Версия, причина и возможное восстановление |
| CampaignRestored | Новый active timeline после отката |
| ConnectionState | Reconnect и актуальная версия |

### 5.3. Представление клетки

~~~ts
type CellView = {
  x: number
  y: number
  glyphId: GlyphId
  tone: "cobalt" | "amber" | "green" | "rust" | "white" | "ash"
  brightness: 0 | 1 | 2 | 3 | 4
  glow: "hidden" | "ember" | "shine" | "flash"
  visibility: "unknown" | "remembered" | "visible"
  corruption: 0 | 1 | 2 | 3 | 4
  intent?: IntentView
  interactionIds: string[]
}
~~~

Механический радиус света и поражаемые клетки вычисляет Rules Engine. CSS только визуализирует готовый результат.

## 6. Схема хранения

| Таблица | Назначение |
| --- | --- |
| players | Анонимный resume token и настройки |
| campaigns | Seed, версии контента и правил, active timeline |
| campaign_timelines | Недеструктивные ветки после утреннего отката |
| campaign_heads | Текущая проекция, sequence и canonical hash |
| campaign_events | Append-only события с типом и версией payload |
| campaign_snapshots | Периодические проекции для быстрого replay |
| restore_points | Неизменяемые утренние checkpoints |
| processed_commands | Idempotency key и сохраненный результат |
| actor_decision_jobs | Персистентная очередь решений акторов |
| llm_calls | Prompt hash, модель, latency, usage и результат валидации |

Память, отношения, контракты и ресурсы остаются частью event-sourced WorldState. Отдельные изменяемые таблицы для них в MVP не создаются.

Утренний откат:

1. Restore point сохраняет snapshot и sequence.
2. RestoreMorning создает новую timeline от этого snapshot.
3. campaigns.active_timeline_id переключается транзакционно.
4. События неудачной экспедиции не удаляются.
5. Replay активной ветки не вызывает LLM повторно.

## 7. Контент вертикального среза

### 7.1. Локации

| Локация | Объем |
| --- | --- |
| Кодекс | Хаб, лазарет, маяк и ворота |
| Брайльская цистерна | Карта исследования 20 на 16 |
| Ворота Города Рамок | Компактная финальная арена |

### 7.2. Акторы

| Актор | Функция |
| --- | --- |
| Мара | Требует воду и белую яркость для пациента |
| Рук | Требует ту же яркость для маяка |
| Тесс | Инженер ворот, зависит от стабильности |
| Точка | Хранитель источника, предлагает договор |
| Зеро | Компаньон и носитель скопированного оттенка |
| Командир ♞ | Атакует, отступает или договаривается |

### 7.3. Системы

- Ресурсы: вода, тепло, здоровье, стабильность и яркость.
- Глифы: →, ≠ и §.
- Свет: СКРЫТЬ, ТЛЕТЬ, СИЯТЬ и ВСПЫШКА.
- Контракты: дефицит, конкурирующее требование и оборона.
- Кодекс: 8-10 записей.
- Враги: рядовой ♟ и командир ♞.
- Развитие: одно улучшение Маяка или Лазарета.

Остальные глифы, регионы, акторы, здания и шаблоны добавляются только после прохождения вертикального gate.

## 8. Этап 0 - каркас монорепозитория

### Файлы

~~~text
package.json
pnpm-workspace.yaml
tsconfig.base.json
.editorconfig
.env.example
docker-compose.yml
vitest.config.ts
playwright.config.ts
apps/web/package.json
apps/server/package.json
packages/*/package.json
apps/server/src/main.ts
apps/web/src/main.tsx
~~~

### Действия

1. Создать workspace и общие команды dev, build, typecheck, test и test:e2e.
2. Включить strict TypeScript и project references.
3. Поднять Fastify с health endpoint.
4. Создать пустую responsive GameShell в React.
5. Добавить PostgreSQL в Docker Compose.
6. Добавить централизованную проверку env.
7. Настроить CI на typecheck, unit tests и build.

### Gate

- Web и server запускаются одной командой.
- Health endpoint отвечает.
- Пакеты собираются без циклических зависимостей.
- Секреты отсутствуют в репозитории.

## 9. Этап 1 - Unicode Visual Lab и renderer spike

Этот этап выполняется до полноценной верстки карты.

### Файлы

~~~text
packages/glyph-catalog/src/definitions.ts
packages/glyph-catalog/src/registry.ts
packages/glyph-catalog/src/validate.ts
packages/glyph-catalog/src/registry.test.ts
apps/web/src/rendering/atlas/generate-glyph-atlas.ts
apps/web/src/rendering/atlas/GlyphAtlas.ts
apps/web/src/rendering/lab/VisualLab.ts
apps/web/src/rendering/lab/VisualLab.stories.tsx
apps/web/src/rendering/passes/EmissivePass.ts
apps/web/src/rendering/passes/BloomPass.ts
apps/web/src/rendering/effects/effect-recipes.ts
apps/web/src/styles/visual-lab.css
tests/visual/glyph-gallery.spec.ts
~~~

### Действия

1. Выбрать исходные шрифты с покрытием критических глифов.
2. Сгенерировать MSDF-атлас первых 20 символов и ASCII fallback atlas.
3. Внести glyphId, Unicode-код, официальное имя, atlas region и fallback.
4. Запретить ZWJ, combining sequences и непроверенные emoji-глифы.
5. Создать Storybook Visual Lab для tone, brightness, glow, corruption и particles.
6. Реализовать отдельную emissive-маску и bloom только для светящихся пикселей.
7. Подключить Tweakpane для live-настройки света, шума, Порчи и частиц.
8. Проверить сцену WebGL2 на Chromium, Firefox, WebKit и среднем мобильном GPU.
9. Оставить WebGPU отдельным сравнительным feature flag.

### Gate

- Все критические глифы имеют корректные MSDF-границы и одинаковую cell geometry.
- Отсутствующий глиф переключается на ASCII atlas без изменения координат.
- Цветовые состояния имеют нецветовой дубль.
- При prefers-reduced-motion отсутствует мерцание.
- Bloom не размывает несветящийся текст.
- WebGL2 остается базовым renderer при отсутствии WebGPU.

Если gate не пройден, шрифт или словарь меняются до реализации карты.

## 10. Этап 2 - детерминированное Game Core

### Файлы

~~~text
packages/contracts/src/commands.ts
packages/contracts/src/events.ts
packages/game-core/src/model/world.ts
packages/game-core/src/model/actor.ts
packages/game-core/src/model/quest.ts
packages/game-core/src/rng/seeded-rng.ts
packages/game-core/src/commands/decide.ts
packages/game-core/src/reducer/reduce-world.ts
packages/game-core/src/rules/movement.ts
packages/game-core/src/rules/resources.ts
packages/game-core/src/rules/light.ts
packages/game-core/src/rules/glyphs.ts
packages/testkit/src/simulation-driver.ts
~~~

### Действия

1. Определить branded IDs, WorldState, ActorState, ActorMind и QuestContract.
2. Версионировать каждую команду и событие.
3. Реализовать seeded RNG через переданный контекст.
4. Реализовать движение, коллизии и расход такта.
5. Реализовать яркость 0-4 и четыре режима свечения.
6. Реализовать глифы →, ≠ и §.
7. Создать начальное состояние вертикального сценария.
8. Добавить canonical serialization и state hash.
9. Создать headless simulation driver.

### Тесты

- Одинаковые seed и события дают одинаковый state hash.
- Reducer не использует системное время или случайность.
- Ресурс не становится отрицательным.
- Свечение раскрывает только рассчитанные клетки.
- Режим расшифровки отсутствует среди игровых команд.
- Некорректная цель глифа дает отказ без изменения состояния.
- Replay сотни событий совпадает с исходным состоянием.

### Gate

Полный сценарий от утра до атаки проходит headless с детерминированными scripted actor policies.

## 11. Этап 3 - Event Store, команды и SSE

### Файлы

~~~text
db/migrations/001_initial.sql
apps/server/src/infra/postgres/database.ts
apps/server/src/infra/postgres/event-store.ts
apps/server/src/infra/postgres/snapshot-store.ts
apps/server/src/application/command-service.ts
apps/server/src/application/campaign-service.ts
apps/server/src/http/routes/campaigns.ts
apps/server/src/http/routes/commands.ts
apps/server/src/http/sse/campaign-events.ts
packages/contracts/src/schemas.ts
packages/contracts/src/views.ts
~~~

### Действия

1. Создать таблицы event store и индексы.
2. Реализовать atomic append с optimistic concurrency.
3. Сохранять processed command до ответа клиенту.
4. Добавить POST создания кампании и POST команды.
5. Возвращать 409 при устаревшем expectedVersion.
6. Создать SSE endpoint с Last-Event-ID.
7. Строить PlayerView без скрытых акторов и фактов.
8. Делать snapshot утром и через настроенный интервал событий.

### Тесты

- Из двух команд с одной expectedVersion применяется одна.
- Повтор idempotencyKey возвращает прежний результат без новых событий.
- SSE reconnect доставляет пропущенные события один раз.
- PlayerView не содержит невидимые клетки и закрытые ActorMind.
- Snapshot плюс хвост событий совпадает с полным replay.
- Транзакционный сбой не оставляет частично примененную команду.

### Gate

Headless client создает кампанию, отправляет команды, переподключается и восстанавливает тот же PlayerView.

## 12. Этап 4 - карта, управление и расшифровка

### Файлы

~~~text
apps/web/src/app/GameShell.tsx
apps/web/src/rendering/scene/GameCanvas.tsx
apps/web/src/rendering/scene/WorldScene.ts
apps/web/src/rendering/scene/GlyphBatch.ts
apps/web/src/rendering/scene/CanvasInteractionBridge.ts
apps/web/src/rendering/scene/MapFocusLayer.ts
apps/web/src/game/decode/DecodeMode.tsx
apps/web/src/game/decode/DecodePanel.tsx
apps/web/src/game/decode/CanvasVirtualAnchor.ts
apps/web/src/game/codex/CodexPanel.tsx
apps/web/src/game/mobile/MobileBottomSheet.tsx
apps/web/src/state/game-client-store.ts
apps/web/src/state/sse-client.ts
apps/web/src/ui-machine/game-ui-machine.ts
apps/web/src/styles/tokens.css
apps/web/src/styles/game-shell.css
~~~

### Действия

1. Рендерить SceneView в PixiJS через batched glyph sprites из MSDF-атласа.
2. Кешировать редко меняющийся terrain в RenderTexture.
3. Применять ScenePatch только к измененным GPU instances.
4. Добавить pointer, keyboard, D-pad и touch selection через CanvasInteractionBridge.
5. Описать explore, aim, decode, dialogue, animating и reconnect режимы в XState.
6. Разделить gameplay cursor и inspect cursor.
7. Привязывать React-карточку к canvas-координате через Floating UI virtual element.
8. Добавить вкладки В МИРЕ и UNICODE.
9. Реализовать уровни знания и скрытие неизвестных свойств.
10. Добавить desktop sidebar и mobile bottom sheet на React Aria primitives.
11. Восстанавливать SSE без сброса последнего authoritative frame.

### Тесты

- Изменение одной клетки обновляет соответствующий GPU instance без перестройки сцены.
- Навигация расшифровки не отправляет команду и не меняет sequence.
- Hover не является единственным способом получить сведения.
- Неизученное свойство отсутствует и визуально, и в accessible label.
- На ширине 320 px нет горизонтального scroll.

### Gate

Игрок может открыть карту, изучить новый глиф и перемещать фокус мышью, клавиатурой и touch.

## 13. Этап 5 - свет, исследование и глифы

### Файлы

~~~text
apps/web/src/rendering/passes/EmissivePass.ts
apps/web/src/rendering/passes/LightPass.ts
apps/web/src/rendering/passes/BloomPass.ts
apps/web/src/rendering/passes/CorruptionPass.ts
apps/web/src/rendering/passes/ParticlePass.ts
apps/web/src/game/light/LightControls.tsx
apps/web/src/game/actions/ActionPreview.tsx
apps/web/src/game/actions/ContextActions.tsx
packages/game-core/src/projection/scene-view.ts
packages/content/src/maps/codex.ts
packages/content/src/maps/braille-cistern.ts
packages/content/src/glyphs/vertical-slice.ts
~~~

### Действия

1. Создать Кодекс и Брайльскую цистерну.
2. Добавить fog, visibility и remembered cells.
3. Рендерить свет через отдельные emissive, light и bloom render passes.
4. Показывать стоимость, affected cells и риск обнаружения до подтверждения.
5. Добавить скрытый мост, источник воды и патруль ♞.
6. Реализовать четыре способа добыть воду: бой, договор, обмен и глиф.
7. Добавить первые записи Кодекса при обнаружении символов.

### Тесты

- Preview и authoritative affected cells совпадают.
- СИЯТЬ обнаруживается врагом только по правилам сервера.
- СКРЫТЬ не дает визуальной информации о невидимых клетках.
- Каждый путь к воде достижим и расходует корректные ресурсы.
- Ошибка анимации сразу показывает конечное состояние.

### Gate

Игрок проходит экспедицию без LLM, понимая свет, риск и один глиф без внешней инструкции.

## 14. Этап 6 - Кодекс, контракты и ночной такт

### Файлы

~~~text
packages/game-core/src/quests/predicate-dsl.ts
packages/game-core/src/quests/quest-engine.ts
packages/game-core/src/rules/allocation.ts
packages/game-core/src/scheduler/night-phase.ts
packages/content/src/quests/water-shortage.ts
packages/content/src/quests/competing-demand.ts
packages/content/src/quests/gate-defense.ts
packages/content/src/actors/mara.ts
packages/content/src/actors/rook.ts
packages/content/src/actors/tess.ts
apps/web/src/game/hud/QuestPanel.tsx
apps/web/src/game/hud/ResourceAllocation.tsx
apps/web/src/game/hud/EventJournal.tsx
~~~

### Действия

1. Реализовать проверяемые predicates успеха и провала.
2. Резервировать награду до показа контракта.
3. Добавить конкурирующие требования Мары и Рука.
4. Реализовать распределение воды и белой яркости.
5. Добавить deterministic utility policy для обделенного актора.
6. Выполнять ночную actor phase после подтверждения игрока.
7. Формировать журнал только из наблюдаемых последствий и следов.

### Тесты

- Контракт не появляется без достижимой цели.
- Награда существует и не расходуется дважды.
- Изменение условий помечается ↺.
- Обделенный актор меняет план по своим чертам и доступным действиям.
- Ночной такт не использует скрытую для актора информацию.

### Gate

Решение о распределении ресурсов вызывает отличающееся, объяснимое состояние следующего утра.

## 15. Этап 7 - Зеро и акторы

### Файлы

~~~text
packages/game-core/src/actors/affordances.ts
packages/game-core/src/actors/utility-policy.ts
packages/game-core/src/actors/intent-telegraph.ts
packages/game-core/src/memory/beliefs.ts
packages/game-core/src/memory/retrieval.ts
packages/game-core/src/rules/companion.ts
packages/content/src/actors/zero.ts
packages/content/src/actors/dot.ts
apps/web/src/game/hud/ActorCard.tsx
apps/web/src/game/hud/CompanionControls.tsx
apps/web/src/game/grid/IntentLayer.tsx
~~~

### Действия

1. Разделить Body, Mind и Voice.
2. Создать observation projection для каждого актора.
3. Хранить убеждение с confidence, source и observedAt.
4. Генерировать whitelist доступных actor actions.
5. Показывать только publicIntent, а не скрытую цель.
6. Реализовать режимы РАЗВЕДКА, ЗАЩИТА и ПОИСК.
7. Добавить копирование одного оттенка Зеро.
8. Запретить Зеро необратимое действие без подтверждения.

### Тесты

- Актор не знает объект вне visibility projection.
- Слух и факт имеют разные источники.
- Public intent появляется до значимого действия.
- Зеро не раскрывает скрытый путь без нужного оттенка или знания.
- Смена режима Зеро применяется только после authoritative event.

### Gate

Один актор меняет план из-за другого актора, а игрок может объяснить это по наблюдаемым сигналам.

## 16. Этап 8 - бой и финальная атака

### Файлы

~~~text
packages/game-core/src/rules/combat.ts
packages/game-core/src/actors/enemy-policy.ts
packages/content/src/actors/pawn.ts
packages/content/src/actors/knight-commander.ts
packages/content/src/maps/frame-gate.ts
packages/content/src/scenario/final-assault.ts
apps/web/src/game/hud/CombatActions.tsx
apps/web/src/game/hud/ThreatPreview.tsx
~~~

### Действия

1. Реализовать атаку, защиту, толчок, окружение, переговоры и отступление.
2. Дать ♟ групповое продвижение, а ♞ скачок через препятствие.
3. Телеграфировать ? → … → → → ⇒ → !.
4. Изменять атаку по состоянию Маяка, ворот, воды и отношений.
5. Поддержать бой, побег, договор и перенаправление угрозы.
6. После исхода оставить кампанию в продолжаемом состоянии.

### Тесты

- Каждая атака имеет наблюдаемый intent до resolution.
- Урон и перемещение рассчитывает только Game Core.
- Четыре пути завершения сцены достижимы.
- Командир не меняет сторону без события-причины.
- Один и тот же seed и решения дают тот же финал.

### Gate

Полный deterministic vertical slice проходится от утра до последствий атаки без LLM.

## 17. Этап 9 - LLM Gateway

LLM подключается только после прохождения deterministic gate.

### Файлы

~~~text
packages/contracts/src/llm.ts
apps/server/src/infra/llm/actor-model.ts
apps/server/src/infra/llm/mock-actor-model.ts
apps/server/src/infra/llm/real-actor-model.ts
apps/server/src/infra/llm/prompt-builder.ts
apps/server/src/infra/llm/response-validator.ts
apps/server/src/application/actor-phase-service.ts
apps/server/src/workers/actor-decision-worker.ts
packages/testkit/src/deterministic-actor-model.ts
~~~

### Действия

1. Определить ActorModel interface без зависимости Game Core от SDK.
2. Сохранить promptVersion и schemaVersion.
3. Передавать только наблюдения, память и whitelist actions.
4. Проверять structured output TypeBox-схемой.
5. Проверять actionId повторно против исходного whitelist.
6. Ограничить длину utterance и отображать ее только как plain text.
7. Не держать DB-транзакцию во время внешнего вызова.
8. Создавать не более двух actor jobs на ход.
9. Добавить timeout, один безопасный retry, circuit breaker и token budget.
10. Сохранять нормализованный ответ или fallback до применения события.
11. На replay использовать сохраненное решение без вызова модели.

### Тесты

- Невалидный JSON приводит к сохраненному fallback.
- Неизвестный actionId отклоняется.
- Timeout не блокирует завершение хода.
- Повторная job не дублирует actor action.
- Реплика не добавляет факт в WorldState.
- Replay не обращается к провайдеру.
- Полный срез проходится с mock, real adapter и полностью отключенной моделью.

### Gate

LLM изменяет формулировки и выбор между разрешенными намерениями, но не меняет исходы за пределами правил симуляции.

## 18. Этап 10 - сохранения, доступность и hardening

### Файлы

~~~text
packages/game-core/src/checkpoints/restore.ts
apps/server/src/application/restore-service.ts
apps/web/src/accessibility/MapTextSummary.tsx
apps/web/src/accessibility/WorldEventAnnouncer.tsx
apps/web/src/accessibility/AccessibilitySettings.tsx
tests/e2e/vertical-slice.spec.ts
tests/e2e/llm-offline.spec.ts
tests/e2e/mobile.spec.ts
tests/e2e/keyboard.spec.ts
tests/visual/glow-states.spec.ts
~~~

### Действия

1. Реализовать недеструктивную новую timeline из утреннего restore point.
2. Добавить reconnect UI без потери последнего кадра.
3. Добавить MapTextSummary вместо сотен tab stops.
4. Добавить aria-live сводку после хода.
5. Добавить режимы цветового восприятия, reduced motion и масштаб текста.
6. Проверить 320x568, 360x800, 390x844, desktop и landscape.
7. Ограничить одновременно анимируемые клетки до 8 процентов карты.
8. Добавить структурированные метрики actor jobs, fallback, latency и invalid actions.
9. Провести ручной игровой проход без мыши и без LLM.

### Gate

- Срез проходится клавиатурой и touch.
- При 200 процентах UI-текста действия остаются доступны.
- Карта не создает сотни точек Tab.
- Утренний откат сохраняет старую ветку событий.
- Потеря LLM и reconnect не ломают кампанию.
- Полный проход занимает целевые 45-60 минут без блокирующего тупика.

## 19. Этап 11 - расширение вертикального среза до MVP

Этот этап начинается только после пользовательского теста вертикального среза.

### Расширение контента

- Довести число значимых акторов до восьми.
- Полностью открыть Город Рамок и Брайльские пустоши.
- Добавить глифы ↔, ∞ и ~.
- Добавить все пять построек.
- Довести число quest templates до двенадцати.
- Добавить ♜, ♝ и расширенную роль ♛.
- Расширить Кодекс до проверенного словаря 80-120 глифов.
- Добавить полную приближающуюся катастрофу и несколько решений.

### Обязательные ограничения

- Новая механика сначала работает с deterministic policy.
- Каждый новый квест имеет predicates, источник цели и зарезервированную награду.
- Каждый новый глиф проходит glyph gallery и ASCII fallback.
- Каждый цветовой эффект имеет нецветовой дубль.
- Добавление контента не увеличивает число LLM-вызовов на обычный ход.

### MVP gate

Все критерии раздела 26 продуктовой спецификации выполнены в одном сохраняемом мире.

## 20. Порядок реализации

Строгая последовательность:

~~~text
0. Workspace
→ 1. Glyph spike
→ 2. Game Core
→ 3. Event Store и API
→ 4. Grid и Decode Mode
→ 5. Exploration, Light и Glyphs
→ 6. Contracts и Night Phase
→ 7. Actors и Zero
→ 8. Combat и Finale
→ 9. LLM Gateway
→ 10. Hardening
→ 11. MVP Content Expansion
~~~

Допустимая параллельность после стабилизации контрактов:

| Поток A | Поток B |
| --- | --- |
| Game Core rules | Glyph UI и responsive shell |
| Actor scheduler | Decode Mode и Codex |
| Combat rules | Visual states и accessibility |
| Event Store | Content authoring |

LLM Gateway нельзя начинать до полного deterministic vertical slice.

## 21. Общие команды качества

Планируемые команды:

~~~bash
pnpm typecheck
pnpm lint
pnpm test
pnpm test:property
pnpm test:integration
pnpm test:browser
pnpm test:e2e
pnpm build
~~~

Эти команды становятся обязательным gate соответствующего этапа, но не заменяют ручную проверку Unicode, mobile и screen reader.

## 22. Сквозные инварианты

- WorldState меняется только через WorldEvent.
- Ресурс не появляется без события-источника.
- Актор не использует факт вне своей visibility projection.
- LLM выбирает только переданный actionId.
- Награда контракта существует и резервируется.
- Команда с тем же idempotencyKey не применяется дважды.
- Replay не вызывает LLM.
- Режим расшифровки не продвигает игровой такт.
- Client preview не является источником результата.
- Любая критическая цветовая информация имеет нецветовой дубль.
- Ошибка шрифта, анимации, сети или модели не блокирует сохранение.

## 23. Первая реализационная задача

Начать только с этапов 0 и 1:

1. Создать TypeScript workspace.
2. Поднять пустые web и server.
3. Сгенерировать MSDF Unicode atlas.
4. Создать Glyph Registry для 20 критических символов.
5. Показать Storybook Visual Lab со всеми tone, brightness, glow, corruption и particles.
6. Настроить эффекты через Tweakpane и сохранить JSON presets.
7. Проверить ASCII fallback, WebGL2 и фиксированную геометрию клетки.

До прохождения glyph gate не реализовывать карту, LLM, базу игрового контента или боевую систему.

## 24. Нормативное дополнение по rendering

Исследование библиотек и окончательное устройство визуального стека находятся в [2026-07-16-unicode-visual-rendering-research.md](../specs/2026-07-16-unicode-visual-rendering-research.md).

Этот документ заменяет раннюю идею DOM/CSS Grid renderer. React остается оболочкой интерфейса, а игровая сцена реализуется PixiJS v8 WebGL2 с MSDF-глифами и GPU render passes.
