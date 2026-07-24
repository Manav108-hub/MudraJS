import { Landmark, LANDMARK } from "../../types";
import { isFingerCurled, isFingerExtended } from "../../utils/fingerState";
import { distance, palmSize, angleAt } from "../../utils/geometry";

/**
 * Minimum PIP-joint angle (degrees) for the index finger to be considered
 * "partially bent" — below this it's fully curled (not gripping a barrel).
 */
const INDEX_PARTIAL_BEND_MIN = 40;

/**
 * Maximum PIP-joint angle (degrees) for the index finger to be considered
 * "partially bent" — above this it's too straight for a barrel grip.
 */
const INDEX_PARTIAL_BEND_MAX = 155;

/**
 * Maximum thumb-tip to index-tip distance, as a fraction of palmSize,
 * to count as "pinched together" (barrel grip contact).
 */
const PINCH_PROXIMITY_RATIO = 0.55;

/**
 * Maximum PIP-joint angle (degrees) for middle/ring/pinky to be considered
 * "curled" in the context of holding a physical object (like a pen/syringe).
 * Since the hand is wrapped around a physical object, the fingers are not fully
 * curled into the palm, so they need a wider tolerance than the default 100°.
 */
const GRIP_CURL_ANGLE_MAX = 135;

/**
 * Detects a precision/barrel grip: thumb + index finger pinched together,
 * with middle/ring/pinky curled toward the palm.
 *
 * This uses the existing joint-angle-based finger state logic from
 * `fingerState.ts` (not y-coordinate comparisons) for curl/extend checks,
 * plus a palm-normalized distance check for the thumb-index pinch proximity.
 *
 * @see classifyStaticGesture — PincerGrip template. Both classify the same
 *   physical hand shape, but this function provides a binary per-frame gate
 *   with independently tunable thresholds, while the template matcher uses
 *   5D Euclidean distance and returns a gesture name.
 *
 * @param landmarks  21-point hand landmarks from MediaPipe
 * @returns true if the hand is in a precision/barrel grip pose
 */
export function isPrecisionGrip(landmarks: Landmark[]): boolean {
  if (!landmarks || landmarks.length < 21) return false;

  // 1. Thumb must NOT be extended (curled toward index for the pinch)
  if (isFingerExtended(landmarks, "thumb")) return false;

  // 2. Index finger must be "partially bent" — not fully curled, not straight.
  //    This is the barrel-grip shape: index wraps around an imaginary tool shaft.
  const indexAngle = angleAt(
    landmarks[LANDMARK.INDEX_MCP],
    landmarks[LANDMARK.INDEX_PIP],
    landmarks[LANDMARK.INDEX_TIP],
  );
  if (indexAngle < INDEX_PARTIAL_BEND_MIN || indexAngle > INDEX_PARTIAL_BEND_MAX) {
    return false;
  }

  // 3. Middle, ring, pinky must all be curled toward the palm (wrapped around the barrel)
  const middleAngle = angleAt(
    landmarks[LANDMARK.MIDDLE_MCP],
    landmarks[LANDMARK.MIDDLE_PIP],
    landmarks[LANDMARK.MIDDLE_TIP],
  );
  if (middleAngle > GRIP_CURL_ANGLE_MAX) return false;

  const ringAngle = angleAt(
    landmarks[LANDMARK.RING_MCP],
    landmarks[LANDMARK.RING_PIP],
    landmarks[LANDMARK.RING_TIP],
  );
  if (ringAngle > GRIP_CURL_ANGLE_MAX) return false;

  const pinkyAngle = angleAt(
    landmarks[LANDMARK.PINKY_MCP],
    landmarks[LANDMARK.PINKY_PIP],
    landmarks[LANDMARK.PINKY_TIP],
  );
  if (pinkyAngle > GRIP_CURL_ANGLE_MAX) return false;

  // 4. Thumb tip and index tip must be close together (the actual "pinch")
  const pSize = palmSize(landmarks);
  if (pSize === 0) return false;

  const thumbIndexDist = distance(
    landmarks[LANDMARK.THUMB_TIP],
    landmarks[LANDMARK.INDEX_TIP],
  );
  if (thumbIndexDist / pSize > PINCH_PROXIMITY_RATIO) return false;

  return true;
}
