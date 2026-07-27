import { TwoHandFrame } from "../../types";

/**
 * A rolling frame buffer for TwoHandFrame objects.
 * Retains two-hand landmark frames within a specified time window (default: 600ms).
 */
export class TwoHandBuffer {
  private frames: TwoHandFrame[] = [];
  private readonly maxWindowMs: number;

  constructor(maxWindowMs: number = 600) {
    this.maxWindowMs = maxWindowMs;
  }

  /** Push a new TwoHandFrame into the buffer and prune old frames outside window. */
  push(frame: TwoHandFrame): void {
    this.frames.push(frame);
    const cutoff = frame.timestamp - this.maxWindowMs;
    while (this.frames.length > 0 && this.frames[0].timestamp < cutoff) {
      this.frames.shift();
    }
  }

  /** Returns all current TwoHandFrames in chronological order. */
  getFrames(): readonly TwoHandFrame[] {
    return this.frames;
  }

  /** Clear all frames from the buffer. */
  clear(): void {
    this.frames = [];
  }

  /** Number of frames currently in buffer. */
  get length(): number {
    return this.frames.length;
  }
}
