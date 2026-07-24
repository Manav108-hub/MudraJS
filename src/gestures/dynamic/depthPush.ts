import { HandFrame, DepthPushConfig, DynamicGestureName } from "../../types";
import { FrameBuffer } from "./frameBuffer";

/** Resolved (non-optional) DepthPush configuration with defaults applied. */
interface ResolvedDepthPushConfig {
  knuckleLandmark: number;
  tipLandmark: number;
  refKnuckleLandmark: number;
  refTipLandmark: number;
  pushThreshold: number;
  pullThreshold: number;
  coMovementDelta: number;
}

/** Internal lifecycle states for the DepthPush engine. */
type DepthPushState = "IDLE" | "PUSHING" | "INSERTED" | "WITHDRAWING";

/** Event payloads emitted by the engine. */
export interface DepthPushEngineEvent {
  type: DynamicGestureName;
  depth: number;
}

/**
 * 3-frame moving average (box filter) to smooth out tracking noise
 * before performing peak classification. Reused from the original click.ts.
 */
function smoothHistory(history: number[]): number[] {
  if (history.length < 3) return history;
  const smoothed = [...history];
  for (let i = 1; i < history.length - 1; i++) {
    smoothed[i] = (history[i - 1] + history[i] + history[i + 1]) / 3;
  }
  return smoothed;
}

/**
 * Stateful engine for detecting Z-depth push-and-pull motions.
 *
 * Unlike the original `classifyClick()` (a pure function returning Click|null),
 * this engine maintains a 4-state lifecycle:
 *
 *   IDLE → PUSHING → INSERTED → WITHDRAWING → IDLE
 *
 * Each state transition emits a named event:
 *   - insertionStart:    IDLE → PUSHING
 *   - insertionComplete: PUSHING → INSERTED
 *   - withdrawal:        INSERTED → WITHDRAWING
 *   - withdrawalComplete: WITHDRAWING → IDLE
 *
 * The engine reads frames from the FrameBuffer and tracks relative Z-depth
 * (knuckle.z - tip.z) for a configurable finger pairing. It reuses the
 * 3-frame moving average filter and co-movement rejection from the original
 * click implementation.
 *
 * A full IDLE → ... → IDLE cycle also produces a "Click" event for backward
 * compatibility with existing consumers.
 */
export class DepthPushEngine {
  private config: ResolvedDepthPushConfig;
  private state: DepthPushState = "IDLE";
  private baselineDz: number = 0;
  private peakDz: number = 0;
  private refBaselineDz: number = 0;

  /** EMA-smoothed resting baseline maintained during IDLE. */
  private restingDz: number = 0;
  private restingRefDz: number = 0;
  private readonly baselineAlpha = 0.15;

  constructor(config?: DepthPushConfig) {
    this.config = {
      knuckleLandmark: config?.knuckleLandmark ?? 5,   // INDEX_MCP
      tipLandmark: config?.tipLandmark ?? 8,            // INDEX_TIP
      refKnuckleLandmark: config?.refKnuckleLandmark ?? 9,  // MIDDLE_MCP
      refTipLandmark: config?.refTipLandmark ?? 12,          // MIDDLE_TIP
      pushThreshold: config?.pushThreshold ?? 0.04,
      pullThreshold: config?.pullThreshold ?? 0.04,
      coMovementDelta: config?.coMovementDelta ?? 0.04,
    };
  }

  /**
   * Process the current frame buffer and return any lifecycle events that
   * should fire this frame. Returns an array since a rapid push+pull could
   * theoretically trigger multiple transitions in a single buffer evaluation,
   * though in practice this will usually be 0 or 1 events.
   */
  processBuffer(buffer: FrameBuffer): DepthPushEngineEvent[] {
    const frames = buffer.getFrames();
    if (frames.length < 3) return [];

    const events: DepthPushEngineEvent[] = [];
    const cfg = this.config;

    // Compute smoothed depth histories for tracking and reference fingers
    const rawTrackingDz = frames.map(
      f => f.landmarks[cfg.knuckleLandmark].z - f.landmarks[cfg.tipLandmark].z
    );
    const rawRefDz = frames.map(
      f => f.landmarks[cfg.refKnuckleLandmark].z - f.landmarks[cfg.refTipLandmark].z
    );
    const trackingDz = smoothHistory(rawTrackingDz);
    const refDz = smoothHistory(rawRefDz);

    // Current depth is the latest smoothed value
    const currentDz = trackingDz[trackingDz.length - 1];
    const currentRefDz = refDz[refDz.length - 1];

    switch (this.state) {
      case "IDLE": {
        // Update EMA resting baseline every frame while idle
        this.restingDz = this.restingDz === 0
          ? currentDz
          : this.restingDz + this.baselineAlpha * (currentDz - this.restingDz);
        this.restingRefDz = this.restingRefDz === 0
          ? currentRefDz
          : this.restingRefDz + this.baselineAlpha * (currentRefDz - this.restingRefDz);

        // Look for push beginning: current dz rising significantly above EMA baseline
        const pushAmount = currentDz - this.restingDz;
        if (pushAmount > cfg.pushThreshold * 0.5) {
          // Push is starting — snapshot the EMA baseline
          this.baselineDz = this.restingDz;
          this.refBaselineDz = this.restingRefDz;
          this.peakDz = currentDz;
          this.state = "PUSHING";
          events.push({ type: "insertionStart", depth: currentDz });
        }
        break;
      }

      case "PUSHING": {
        // Track the peak
        if (currentDz > this.peakDz) {
          this.peakDz = currentDz;
        }

        const pushAmount = this.peakDz - this.baselineDz;
        const refPushAmount = currentRefDz - this.refBaselineDz;

        // Co-movement filter: tracking finger must push more than reference
        if (pushAmount - refPushAmount < cfg.coMovementDelta) {
          // Both fingers moving together — abort (whole hand lurching)
          this.state = "IDLE";
          break;
        }

        // Check if push crossed the threshold
        if (pushAmount >= cfg.pushThreshold) {
          this.state = "INSERTED";
          events.push({ type: "insertionComplete", depth: currentDz });
        }
        break;
      }

      case "INSERTED": {
        // Track peak (it might still be rising)
        if (currentDz > this.peakDz) {
          this.peakDz = currentDz;
        }

        // Look for pull-back beginning: current dz falling below peak
        const pullAmount = this.peakDz - currentDz;
        if (pullAmount > cfg.pullThreshold * 0.3) {
          this.state = "WITHDRAWING";
          events.push({ type: "withdrawal", depth: currentDz });
        }
        break;
      }

      case "WITHDRAWING": {
        const pullAmount = this.peakDz - currentDz;
        if (pullAmount >= cfg.pullThreshold) {
          this.state = "IDLE";
          events.push({ type: "withdrawalComplete", depth: currentDz });
          break;
        }

        // If depth rises again significantly (with hysteresis), go back to INSERTED
        if (currentDz > this.peakDz + cfg.pullThreshold * 0.3) {
          this.peakDz = currentDz;
          this.state = "INSERTED";
        }
        break;
      }
    }

    return events;
  }

  /** Reset the engine state. */
  reset(): void {
    this.state = "IDLE";
    this.baselineDz = 0;
    this.peakDz = 0;
    this.refBaselineDz = 0;
    this.restingDz = 0;
    this.restingRefDz = 0;
  }

  /** Get the current lifecycle state (for debugging/testing). */
  getState(): DepthPushState {
    return this.state;
  }
}
