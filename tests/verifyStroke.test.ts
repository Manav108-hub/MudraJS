import { GestureSDK } from "../src/sdk/GestureSDK";
import { GestureEvent, StrokeEvent, Landmark } from "../src/types";

// --- Helpers ---

/**
 * Builds a 21-point hand in PincerGrip pose with controllable wrist X position.
 * The PincerGrip pose: index partially bent (~90°), middle/ring/pinky curled, thumb in pinch.
 * This matches the PincerGrip template vector [0.50, 0.20, 0.20, 0.20, 0.30].
 */
function buildPincerFrame(wristX: number): Landmark[] {
  const landmarks: Landmark[] = new Array(21);

  // Wrist — controllable X for lateral motion
  landmarks[0] = { x: wristX, y: 0.9, z: 0 };

  // Thumb — pinch position (touching index tip)
  landmarks[1] = { x: wristX - 0.05, y: 0.75, z: 0 };
  landmarks[2] = { x: wristX - 0.08, y: 0.65, z: 0 };
  landmarks[3] = { x: wristX - 0.06, y: 0.52, z: 0 };
  landmarks[4] = { x: wristX - 0.04, y: 0.47, z: 0 };

  // Index — partially bent at ~90° (MCP→PIP straight up, PIP→TIP turns sideways)
  landmarks[5] = { x: wristX - 0.10, y: 0.6, z: 0 };    // MCP
  landmarks[6] = { x: wristX - 0.10, y: 0.45, z: 0 };    // PIP
  landmarks[7] = { x: wristX - 0.05, y: 0.45, z: 0 };    // DIP (turns horizontal)
  landmarks[8] = { x: wristX - 0.02, y: 0.46, z: 0 };    // TIP

  // Middle — curled
  landmarks[9]  = { x: wristX, y: 0.6, z: 0 };
  landmarks[10] = { x: wristX + 0.02, y: 0.55, z: 0 };
  landmarks[11] = { x: wristX + 0.04, y: 0.60, z: 0 };
  landmarks[12] = { x: wristX + 0.05, y: 0.62, z: 0 };

  // Ring — curled
  landmarks[13] = { x: wristX + 0.10, y: 0.6, z: 0 };
  landmarks[14] = { x: wristX + 0.12, y: 0.55, z: 0 };
  landmarks[15] = { x: wristX + 0.14, y: 0.60, z: 0 };
  landmarks[16] = { x: wristX + 0.15, y: 0.62, z: 0 };

  // Pinky — curled
  landmarks[17] = { x: wristX + 0.18, y: 0.6, z: 0 };
  landmarks[18] = { x: wristX + 0.20, y: 0.55, z: 0 };
  landmarks[19] = { x: wristX + 0.22, y: 0.60, z: 0 };
  landmarks[20] = { x: wristX + 0.23, y: 0.62, z: 0 };

  return landmarks;
}

/**
 * Builds a 21-point hand in a neutral/no-grip pose (OpenPalm).
 * All fingers extended straight — does NOT match PincerGrip.
 */
