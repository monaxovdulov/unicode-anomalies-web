import { BlurFilter, Sprite } from "pixi.js";
import type { RenderTexture } from "pixi.js";

export class BloomPass {
  readonly sprite: Sprite;
  readonly filter: BlurFilter;
  readonly inputLabel = "emissive-pass-only";

  constructor(texture: RenderTexture, radius: number, strength: number) {
    this.filter = new BlurFilter({
      strength: radius,
      quality: 3,
      kernelSize: 7,
      resolution: 0.5
    });
    this.sprite = new Sprite({ texture, label: "bloom-composite" });
    this.sprite.filters = [this.filter];
    this.sprite.blendMode = "add";
    this.sprite.alpha = strength;
  }

  update(radius: number, strength: number): void {
    this.filter.strength = radius;
    this.sprite.alpha = strength;
  }

  destroy(): void {
    this.sprite.filters = [];
    this.filter.destroy();
    this.sprite.destroy({ texture: false, textureSource: false });
  }
}
