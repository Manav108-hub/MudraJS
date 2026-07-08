import { Landmark } from "../src/types";
import { isOpenPalm } from "../src/gestures/static/openPalm";
import { isFist } from "../src/gestures/static/fist";
import { classifyStaticGesture } from "../src/gestures/static";

/**
 * Builds a synthetic 21-point hand in a given pose, so we can sanity-check
 * the classifiers without a live camera + MediaPipe. Not a substitute for
 * real-world testing in Phase 2, but proves the math is correct.
 */
function buildHand(pose: "openPalm" | "fist"): Landmark[] {
  const wrist: Landmark = { x: 0.5, y: 0.9, z: 0 };
  const landmarks: Landmark[] = new Array(21);
  landmarks[0] = wrist;

  // thumb: 1 (CMC), 2 (MCP), 3 (IP), 4 (TIP)
  landmarks[1] = { x: 0.45, y: 0.75, z: 0 };
  landmarks[2] = { x: 0.42, y: 0.65, z: 0 };
  if (pose === "openPalm") {
    landmarks[3] = { x: 0.3, y: 0.58, z: 0 };
    landmarks[4] = { x: 0.15, y: 0.5, z: 0 }; // far from index MCP -> extended
  } else {
    landmarks[3] = { x: 0.4, y: 0.61, z: 0 };
    landmarks[4] = { x: 0.38, y: 0.62, z: 0 }; // tucked near index MCP -> curled
  }

  // index: 5 (MCP), 6 (PIP), 7 (DIP), 8 (TIP)
  landmarks[5] = { x: 0.4, y: 0.6, z: 0 };
  if (pose === "openPalm") {
    landmarks[6] = { x: 0.4, y: 0.45, z: 0 };
    landmarks[7] = { x: 0.4, y: 0.37, z: 0 };
    landmarks[8] = { x: 0.4, y: 0.3, z: 0 }; // straight line up -> ~180 degrees
  } else {
    landmarks[6] = { x: 0.42, y: 0.55, z: 0 };
    landmarks[7] = { x: 0.44, y: 0.6, z: 0 };
    landmarks[8] = { x: 0.45, y: 0.62, z: 0 }; // folded back -> small angle
  }

  // middle: 9-12, ring: 13-16, pinky: 17-20 (same shape, shifted in x)
  const offsets = [
    { mcp: 9, pip: 10, dip: 11, tip: 12, x: 0.5 },
    { mcp: 13, pip: 14, dip: 15, tip: 16, x: 0.6 },
    { mcp: 17, pip: 18, dip: 19, tip: 20, x: 0.68 },
  ];
  for (const f of offsets) {
    landmarks[f.mcp] = { x: f.x, y: 0.6, z: 0 };
    if (pose === "openPalm") {
      landmarks[f.pip] = { x: f.x, y: 0.45, z: 0 };
      landmarks[f.dip] = { x: f.x, y: 0.37, z: 0 };
      landmarks[f.tip] = { x: f.x, y: 0.3, z: 0 };
    } else {
      landmarks[f.pip] = { x: f.x + 0.02, y: 0.55, z: 0 };
      landmarks[f.dip] = { x: f.x + 0.04, y: 0.6, z: 0 };
      landmarks[f.tip] = { x: f.x + 0.05, y: 0.62, z: 0 };
    }
  }

  return landmarks;
}

const openPalmHand = buildHand("openPalm");
const fistHand = buildHand("fist");

console.log("--- Open Palm pose ---");
console.log("isOpenPalm:", isOpenPalm(openPalmHand), "(expect true)");
console.log("isFist:    ", isFist(openPalmHand), "(expect false)");
console.log("classify:  ", classifyStaticGesture(openPalmHand), "(expect OpenPalm)");

console.log("\n--- Fist pose ---");
console.log("isOpenPalm:", isOpenPalm(fistHand), "(expect false)");
console.log("isFist:    ", isFist(fistHand), "(expect true)");
console.log("classify:  ", classifyStaticGesture(fistHand), "(expect Fist)");

const allPassed =
  isOpenPalm(openPalmHand) === true &&
  isFist(openPalmHand) === false &&
  isOpenPalm(fistHand) === false &&
  isFist(fistHand) === true;

console.log("\n" + (allPassed ? "✅ ALL CHECKS PASSED" : "❌ SOME CHECKS FAILED"));
process.exit(allPassed ? 0 : 1);