function buildOpenPalmFrame(wristX: number): Landmark[] {
  const landmarks: Landmark[] = new Array(21);
  landmarks[0] = { x: wristX, y: 0.9, z: 0 };

  // Thumb — extended
  landmarks[1] = { x: wristX - 0.05, y: 0.75, z: 0 };
  landmarks[2] = { x: wristX - 0.08, y: 0.65, z: 0 };
  landmarks[3] = { x: wristX - 0.20, y: 0.58, z: 0 };
  landmarks[4] = { x: wristX - 0.35, y: 0.5, z: 0 };

  // All 4 fingers straight
  const fingerConfigs = [
    { mcp: 5, pip: 6, dip: 7, tip: 8, xOff: -0.10 },
    { mcp: 9, pip: 10, dip: 11, tip: 12, xOff: 0.0 },
    { mcp: 13, pip: 14, dip: 15, tip: 16, xOff: 0.10 },
    { mcp: 17, pip: 18, dip: 19, tip: 20, xOff: 0.18 },
  ];
  for (const f of fingerConfigs) {
    landmarks[f.mcp] = { x: wristX + f.xOff, y: 0.6, z: 0 };
    landmarks[f.pip] = { x: wristX + f.xOff, y: 0.45, z: 0 };
    landmarks[f.dip] = { x: wristX + f.xOff, y: 0.37, z: 0 };
    landmarks[f.tip] = { x: wristX + f.xOff, y: 0.3, z: 0 };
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
// Test 1: Stroke fires with correct grip + lateral motion
// ==========================================================================
console.log("\n--- Test 1: Stroke with PincerGrip + lateral motion ---");
{
  const sdk = new GestureSDK({
    handFoundHysteresis: 1,
    strokeConfig: {
      requiredGrip: "PincerGrip",
      minDistance: 0.15,
      minSpeed: 0.4,
      minStraightness: 0.70,
    },
  });

  const events: string[] = [];
  const strokeData: StrokeEvent[] = [];

  sdk.on("strokeComplete", (e: StrokeEvent) => {
    events.push("strokeComplete");
    strokeData.push(e);
  });

  // PincerGrip held + lateral motion: wrist moves from 0.3 → 0.6 over 200ms
  const wristPositions = [0.30, 0.36, 0.42, 0.48, 0.54, 0.60];
  const timestamps =     [0,    40,   80,   120,  160,  200];

  for (let i = 0; i < wristPositions.length; i++) {
    const lm = buildPincerFrame(wristPositions[i]);
    sdk.processFrame(lm, timestamps[i], "Right", 0.95);
  }

  assert(events.includes("strokeComplete"), "strokeComplete fires with PincerGrip + lateral motion");

  if (strokeData.length > 0) {
    assert(typeof strokeData[0].direction === "string", "StrokeEvent has direction field");
    assert(typeof strokeData[0].straightness === "number", "StrokeEvent has straightness field");
    assert(typeof strokeData[0].speed === "number", "StrokeEvent has speed field");
  }
}

// ==========================================================================
// Test 2: Stroke does NOT fire without the required grip
// ==========================================================================
console.log("\n--- Test 2: Stroke rejected without correct grip ---");
{
  const sdk = new GestureSDK({
    handFoundHysteresis: 1,
    strokeConfig: {
      requiredGrip: "PincerGrip",
      minDistance: 0.15,
      minSpeed: 0.4,
      minStraightness: 0.70,
    },
  });

  const events: string[] = [];
  sdk.on("strokeComplete", () => events.push("strokeComplete"));

  // OpenPalm (wrong grip) + same lateral motion
  const wristPositions = [0.30, 0.36, 0.42, 0.48, 0.54, 0.60];
  const timestamps =     [0,    40,   80,   120,  160,  200];

  for (let i = 0; i < wristPositions.length; i++) {
    const lm = buildOpenPalmFrame(wristPositions[i]);
    sdk.processFrame(lm, timestamps[i], "Right", 0.95);
  }

  assert(!events.includes("strokeComplete"), "Stroke blocked when grip is OpenPalm (not PincerGrip)");
}

// ==========================================================================
// Test 3: Stroke does NOT fire with correct grip but insufficient motion
// ==========================================================================
console.log("\n--- Test 3: Stroke rejected with too-short motion ---");
{
  const sdk = new GestureSDK({
    handFoundHysteresis: 1,
    strokeConfig: {
      requiredGrip: "PincerGrip",
      minDistance: 0.15,
      minSpeed: 0.4,
      minStraightness: 0.70,
    },
  });

  const events: string[] = [];
  sdk.on("strokeComplete", () => events.push("strokeComplete"));

  // PincerGrip held but only tiny motion (0.40 → 0.44 = 0.04, far below 0.15 threshold)
  const wristPositions = [0.40, 0.41, 0.42, 0.43, 0.44];
  const timestamps =     [0,    40,   80,   120,  160];

  for (let i = 0; i < wristPositions.length; i++) {
    const lm = buildPincerFrame(wristPositions[i]);
    sdk.processFrame(lm, timestamps[i], "Right", 0.95);
  }

  assert(!events.includes("strokeComplete"), "Stroke blocked when motion too short (below minDistance)");
}

// ==========================================================================
// Test 4: Stroke does NOT fire without strokeConfig
// ==========================================================================
console.log("\n--- Test 4: No stroke events without strokeConfig ---");
{
  const sdk = new GestureSDK({
    handFoundHysteresis: 1,
    // No strokeConfig provided
  });

  const events: string[] = [];
  sdk.on("strokeComplete", () => events.push("strokeComplete"));

  // PincerGrip + good lateral motion — but no strokeConfig
  const wristPositions = [0.30, 0.36, 0.42, 0.48, 0.54, 0.60];
  const timestamps =     [0,    40,   80,   120,  160,  200];

  for (let i = 0; i < wristPositions.length; i++) {
    const lm = buildPincerFrame(wristPositions[i]);
    sdk.processFrame(lm, timestamps[i], "Right", 0.95);
  }

  assert(!events.includes("strokeComplete"), "Stroke events do NOT fire without strokeConfig");
}

// ==========================================================================
// Summary
// ==========================================================================
console.log("\n" + "=".repeat(50));
console.log(`Results: ${passed} passed, ${failed} failed`);
console.log(
  passed > 0 && failed === 0
    ? "✅ ALL STROKE TESTS PASSED"
    : "❌ SOME STROKE TESTS FAILED"
);
process.exit(failed === 0 ? 0 : 1);
