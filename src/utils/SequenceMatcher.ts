import { Landmark } from "../types";
import { MudraFile } from "../types/MudraFile";
import { extractFeatureVector } from "../gestures/static/index";
import { palmSize } from "./geometry";

/**
 * Utility class for matching live 5D vector streams against normalized .mudra files.
 */
export class SequenceMatcher {
  /**
   * Calculates Euclidean distance between two 5D vectors.
   */
  static vectorDistance(a: number[], b: number[]): number {
    if (a.length !== b.length) return Infinity;
    let sumSq = 0;
    for (let i = 0; i < a.length; i++) {
      sumSq += Math.pow(a[i] - b[i], 2);
    }
    return Math.sqrt(sumSq);
  }

  /**
   * Evaluates a single frame's landmarks against a static .mudra file.
   */
  static matchStatic(
    landmarks: Landmark[],
    mudraFile: MudraFile,
    handedness?: "Left" | "Right"
  ): { detected: boolean; confidence: number } {
    const isStaticType = mudraFile.type === "one_hand_static" || mudraFile.type === "static";
    if (!landmarks || landmarks.length < 21 || !isStaticType || !mudraFile.data?.length) {
      return { detected: false, confidence: 0 };
    }

    if (
      mudraFile.handedness &&
      mudraFile.handedness !== "Any" &&
      handedness &&
      mudraFile.handedness !== handedness
    ) {
      return { detected: false, confidence: 0 };
    }

    const liveVector = extractFeatureVector(landmarks);
    const targetVector = mudraFile.data[0];
    const threshold = mudraFile.threshold ?? 0.30;
    const dist = SequenceMatcher.vectorDistance(liveVector, targetVector);

    if (dist < threshold) {
      const confidence = Math.min(1.0, Math.max(0.0, 1.0 - dist / threshold));
      return { detected: true, confidence: Math.round(confidence * 1000) / 1000 };
    }

    return { detected: false, confidence: 0 };
  }

  /**
   * Evaluates two simultaneous hand frames (left & right) against a two-hand static .mudra file.
   */
  static matchTwoHandStatic(
    leftLandmarks: Landmark[] | null,
    rightLandmarks: Landmark[] | null,
    mudraFile: MudraFile
  ): { detected: boolean; confidence: number } {
    if (
      !leftLandmarks ||
      leftLandmarks.length < 21 ||
      !rightLandmarks ||
      rightLandmarks.length < 21 ||
      (mudraFile.type !== "two_hand_static" && mudraFile.handsCount !== 2) ||
      !mudraFile.twoHandData
    ) {
      return { detected: false, confidence: 0 };
    }

    const rawLeft = mudraFile.twoHandData.left;
    const rawRight = mudraFile.twoHandData.right;

    const targetLeft = Array.isArray(rawLeft[0]) ? (rawLeft[0] as number[]) : (rawLeft as number[]);
    const targetRight = Array.isArray(rawRight[0]) ? (rawRight[0] as number[]) : (rawRight as number[]);

    const liveLeftVector = extractFeatureVector(leftLandmarks);
    const liveRightVector = extractFeatureVector(rightLandmarks);

    const distLeft = SequenceMatcher.vectorDistance(liveLeftVector, targetLeft);
    const distRight = SequenceMatcher.vectorDistance(liveRightVector, targetRight);
    const avgDist = (distLeft + distRight) / 2;
    const threshold = mudraFile.threshold ?? 0.30;

    if (distLeft < threshold && distRight < threshold) {
      const confidence = Math.min(1.0, Math.max(0.0, 1.0 - avgDist / threshold));
      return { detected: true, confidence: Math.round(confidence * 1000) / 1000 };
    }

    return { detected: false, confidence: 0 };
  }

  /**
   * Linearly resamples a 2D array of vectors to a fixed target sample count N.
   */
  static resampleSequence(sequence: number[][], targetCount: number): number[][] {
    if (!sequence.length) return [];
    if (sequence.length === targetCount) return sequence;
    if (sequence.length === 1) {
      return Array(targetCount).fill(sequence[0]);
    }

    const resampled: number[][] = [];
    const vectorDim = sequence[0].length;
    const step = (sequence.length - 1) / (targetCount - 1);

    for (let i = 0; i < targetCount; i++) {
      const floatIdx = i * step;
      const lowerIdx = Math.floor(floatIdx);
      const upperIdx = Math.min(sequence.length - 1, Math.ceil(floatIdx));
      const t = floatIdx - lowerIdx;

      const interpolatedVector: number[] = [];
      for (let d = 0; d < vectorDim; d++) {
        const val = sequence[lowerIdx][d] * (1 - t) + sequence[upperIdx][d] * t;
        interpolatedVector.push(Math.round(val * 10000) / 10000);
      }
      resampled.push(interpolatedVector);
    }

    return resampled;
  }

