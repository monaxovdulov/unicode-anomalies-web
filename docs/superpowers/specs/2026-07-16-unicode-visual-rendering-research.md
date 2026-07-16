# U+FFFD: исследование и дизайн visual rendering

Дата: 2026-07-16

Статус: утвержденное нормативное дополнение

Связанные документы:

- [Дизайн игры](2026-07-16-unicode-last-shelter-design.md)
- [План реализации MVP](../plans/2026-07-16-unicode-last-shelter-mvp-implementation-plan.md)

## 1. Контекст

Игра не имитирует настоящий терминал и не ограничивается классическим ASCII roguelike. Это современная цветная 2D web-game, в которой ASCII- и Unicode-глифы выполняют роль художественных спрайтов.

Требования:

- Цветные глифы с уровнями яркости.
- Управляемое свечение и цветной свет.
- GPU-эффекты без потери резкости символов.
- Порча, туман, частицы и анимированные намерения.
- Hover/focus-карточки над символами.
- Полноценный touch и mobile UI.
- Доступная текстовая альтернатива карте.
- Ограниченный проверенный Unicode-словарь.

## 2. Итоговое решение

~~~text
PixiJS v8 WebGL2
+ предсобранный MSDF Unicode atlas
+ React HUD
+ Floating UI
+ React Aria primitives
+ XState v5
+ rot.js FOV algorithms
+ LDtk
+ Storybook Visual Lab
+ Tweakpane
~~~

WebGL2 является production renderer. WebGPU реализуется только как сравнительный feature flag, поскольку официальный PixiJS guide на текущий момент считает WebGPU feature-complete, но рекомендует WebGL для production из-за браузерных расхождений.

## 3. Исследованные библиотеки

| Библиотека | Роль | Решение | Причина |
| --- | --- | --- | --- |
| PixiJS v8 | GPU 2D renderer | Использовать | Зрелая сцена, batching, RenderTexture, filters, WebGL/WebGPU |
| textmode.js | WebGL2 textmode renderer | Visual R&D | Современные layers, shaders и fonts, но молодой проект |
| rot.js | Roguelike algorithms | Использовать частично | FOV и lighting без привязки к display |
| Floating UI | Anchored overlays | Использовать | Virtual anchors, collision, flip, canvas support |
| React Aria | Accessible overlays | Использовать primitives | Focus, keyboard, popover и dialog semantics |
| XState v5 | UI statecharts | Использовать | Исключает конфликтующие режимы интерфейса |
| LDtk | Level editor | Использовать | IntGrid, Entities и JSON export |
| Storybook | Visual component lab | Использовать | Изолированные states, visual, interaction и a11y tests |
| Tweakpane | Live visual tuning | Использовать в dev | Быстрая настройка shader и particle parameters |
| Three.js | 3D renderer | Не использовать | Лишняя сложность без пользы для плоской сетки |
| xterm.js | Terminal emulator | Не использовать | Решает эмуляцию терминала, а не игровой rendering |

## 4. Архитектура клиента

~~~text
React Application
├── HUD
├── Quest and Dialogue panels
├── Decode and Codex panels
├── Mobile bottom sheet
├── Accessibility tree
└── GameCanvas
    └── PixiJS Application
        ├── ParchmentPass
        ├── TerrainPass
        ├── EntityPass
        ├── IntentPass
        ├── EmissivePass
        ├── LightPass
        ├── BloomPass
        ├── CorruptionPass
        └── ParticlePass
~~~

React не создает компонент на каждую клетку. GameCanvas получает SceneView и incremental ScenePatch. PixiJS обновляет только соответствующие GPU objects.

Клиент не рассчитывает правила света, видимости или урона. Сервер отдает авторитетные клетки, интенсивность, public intent и доступные действия.

## 5. MSDF Unicode atlas

### 5.1. Причина

Обычный браузерный text rendering непредсказуем между платформами. Bitmap atlas размывается при масштабировании. Полный Unicode MSDF atlas слишком велик.

Игра использует 80-120 проверенных глифов, поэтому атлас строится только для фактического словаря.

### 5.2. Состав записи

~~~ts
type GlyphDefinition = {
  id: GlyphId
  grapheme: string
  unicodeCodePoint: string
  unicodeName: string
  atlasRegion: AtlasRegion
  asciiFallbackId: GlyphId
  semanticLabel: string
  textPresentation: boolean
  allowedAnimationFrames: GlyphId[]
}
~~~

### 5.3. Build pipeline

~~~text
glyph registry
→ проверить один grapheme
→ отклонить ZWJ и combining sequence
→ извлечь outline из исходного шрифта
→ собрать MSDF atlas
→ собрать ASCII fallback atlas
→ создать atlas manifest
→ проверить bounds и baseline
→ visual snapshots
~~~

