import { HandFrame, LANDMARK } from "../../types";
import { computeTrajectory, Trajectory } from "./trajectory";
import { Vec3 } from "../../utils/vectorMath";

/**
 * Extends the base Trajectory with hand-relative forward axis data.
 * The forward axis is the wrist → middle-MCP vector of the hand,
 * making direction evaluation independent of screen-space orientation.
 */
export interface HandRelativeTrajectory extends Trajectory {
  /**
   * Signed displacement projected onto the hand's forward axis.
   * Positive = forward (in the direction of wrist → middle-MCP).
   * Negative = backward (hand is retracting).
   */
  forwardTravel: number;

  /**
   * The hand's forward unit vector (wrist → middle-MCP) computed from
   * the first frame in the window, used as a stable reference axis.
   */
  forwardAxis: Vec3;
}

/**
 * Computes the hand's forward unit vector from a single frame.
 * The "forward" direction is defined as wrist → middle-finger-MCP,
 * which represents the axis the palm points along — this is stable
 * regardless of hand rotation in VR/XR contexts.
 */
function computeForwardAxis(frame: HandFrame): Vec3 | null {
  const wrist = frame.landmarks[LANDMARK.WRIST];
  const middleMcp = frame.landmarks[LANDMARK.MIDDLE_MCP];

  const dx = middleMcp.x - wrist.x;
  const dy = middleMcp.y - wrist.y;
  const dz = middleMcp.z - wrist.z;
  const mag = Math.sqrt(dx * dx + dy * dy + dz * dz);

  if (mag === 0) return null;

  return { x: dx / mag, y: dy / mag, z: dz / mag };
}

/**
 * Computes trajectory stats with an added hand-relative forward travel
 * measurement. This wraps the existing `computeTrajectory` and adds
 * a projection of the net displacement onto the hand's own forward axis.
 *
 * The forward axis is taken from the **first frame** in the window,
 * providing a stable reference for the entire trajectory evaluation.
 * This makes the direction check work regardless of how the hand is
 * oriented in VR — "forward" is always along the hand's own axis.
 *
 * @param frames  Array of HandFrames to analyze
 * @returns HandRelativeTrajectory or null if insufficient data
 */
export function computeHandRelativeTrajectory(
  frames: readonly HandFrame[],
): HandRelativeTrajectory | null {
  if (frames.length < 2) return null;

  // Get base screen-space trajectory
  const base = computeTrajectory(frames);
  if (!base) return null;

  // Compute forward axis from the first frame
  const forwardAxis = computeForwardAxis(frames[0]);
  if (!forwardAxis) return null;

  // Project the net displacement onto the forward axis (dot product)
  const forwardTravel =
    base.displacement.x * forwardAxis.x +
    base.displacement.y * forwardAxis.y +
    base.displacement.z * forwardAxis.z;

  return {
    ...base,
    forwardTravel,
    forwardAxis,
  };
}
