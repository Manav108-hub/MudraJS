import { Landmark, StaticGestureName, LANDMARK } from "../../types";
import { distance, angleAt, palmSize } from "../../utils/geometry";
import { GESTURE_TEMPLATES, StaticGestureTemplate } from "./templates";

/**
 * Extracts a 5-dimensional feature vector from hand landmarks:
 * - Dimensions 0-3: Joint angle (MCP -> PIP -> TIP) for Index, Middle, Ring, Pinky,
 *   normalized to [0, 1] by dividing by 180.
 * - Dimension 4: Thumb extension ratio (tip to index-MCP distance normalized
 *   by palm size), capped at 1.0.
 */
export function extractFeatureVector(landmarks: Landmark[]): number[] {
  const fingers = [
    [LANDMARK.INDEX_MCP, LANDMARK.INDEX_PIP, LANDMARK.INDEX_TIP],
    [LANDMARK.MIDDLE_MCP, LANDMARK.MIDDLE_PIP, LANDMARK.MIDDLE_TIP],
    [LANDMARK.RING_MCP, LANDMARK.RING_PIP, LANDMARK.RING_TIP],
    [LANDMARK.PINKY_MCP, LANDMARK.PINKY_PIP, LANDMARK.PINKY_TIP],
  ];

  // 4 finger angles
  const vector = fingers.map(([mcp, pip, tip]) => {
    const angle = angleAt(landmarks[mcp], landmarks[pip], landmarks[tip]);
    return angle / 180.0;
  });

  // 5th dimension: Thumb extension ratio
  const pSize = palmSize(landmarks);
  let thumbRatio = 0;
  if (pSize > 0) {
    const dist = distance(landmarks[LANDMARK.THUMB_TIP], landmarks[LANDMARK.INDEX_MCP]);
    thumbRatio = Math.min(1.0, dist / pSize);
  }
  vector.push(thumbRatio);

  return vector;
}

/**
 * Classifies a single hand frame into a static gesture using Euclidean distance
 * template matching against built-in GESTURE_TEMPLATES plus any custom templates.
 *
 * @param landmarks  21-point hand landmarks
 * @param customTemplates  Optional additional templates to match against (merged with built-ins).
 *   This allows consumers to inject domain-specific grip definitions without forking the SDK.
 */
export function classifyStaticGesture(
  landmarks: Landmark[],
  customTemplates?: StaticGestureTemplate[],
): StaticGestureName | null {
  const liveVector = extractFeatureVector(landmarks);

  // Merge built-in and custom templates
  const allTemplates = customTemplates
    ? [...GESTURE_TEMPLATES, ...customTemplates]
    : GESTURE_TEMPLATES;

  let bestMatch: StaticGestureName | null = null;
  let minDistance = Infinity;

  for (const template of allTemplates) {
    let sumSq = 0;
    for (let i = 0; i < liveVector.length; i++) {
      sumSq += Math.pow(liveVector[i] - template.vector[i], 2);
    }
    const dist = Math.sqrt(sumSq);

    if (dist < template.threshold && dist < minDistance) {
      minDistance = dist;
      bestMatch = template.name as StaticGestureName;
    }
  }

  return bestMatch;
}

// Keep legacy functions for backward compatibility, mapped to the new engine
export function isOpenPalm(landmarks: Landmark[]): boolean {
  return classifyStaticGesture(landmarks) === "OpenPalm";
}

export function isFist(landmarks: Landmark[]): boolean {
  return classifyStaticGesture(landmarks) === "Fist";
}
