import { HandFrame, DynamicGestureName } from "../../types";
import { FrameBuffer } from "./frameBuffer";
import { DynamicGestureStateMachine } from "./stateMachine";
import { classifySwipe } from "./swipe";
import { classifyClick } from "./click";

export type { DynamicGestureName } from "../../types";
export { FrameBuffer } from "./frameBuffer";
export { computeTrajectory } from "./trajectory";
export type { Trajectory, Direction } from "./trajectory";

/**
 * Stateful engine for dynamic gesture recognition.
 *
 * Unlike static gestures (pure functions — one frame in, one gesture out),
 * dynamic gestures need memory across frames. This class is the one place
 * that memory lives: a rolling buffer plus a cooldown timer. Phase 4's
 * GestureSDK will hold one instance of this per tracked hand and call
 * processFrame() once per incoming MediaPipe frame.
 */
export class DynamicGestureEngine {
  private buffer: FrameBuffer;
  private stateMachine: DynamicGestureStateMachine;

  constructor(bufferWindowMs: number = 600, cooldownMs: number = 700) {
    this.buffer = new FrameBuffer(bufferWindowMs);
    this.stateMachine = new DynamicGestureStateMachine(cooldownMs);
  }

  /**
   * Feed one new frame in. Returns the recognized gesture name if one just
   * fired this frame, or null otherwise (no gesture, or still in cooldown).
   */
  processFrame(frame: HandFrame): DynamicGestureName | null {
    if (!this.stateMachine.canFire(frame.timestamp)) {
      this.buffer.clear();
      return null;
    }

    this.buffer.push(frame);

    const gesture = classifySwipe(this.buffer) || classifyClick(this.buffer);
    if (gesture) {
      this.stateMachine.markFired(frame.timestamp);
      this.buffer.clear(); // require genuinely fresh motion before the next swipe/click can fire
      return gesture;
    }
    return null;
  }

  /** Resets all internal state — useful when hand tracking is lost and reacquired. */
  reset(): void {
    this.buffer.clear();
  }
}
