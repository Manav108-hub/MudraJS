/**
 * Enforces a cooldown period after a dynamic gesture fires, so a single
 * physical swipe doesn't emit the same event 10-20 times as MediaPipe
 * re-evaluates the (still-decaying) buffer on every subsequent frame.
 *
 * This is deliberately separate from FrameBuffer.clear() — clearing the
 * buffer prevents the *same trajectory data* from re-triggering, while the
 * cooldown prevents a *new* fast motion (e.g. the hand snapping back)
 * from immediately firing a second, unintended event right after the first.
 */
export class DynamicGestureStateMachine {
  private lastFiredAt: number | null = null;

  constructor(private cooldownMs: number = 700) {}

  canFire(now: number): boolean {
    if (this.lastFiredAt === null) return true;
    return now - this.lastFiredAt >= this.cooldownMs;
  }

  markFired(now: number): void {
    this.lastFiredAt = now;
  }
}
