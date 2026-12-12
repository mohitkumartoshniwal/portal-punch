import {
  CanvasTexture,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
} from '@iwsdk/core';

const duration = 0.52;

export class PointEffect extends Sprite {
  private origin = new Vector3();
  private remaining = 0;

  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = 192;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.font = 'bold 100px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 11;
    ctx.strokeStyle = '#172317';
    ctx.fillStyle = '#e7ff9a';
    ctx.strokeText('+1', 96, 66);
    ctx.fillText('+1', 96, 66);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    super(
      new SpriteMaterial({
        map,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.name = 'Punch point';
    this.visible = false;
  }

  show(impact: Vector3) {
    this.origin.copy(impact);
    this.origin.y += 0.14;
    this.remaining = duration;
    this.advance(0);
  }

  advance(dt: number) {
    this.remaining = Math.max(0, this.remaining - dt);
    this.visible = this.remaining > 0;
    if (!this.visible) return;
    const progress = 1 - this.remaining / duration;
    const scale = 0.085 + 0.024 * Math.min(1, progress * 8);
    this.position.copy(this.origin);
    this.position.y += 0.14 * progress;
    this.scale.set(scale * 1.5, scale, 1);
    this.material.opacity = Math.min(1, (1 - progress) * 2.2);
  }

  hide() {
    this.remaining = 0;
    this.visible = false;
  }

  dispose() {
    this.material.map?.dispose();
    this.material.dispose();
  }
}