### 5.4. Runtime

- Terrain и объекты используют sprites из одного atlas.
- Tone задается tint или shader uniform.
- Brightness меняет perceptual lightness и emissive intensity.
- Outline, corruption и glow вычисляются шейдером.
- Неизвестный glyphId никогда не превращается в произвольную строку.

## 6. Production rendering pipeline

### 6.1. ParchmentPass

Фон электронной рукописи:

- Теплый OKLCH-градиент.
- Низкочастотный бумажный шум.
- Едва заметная структура региона.
- Никакого постоянного scanline или CRT-эффекта.

Шум привязан к world coordinates, чтобы он не плавал при движении камеры.

### 6.2. TerrainPass

- Пол, стены, вода и Braille-паттерны.
- Редко меняющиеся контейнеры кешируются через RenderTexture.
- Terrain grouped by atlas и blend mode.
- Измененная клетка инвалидирует только соответствующий chunk.

### 6.3. EntityPass

- Игрок, Зеро, акторы, враги и предметы.
- Обычные batched sprites из одного atlas.
- ParticleContainer не используется для критических сущностей из-за экспериментального API.

### 6.4. IntentPass

- ?, …, →, ⇒ и ↺.
- Путь намерения рисуется как отдельная линия и glyph markers.
- Public intent показывается до значимого action resolution.
- Скрытый план не попадает в сцену.

### 6.5. EmissivePass

Светящиеся фрагменты рендерятся в отдельную черно-белую или цветную RenderTexture.

Это позволяет:

- Сохранить основной глиф резким.
- Размывать только свет.
- Независимо регулировать цвет и мощность свечения.
- Не превращать интерфейс в неоновый шум.

### 6.6. LightPass

Game Core передает авторитетную grid light map. GPU:

- Интерполирует границы клеток.
- Добавляет мягкое затухание.
- Учитывает переданную маску стен.
- Окрашивает видимый свет.

GPU не решает, увидел ли враг игрока.

### 6.7. BloomPass

- Работает только на EmissivePass.
- Использует half-resolution buffer.
- Обычные символы и UI не размываются.
- Bloom strength ограничен preset для каждого режима свечения.

### 6.8. CorruptionPass

Порча развивается ступенчато:

~~~text
снижение chroma
→ разрыв outline
→ локальный displacement
→ выпадение фрагментов
→ замещение на �
~~~

Эффект локализуется маской и не применяется ко всему экрану.

### 6.9. ParticlePass

Частицы состоят из глифов атласа:

- Точки и искры.
- Стрелки и осколки рамок.
- Символы Порчи.
- Краткие следы движения.
- Радиальные вспышки.

Важное действие получает более длинную анимацию. Частые действия остаются короткими.

## 7. Data-driven visual effects

Эффект хранится как content data:

~~~json
{
  "id": "glyph_flash",
  "glyphIds": ["dot", "spark", "cross"],
  "tone": "amber",
  "trajectory": "radial",
  "durationMs": 380,
  "emission": 0.8,
  "shake": 0.12,
  "reducedMotionFallback": "final-frame"
}
~~~

Преимущества:

- Recolor без копирования кода.
- Hot reload.
- Tweakpane редактирует значения в реальном времени.
- Утвержденный preset экспортируется в JSON.
- Visual tests открывают эффект в фиксированном кадре.

Этот подход основан на практике Cogmind: ASCII particle scripts хранились внешними данными, поддерживали templates и перезагрузку без рестарта.

## 8. Цвет и яркость

### 8.1. Design tokens

Цвета задаются в OKLCH:

~~~css
--tone-cobalt: oklch(58% 0.18 255);
--tone-amber:  oklch(72% 0.17 75);
--tone-green:  oklch(58% 0.13 150);
--tone-rust:   oklch(57% 0.18 35);
--tone-white:  oklch(94% 0.04 95);
--tone-ash:    oklch(58% 0.02 90);
~~~

Окончательные значения утверждаются в Visual Lab, а не считаются зафиксированными приведенным примером.

### 8.2. Brightness

- Brightness изменяет канал perceptual lightness.
- Emissive intensity хранится отдельно.
- Alpha самого glyph sprite не используется как основное выражение яркости.
- Brightness 0 сохраняет читаемый силуэт или fallback marker.

### 8.3. GPU colors

OKLCH tokens конвертируются в linear RGB при сборке visual presets. Shader получает готовые linear values.

### 8.4. Нецветовые дубли

