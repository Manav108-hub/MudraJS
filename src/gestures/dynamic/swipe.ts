import { DynamicGestureName } from "../../types";
import { FrameBuffer } from "./frameBuffer";
import { computeTrajectory } from "./trajectory";

/** Minimum net distance (normalized 0-1 units, roughly % of frame width/height) to count as a swipe. */
const MIN_DISTANCE = 0.25;

/** Minimum speed (normalized units per second) — filters out slow, deliberate repositioning. */
const MIN_SPEED = 0.8;

/** Minimum straightness (0-1) — filters out jittery or back-and-forth motion with the same net distance. */
const MIN_STRAIGHTNESS = 0.75;

/**
 * Classifies the current buffer window as SwipeLeft, SwipeRight, or neither.
 *
 * A swipe must be: mostly horizontal, far enough, fast enough, AND straight
 * enough. All four conditions matter — e.g. a slow horizontal drift covers
 * distance but fails the speed check; a fast wiggle covers distance quickly
 * but fails the straightness check.
 *
 * NOTE ON LEFT/RIGHT AND MIRRORING: this operates on raw landmark x-coordinates,
 * which increase left-to-right in the camera's own frame of reference — NOT
 * the mirrored preview a front-facing camera demo shows the user. If the SDK
 * is used with a front camera (mirrored for the user), "left"/"right" here
 * will be reversed relative to what the user perceives on screen. The SDK
 * layer (Phase 4) should account for this when mapping to on-screen actions,
 * e.g. by flipping direction when the active camera is front-facing.
 */
export function classifySwipe(buffer: FrameBuffer): DynamicGestureName | null {
  const trajectory = computeTrajectory(buffer.getFrames());
  if (!trajectory) return null;

  if (trajectory.direction !== "left" && trajectory.direction !== "right") return null;
  if (trajectory.netDistance < MIN_DISTANCE) return null;
  if (trajectory.speed < MIN_SPEED) return null;
  if (trajectory.straightness < MIN_STRAIGHTNESS) return null;

  return trajectory.direction === "left" ? "SwipeLeft" : "SwipeRight";
}
