import { DynamicGestureName } from "../../types";
import { FrameBuffer } from "./frameBuffer";

function smoothHistory(history: number[]): number[] {
  if (history.length < 3) return history;
  const smoothed = [...history];
  for (let i = 1; i < history.length - 1; i++) {
    smoothed[i] = (history[i - 1] + history[i] + history[i + 1]) / 3;
  }
  return smoothed;
}

/**
 * Classifies the current buffer window to detect a Z-Depth Push Click gesture.
 * 
 * A click is characterized by an A-shaped peak in the relative Z-depth difference
 * between the Index Knuckle (MCP, landmark 5) and the Index Tip (landmark 8):
 *   dz = Knuckle.z - Tip.z
 * 
 * Since smaller Z values are closer to the camera:
 * - Retracted/Curled finger: Tip is further back, so dz is small or negative.
 * - Pushed/Extended finger: Tip is closer to camera, so dz is positive and high.
 * 
 * The algorithm verifies:
 * 1. An A-shape peak: starts low, rises to a peak in the middle, and falls back to low.
 * 2. Peak amplitude: the push must be deep enough (> 0.05).
 * 3. Co-movement filter: the Middle finger (knuckle to tip depth) does not push forward 
 *    in tandem, ensuring it's a single finger click rather than whole-hand movements.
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
  // We compare the index finger's push amplitude to the middle finger's push amplitude at the peak.
  const middleStartDz = (middleDzHistory[0] + middleDzHistory[1]) / 2;
  const middlePeakDz = middleDzHistory[maxIndex];
  const middlePushDiff = middlePeakDz - middleStartDz;

  // Index must push forward at least 0.04 units more than the middle finger (filters out whole-hand movements)
  if (pushDiff - middlePushDiff < 0.04) return null;

  return "Click";
}
