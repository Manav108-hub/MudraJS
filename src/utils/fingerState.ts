import { Landmark, LANDMARK } from "../types";
import { angleAt, distance, palmSize } from "./geometry";

/** Below this angle (degrees) at the PIP joint, a finger is considered curled. */
const CURL_ANGLE_THRESHOLD = 100;

/** Above this angle (degrees), a finger is considered fully extended/straight. */
const EXTEND_ANGLE_THRESHOLD = 160;

export type FingerName = "thumb" | "index" | "middle" | "ring" | "pinky";

/**
 * Whether a given (non-thumb) finger is extended, based on the angle at its
 * PIP joint (MCP -> PIP -> TIP). This is orientation-independent: it works
 * whether the hand is upright, sideways, or tilted toward the camera, unlike
 * a simple "is tip above knuckle in y" check.
 */
function isNonThumbFingerExtended(
  landmarks: Landmark[],
  mcpIdx: number,
  pipIdx: number,
  tipIdx: number
): boolean {
  const angle = angleAt(landmarks[mcpIdx], landmarks[pipIdx], landmarks[tipIdx]);
  return angle > EXTEND_ANGLE_THRESHOLD;
}

/**
 * The thumb doesn't bend the same way as other fingers (it has one fewer
 * joint segment orthogonal to the palm), so a PIP-angle check is unreliable.
 * Instead we use a distance-based check: an extended thumb's tip is far from
 * the palm (specifically from the index MCP), while a curled/tucked thumb's
 * tip sits close to the palm. Distance is normalized by palm size so this
 * works regardless of hand-to-camera distance.
 */
function isThumbExtended(landmarks: Landmark[]): boolean {
  const tip = landmarks[LANDMARK.THUMB_TIP];
  const indexMcp = landmarks[LANDMARK.INDEX_MCP];
  const size = palmSize(landmarks);
  if (size === 0) return false;

  const normalizedDist = distance(tip, indexMcp) / size;
  return normalizedDist > 0.65; // tuned empirically; revisit during Phase 2 testing
}

/** Returns true if the given finger is extended (straight), false if curled. */
export function isFingerExtended(landmarks: Landmark[], finger: FingerName): boolean {
  switch (finger) {
    case "thumb":
      return isThumbExtended(landmarks);
    case "index":
      return isNonThumbFingerExtended(
        landmarks,
        LANDMARK.INDEX_MCP,
        LANDMARK.INDEX_PIP,
        LANDMARK.INDEX_TIP
      );
    case "middle":
      return isNonThumbFingerExtended(
        landmarks,
        LANDMARK.MIDDLE_MCP,
        LANDMARK.MIDDLE_PIP,
        LANDMARK.MIDDLE_TIP
      );
    case "ring":
      return isNonThumbFingerExtended(
        landmarks,
        LANDMARK.RING_MCP,
        LANDMARK.RING_PIP,
        LANDMARK.RING_TIP
      );
    case "pinky":
      return isNonThumbFingerExtended(
        landmarks,
        LANDMARK.PINKY_MCP,
        LANDMARK.PINKY_PIP,
        LANDMARK.PINKY_TIP
      );
  }
}

/** Returns true if the given finger is curled (the inverse of extended). */
export function isFingerCurled(landmarks: Landmark[], finger: FingerName): boolean {
  if (finger === "thumb") return !isThumbExtended(landmarks);

  const jointMap: Record<Exclude<FingerName, "thumb">, [number, number, number]> = {
    index: [LANDMARK.INDEX_MCP, LANDMARK.INDEX_PIP, LANDMARK.INDEX_TIP],
    middle: [LANDMARK.MIDDLE_MCP, LANDMARK.MIDDLE_PIP, LANDMARK.MIDDLE_TIP],
    ring: [LANDMARK.RING_MCP, LANDMARK.RING_PIP, LANDMARK.RING_TIP],
    pinky: [LANDMARK.PINKY_MCP, LANDMARK.PINKY_PIP, LANDMARK.PINKY_TIP],
  };
  const [mcp, pip, tip] = jointMap[finger];
  const angle = angleAt(landmarks[mcp], landmarks[pip], landmarks[tip]);
  return angle < CURL_ANGLE_THRESHOLD;
}

/** Convenience: state of all five fingers at once. */
export function getAllFingerStates(landmarks: Landmark[]): Record<FingerName, boolean> {
  return {
    thumb: isFingerExtended(landmarks, "thumb"),
    index: isFingerExtended(landmarks, "index"),
    middle: isFingerExtended(landmarks, "middle"),
    ring: isFingerExtended(landmarks, "ring"),
    pinky: isFingerExtended(landmarks, "pinky"),
  };
}
