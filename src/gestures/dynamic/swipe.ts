import { DynamicGestureName, GestureResult } from "../../types";
import { FrameBuffer } from "./frameBuffer";
import { computeTrajectory, Trajectory } from "./trajectory";

/** Minimum net distance (normalized 0-1 units, roughly % of frame width/height) to count as a swipe. */
export const SWIPE_MIN_DISTANCE = 0.25;

/** Minimum speed (normalized units per second) — filters out slow, deliberate repositioning. */
export const SWIPE_MIN_SPEED = 0.8;

/** Minimum straightness (0-1) — filters out jittery or back-and-forth motion with the same net distance. */
export const SWIPE_MIN_STRAIGHTNESS = 0.75;

/** Evaluates a Trajectory against Swipe Left motion criteria. */
export function evaluateSwipeLeft(trajectory: Trajectory): GestureResult {
  if (
    trajectory.direction === "left" &&
    trajectory.netDistance >= SWIPE_MIN_DISTANCE &&
    trajectory.speed >= SWIPE_MIN_SPEED &&
    trajectory.straightness >= SWIPE_MIN_STRAIGHTNESS
  ) {
    const confidence = Math.min(
      1.0,
      trajectory.straightness * Math.min(1.5, trajectory.speed / SWIPE_MIN_SPEED),
    );
    return { detected: true, confidence: Math.round(confidence * 1000) / 1000 };
  }
  return { detected: false, confidence: 0 };
}

/** Evaluates a Trajectory against Swipe Right motion criteria. */
export function evaluateSwipeRight(trajectory: Trajectory): GestureResult {
  if (
    trajectory.direction === "right" &&
    trajectory.netDistance >= SWIPE_MIN_DISTANCE &&
    trajectory.speed >= SWIPE_MIN_SPEED &&
    trajectory.straightness >= SWIPE_MIN_STRAIGHTNESS
  ) {
    const confidence = Math.min(
      1.0,
      trajectory.straightness * Math.min(1.5, trajectory.speed / SWIPE_MIN_SPEED),
    );
    return { detected: true, confidence: Math.round(confidence * 1000) / 1000 };
  }
  return { detected: false, confidence: 0 };
}

/**
 * Legacy classifier helper — evaluates current frame buffer for SwipeLeft, SwipeRight, or null.
 */
export function classifySwipe(buffer: FrameBuffer): DynamicGestureName | null {
  const trajectory = computeTrajectory(buffer.getFrames());
  if (!trajectory) return null;

  if (evaluateSwipeLeft(trajectory).detected) return "SwipeLeft";
  if (evaluateSwipeRight(trajectory).detected) return "SwipeRight";

  return null;
}
