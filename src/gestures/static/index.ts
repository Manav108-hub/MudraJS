import { Landmark, StaticGestureName, LANDMARK, GestureResult } from "../../types";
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

function distance2D(a: Landmark, b: Landmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Evaluates template matching for a specific target static gesture name.
 * Returns a GestureResult { detected: boolean, confidence: number }.
 */
export function matchStaticGestureTemplate(
  landmarks: Landmark[],
  targetName: string,
  customTemplates?: StaticGestureTemplate[],
): GestureResult {
  const liveVector = extractFeatureVector(landmarks);
  const allTemplates = customTemplates
    ? [...GESTURE_TEMPLATES, ...customTemplates]
    : GESTURE_TEMPLATES;

  const matchingTemplates = allTemplates.filter((t) => t.name === targetName);
  if (matchingTemplates.length === 0) {
    return { detected: false, confidence: 0 };
  }

  let bestConfidence = 0;
  let detected = false;

  const pSize = palmSize(landmarks);
  const tipDistRatio = pSize > 0 ? distance2D(landmarks[LANDMARK.THUMB_TIP], landmarks[LANDMARK.INDEX_TIP]) / pSize : 1.0;

  for (const template of matchingTemplates) {
    if ((template.name === "PincerGrip" || template.name === "ThreeFingerGrip") && tipDistRatio > 0.50) {
      continue;
    }

    let sumSq = 0;
    for (let i = 0; i < liveVector.length; i++) {
      sumSq += Math.pow(liveVector[i] - template.vector[i], 2);
    }
    const dist = Math.sqrt(sumSq);

    if (dist < template.threshold) {
      detected = true;
      const confidence = Math.min(1.0, Math.max(0.0, 1.0 - dist / template.threshold));
      if (confidence > bestConfidence) {
        bestConfidence = confidence;
      }
    }
  }

  return {
    detected,
    confidence: detected ? Math.round(bestConfidence * 1000) / 1000 : 0,
  };
}

/**
 * Classifies a single hand frame into a static gesture using Euclidean distance
 * template matching against built-in GESTURE_TEMPLATES plus any custom templates.
 */
export function classifyStaticGesture(
  landmarks: Landmark[],
  customTemplates?: StaticGestureTemplate[],
): StaticGestureName | null {
  const liveVector = extractFeatureVector(landmarks);
  const allTemplates = customTemplates
    ? [...GESTURE_TEMPLATES, ...customTemplates]
    : GESTURE_TEMPLATES;

  const pSize = palmSize(landmarks);
  if (pSize <= 0) return null;

  const tipDistRatio = distance2D(landmarks[LANDMARK.THUMB_TIP], landmarks[LANDMARK.INDEX_TIP]) / pSize;

  let bestMatch: StaticGestureName | null = null;
  let minDistance = Infinity;

  for (const template of allTemplates) {
    if ((template.name === "PincerGrip" || template.name === "ThreeFingerGrip") && tipDistRatio > 0.50) {
      continue;
    }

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

/** Classifies if the hand is in an Open Palm gesture shape. */
export function isOpenPalm(landmarks: Landmark[]): GestureResult {
  return matchStaticGestureTemplate(landmarks, "OpenPalm");
}

/** Classifies if the hand is in a Fist gesture shape. */
export function isFist(landmarks: Landmark[]): GestureResult {
  return matchStaticGestureTemplate(landmarks, "Fist");
}

/** Classifies if the hand is in a Pointing gesture shape. */
export function isPoint(landmarks: Landmark[]): GestureResult {
  return matchStaticGestureTemplate(landmarks, "Point");
}

/** Classifies if the hand is in a Pinch gesture shape (thumb tip near index tip). */
export function isPinch(landmarks: Landmark[]): GestureResult {
  const pSize = palmSize(landmarks);
  if (pSize <= 0) return { detected: false, confidence: 0 };

  // Direct geometric check: Thumb tip (4) to Index tip (8) distance relative to palm size
  const tipDist = distance(landmarks[LANDMARK.THUMB_TIP], landmarks[LANDMARK.INDEX_TIP]);
  const ratio = tipDist / pSize;
  const PINCH_THRESHOLD = 0.25;

  // Middle tip distance to thumb tip (must be distinct from index-thumb pinch so resting chin fist is avoided)
  const middleDist = distance(landmarks[LANDMARK.THUMB_TIP], landmarks[LANDMARK.MIDDLE_TIP]);
  const middleRatio = middleDist / pSize;

  if (ratio <= PINCH_THRESHOLD && middleRatio >= 0.18) {
    const confidence = Math.min(1.0, Math.max(0.0, 1.0 - ratio / PINCH_THRESHOLD));
    return { detected: true, confidence: Math.round(confidence * 1000) / 1000 };
  }

  return { detected: false, confidence: 0 };
}

/** Classifies if the hand is in a Peace Sign gesture shape (V-sign). */
export function isPeaceSign(landmarks: Landmark[]): GestureResult {
  return matchStaticGestureTemplate(landmarks, "Peace Sign");
}

/** Classifies if the hand is in a Shoot / Gun gesture shape. */
export function isShoot(landmarks: Landmark[]): GestureResult {
  return matchStaticGestureTemplate(landmarks, "Shoot");
}
