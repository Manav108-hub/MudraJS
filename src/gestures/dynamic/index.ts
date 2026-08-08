import { HandFrame, DynamicGestureName, StaticGestureName } from "../../types";
import { FrameBuffer } from "./frameBuffer";
import { defaultRegistry } from "../../registry/GestureRegistry";
import "../builtins";
import { computeTrajectory } from "./trajectory";

export { FrameBuffer } from "./frameBuffer";
export { computeTrajectory } from "./trajectory";
export type { Trajectory, Direction } from "./trajectory";

export interface DynamicEngineResult {
  gesture: DynamicGestureName;
  direction?: "left" | "right" | "up" | "down";
  straightness?: number;
  speed?: number;
}

/**
 * Stateful engine for dynamic gesture recognition.
 * Manages rolling frame buffer history and cooldown timer.
 */
export class DynamicGestureEngine {
  private buffer: FrameBuffer;
  private lastFiredTimestamp = 0;
  private lastGrip: StaticGestureName | null = null;

  constructor(
    bufferWindowMs: number = 600,
    private cooldownMs: number = 700,
  ) {
    this.buffer = new FrameBuffer(bufferWindowMs);
  }

  processFrame(frame: HandFrame, currentGrip?: StaticGestureName | null): DynamicEngineResult[] {
    const normalizedGrip = currentGrip ?? null;
    if (this.lastGrip != null && normalizedGrip != null && normalizedGrip !== this.lastGrip) {
      this.buffer.clear();
    }
    this.lastGrip = normalizedGrip;

    this.buffer.push(frame);
    const results: DynamicEngineResult[] = [];

    if (frame.timestamp - this.lastFiredTimestamp >= this.cooldownMs) {
      const trajectory = computeTrajectory(this.buffer.getFrames());
      if (trajectory) {
        for (const [name, config] of defaultRegistry.getAllDynamicGestures()) {
          const res = config.evaluate(trajectory, this.buffer);
          if (res.detected) {
            this.lastFiredTimestamp = frame.timestamp;
            this.buffer.clear();
            results.push({ gesture: name as DynamicGestureName });
            return results;
          }
        }
      }
    }

    return results;
  }

  /** Expose the internal frame buffer for two-hand gesture evaluation. */
  getFrameBuffer(): FrameBuffer {
    return this.buffer;
  }

  reset(): void {
    this.buffer.clear();
    this.lastFiredTimestamp = 0;
  }
}
