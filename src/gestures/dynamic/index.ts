import { HandFrame, DynamicGestureName, DepthPushConfig, StrokeConfig } from "../../types";
import { FrameBuffer } from "./frameBuffer";
import { DynamicGestureStateMachine } from "./stateMachine";
import { classifySwipe } from "./swipe";
import { classifyClick } from "./click";
import { DepthPushEngine, DepthPushEngineEvent } from "./depthPush";
import { classifyStroke, resolveStrokeConfig, StrokeResult } from "./stroke";
import { StaticGestureTemplate } from "../static/templates";

export type { DynamicGestureName } from "../../types";
export { FrameBuffer } from "./frameBuffer";
export { computeTrajectory } from "./trajectory";
export type { Trajectory, Direction } from "./trajectory";
export { DepthPushEngine } from "./depthPush";
export type { DepthPushEngineEvent } from "./depthPush";
export type { StrokeResult } from "./stroke";

/**
 * Result from dynamic engine processing — can be a simple gesture name
 * (for Swipe/Click), a DepthPush lifecycle event (with depth data),
 * or a Stroke event (with trajectory data).
 */
export interface DynamicEngineResult {
  gesture: DynamicGestureName;
  depth?: number;
  /** Stroke-specific trajectory data */
  direction?: "left" | "right" | "up" | "down";
  straightness?: number;
  speed?: number;
}

/**
 * Stateful engine for dynamic gesture recognition.
 *
 * Unlike static gestures (pure functions — one frame in, one gesture out),
 * dynamic gestures need memory across frames. This class is the one place
 * that memory lives: a rolling buffer plus a cooldown timer.
 *
 * The engine runs four classifiers in order:
 * 1. Swipe (SwipeLeft/SwipeRight) — trajectory-based
 * 2. Click — legacy stateless A-shape detector (discrete)
 * 3. Stroke — grip-gated lateral motion (requires a specific static grip held throughout)
 * 4. DepthPush — stateful lifecycle engine (insertionStart → insertionComplete → withdrawal → withdrawalComplete)
 *
 * Swipe, Click, and Stroke use the shared cooldown state machine.
 * DepthPush runs independently (it has its own state machine).
 */
export class DynamicGestureEngine {
  private buffer: FrameBuffer;
  private stateMachine: DynamicGestureStateMachine;
  private depthPushEngine: DepthPushEngine;
  private depthPushEnabled: boolean;
  private strokeConfig?: ReturnType<typeof resolveStrokeConfig>;
  private customTemplates?: StaticGestureTemplate[];

  constructor(
    bufferWindowMs: number = 600,
    cooldownMs: number = 700,
    depthPushConfig?: DepthPushConfig,
    strokeConfig?: StrokeConfig,
    customTemplates?: StaticGestureTemplate[],
  ) {
    this.buffer = new FrameBuffer(bufferWindowMs);
    this.stateMachine = new DynamicGestureStateMachine(cooldownMs);
    this.depthPushEngine = new DepthPushEngine(depthPushConfig);
    this.depthPushEnabled = depthPushConfig !== undefined;
    this.strokeConfig = strokeConfig ? resolveStrokeConfig(strokeConfig) : undefined;
    this.customTemplates = customTemplates;
  }

  /**
   * Feed one new frame in. Returns all dynamic gesture results that fired
   * this frame. The array may contain:
   * - At most one Swipe, Click, or Stroke (mutually exclusive, uses cooldown)
   * - Zero or more DepthPush lifecycle events (independent of cooldown)
   */
  processFrame(frame: HandFrame): DynamicEngineResult[] {
    this.buffer.push(frame);
    const results: DynamicEngineResult[] = [];

    // 1. Swipe / Click / Stroke (shared cooldown)
    if (this.stateMachine.canFire(frame.timestamp)) {
      // Try Swipe and Click first (higher priority, well-established)
      const gesture = classifySwipe(this.buffer) || classifyClick(this.buffer);
      if (gesture) {
        this.stateMachine.markFired(frame.timestamp);
        this.buffer.clear();
        results.push({ gesture });
        return results;
      }

      // Try Stroke (lower priority, more constrained — runs after swipe/click)
      if (this.strokeConfig) {
        const strokeResult = classifyStroke(this.buffer, this.strokeConfig, this.customTemplates);
        if (strokeResult) {
          this.stateMachine.markFired(frame.timestamp);
          this.buffer.clear();
          results.push({
            gesture: strokeResult.type,
            direction: strokeResult.direction,
            straightness: strokeResult.straightness,
            speed: strokeResult.speed,
          });
          return results;
        }
      }
    }

    // 2. DepthPush lifecycle (independent of cooldown)
    if (this.depthPushEnabled) {
      const dpEvents = this.depthPushEngine.processBuffer(this.buffer);
      for (const ev of dpEvents) {
        results.push({ gesture: ev.type, depth: ev.depth });
      }
    }

    return results;
  }

  /** Resets all internal state — useful when hand tracking is lost and reacquired. */
  reset(): void {
    this.buffer.clear();
    this.depthPushEngine.reset();
  }
}
