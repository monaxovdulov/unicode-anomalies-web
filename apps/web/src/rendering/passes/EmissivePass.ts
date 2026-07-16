import { Container, RenderTexture, type Renderer } from "pixi.js";

export class EmissivePass {
  readonly scene = new Container({ label: "emissive-pass-scene" });
  readonly texture: RenderTexture;

  constructor(width: number, height: number) {
    this.texture = RenderTexture.create({
      width,
      height,
      resolution: 0.5,
      dynamic: true,
      label: "half-resolution-emissive-buffer"
    });
  }

  render(renderer: Renderer): void {
    renderer.render({
      container: this.scene,
      target: this.texture,
      clear: true
    });
  }

  clear(): void {
    for (const child of this.scene.removeChildren()) {
      child.destroy({ children: true });
    }
  }

  resize(width: number, height: number): void {
    this.texture.resize(width, height, 0.5);
  }

  destroy(): void {
    this.clear();
    this.scene.destroy();
    this.texture.destroy(true);
  }
}