  /**
   * Evaluates a rolling sequence of live 5D vectors against a dynamic .mudra file sequence.
   * Uses normalized sequence distance + optional trajectory matching.
   */
  static matchDynamic(
    liveBuffer: { vector: number[]; wrist: Landmark }[],
    mudraFile: MudraFile,
    handedness?: "Left" | "Right"
  ): { detected: boolean; confidence: number } {
    const isDynamicType = mudraFile.type === "one_hand_dynamic" || mudraFile.type === "dynamic";
    if (
      !liveBuffer ||
      liveBuffer.length < 5 ||
      !isDynamicType ||
      !mudraFile.data ||
      mudraFile.data.length < 3
    ) {
      return { detected: false, confidence: 0 };
    }

    if (
      mudraFile.handedness &&
      mudraFile.handedness !== "Any" &&
      handedness &&
      mudraFile.handedness !== handedness
    ) {
      return { detected: false, confidence: 0 };
    }

    const targetSequence = mudraFile.data;
    const N = Math.min(30, targetSequence.length);

    // Extract live 5D vectors and resample to N frames
    const live5D = liveBuffer.map((b) => b.vector);
    const resampledLive = SequenceMatcher.resampleSequence(live5D, N);
    const resampledTarget = SequenceMatcher.resampleSequence(targetSequence, N);

    // Compute average Euclidean distance across resampled frames
    let totalDist = 0;
    for (let i = 0; i < N; i++) {
      totalDist += SequenceMatcher.vectorDistance(resampledLive[i], resampledTarget[i]);
    }
    const avgDist = totalDist / N;
    const threshold = mudraFile.threshold ?? 0.35;

    // Optional trajectory validation if present in .mudra file
    let trajectoryMatch = true;
    if (mudraFile.trajectory && mudraFile.trajectory.length > 1 && liveBuffer.length > 1) {
      const startWrist = liveBuffer[0].wrist;
      const endWrist = liveBuffer[liveBuffer.length - 1].wrist;
      const liveNetDx = endWrist.x - startWrist.x;
      const liveNetDy = endWrist.y - startWrist.y;

      const targetStart = mudraFile.trajectory[0];
      const targetEnd = mudraFile.trajectory[mudraFile.trajectory.length - 1];
      const targetNetDx = targetEnd[0] - targetStart[0];
      const targetNetDy = targetEnd[1] - targetStart[1];

      // Dot product directional similarity
      const dot = liveNetDx * targetNetDx + liveNetDy * targetNetDy;
      if (Math.hypot(targetNetDx, targetNetDy) > 0.05 && dot < 0) {
        trajectoryMatch = false; // Moving in opposite direction
      }
    }

    if (trajectoryMatch && avgDist < threshold) {
      const confidence = Math.min(1.0, Math.max(0.0, 1.0 - avgDist / threshold));
      return { detected: true, confidence: Math.round(confidence * 1000) / 1000 };
    }

    return { detected: false, confidence: 0 };
  }

  /**
   * Evaluates two rolling live 5D vector sequences against a two-hand dynamic .mudra file sequence.
   * Verifies motion delta (inter-wrist distance changing across time frames).
   */
  static matchTwoHandDynamic(
    leftLiveBuffer: { vector: number[]; wrist: Landmark }[],
    rightLiveBuffer: { vector: number[]; wrist: Landmark }[],
    mudraFile: MudraFile
  ): { detected: boolean; confidence: number } {
    const isTwoHandDynamicType = mudraFile.type === "two_hand_dynamic" || (mudraFile.handsCount === 2 && (mudraFile.type === "one_hand_dynamic" || mudraFile.type === "dynamic"));
    if (
      !leftLiveBuffer ||
      !rightLiveBuffer ||
      leftLiveBuffer.length < 5 ||
      rightLiveBuffer.length < 5 ||
      !isTwoHandDynamicType ||
      !mudraFile.twoHandData
    ) {
      return { detected: false, confidence: 0 };
    }

    const rawTargetLeft = mudraFile.twoHandData.left;
    const rawTargetRight = mudraFile.twoHandData.right;

    if (!Array.isArray(rawTargetLeft) || !Array.isArray(rawTargetRight) || rawTargetLeft.length < 3) {
      return { detected: false, confidence: 0 };
    }

    const targetLeft = rawTargetLeft as number[][];
    const targetRight = rawTargetRight as number[][];

    const N = Math.min(30, targetLeft.length);

    const leftLive5D = leftLiveBuffer.map((b) => b.vector);
    const rightLive5D = rightLiveBuffer.map((b) => b.vector);

    const resampledLiveLeft = SequenceMatcher.resampleSequence(leftLive5D, N);
    const resampledTargetLeft = SequenceMatcher.resampleSequence(targetLeft, N);
    const resampledLiveRight = SequenceMatcher.resampleSequence(rightLive5D, N);
    const resampledTargetRight = SequenceMatcher.resampleSequence(targetRight, N);

    let totalDistLeft = 0;
    let totalDistRight = 0;

    for (let i = 0; i < N; i++) {
      totalDistLeft += SequenceMatcher.vectorDistance(resampledLiveLeft[i], resampledTargetLeft[i]);
      totalDistRight += SequenceMatcher.vectorDistance(resampledLiveRight[i], resampledTargetRight[i]);
    }

    const avgDistLeft = totalDistLeft / N;
    const avgDistRight = totalDistRight / N;
    const avgDist = (avgDistLeft + avgDistRight) / 2;
    const threshold = mudraFile.threshold ?? 0.35;

    // Verify active wrist motion delta: hands must be physically moving apart or together
    const leftStartWrist = leftLiveBuffer[0].wrist;
    const leftEndWrist = leftLiveBuffer[leftLiveBuffer.length - 1].wrist;
    const rightStartWrist = rightLiveBuffer[0].wrist;
    const rightEndWrist = rightLiveBuffer[rightLiveBuffer.length - 1].wrist;

    const startDist = Math.hypot(leftStartWrist.x - rightStartWrist.x, leftStartWrist.y - rightStartWrist.y);
    const endDist = Math.hypot(leftEndWrist.x - rightEndWrist.x, leftEndWrist.y - rightEndWrist.y);
    const distDelta = Math.abs(endDist - startDist);

    // Stationary pose protection: require at least 0.04 normalized distance change across frames
    if (distDelta < 0.04) {
      return { detected: false, confidence: 0 };
    }

    if (avgDistLeft < threshold && avgDistRight < threshold) {
      const confidence = Math.min(1.0, Math.max(0.0, 1.0 - avgDist / threshold));
      return { detected: true, confidence: Math.round(confidence * 1000) / 1000 };
    }

    return { detected: false, confidence: 0 };
  }
}
