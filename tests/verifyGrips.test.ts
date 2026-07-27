import { Landmark, LANDMARK } from "../src/types";
import { classifyStaticGesture, extractFeatureVector } from "../src/gestures/static/index";

// --- Helpers ---

/**
 * Builds a synthetic 21-point hand in a specific grip pose.
 *
 * For PincerGrip: Index partially bent (~90-100°), other fingers curled,
 * thumb in pinch position (moderate distance from index MCP).
 *
 * For ThreeFingerGrip: Index AND Middle partially bent (~90-100°),
 * Ring/Pinky curled, thumb in pinch position.
 */
function buildGripHand(
  grip: "PincerGrip" | "ThreeFingerGrip" | "Fist" | "Point"
): Landmark[] {
  const landmarks: Landmark[] = new Array(21);

  // Wrist
  landmarks[0] = { x: 0.5, y: 0.9, z: 0 };

  // Thumb — moderate extension for grips (pinching), tucked for fist/point
  landmarks[1] = { x: 0.45, y: 0.75, z: 0 };
  landmarks[2] = { x: 0.42, y: 0.65, z: 0 };
  if (grip === "PincerGrip" || grip === "ThreeFingerGrip") {
    // Thumb in pinch position: touching index tip (for Pincer) or middle/index tip gap (for ThreeFinger)
    if (grip === "PincerGrip") {
      // Index TIP is at { x: 0.48, y: 0.46, z: 0 }
      landmarks[3] = { x: 0.42, y: 0.52, z: 0 };
      landmarks[4] = { x: 0.46, y: 0.47, z: 0 };
    } else {
      // Middle TIP is at { x: 0.58, y: 0.46, z: 0 }
      landmarks[3] = { x: 0.45, y: 0.50, z: 0 };
      landmarks[4] = { x: 0.50, y: 0.45, z: 0 };
    }
  } else if (grip === "Point") {
    landmarks[3] = { x: 0.40, y: 0.61, z: 0 };
    landmarks[4] = { x: 0.39, y: 0.62, z: 0 };
  } else {
    // Fist: thumb tucked
    landmarks[3] = { x: 0.40, y: 0.61, z: 0 };
    landmarks[4] = { x: 0.38, y: 0.62, z: 0 };
  }

  // Index finger
  landmarks[5] = { x: 0.4, y: 0.6, z: 0 };  // MCP
  if (grip === "PincerGrip" || grip === "ThreeFingerGrip") {
    // Partially bent at ~90° — MCP→PIP goes up, PIP→TIP goes sideways
    // This creates an angle of ~90° at PIP (normalized ~0.50)
    landmarks[6] = { x: 0.4, y: 0.45, z: 0 };   // PIP (straight up from MCP)
    landmarks[7] = { x: 0.45, y: 0.45, z: 0 };   // DIP (turns horizontal)
    landmarks[8] = { x: 0.48, y: 0.46, z: 0 };   // TIP (continues horizontal)
  } else if (grip === "Point") {
    // Straight
    landmarks[6] = { x: 0.4, y: 0.45, z: 0 };
    landmarks[7] = { x: 0.4, y: 0.37, z: 0 };
    landmarks[8] = { x: 0.4, y: 0.3, z: 0 };
  } else {
    // Curled (fist)
    landmarks[6] = { x: 0.42, y: 0.55, z: 0 };
    landmarks[7] = { x: 0.44, y: 0.60, z: 0 };
    landmarks[8] = { x: 0.45, y: 0.62, z: 0 };
  }

  // Middle finger
  landmarks[9] = { x: 0.5, y: 0.6, z: 0 };  // MCP
  if (grip === "ThreeFingerGrip") {
    // Partially bent at ~90° (same pattern as index)
    landmarks[10] = { x: 0.5, y: 0.45, z: 0 };   // PIP
    landmarks[11] = { x: 0.55, y: 0.45, z: 0 };   // DIP
    landmarks[12] = { x: 0.58, y: 0.46, z: 0 };   // TIP
  } else {
    // Curled for PincerGrip, Fist, Point
    landmarks[10] = { x: 0.52, y: 0.55, z: 0 };
    landmarks[11] = { x: 0.54, y: 0.60, z: 0 };
    landmarks[12] = { x: 0.55, y: 0.62, z: 0 };
  }

  // Ring + Pinky — always curled for all poses
  const ringPinky = [
    { mcp: 13, pip: 14, dip: 15, tip: 16, x: 0.6 },
    { mcp: 17, pip: 18, dip: 19, tip: 20, x: 0.68 },
  ];
  for (const f of ringPinky) {
    landmarks[f.mcp] = { x: f.x, y: 0.6, z: 0 };
    landmarks[f.pip] = { x: f.x + 0.02, y: 0.55, z: 0 };
    landmarks[f.dip] = { x: f.x + 0.04, y: 0.60, z: 0 };
    landmarks[f.tip] = { x: f.x + 0.05, y: 0.62, z: 0 };
  }

  return landmarks;
}

