import { TwoHandFrame, TwoHandGestureName } from "../../types";
import { TwoHandBuffer } from "./twoHandBuffer";
import { defaultRegistry } from "../../registry/GestureRegistry";
import { DynamicGestureStateMachine } from "./stateMachine";

/** Result returned by TwoHandEngine on each frame. */
export interface TwoHandEngineResult {
  gesture: TwoHandGestureName;
}

/**
 * Core engine for processing two-hand gesture evaluation.
 * Maintains a 600 ms TwoHandBuffer and evaluates all registered 2-hand gestures.
 */
export class TwoHandEngine {
  private buffer: TwoHandBuffer;
  private stateMachine: DynamicGestureStateMachine;
  private readonly cooldownMs: number;

  constructor(bufferWindowMs: number = 600, cooldownMs: number = 800) {
    this.cooldownMs = cooldownMs;
    this.buffer = new TwoHandBuffer(bufferWindowMs);
    this.stateMachine = new DynamicGestureStateMachine(cooldownMs);
  }

  /**
   * Push one TwoHandFrame and evaluate all registered two-hand gestures.
   */
  processFrame(frame: TwoHandFrame): TwoHandEngineResult[] {
    this.buffer.push(frame);
    const results: TwoHandEngineResult[] = [];

    if (this.stateMachine.canFire(frame.timestamp)) {
      for (const [name, config] of defaultRegistry.getAllTwoHandGestures()) {
        const res = config.evaluate(this.buffer);
        if (res.detected) {
          this.stateMachine.markFired(frame.timestamp);
          this.buffer.clear();
          results.push({ gesture: name as TwoHandGestureName });
          return results;
        }
      }
    }

    return results;
  }

  /** Reset internal buffer and state machine cooldown. */
  reset(): void {
    this.buffer.clear();
    this.stateMachine = new DynamicGestureStateMachine(this.cooldownMs);
  }
}
