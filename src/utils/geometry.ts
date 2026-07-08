import { Landmark } from "../types";

/** Euclidean distance between two landmarks, in 3D. */
export function distance(a: Landmark, b: Landmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Angle (in degrees) at point `b`, formed by segments b->a and b->c.
 * This is the standard way to measure "how bent" a joint is:
 * a straight finger has an angle near 180°, a fully curled joint
 * has an angle much smaller (closer to 30-60°).
 */
export function angleAt(a: Landmark, b: Landmark, c: Landmark): number {
  const v1 = { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
  const v2 = { x: c.x - b.x, y: c.y - b.y, z: c.z - b.z };

  const dot = v1.x * v2.x + v1.y * v2.y + v1.z * v2.z;
  const mag1 = Math.sqrt(v1.x ** 2 + v1.y ** 2 + v1.z ** 2);
  const mag2 = Math.sqrt(v2.x ** 2 + v2.y ** 2 + v2.z ** 2);

  if (mag1 === 0 || mag2 === 0) return 0;

  // Clamp to avoid NaN from floating point drift pushing cos slightly outside [-1, 1]
  const cos = Math.min(1, Math.max(-1, dot / (mag1 * mag2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * A scale-invariant reference distance for the hand, used to normalize thresholds
 * that would otherwise depend on how close the hand is to the camera.
 * Wrist-to-middle-MCP is a stable "palm size" proxy that doesn't change with finger pose.
 */
export function palmSize(landmarks: Landmark[]): number {
  return distance(landmarks[0], landmarks[9]); // WRIST -> MIDDLE_MCP
}