| Tone/state | Дополнительный сигнал |
| --- | --- |
| Cobalt | Волна или ≈ |
| Amber | Луч или ✦ |
| Green | Росток или + |
| Rust | Риска или × |
| White | Контур-кольцо |
| Ash | Точечный паттерн |
| Brightness 3 | Один halo ring |
| Brightness 4 | Двойной ring и ! |

## 9. Интерфейс поверх Canvas

### 9.1. Floating inspector

CanvasInteractionBridge преобразует координату клетки в DOMRect virtual anchor. Floating UI позиционирует React-карточку и отвечает за:

- Flip у границы viewport.
- Collision avoidance.
- Offset и connector line.
- Reposition после zoom и resize.

### 9.2. Touch

Tooltip не является touch interaction.

- Tap выбирает клетку.
- Bottom sheet показывает краткие данные.
- Второе отдельное действие подтверждает ход.
- Long press является shortcut, но не единственным способом.

### 9.3. React Aria primitives

Используются для:

- Dialog semantics.
- Focus trapping.
- Popover.
- Keyboard dismissal.
- Возврата фокуса.
- Accessible button and list behavior.

Визуальное оформление полностью свое.

## 10. UI state machine

XState v5 описывает взаимоисключающие режимы:

~~~text
booting
→ exploring
  ├── aiming
  ├── choosingAction
  ├── decoding
  ├── dialogue
  └── mobilePanel
→ submittingCommand
→ actorPlanning
→ animatingResult
→ exploring

global:
reconnecting
fatalError
reducedMotion
~~~

Стрелки клавиатуры не могут одновременно двигать игрока и inspect cursor. Необратимая команда не отправляется во время result animation.

## 11. Level authoring

LDtk используется как редактор контента.

### IntGrid

- Collision.
- Surface type.
- Water.
- Corruption.
- Light blocker.
- Region marker.

### Entities

- Actor spawn.
- Exit.
- Light source.
- Interaction target.
- Quest anchor.
- Camera landmark.

### Custom fields

- glyphId.
- tone.
- brightness.
- glow mode.
- content entity id.

LDtk JSON компилируется в версионированный content package. Runtime не читает editor-only поля.

## 12. Visual Lab

До реализации полной карты создается Storybook Visual Lab.

Обязательные сцены:

- 20 критических глифов.
- Все tones.
- Brightness 0-4.
- Четыре glow modes.
- Порча 0-4.
- Static и animated water.
- Intent phases.
- Зеро во всех состояниях.
- ASCII fallback.
- Missing font/atlas.
- Desktop inspector.
- Mobile bottom sheet.
- Reduced motion.
- Color-vision modes.
- Один полный combat effect.

Tweakpane управляет:

- Glyph outline.
- Emissive threshold.
- Bloom radius и strength.
- Light falloff.
- Parchment noise.
- Corruption displacement.
- Particle lifetime и speed.
- Camera shake.
- Intent animation speed.

После настройки preset сохраняется как content JSON.

## 13. Performance practices

- WebGL2 является базовой целью.
- Один MSDF atlas минимизирует texture switching.
- Terrain chunks кешируются в RenderTexture.
- Dynamic actors не смешиваются со static terrain cache.
- Emissive и bloom buffers используют уменьшенное разрешение.
- Filters ограничиваются локальными containers или отдельными passes.
- ParticleContainer используется только для некритичных частиц.
- Culling выполняется по видимым chunks.
- ScenePatch меняет только затронутые GPU objects.
- Shader uniforms обновляются батчами.
- Texture и buffer allocation не выполняются в игровом цикле.
- Resize учитывает devicePixelRatio и имеет верхний предел render resolution на mobile.
- При hidden tab ticker останавливается.
- Reduced motion показывает конечное состояние без промежуточных passes.

## 14. Accessibility

Canvas является aria-hidden.

React DOM предоставляет:

- MapTextSummary.
- Один keyboard focus entry для карты.
- Accessible описание выбранной клетки.
- Context actions.
- Event announcer.
- Decode panel.
- Настройки цвета и движения.

Карта не создает сотни tab stops. Inspect cursor существует в XState и обновляет DOM-описание.

## 15. Современные UX-практики

### Progressive disclosure

Обычный режим показывает glyph, tone и public intent. Decode Mode раскрывает подробности. Codex хранит полную изученную информацию.

### Action preview

До подтверждения игрок видит:

- affected cells;
- стоимость;
- ожидаемый свет;
- риск обнаружения;
- известные последствия.

### Semantic zoom

- Дальний масштаб: silhouette, tone и threat.
- Обычный масштаб: glyph, brightness и glow.
- Inspect: Unicode code, state, intent и interactions.

### Importance-based motion

