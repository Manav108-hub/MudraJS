import { HandFrame, SyringeInsertionConfig } from "../../types";
import { isPrecisionGrip } from "../static/isPrecisionGrip";
import { computeHandRelativeTrajectory } from "./handRelativeTrajectory";
import { FrameBuffer } from "./frameBuffer";

// ── Resolved config with defaults ──────────────────────────────────────

interface ResolvedSyringeConfig {
  gripHoldFrames: number;
  maxInsertionDepth: number;
  minStraightness: number;
  minSpeed: number;
  maxSpeed: number;
}

function resolveConfig(config?: SyringeInsertionConfig): ResolvedSyringeConfig {
  return {
    gripHoldFrames: config?.gripHoldFrames ?? 5,
    maxInsertionDepth: config?.maxInsertionDepth ?? 0.30,
    minStraightness: config?.minStraightness ?? 0.85,
    minSpeed: config?.minSpeed ?? 0.15,
    maxSpeed: config?.maxSpeed ?? 1.2,
  };
}

// ── Callbacks ──────────────────────────────────────────────────────────

/** Callbacks for SyringeInsertion lifecycle events. */
export interface SyringeInsertionCallbacks {
  /** Fires every frame during TRACKING with normalized progress (0–1). */
  onProgress: (progress: number) => void;
  /** Fires once when progress reaches 1.0. */
  onComplete: () => void;
  /** Fires when insertion is cancelled for any reason. */
  onCancel: (reason: "gripLost" | "reversal" | "jitter" | "tooFast" | "tooSlow") => void;
}

// ── State machine ──────────────────────────────────────────────────────

/**
 * Internal lifecycle states.
 *
 *   IDLE → GRIP_HELD → TRACKING → COMPLETE
 *                         ↓
 *                      CANCELLED → IDLE (auto-reset)
 */
type SyringeState = "IDLE" | "GRIP_HELD" | "TRACKING" | "COMPLETE" | "CANCELLED";

/**
 * Reversal tolerance — how much negative (backward) forward travel we allow
 * within a single frame-to-frame step before cancelling. Small negative
 * deltas from tracking noise are tolerated; significant reversals are not.
 */
const REVERSAL_TOLERANCE = -0.005;

/**
 * Self-contained state machine for the Syringe Insertion gesture.
 *
 * Unlike the swipe state machine (fire-once-and-cooldown), this engine:
 * - Only starts tracking once isPrecisionGrip has held true for N consecutive frames
 * - Tracks cumulative forward travel distance while the grip is sustained
 * - Exposes continuous progress (0–1) via an onProgress callback
 * - Fires onCancel if the grip breaks, hand reverses, motion is jittery, or speed is out of band
 * - Fires onComplete when progress reaches 1.0
 *
 * The engine owns its own FrameBuffer and does not share state with the
 * core DynamicGestureEngine — it can be added or removed without touching
 * any existing engine files.
 */
export class SyringeInsertionStateMachine {
  private config: ResolvedSyringeConfig;
  private callbacks: SyringeInsertionCallbacks;
  private buffer: FrameBuffer;

  private state: SyringeState = "IDLE";
  private consecutiveGripFrames: number = 0;
  private cumulativeForwardTravel: number = 0;

  /** Snapshot of the last frame's wrist position for incremental travel tracking. */
  private lastFrame: HandFrame | null = null;

  constructor(
    config?: SyringeInsertionConfig,
    callbacks?: Partial<SyringeInsertionCallbacks>,
  ) {
    this.config = resolveConfig(config);
    this.callbacks = {
      onProgress: callbacks?.onProgress ?? (() => {}),
      onComplete: callbacks?.onComplete ?? (() => {}),
      onCancel: callbacks?.onCancel ?? (() => {}),
    };
    // Buffer window sized generously — we only need a few frames for trajectory,
    // but keep more for smoothing/straightness calculation
    this.buffer = new FrameBuffer(1000);
  }

  /**
   * Feed one new frame. The engine runs the full state machine logic
   * and calls the appropriate callbacks.
   */
  processFrame(frame: HandFrame): void {
    const gripActive = isPrecisionGrip(frame.landmarks);

    switch (this.state) {
      case "IDLE":
        this.handleIdle(frame, gripActive);
        break;
      case "GRIP_HELD":
        this.handleGripHeld(frame, gripActive);
        break;
      case "TRACKING":
        this.handleTracking(frame, gripActive);
        break;
      case "COMPLETE":
      case "CANCELLED":
        // Auto-reset to IDLE
        this.reset();
        this.handleIdle(frame, gripActive);
        break;
    }
  }

