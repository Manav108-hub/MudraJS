import { HandFrame, Landmark } from "../src/types";
import { DynamicGestureEngine } from "../src/gestures/dynamic";

function buildClickFrame(indexPushRatio: number, middlePushRatio: number, timestamp: number): HandFrame {
  const landmarks: Landmark[] = new Array(21).fill(null).map(() => ({ x: 0.5, y: 0.5, z: 0 }));

  // Index MCP (5) and Tip (8)
  landmarks[5] = { x: 0.4, y: 0.6, z: 0.0 };
  landmarks[8] = { x: 0.4, y: 0.3, z: 0.0 - 0.10 * indexPushRatio }; // dz = 0.10 * indexPushRatio

  // Middle MCP (9) and Tip (12)
  landmarks[9] = { x: 0.5, y: 0.6, z: 0.0 };
  landmarks[12] = { x: 0.5, y: 0.3, z: 0.0 - 0.10 * middlePushRatio }; // dz = 0.10 * middlePushRatio

  return { landmarks, timestamp };
}

function runSequence(
  engine: DynamicGestureEngine,
  indexVals: number[],
  middleVals: number[],
  timestamps: number[]
) {
  let result: string | null = null;
  for (let i = 0; i < indexVals.length; i++) {
    const frame = buildClickFrame(indexVals[i], middleVals[i], timestamps[i]);
    const results = engine.processFrame(frame);
    // Take the first gesture result from the array
    if (results.length > 0) result = results[0].gesture;
  }
  return result;
}

// --- Scenario 1: Clean Index Depth Click (retracted -> pushed -> retracted, Middle remains retracted) ---
const cleanClick = runSequence(
  new DynamicGestureEngine(),
  [0.0, 0.0, 0.5, 1.0, 0.5, 0.0, 0.0], // Index pushes forward and pulls back
  [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0], // Middle remains retracted
  [0, 50, 100, 150, 200, 250, 300]
);
console.log("Clean Z-Depth Click:", cleanClick, "(expect Click)");

// --- Scenario 2: Whole hand forward movement (co-movement) ---
const wholeHand = runSequence(
  new DynamicGestureEngine(),
  [0.0, 0.0, 0.5, 1.0, 0.5, 0.0, 0.0], // Index pushes forward
  [0.0, 0.0, 0.5, 1.0, 0.5, 0.0, 0.0], // Middle ALSO pushes forward (co-movement)
  [0, 50, 100, 150, 200, 250, 300]
);
console.log("Whole hand forward co-movement:", wholeHand, "(expect null)");

// --- Scenario 3: Shallow click (Never pushed enough) ---
const partialClick = runSequence(
  new DynamicGestureEngine(),
  [0.0, 0.0, 0.1, 0.2, 0.1, 0.0, 0.0], // Index only pushes slightly (max ratio 0.2 -> dz = 0.02 < 0.04)
  [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
  [0, 50, 100, 150, 200, 250, 300]
);
console.log("Partial click (shallow push):", partialClick, "(expect null)");

const allPassed =
  cleanClick === "Click" &&
  wholeHand === null &&
  partialClick === null;

console.log("\n" + (allPassed ? "✅ ALL CLICK CHECKS PASSED" : "❌ SOME CLICK CHECKS FAILED"));
process.exit(allPassed ? 0 : 1);
