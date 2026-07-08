import { Landmark } from "../../types";
import { isFingerCurled } from "../../utils/fingerState";

/**
 * Fist: all five fingers curled.
 * Maps to: closing a menu / cancel action in the VR/XR app.
 *
 * Pure function, mirrors isOpenPalm's structure exactly — this symmetry is
 * intentional so the two gestures are easy to reason about side by side
 * and can't silently both return true (or both false) for the same frame.
 */
export function isFist(landmarks: Landmark[]): boolean {
  return (
    isFingerCurled(landmarks, "thumb") &&
    isFingerCurled(landmarks, "index") &&
    isFingerCurled(landmarks, "middle") &&
    isFingerCurled(landmarks, "ring") &&
    isFingerCurled(landmarks, "pinky")
  );
}