  /** Get the current state (for debugging/testing). */
  getState(): SyringeState {
    return this.state;
  }

  /** Get the current progress (0–1). */
  getProgress(): number {
    return Math.min(1.0, this.cumulativeForwardTravel / this.config.maxInsertionDepth);
  }

  /** Reset all internal state. */
  reset(): void {
    this.state = "IDLE";
    this.consecutiveGripFrames = 0;
    this.cumulativeForwardTravel = 0;
    this.lastFrame = null;
    this.buffer.clear();
  }

  // ── State handlers ──────────────────────────────────────────────────

  private handleIdle(frame: HandFrame, gripActive: boolean): void {
    if (gripActive) {
      this.consecutiveGripFrames++;
      if (this.consecutiveGripFrames >= this.config.gripHoldFrames) {
        // Grip held long enough — transition to GRIP_HELD
        this.state = "GRIP_HELD";
        this.buffer.clear();
        this.buffer.push(frame);
        this.lastFrame = frame;
      }
    } else {
      this.consecutiveGripFrames = 0;
    }
  }

  private handleGripHeld(frame: HandFrame, gripActive: boolean): void {
    if (!gripActive) {
      // Grip broke during the hold phase — back to IDLE
      this.cancel("gripLost");
      return;
    }

    this.buffer.push(frame);
    this.lastFrame = frame;

    // Check if there's enough forward motion to start tracking
    const frames = this.buffer.getFrames();
    if (frames.length < 3) return;

    const trajectory = computeHandRelativeTrajectory(frames);
    if (!trajectory) return;

    // Forward motion detected — start tracking
    if (trajectory.forwardTravel > 0.005) {
      this.state = "TRACKING";
      this.cumulativeForwardTravel = trajectory.forwardTravel;

      const progress = this.getProgress();
      this.callbacks.onProgress(progress);

      if (progress >= 1.0) {
        this.state = "COMPLETE";
        this.callbacks.onComplete();
      }
    }
  }

  private handleTracking(frame: HandFrame, gripActive: boolean): void {
    // 1. Grip gate — must remain active
    if (!gripActive) {
      this.cancel("gripLost");
      return;
    }

    this.buffer.push(frame);

    // 2. Per-frame reversal check — must happen BEFORE full-buffer straightness
    //    because a reversal naturally tanks the buffer's straightness metric.
    if (this.lastFrame) {
      const incrementalTrajectory = computeHandRelativeTrajectory([this.lastFrame, frame]);
      if (incrementalTrajectory) {
        const delta = incrementalTrajectory.forwardTravel;

        // Significant backward motion → cancel with explicit "reversal" reason
        if (delta < REVERSAL_TOLERANCE) {
          this.cancel("reversal");
          return;
        }

        // Accumulate forward travel (only positive deltas contribute)
        if (delta > 0) {
          this.cumulativeForwardTravel += delta;
        }
      }
    }

    this.lastFrame = frame;

    // 3. Compute trajectory stats from the full recent window
    const frames = this.buffer.getFrames();
    if (frames.length < 2) return;

    const trajectory = computeHandRelativeTrajectory(frames);
    if (!trajectory) return;

    // 4. Speed check — must be within the configured band
    if (trajectory.speed < this.config.minSpeed) {
      this.cancel("tooSlow");
      return;
    }
    if (trajectory.speed > this.config.maxSpeed) {
      this.cancel("tooFast");
      return;
    }

    // 5. Straightness check — motion must be near-linear
    if (trajectory.straightness < this.config.minStraightness) {
      this.cancel("jitter");
      return;
    }

    // 6. Report progress
    const progress = this.getProgress();
    this.callbacks.onProgress(progress);

    // 7. Check for completion
    if (progress >= 1.0) {
      this.state = "COMPLETE";
      this.callbacks.onComplete();
    }
  }

  // ── Helpers ─────────────────────────────────────────────────────────

  private cancel(reason: "gripLost" | "reversal" | "jitter" | "tooFast" | "tooSlow"): void {
    this.state = "CANCELLED";
    this.callbacks.onCancel(reason);
    // Auto-reset after cancel so next frame starts fresh
    this.reset();
  }
}
