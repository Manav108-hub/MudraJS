import { Landmark } from "../../types";
import { isFingerExtended } from "../../utils/fingerState";

/**
 * Open Palm: all five fingers extended.
 * Maps to: opening a menu in the VR/XR app.
 *
 * Pure function — takes one frame's landmarks, returns a boolean.
 * No state, no history, easy to unit test in isolation.
 */
export function isOpenPalm(landmarks: Landmark[]): boolean {
  return (
    isFingerExtended(landmarks, "thumb") &&
    isFingerExtended(landmarks, "index") &&
    isFingerExtended(landmarks, "middle") &&
    isFingerExtended(landmarks, "ring") &&
    isFingerExtended(landmarks, "pinky")
  );
}
