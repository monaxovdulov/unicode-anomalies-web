import { useEffect, useMemo, useRef, useState } from "react";
import { Pane } from "tweakpane";
import { glyphDefinitions } from "@ufffd/glyph-catalog";
import {
  COLOR_VISION_MODES,
  DEFAULT_VISUAL_PRESET,
  clonePreset,
  type ColorVisionMode,
  type VisualPreset
} from "../effects/effect-recipes.js";
import {
  VISUAL_LAB_GEOMETRY,
  VisualLabScene,
  type VisualLabDebug,
  type VisualLabFixture
} from "../scene/VisualLabScene.js";

export type MotionPreference = "system" | "reduce" | "full";

export type VisualLabProps = {
  readonly fixture?: VisualLabFixture;
  readonly forceFallback?: boolean;
  readonly colorVisionMode?: ColorVisionMode;
  readonly motion?: MotionPreference;
  readonly showControls?: boolean;
  readonly className?: string;
};

type VisualLabBridge = {
  readonly ready: true;
  readonly getDebug: () => VisualLabDebug;
  readonly geometry: typeof VISUAL_LAB_GEOMETRY;
};

declare global {
  interface Window {
    __UFFFD_VISUAL_LAB__?: VisualLabBridge;
  }
}

export function VisualLab({
  fixture = "overview",
  forceFallback = false,
  colorVisionMode = "standard",
  motion = "system",
  showControls = true,
  className = ""
}: VisualLabProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paneHostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<VisualLabScene | undefined>(undefined);
  const presetRef = useRef<VisualPreset>(clonePreset());
  const systemReducedMotion = useReducedMotion();
  const reducedMotion = motion === "reduce" || (motion === "system" && systemReducedMotion);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState("");
  const [debug, setDebug] = useState<VisualLabDebug>();
  const optionsRef = useRef({ fixture, forceFallback, reducedMotion, colorVisionMode });
  optionsRef.current = { fixture, forceFallback, reducedMotion, colorVisionMode };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    let disposed = false;
    let createdScene: VisualLabScene | undefined;
    let bridge: VisualLabBridge | undefined;
    setStatus("loading");
    setErrorMessage("");

    void VisualLabScene.create(canvas, optionsRef.current).then((scene) => {
      if (disposed) {
        scene.destroy();
        return;
      }

      createdScene = scene;
      sceneRef.current = scene;
      scene.updateOptions(optionsRef.current);
      scene.updatePreset(presetRef.current);
      scene.setVisible(document.visibilityState === "visible");
      bridge = {
        ready: true,
        getDebug: () => scene.debug,
        geometry: VISUAL_LAB_GEOMETRY
      };
      window.__UFFFD_VISUAL_LAB__ = bridge;
      setDebug(scene.debug);
      setStatus("ready");
    }).catch((error: unknown) => {
      if (disposed) {
        return;
      }
      const message = error instanceof Error ? error.message : String(error);
      setErrorMessage(message);
      setStatus("error");
    });

    const handleVisibility = () => createdScene?.setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      if (window.__UFFFD_VISUAL_LAB__ === bridge) {
        delete window.__UFFFD_VISUAL_LAB__;
      }
      createdScene?.destroy();
      if (sceneRef.current === createdScene) {
        sceneRef.current = undefined;
      }
    };
  }, [fixture]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) {
      return;
    }
    scene.updateOptions({ fixture, forceFallback, reducedMotion, colorVisionMode });
    setDebug(scene.debug);
  }, [colorVisionMode, fixture, forceFallback, reducedMotion]);

  useEffect(() => {
    const host = paneHostRef.current;
    if (!host || !showControls) {
      return;
    }

    const values = clonePreset(presetRef.current);
    const pane = new Pane({ container: host, title: "GPU effects" });
    const geometry = pane.addFolder({ title: "Glyph geometry" });
    geometry.addBinding(values, "glyphOutline", { min: 0, max: 4, step: 0.25, label: "outline" });
    geometry.addBinding(values, "corruptionDisplacement", { min: 0, max: 12, step: 0.25, label: "corruption" });

    const light = pane.addFolder({ title: "Emissive + bloom" });
    light.addBinding(values, "emissiveThreshold", { min: 0, max: 1, step: 0.01, label: "threshold" });
    light.addBinding(values, "bloomRadius", { min: 0, max: 18, step: 0.25, label: "radius" });
    light.addBinding(values, "bloomStrength", { min: 0, max: 2, step: 0.05, label: "strength" });
    light.addBinding(values, "lightFalloff", { min: 0, max: 1.5, step: 0.05, label: "falloff" });

    const motionFolder = pane.addFolder({ title: "Motion" });
    motionFolder.addBinding(values, "particleLifetime", { min: 200, max: 2400, step: 20, label: "lifetime" });
    motionFolder.addBinding(values, "particleSpeed", { min: 0.02, max: 0.16, step: 0.005, label: "speed" });
    motionFolder.addBinding(values, "cameraShake", { min: 0, max: 4, step: 0.05, label: "shake" });
    motionFolder.addBinding(values, "intentSpeed", { min: 0.1, max: 2, step: 0.05, label: "intent" });

    const surface = pane.addFolder({ title: "Surface" });
    surface.addBinding(values, "parchmentNoise", { min: 0, max: 2, step: 0.05, label: "noise" });

    pane.on("change", () => {
      presetRef.current = { ...values };
      sceneRef.current?.updatePreset(presetRef.current);
      if (sceneRef.current) {
        setDebug(sceneRef.current.debug);
      }
    });

    return () => pane.dispose();
  }, [showControls]);

  const canvasLabel = fixture === "bloom"
    ? "Проверка изоляции bloom: слева несветящийся символ, справа emissive-символ"
    : "Матрица Visual Lab: 20 Unicode-глифов, состояния света, порчи, намерений, ASCII fallback и частиц";
  const accessibleRows = useMemo(() => buildAccessibleRows(forceFallback), [forceFallback]);

  return (
    <section className={`visual-lab ${className}`.trim()} data-fixture={fixture} data-status={status}>
      <div className="visual-lab__stage">
        <canvas ref={canvasRef} className="visual-lab__canvas" aria-label={canvasLabel} role="img" />
        {status === "loading" && <p className="visual-lab__notice" role="status">Загружается MSDF-атлас…</p>}
        {status === "error" && (
          <p className="visual-lab__notice visual-lab__notice--error" role="alert">
            Renderer недоступен: {errorMessage}
          </p>
        )}
        {status === "ready" && (
          <span className="visual-lab__backend" data-testid="renderer-backend">
            {debug?.backend ?? "WebGL2"}{reducedMotion ? " · motion reduced" : ""}
          </span>
        )}
      </div>

      {fixture === "overview" && (
        <div className="visual-lab__documentation">
          <div className="visual-lab__rows" aria-label="Секции Visual Lab">
            {accessibleRows.map((row) => (
              <div className="visual-lab__row" key={row.label}>
                <span>{row.label}</span>
                <code>{row.value}</code>
              </div>
            ))}
          </div>
          <details className="visual-lab__glyph-list">
            <summary>Доступное описание 20 глифов</summary>
            <ol>
              {glyphDefinitions.map((glyph) => (
                <li key={glyph.id}>
                  <span aria-hidden="true">{forceFallback ? glyph.asciiFallback : glyph.grapheme}</span>
                  <code>{glyph.unicodeCodePoint}</code> — {glyph.semanticLabel}; fallback {glyph.asciiFallback}
                </li>
              ))}
            </ol>
          </details>
        </div>
      )}

      {showControls && (
        <aside className="visual-lab__inspector" aria-label="Настройки визуальных эффектов">
          <div ref={paneHostRef} />
          <p>
            Цветовой профиль: <strong>{formatColorVisionMode(colorVisionMode)}</strong>. Состояния также кодируются
            рамками, кольцами, штрихами и формой маркера.
          </p>
        </aside>
      )}
    </section>
  );
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ));

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handleChange = () => setReduced(media.matches);
    handleChange();
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, []);

  return reduced;
}

function buildAccessibleRows(forceFallback: boolean): ReadonlyArray<{ label: string; value: string }> {
  return [
    { label: "Registry", value: forceFallback ? "20 ASCII forms" : "20 Unicode glyphs" },
    { label: "Tone", value: "cobalt · amber · green · rust · white · ash" },
    { label: "Brightness", value: "0 · 1 · 2 · 3 · 4" },
    { label: "Glow", value: "hidden · ember · shine · flash" },
    { label: "Corruption", value: "0 · 1 · 2 · 3 · 4" },
    { label: "Intent", value: "planning · redirect · resolve · changed" },
    { label: "Fallback", value: "same cells and advances" },
    { label: "Particles", value: "Unicode MSDF recipe · final frame when reduced" }
  ];
}

function formatColorVisionMode(mode: ColorVisionMode): string {
  const labels: Record<ColorVisionMode, string> = {
    standard: "standard",
    deuteranopia: "deuteranopia",
    protanopia: "protanopia",
    tritanopia: "tritanopia"
  };
  return labels[mode];
}

export { COLOR_VISION_MODES, DEFAULT_VISUAL_PRESET };
