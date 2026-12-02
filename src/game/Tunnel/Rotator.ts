import { CONFIG, type FaceIndex } from '../../config';
import { easeOutCubic } from '../../util/math';

export class TunnelRotator {
  private angle = 0;
  private from = 0;
  private to = 0;
  private elapsed = 0;
  private duration: number = CONFIG.camera.rotateDuration;
  private active = false;

  currentFace: FaceIndex = 0;

  reset(face: FaceIndex = 0, angle = 0): void {
    this.angle = angle;
    this.from = angle;
    this.to = angle;
    this.elapsed = 0;
    this.active = false;
    this.currentFace = face;
  }

  startRotation(targetFace: FaceIndex, deltaAngle: number): void {
    this.from = this.angle;
    // 从上次目标面增减 90°，中途反向才会准确返回原面。
    this.to += deltaAngle;
    this.elapsed = 0;
    this.duration = CONFIG.camera.rotateDuration * Math.abs(this.to - this.from) / (Math.PI / 2);
    this.active = this.duration > 1e-6;
    this.currentFace = targetFace;
    if (!this.active) this.angle = this.to;
  }

  update(dt: number): void {
    if (!this.active) return;
    this.elapsed += dt;
    const t = Math.min(1, this.elapsed / this.duration);
    const e = easeOutCubic(t);
    this.angle = this.from + (this.to - this.from) * e;
    if (t >= 1) {
      this.active = false;
      const quarter = Math.PI / 2;
      this.angle = Math.round(this.to / quarter) * quarter;
    }
  }

  isActive(): boolean {
    return this.active;
  }

  getAngle(): number {
    return this.angle;
  }
}