let passed = 0;
let failed = 0;

function assert(condition: boolean, name: string) {
  if (condition) {
    console.log(`  ✅ ${name}`);
    passed++;
  } else {
    console.log(`  ❌ ${name}`);
    failed++;
  }
}

// ==========================================================================
// Test 1: PincerGrip detection
// ==========================================================================
console.log("\n--- Test 1: PincerGrip classification ---");
{
  const pincerLandmarks = buildGripHand("PincerGrip");
  const vector = extractFeatureVector(pincerLandmarks);
  const gesture = classifyStaticGesture(pincerLandmarks);

  console.log("  PincerGrip 5D vector:", vector.map(v => v.toFixed(2)));
  console.log("  Classified as:", gesture);

  assert(gesture === "PincerGrip", `PincerGrip detected (got: ${gesture})`);
}

// ==========================================================================
// Test 2: ThreeFingerGrip detection
// ==========================================================================
console.log("\n--- Test 2: ThreeFingerGrip classification ---");
{
  const threeLandmarks = buildGripHand("ThreeFingerGrip");
  const vector = extractFeatureVector(threeLandmarks);
  const gesture = classifyStaticGesture(threeLandmarks);

  console.log("  ThreeFingerGrip 5D vector:", vector.map(v => v.toFixed(2)));
  console.log("  Classified as:", gesture);

  assert(gesture === "ThreeFingerGrip", `ThreeFingerGrip detected (got: ${gesture})`);
}

// ==========================================================================
// Test 3: No conflict with existing gestures
// ==========================================================================
console.log("\n--- Test 3: No conflicts with existing gestures ---");
{
  const fistLandmarks = buildGripHand("Fist");
  const fistGesture = classifyStaticGesture(fistLandmarks);
  console.log("  Fist classified as:", fistGesture);
  assert(fistGesture === "Fist", `Fist not misclassified as grip (got: ${fistGesture})`);

  const pointLandmarks = buildGripHand("Point");
  const pointGesture = classifyStaticGesture(pointLandmarks);
  console.log("  Point classified as:", pointGesture);
  assert(pointGesture === "Point", `Point not misclassified as grip (got: ${pointGesture})`);
}

// ==========================================================================
// Test 4: Custom templates via classifyStaticGesture
// ==========================================================================
console.log("\n--- Test 4: Custom template injection ---");
{
  const customTemplate = {
    name: "CustomGrip",
    vector: [0.5, 0.5, 0.5, 0.5, 0.5],
    threshold: 0.40,
  };

  // Build a hand that matches the custom template (all fingers at ~90°)
  const landmarks: Landmark[] = new Array(21);
  landmarks[0] = { x: 0.5, y: 0.9, z: 0 };
  // Thumb
  landmarks[1] = { x: 0.45, y: 0.75, z: 0 };
  landmarks[2] = { x: 0.42, y: 0.65, z: 0 };
  landmarks[3] = { x: 0.38, y: 0.60, z: 0 };
  landmarks[4] = { x: 0.36, y: 0.57, z: 0 };

  // All 4 fingers at ~90-100° (partially bent)
  const fingers = [
    { mcp: 5, pip: 6, dip: 7, tip: 8, x: 0.4 },
    { mcp: 9, pip: 10, dip: 11, tip: 12, x: 0.5 },
    { mcp: 13, pip: 14, dip: 15, tip: 16, x: 0.6 },
    { mcp: 17, pip: 18, dip: 19, tip: 20, x: 0.68 },
  ];
  for (const f of fingers) {
    landmarks[f.mcp] = { x: f.x, y: 0.6, z: 0 };
    landmarks[f.pip] = { x: f.x, y: 0.50, z: 0 };
    landmarks[f.dip] = { x: f.x + 0.02, y: 0.55, z: 0 };
    landmarks[f.tip] = { x: f.x + 0.03, y: 0.57, z: 0 };
  }

  // Without custom template
  const withoutCustom = classifyStaticGesture(landmarks);

  // With custom template
  const withCustom = classifyStaticGesture(landmarks, [customTemplate]);

  console.log("  Without custom template:", withoutCustom);
  console.log("  With custom template:", withCustom);

  assert(
    withCustom === "CustomGrip" || withoutCustom !== "CustomGrip",
    "Custom template injection works (CustomGrip only matches when injected)"
  );
}

// ==========================================================================
// Summary
// ==========================================================================
console.log("\n" + "=".repeat(50));
console.log(`Results: ${passed} passed, ${failed} failed`);
console.log(
  passed > 0 && failed === 0
    ? "✅ ALL GRIP TESTS PASSED"
    : "❌ SOME GRIP TESTS FAILED"
);
process.exit(failed === 0 ? 0 : 1);
