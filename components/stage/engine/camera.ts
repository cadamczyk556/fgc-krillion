// Camera: follows the action, punches in on big hits, and shakes. Real-time milliseconds,
// so it keeps moving through hitstop and slow motion.

export class Camera {
  x = 0;
  y = 0;
  zoom = 1;
  shakeX = 0;
  shakeY = 0;
  private targetZoom = 1;
  private zoomHold = 0;
  private shakeAmp = 0;

  /** Zoom in to `zoom` and hold it for `holdMs` before easing back out. */
  punch(zoom: number, holdMs: number): void {
    this.targetZoom = Math.max(this.targetZoom, zoom);
    this.zoomHold = Math.max(this.zoomHold, holdMs);
  }

  shake(power: number): void {
    this.shakeAmp = Math.max(this.shakeAmp, power);
  }

  reset(): void {
    this.targetZoom = 1;
    this.zoomHold = 0;
    this.shakeAmp = 0;
  }

  update(dtMs: number, focusX: number, focusY: number): void {
    this.zoomHold -= dtMs;
    if (this.zoomHold <= 0) this.targetZoom = 1;
    const follow = 1 - Math.exp(-dtMs / 140);
    // Only drift partway toward the action so the stage never swings wildly.
    this.x += (focusX * 0.6 - this.x) * follow;
    this.y += (focusY * 0.5 - this.y) * follow;
    this.zoom += (this.targetZoom - this.zoom) * (1 - Math.exp(-dtMs / (this.targetZoom > this.zoom ? 60 : 260)));
    this.shakeAmp *= Math.exp(-dtMs / 110);
    if (this.shakeAmp < 0.05) this.shakeAmp = 0;
    this.shakeX = (Math.random() * 2 - 1) * this.shakeAmp;
    this.shakeY = (Math.random() * 2 - 1) * this.shakeAmp * 0.6;
  }
}
