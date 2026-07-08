import { HandFrame } from "../../types";

/**
 * Keeps a rolling history of HandFrames within a fixed time window,
 * automatically evicting frames older than that window as new ones arrive.
 *
 * This is the foundation dynamic gestures need that static gestures don't:
 * a single frame can't tell you a swipe happened, only a *sequence* can.
 */
export class FrameBuffer {
  private frames: HandFrame[] = [];

  /** windowMs: how far back in time to retain frames (default 600ms). */
  constructor(private windowMs: number = 600) {}

  push(frame: HandFrame): void {
    this.frames.push(frame);
    this.evictOlderThan(frame.timestamp);
  }

  private evictOlderThan(now: number): void {
    while (this.frames.length > 0 && now - this.frames[0].timestamp > this.windowMs) {
      this.frames.shift();
    }
  }

  getFrames(): readonly HandFrame[] {
    return this.frames;
  }

  /** Wipes the buffer. Used after a gesture fires, so the next swipe needs fresh motion. */
  clear(): void {
    this.frames = [];
  }

  get durationMs(): number {
    if (this.frames.length < 2) return 0;
    return this.frames[this.frames.length - 1].timestamp - this.frames[0].timestamp;
  }
}