- Частое движение: почти мгновенно.
- Обычное действие: короткая glyph animation.
- Критическое решение: выразительный, но ограниченный эффект.
- Порча и катастрофа: локальный post-process, а не постоянный экранный фильтр.

### Multiple coding channels

Критическое состояние выражается одновременно цветом, glyph shape, motion и текстом.

## 16. Rejected approaches

### Pure DOM grid

Оставлен только как ранний debug renderer. Не обеспечивает нужный GPU light pipeline и масштабирование эффектов.

### Canvas 2D only

Подходит для прототипа, но дорог для множественных blur, glow, masks и particles.

### WebGPU only

Не является production baseline до стабильной кроссбраузерной реализации PixiJS.

### textmode.js as game engine

Очень перспективен для shader и text-art experiments, но молодой и полностью зависит от WebGL2. Может использоваться в отдельном research sandbox.

### Full Unicode runtime font

Слишком большой, непредсказуемый и мешает batching. Игра использует curated atlas.

### Generic component kit

Не используется для внешнего вида. Допустимы только headless accessibility primitives.

## 17. Visual acceptance gates

### Atlas gate

- Все обязательные глифы имеют корректные bounds.
- Fallback не меняет координату клетки.
- Glyph остается резким при целевых zoom levels.
- Unicode metadata и atlas region происходят из одного registry.

### Light gate

- Bloom не размывает основной glyph pass.
- Preview и authoritative light cells совпадают.
- Стены визуально прерывают свет.
- Brightness уровни различимы без alpha glyph.
- Одновременно активные источники не превращают экран в белое пятно.

### UI gate

- Inspector остается в viewport.
- Touch не зависит от hover.
- Keyboard modes не конфликтуют.
- Decode Mode не отправляет игровую команду.
- Mobile bottom sheet не скрывает подтверждение действия.

### Performance gate

- Целевая сцена 30 на 18 работает плавно на среднем мобильном GPU.
- Один cell patch не перестраивает всю сцену.
- В игровом tick отсутствует runtime texture allocation.
- WebGL2 fallback покрывает целевые браузеры.

### Accessibility gate

- Основной цикл выполняется без мыши.
- Canvas имеет полноценную текстовую альтернативу.
- Цвет имеет нецветовой дубль.
- Reduced motion исключает мерцание и бесконечные эффекты.

## 18. Первый visual prototype

Прототип не содержит сервер, LLM или полный игровой цикл.

Сцена:

~~~text
30 на 18 клеток
20 глифов
6 tone states
brightness 0-4
4 glow modes
corruption 0-4
one intent path
one combat particle recipe
one Decode card
one mobile bottom sheet
~~~

Сравниваются:

- MSDF atlas quality.
- WebGL2 performance.
- WebGPU feature flag.
- Emissive/bloom separation.
- Floating inspector.
- textmode.js shader experiment только как reference.

После прохождения Visual Lab gate renderer считается зафиксированным.

## 19. Источники

- [PixiJS introduction](https://pixijs.com/8.x/guides/getting-started/intro)
- [PixiJS renderers](https://pixijs.com/8.x/guides/components/renderers)
- [PixiJS scene objects and filters](https://pixijs.com/8.x/guides/components/scene-objects)
- [PixiJS container and cacheAsTexture](https://pixijs.com/8.x/guides/components/scene-objects/container)
- [PixiJS particle container](https://pixijs.com/8.x/guides/components/scene-objects/particle-container)
- [PixiJS performance tips](https://pixijs.com/8.x/guides/concepts/performance-tips)
- [PixiJS BitmapText](https://pixijs.download/v8.0.0/docs/scene.BitmapText.html)
- [textmode.js introduction](https://code.textmode.art/docs/introduction)
- [rot.js lighting](https://app.unpkg.com/rot-js@2.1.4/files/manual/pages/lighting.html)
- [Floating UI](https://floating-ui.com/docs/getting-started)
- [React Spectrum tooltip accessibility](https://react-spectrum.adobe.com/Tooltip)
- [XState v5](https://stately.ai/docs)
- [XState React](https://stately.ai/docs/xstate-react)
- [LDtk documentation](https://ldtk.io/docs/)
- [LDtk JSON](https://ldtk.io/json/)
- [Storybook interaction testing](https://storybook.js.org/docs/9/writing-tests/interaction-testing)
- [Tweakpane](https://tweakpane.github.io/docs/)
- [MDN OKLCH](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/color_value/oklch)
- [Cogmind ASCII particle effects](https://www.gridsagegames.com/blog/2014/03/particle-effects/)
- [Cogmind roguelike UX](https://www.gridsagegames.com/blog/2015/04/cogmind-roguelike/)
