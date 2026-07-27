import { GestureResult, Landmark } from "../../types";
import { TwoHandBuffer } from "./twoHandBuffer";

/** Distance helper between two 3D landmarks. */
function distance(a: Landmark, b: Landmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** Computes palm center from wrist (0), index MCP (5), and pinky MCP (17). */
function getPalmCenter(landmarks: Landmark[]): Landmark {
  return {
    x: (landmarks[0].x + landmarks[5].x + landmarks[17].x) / 3,
    y: (landmarks[0].y + landmarks[5].y + landmarks[17].y) / 3,
    z: (landmarks[0].z + landmarks[5].z + landmarks[17].z) / 3,
  };
}

/**
 * Evaluates a TwoHandBuffer for a Clap gesture (hands rapidly closing together).
 */
export function evaluateClap(buffer: TwoHandBuffer): GestureResult {
  const frames = buffer.getFrames();
  const valid = frames.filter((f) => f.left && f.right && f.left.landmarks.length >= 21 && f.right.landmarks.length >= 21);
  if (valid.length < 3) return { detected: false, confidence: 0 };

  const first = valid[0];
  const last = valid[valid.length - 1];

  const firstDist = distance(
    getPalmCenter(first.left!.landmarks),
    getPalmCenter(first.right!.landmarks)
  );
  const lastDist = distance(
    getPalmCenter(last.left!.landmarks),
    getPalmCenter(last.right!.landmarks)
  );
  const delta = firstDist - lastDist;

  // Clap: Hands start separated (>= 0.24) and close rapidly (<= 0.18, delta >= 0.10)
  if (firstDist >= 0.24 && lastDist <= 0.18 && delta >= 0.10) {
    const confidence = Math.min(1.0, 0.7 + delta * 1.5);
    return { detected: true, confidence: Math.round(confidence * 100) / 100 };
  }

  return { detected: false, confidence: 0 };
}

/**
 * Evaluates a TwoHandBuffer for a Stretch gesture (both hands moving apart from center).
 */
export function evaluateStretch(buffer: TwoHandBuffer): GestureResult {
  const frames = buffer.getFrames();
  const valid = frames.filter((f) => f.left && f.right && f.left.landmarks.length >= 21 && f.right.landmarks.length >= 21);
  if (valid.length < 3) return { detected: false, confidence: 0 };

  const first = valid[0];
  const last = valid[valid.length - 1];

  const firstDist = distance(
    getPalmCenter(first.left!.landmarks),
    getPalmCenter(first.right!.landmarks)
  );
  const lastDist = distance(
    getPalmCenter(last.left!.landmarks),
    getPalmCenter(last.right!.landmarks)
  );
  const delta = lastDist - firstDist;

  // Stretch: Hands start close (<= 0.28) and separate outwards (>= 0.36, delta >= 0.10)
  if (firstDist <= 0.28 && lastDist >= 0.36 && delta >= 0.10) {
    const confidence = Math.min(1.0, 0.7 + delta * 1.2);
    return { detected: true, confidence: Math.round(confidence * 100) / 100 };
  }

  return { detected: false, confidence: 0 };
}

/**
 * Evaluates a TwoHandBuffer for a Compress gesture (both hands moving toward center).
 */
export function evaluateCompress(buffer: TwoHandBuffer): GestureResult {
  const frames = buffer.getFrames();
  const valid = frames.filter((f) => f.left && f.right && f.left.landmarks.length >= 21 && f.right.landmarks.length >= 21);
  if (valid.length < 3) return { detected: false, confidence: 0 };

  const first = valid[0];
  const last = valid[valid.length - 1];

  const firstDist = distance(
    getPalmCenter(first.left!.landmarks),
    getPalmCenter(first.right!.landmarks)
  );
  const lastDist = distance(
    getPalmCenter(last.left!.landmarks),
    getPalmCenter(last.right!.landmarks)
  );
  const delta = firstDist - lastDist;

  // Compress: Hands start apart (>= 0.36) and move inward (<= 0.26, delta >= 0.10)
  if (firstDist >= 0.36 && lastDist <= 0.26 && delta >= 0.10) {
    const confidence = Math.min(1.0, 0.7 + delta * 1.2);
    return { detected: true, confidence: Math.round(confidence * 100) / 100 };
  }

  return { detected: false, confidence: 0 };
}
