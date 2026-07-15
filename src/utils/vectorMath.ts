/**
 * 3D vector math utilities for gesture feature computation.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Computes the angle (in degrees) between two 3D vectors.
 * Returns 0 if either vector has zero length.
 */
export function angleBetweenVectors(a: Vec3, b: Vec3): number {
  const dotProduct = a.x * b.x + a.y * b.y + a.z * b.z;
  const magA = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
  const magB = Math.sqrt(b.x * b.x + b.y * b.y + b.z * b.z);

  if (magA === 0 || magB === 0) return 0;

  // Clamp to [-1, 1] to avoid NaN from floating point errors
  const cosAngle = Math.max(-1, Math.min(1, dotProduct / (magA * magB)));
  return Math.acos(cosAngle) * (180 / Math.PI);
}

/**
 * Computes the Euclidean distance between two 3D points.
 */
export function distance3D(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Subtracts vector b from vector a, returning a - b.
 */
export function subtract(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}
