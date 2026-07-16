import { useState } from "react";
import { VisualLab } from "../rendering/lab/VisualLab.js";
import { COLOR_VISION_MODES, type ColorVisionMode } from "../rendering/effects/effect-recipes.js";

export function GameShell() {
  const [forceFallback, setForceFallback] = useState(false);
  const [colorVisionMode, setColorVisionMode] = useState<ColorVisionMode>("standard");
  const fixture = new URLSearchParams(window.location.search).get("fixture");

  if (fixture === "bloom") {
    return (
      <main className="fixture-page">
        <VisualLab fixture="bloom" motion="reduce" showControls={false} />
      </main>
    );
  }

  return (
    <main className="shell">
      <header className="shell__header">
        <div>
          <p className="shell__eyebrow">U+FFFD · renderer gate 01</p>
          <h1>Visual Lab</h1>
          <p className="shell__lede">
            Изолированный стенд WebGL2 для стабильной геометрии Unicode, emissive-прохода и bloom.
          </p>
        </div>
        <div className="shell__controls" aria-label="Режимы доступности renderer">
          <label>
            <span>Цветовой профиль</span>
            <select
              value={colorVisionMode}
              onChange={(event) => setColorVisionMode(event.target.value as ColorVisionMode)}
            >
              {COLOR_VISION_MODES.map((mode) => <option value={mode} key={mode}>{mode}</option>)}
            </select>
          </label>
          <label className="shell__check">
            <input
              type="checkbox"
              checked={forceFallback}
              onChange={(event) => setForceFallback(event.target.checked)}
            />
            <span>Принудительный ASCII fallback</span>
          </label>
        </div>
      </header>

      <VisualLab forceFallback={forceFallback} colorVisionMode={colorVisionMode} />

      <footer className="shell__footer">
        <span>WebGL2 baseline</span>
        <span>PixiJS v8 · MSDF · 20 glyphs</span>
        <span>WebGPU gated</span>
      </footer>
    </main>
  );
}
