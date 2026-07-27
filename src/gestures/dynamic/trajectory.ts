import { Landmark, HandFrame } from "../../types";
import { distance } from "../../utils/geometry";

export type Direction = "left" | "right" | "up" | "down";

export interface Trajectory {
  /** Net movement from first frame to last frame in the buffer window. */
  displacement: { x: number; y: number; z: number };
  /** Straight-line distance covered (first frame -> last frame). */
  netDistance: number;
  /** Time elapsed across the buffer window, in ms. */
  durationMs: number;
  /** netDistance per second — how fast the net movement happened. */
  speed: number;
  /** Whichever axis had the larger net movement: horizontal or vertical. */
  direction: Direction;
  /**
   * netDistance / pathLength, where pathLength is the sum of all frame-to-frame
   * movements. A value near 1.0 means the hand moved in a straight line
   * (a real swipe). A low value means the hand covered the same net distance
   * via a wavy, back-and-forth, or jittery path (hand repositioning, not a
   * gesture) — this is what separates "Fast movement -> Swipe" from
   * "Slow/erratic movement -> repositioning" mentioned in the original spec.
   */
  straightness: number;
}

/**
 * Reference point tracked across frames. We use the wrist (landmark 0)
 * rather than a fingertip because it's the most stable point on the hand —
 * it doesn't move when fingers curl/extend independently of an intentional
 * hand-level swipe motion.
 */
function referencePoint(frame: HandFrame): Landmark {
  return frame.landmarks[0];
}

function pathLength(frames: readonly HandFrame[]): number {
  let total = 0;
  for (let i = 1; i < frames.length; i++) {
    total += distance(referencePoint(frames[i - 1]), referencePoint(frames[i]));
  }
  return total;
}

/**
 * Computes trajectory stats across the full frame buffer window.
 * Returns null if there isn't enough data yet (need at least 2 frames,
 * and non-zero elapsed time to compute a meaningful speed).
 */
export function computeTrajectory(frames: readonly HandFrame[]): Trajectory | null {
  if (frames.length < 2) return null;

  const first = referencePoint(frames[0]);
  const last = referencePoint(frames[frames.length - 1]);
  const durationMs = frames[frames.length - 1].timestamp - frames[0].timestamp;
  if (durationMs <= 0) return null;

  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const dz = last.z - first.z;
  const netDistance = distance(first, last);

  // Overall average speed
  const overallSpeed = netDistance / (durationMs / 1000);

  // Burst speed over active motion window (last 250ms) to detect swipes preceded by stationary holds
  let burstSpeed = overallSpeed;
  if (frames.length >= 3) {
    const recentWindowMs = 250;
    const lastTimestamp = frames[frames.length - 1].timestamp;
    let burstStartIdx = frames.length - 1;
    while (burstStartIdx > 0 && (lastTimestamp - frames[burstStartIdx].timestamp) < recentWindowMs) {
      burstStartIdx--;
    }
    const burstFirst = referencePoint(frames[burstStartIdx]);
    const burstDt = (lastTimestamp - frames[burstStartIdx].timestamp) / 1000;
    if (burstDt > 0) {
      const burstDist = distance(burstFirst, last);
      burstSpeed = burstDist / burstDt;
    }
  }

  const speed = Math.max(overallSpeed, burstSpeed);

  const direction: Direction =
    Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";

  const total = pathLength(frames);
  const straightness = total > 0 ? netDistance / total : 0;

  return { displacement: { x: dx, y: dy, z: dz }, netDistance, durationMs, speed, direction, straightness };
}
