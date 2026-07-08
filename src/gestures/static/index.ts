import { Landmark, StaticGestureName } from "../../types";
import { isOpenPalm } from "./openPalm";
import { isFist } from "./fist";

export { isOpenPalm } from "./openPalm";
export { isFist } from "./fist";

/**
 * Classifies a single hand frame into one static gesture, or null if none match.
 *
 * This is the function the SDK layer (Phase 4) will call once per frame.
 * As more static gestures are added (Point, Pinch, etc.), they get registered
 * here in priority order — order matters if two classifiers could ever both
 * return true for an ambiguous hand pose.
 */
export function classifyStaticGesture(landmarks: Landmark[]): StaticGestureName | null {
  if (isOpenPalm(landmarks)) return "OpenPalm";
  if (isFist(landmarks)) return "Fist";
  return null;
}
