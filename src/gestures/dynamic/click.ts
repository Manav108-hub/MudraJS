import { DynamicGestureName } from "../../types";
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
 * Legacy Click classifier — detects a complete push-and-pull A-shape cycle.
 *
 * This is the original stateless function that analyzes the full buffer window
 * for a completed click motion. It remains the primary way the existing
 * DynamicGestureEngine detects "Click" events (discrete, not lifecycle).
 *
 * For granular insertion/withdrawal lifecycle events, use the DepthPushEngine
 * class directly (see depthPush.ts).
 */
export function classifyClick(buffer: FrameBuffer): DynamicGestureName | null {
  const frames = buffer.getFrames();
  if (frames.length < 5) return null;

  // 1. Calculate relative Z depth (Knuckle.z - Tip.z) for index and middle fingers, and smooth them
  const rawIndexDz = frames.map(f => f.landmarks[5].z - f.landmarks[8].z);
  const rawMiddleDz = frames.map(f => f.landmarks[9].z - f.landmarks[12].z);
  const indexDzHistory = smoothHistory(rawIndexDz);
  const middleDzHistory = smoothHistory(rawMiddleDz);

  // 2. Find the peak of the index finger push (maximum dz)
  let maxDz = -1.0;
  let maxIndex = -1;
  for (let i = 0; i < indexDzHistory.length; i++) {
    if (indexDzHistory[i] > maxDz) {
      maxDz = indexDzHistory[i];
      maxIndex = i;
    }
  }

  // 3. Peak must be in the middle of the buffer window (not at the absolute edges)
  const boundary = Math.max(1, Math.floor(frames.length * 0.15));
  if (maxIndex < boundary || maxIndex > frames.length - 1 - boundary) return null;

  // 4. Calculate baselines at the start and end of the buffer
  const startDz = (indexDzHistory[0] + indexDzHistory[1]) / 2;
  const endDz = (indexDzHistory[indexDzHistory.length - 1] + indexDzHistory[indexDzHistory.length - 2]) / 2;

  // 5. Verify the relative A-shape push and pull amplitudes
  const pushDiff = maxDz - startDz;
  const pullDiff = maxDz - endDz;
  if (pushDiff < 0.04 || pullDiff < 0.04) return null;

  // 6. Co-movement filter: Middle finger must NOT push forward in tandem with the index.
  const middleStartDz = (middleDzHistory[0] + middleDzHistory[1]) / 2;
  const middlePeakDz = middleDzHistory[maxIndex];
  const middlePushDiff = middlePeakDz - middleStartDz;

  // Index must push forward at least 0.04 units more than the middle finger
  if (pushDiff - middlePushDiff < 0.04) return null;

  return "Click";
}
