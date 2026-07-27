import { HandFrame, DynamicGestureName, StrokeConfig, StaticGestureName } from "../../types";
import { FrameBuffer } from "./frameBuffer";
import { DynamicGestureStateMachine } from "./stateMachine";
import { classifyStroke, resolveStrokeConfig, StrokeResult } from "./stroke";
import { StaticGestureTemplate } from "../static/templates";
import { defaultRegistry } from "../../registry/GestureRegistry";
import "../builtins";
import { computeTrajectory } from "./trajectory";

export { FrameBuffer } from "./frameBuffer";
export { computeTrajectory } from "./trajectory";
export type { Trajectory, Direction } from "./trajectory";
export type { StrokeResult } from "./stroke";

/**
 * Result from dynamic engine processing — can be a simple gesture name
 * (for Swipe/Click) or a Stroke event (with trajectory data).
 */
export interface DynamicEngineResult {
  gesture: DynamicGestureName;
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
 * The engine runs dynamic gestures in order:
 * 1. Registered dynamic gestures (SwipeLeft/SwipeRight/Click) — trajectory & buffer based
 * 2. Stroke — grip-gated lateral motion (requires a specific static grip held throughout)
 */
export class DynamicGestureEngine {
  private buffer: FrameBuffer;
  private stateMachine: DynamicGestureStateMachine;
  private strokeConfig?: ReturnType<typeof resolveStrokeConfig>;
  private customTemplates?: StaticGestureTemplate[];
  /** Tracks the previous static grip to detect posture transitions. */
  private lastGrip: StaticGestureName | null = null;

  constructor(
    bufferWindowMs: number = 600,
    cooldownMs: number = 700,
    strokeConfig?: StrokeConfig,
    customTemplates?: StaticGestureTemplate[],
  ) {
    this.buffer = new FrameBuffer(bufferWindowMs);
    this.stateMachine = new DynamicGestureStateMachine(cooldownMs);
    this.strokeConfig = strokeConfig ? resolveStrokeConfig(strokeConfig) : undefined;
    this.customTemplates = customTemplates;
  }

  /**
   * Feed one new frame in. Returns all dynamic gesture results that fired
   * this frame.
   */
  processFrame(frame: HandFrame, currentGrip?: StaticGestureName | null): DynamicEngineResult[] {
    // Detect posture transitions: if transitioning between two distinct active grips (e.g. OpenPalm -> Fist), flush frame buffer
    const normalizedGrip = currentGrip ?? null;
    if (this.lastGrip != null && normalizedGrip != null && normalizedGrip !== this.lastGrip) {
      this.buffer.clear();
    }
    this.lastGrip = normalizedGrip;

    this.buffer.push(frame);
    const results: DynamicEngineResult[] = [];

    // 1. Dynamic gestures from GestureRegistry (shared cooldown)
    if (this.stateMachine.canFire(frame.timestamp)) {
      const trajectory = computeTrajectory(this.buffer.getFrames());
      if (trajectory) {
        for (const [name, config] of defaultRegistry.getAllDynamicGestures()) {
          const res = config.evaluate(trajectory, this.buffer);
          if (res.detected) {
            this.stateMachine.markFired(frame.timestamp);
            this.buffer.clear();
            results.push({ gesture: name as DynamicGestureName });
            return results;
          }
        }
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

    return results;
  }

  /** Resets all internal state — useful when hand tracking is lost and reacquired. */
  reset(): void {
    this.buffer.clear();
  }
}
