import { DynamicGestureName, GestureResult } from "../../types";
import { FrameBuffer } from "./frameBuffer";

/**
 * 3-frame moving average (box filter) for webcam tracking spike suppression.
 */
function smoothHistory(history: number[]): number[] {
  if (history.length < 3) return history;
  const smoothed = [...history];
  for (let i = 1; i < history.length - 1; i++) {
    smoothed[i] = (history[i - 1] + history[i] + history[i + 1]) / 3;
  }
  return smoothed;
}

/**
 * Evaluates a frame buffer for a completed Air Click gesture.
 * Supports dual-pathway detection:
 * Path A: Z-depth push & pull toward camera
 * Path B: Y-axis finger tap (rapid index tip flexion down and release)
 */
export function evaluateClick(buffer: FrameBuffer): GestureResult {
  const frames = buffer.getFrames();
  if (frames.length < 4) return { detected: false, confidence: 0 };

  // Validate all frames have at least 21 landmarks
  if (frames.some((f) => !f.landmarks || f.landmarks.length < 21)) {
    return { detected: false, confidence: 0 };
  }

  // Wrist movement filter: reject Click if the entire hand/wrist is moving across the screen (e.g. waving or swiping)
  const wristFirst = frames[0].landmarks[0];
  const wristLast = frames[frames.length - 1].landmarks[0];
  const wristDx = Math.abs(wristLast.x - wristFirst.x);
  const wristDy = Math.abs(wristLast.y - wristFirst.y);
  if (wristDx > 0.12 || wristDy > 0.12) {
    return { detected: false, confidence: 0 };
  }

  // --- Path A: Z-depth push & pull (Forward Air Tap) ---
  const rawIndexDz = frames.map((f) => f.landmarks[5].z - f.landmarks[8].z);
  const rawMiddleDz = frames.map((f) => f.landmarks[9].z - f.landmarks[12].z);
  const indexDzHistory = smoothHistory(rawIndexDz);
  const middleDzHistory = smoothHistory(rawMiddleDz);

  let maxDz = -1.0;
  let maxIndex = -1;
  for (let i = 0; i < indexDzHistory.length; i++) {
    if (indexDzHistory[i] > maxDz) {
      maxDz = indexDzHistory[i];
      maxIndex = i;
    }
  }

  const boundary = Math.max(1, Math.floor(frames.length * 0.15));
  let isZClick = false;
  let zConfidence = 0;

  if (maxIndex >= boundary && maxIndex <= frames.length - 1 - boundary) {
    const startDz = (indexDzHistory[0] + indexDzHistory[1]) / 2;
    const endDz =
      (indexDzHistory[indexDzHistory.length - 1] +
        (indexDzHistory[indexDzHistory.length - 2] ?? indexDzHistory[0])) /
      2;
    const pushDiff = maxDz - startDz;
    const pullDiff = maxDz - endDz;

    const middleStartDz = (middleDzHistory[0] + middleDzHistory[1]) / 2;
    const middlePeakDz = middleDzHistory[maxIndex];
    const middlePushDiff = middlePeakDz - middleStartDz;

    // Co-movement filter: index finger must push forward more than middle finger
    if (pushDiff >= 0.05 && pullDiff >= 0.04 && pushDiff - middlePushDiff >= 0.03) {
      isZClick = true;
      zConfidence = Math.min(1.0, Math.max(0.6, pushDiff * 15));
    }
  }

  // --- Path B: Y-axis finger tap (Index TIP dips down and snaps back up) ---
  const rawIndexY = frames.map((f) => f.landmarks[8].y - f.landmarks[5].y);
  const indexYHistory = smoothHistory(rawIndexY);

  let maxY = -Infinity;
  let maxYIndex = -1;
  for (let i = 0; i < indexYHistory.length; i++) {
    if (indexYHistory[i] > maxY) {
      maxY = indexYHistory[i];
      maxYIndex = i;
    }
  }

  let isYClick = false;
  let yConfidence = 0;

  if (maxYIndex >= boundary && maxYIndex <= frames.length - 1 - boundary) {
    const startY = (indexYHistory[0] + indexYHistory[1]) / 2;
    const endY =
      (indexYHistory[indexYHistory.length - 1] +
        (indexYHistory[indexYHistory.length - 2] ?? indexYHistory[0])) /
      2;
    const yDip = maxY - startY;
    const yReturn = maxY - endY;

    if (yDip >= 0.05 && yReturn >= 0.035) {
      isYClick = true;
      yConfidence = Math.min(1.0, Math.max(0.6, yDip * 15));
    }
  }

  if (isZClick || isYClick) {
    const confidence = Math.max(zConfidence, yConfidence);
    return { detected: true, confidence: Math.round(confidence * 1000) / 1000 };
  }

  return { detected: false, confidence: 0 };
}

/**
 * Legacy Click classifier function.
 */
export function classifyClick(buffer: FrameBuffer): DynamicGestureName | null {
  return evaluateClick(buffer).detected ? "Click" : null;
}
