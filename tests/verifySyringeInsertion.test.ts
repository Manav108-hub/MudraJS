import { Landmark, LANDMARK, HandFrame } from "../src/types";
import { SyringeInsertionStateMachine } from "../src/gestures/dynamic/syringeInsertion";
import { isPrecisionGrip } from "../src/gestures/static/isPrecisionGrip";
import { angleAt } from "../src/utils/geometry";

// --- Helpers ---

/**
 * Builds a synthetic 21-point hand in precision grip pose with controllable
 * wrist position along a "forward" axis.
 *
 * The hand is oriented so the wrist → middle-MCP vector points along
 * the negative Y axis (wrist at y=0.8, middle-MCP at y=0.55 → "forward"
 * is toward decreasing Y).
 *
 * @param wristY    Wrist Y position (moving this toward 0 = forward motion)
 * @param wristX    Optional wrist X position for lateral jitter tests (default 0.5)
 *
 * Grip shape: thumb tip touching index tip (pinched), index partially bent
 * at ~90° (PIP angle), middle/ring/pinky all curled (<100° PIP angle).
 */
function buildPrecisionGripFrame(wristY: number, wristX: number = 0.5): Landmark[] {
  const landmarks: Landmark[] = new Array(21).fill(null).map(() => ({ x: 0.5, y: 0.5, z: 0 }));

  // Wrist (0)
  landmarks[0] = { x: wristX, y: wristY, z: 0.0 };

  // Thumb: CMC(1), MCP(2), IP(3), TIP(4)
  // Thumb NOT extended: tip close to index MCP → normalizedDist < 0.65
  // Also thumb tip close to index tip for pinch proximity < 0.35 × palmSize
  landmarks[1] = { x: wristX - 0.05, y: wristY - 0.10, z: 0.0 };
  landmarks[2] = { x: wristX - 0.07, y: wristY - 0.15, z: 0.0 };
  landmarks[3] = { x: wristX - 0.04, y: wristY - 0.20, z: 0.0 };
  // Thumb tip: positioned very close to index tip for pinch
  landmarks[4] = { x: wristX - 0.08, y: wristY - 0.24, z: 0.0 };

  // Index finger: MCP(5), PIP(6), DIP(7), TIP(8)
  // PIP angle should be ~90° (between 70° and 140°) — partially bent barrel grip
  // MCP→PIP goes upward, PIP→TIP turns sideways to create ~90° bend
  landmarks[5] = { x: wristX - 0.10, y: wristY - 0.15, z: 0.0 };   // INDEX_MCP
  landmarks[6] = { x: wristX - 0.10, y: wristY - 0.25, z: 0.0 };   // INDEX_PIP
  landmarks[7] = { x: wristX - 0.05, y: wristY - 0.25, z: 0.0 };   // INDEX_DIP
  landmarks[8] = { x: wristX - 0.02, y: wristY - 0.24, z: 0.0 };   // INDEX_TIP

  // Middle finger: MCP(9), PIP(10), DIP(11), TIP(12) — curled (<100°)
  // Place MCP at the "forward" reference point for the hand axis
  landmarks[9]  = { x: wristX, y: wristY - 0.25, z: 0.0 };          // MIDDLE_MCP
  landmarks[10] = { x: wristX, y: wristY - 0.35, z: 0.0 };          // MIDDLE_PIP
  // TIP curls back toward MCP to create a tight angle
  landmarks[11] = { x: wristX + 0.038, y: wristY - 0.318, z: 0.0 }; // MIDDLE_DIP
  landmarks[12] = { x: wristX + 0.077, y: wristY - 0.286, z: 0.0 }; // MIDDLE_TIP

  // Ring finger: MCP(13), PIP(14), DIP(15), TIP(16) — curled
  landmarks[13] = { x: wristX + 0.10, y: wristY - 0.15, z: 0.0 };
  landmarks[14] = { x: wristX + 0.10, y: wristY - 0.25, z: 0.0 };
  landmarks[15] = { x: wristX + 0.138, y: wristY - 0.218, z: 0.0 };
  landmarks[16] = { x: wristX + 0.177, y: wristY - 0.186, z: 0.0 };

  // Pinky finger: MCP(17), PIP(18), DIP(19), TIP(20) — curled
  landmarks[17] = { x: wristX + 0.18, y: wristY - 0.15, z: 0.0 };
  landmarks[18] = { x: wristX + 0.18, y: wristY - 0.25, z: 0.0 };
  landmarks[19] = { x: wristX + 0.218, y: wristY - 0.218, z: 0.0 };
  landmarks[20] = { x: wristX + 0.257, y: wristY - 0.186, z: 0.0 };

  return landmarks;
}

/**
 * Builds a frame with open palm (NOT precision grip).
 * All fingers straight, thumb extended.
 */
function buildOpenPalmFrame(wristY: number, wristX: number = 0.5): Landmark[] {
  const landmarks: Landmark[] = new Array(21).fill(null).map(() => ({ x: 0.5, y: 0.5, z: 0 }));

  landmarks[0] = { x: wristX, y: wristY, z: 0 };

  // Thumb — extended far from index MCP
  landmarks[1] = { x: wristX - 0.05, y: wristY - 0.10, z: 0 };
  landmarks[2] = { x: wristX - 0.10, y: wristY - 0.15, z: 0 };
  landmarks[3] = { x: wristX - 0.20, y: wristY - 0.22, z: 0 };
  landmarks[4] = { x: wristX - 0.35, y: wristY - 0.25, z: 0 };

  // All 4 fingers straight (PIP angle ~180°)
  const fingerConfigs = [
    { mcp: 5, pip: 6, dip: 7, tip: 8, xOff: -0.10 },
    { mcp: 9, pip: 10, dip: 11, tip: 12, xOff: 0.0 },
    { mcp: 13, pip: 14, dip: 15, tip: 16, xOff: 0.10 },
    { mcp: 17, pip: 18, dip: 19, tip: 20, xOff: 0.18 },
  ];
  for (const f of fingerConfigs) {
    landmarks[f.mcp] = { x: wristX + f.xOff, y: wristY - 0.15, z: 0 };
    landmarks[f.pip] = { x: wristX + f.xOff, y: wristY - 0.25, z: 0 };
    landmarks[f.dip] = { x: wristX + f.xOff, y: wristY - 0.33, z: 0 };
    landmarks[f.tip] = { x: wristX + f.xOff, y: wristY - 0.40, z: 0 };
  }

  return landmarks;
}

/** Wrap landmarks + timestamp into a HandFrame. */
function makeFrame(landmarks: Landmark[], timestamp: number): HandFrame {
  return { landmarks, timestamp, handedness: "Right" };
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
// Sanity check: verify the synthetic frame actually classifies as precision grip
// ==========================================================================
console.log("\n--- Sanity: isPrecisionGrip on synthetic frame ---");
{
  const lm = buildPrecisionGripFrame(0.8);

  // Debug: print key angles/distances
  const indexAngle = angleAt(lm[LANDMARK.INDEX_MCP], lm[LANDMARK.INDEX_PIP], lm[LANDMARK.INDEX_TIP]);
  const middleAngle = angleAt(lm[LANDMARK.MIDDLE_MCP], lm[LANDMARK.MIDDLE_PIP], lm[LANDMARK.MIDDLE_TIP]);
  const ringAngle = angleAt(lm[LANDMARK.RING_MCP], lm[LANDMARK.RING_PIP], lm[LANDMARK.RING_TIP]);
  const pinkyAngle = angleAt(lm[LANDMARK.PINKY_MCP], lm[LANDMARK.PINKY_PIP], lm[LANDMARK.PINKY_TIP]);
  console.log(`  Index PIP angle: ${indexAngle.toFixed(1)}° (need 70-140)`);
  console.log(`  Middle PIP angle: ${middleAngle.toFixed(1)}° (need <100)`);
  console.log(`  Ring PIP angle: ${ringAngle.toFixed(1)}° (need <100)`);
  console.log(`  Pinky PIP angle: ${pinkyAngle.toFixed(1)}° (need <100)`);

  assert(isPrecisionGrip(lm), "Synthetic precision grip frame passes isPrecisionGrip");
  assert(!isPrecisionGrip(buildOpenPalmFrame(0.8)), "Open palm frame does NOT pass isPrecisionGrip");
}

// ==========================================================================
// Test 1: Full valid insertion — progress increases to 1.0, then completes
// ==========================================================================
console.log("\n--- Test 1: Full valid insertion ---");
{
  const progressValues: number[] = [];
  let completed = false;
  let cancelReason: string | null = null;

  const machine = new SyringeInsertionStateMachine(
    {
      gripHoldFrames: 3,       // reduced for test brevity
      maxInsertionDepth: 0.20, // shorter depth for test
      minStraightness: 0.80,
      minSpeed: 0.05,
      maxSpeed: 5.0,
    },
    {
      onProgress: (p) => progressValues.push(p),
      onComplete: () => { completed = true; },
      onCancel: (r) => { cancelReason = r; },
    },
  );

  // Phase 1: Grip hold — hand stationary at wristY=0.80 (no forward motion)
  // These frames establish the grip without any movement
  for (let i = 0; i < 4; i++) {
    machine.processFrame(makeFrame(buildPrecisionGripFrame(0.80), i * 30));
  }

  assert(progressValues.length === 0, "No progress during grip-hold phase");
  assert(machine.getState() === "GRIP_HELD", "State is GRIP_HELD after hold frames");

  // Phase 2: Forward motion — wrist moves from 0.80 → 0.55
  // (forward = decreasing Y since wrist→middleMCP points in -Y)
  // Total forward travel = 0.25 → should exceed maxInsertionDepth of 0.20
  const forwardPositions = [0.78, 0.75, 0.72, 0.69, 0.66, 0.63, 0.60, 0.57, 0.55];
  for (let i = 0; i < forwardPositions.length; i++) {
    machine.processFrame(
      makeFrame(buildPrecisionGripFrame(forwardPositions[i]), (i + 4) * 30),
    );
  }

  assert(progressValues.length > 0, "onProgress fires during forward motion");
  assert(completed, "onComplete fires when progress reaches 1.0");
  assert(cancelReason === null, "No cancel event during valid insertion");

  // Verify progress was monotonically increasing
  let monotonic = true;
  for (let i = 1; i < progressValues.length; i++) {
    if (progressValues[i] < progressValues[i - 1] - 0.001) {
      monotonic = false;
      break;
    }
  }
  assert(monotonic, "Progress values are monotonically increasing");
}

// ==========================================================================
// Test 2: Grip released mid-motion → should cancel with "gripLost"
// ==========================================================================
console.log("\n--- Test 2: Grip released mid-motion ---");
{
  const progressValues: number[] = [];
  let completed = false;
  let cancelReason: string | null = null;

  const machine = new SyringeInsertionStateMachine(
    {
      gripHoldFrames: 3,
      maxInsertionDepth: 0.30,
      minStraightness: 0.80,
      minSpeed: 0.05,
      maxSpeed: 5.0,
    },
    {
      onProgress: (p) => progressValues.push(p),
      onComplete: () => { completed = true; },
      onCancel: (r) => { cancelReason = r; },
    },
  );

  // Phase 1: Grip hold
  for (let i = 0; i < 4; i++) {
    machine.processFrame(makeFrame(buildPrecisionGripFrame(0.80), i * 30));
  }

  // Phase 2: Some forward motion with grip
  machine.processFrame(makeFrame(buildPrecisionGripFrame(0.77), 120));
  machine.processFrame(makeFrame(buildPrecisionGripFrame(0.74), 150));
  machine.processFrame(makeFrame(buildPrecisionGripFrame(0.71), 180));

  // Phase 3: Grip breaks — switch to open palm (NOT precision grip)
  machine.processFrame(makeFrame(buildOpenPalmFrame(0.68), 210));

  assert(!completed, "Insertion does NOT complete when grip breaks");
  assert(cancelReason === "gripLost", "Cancel reason is 'gripLost'");
}

// ==========================================================================
// Test 3: Non-linear jitter — should NOT falsely progress
// ==========================================================================
console.log("\n--- Test 3: Non-linear jitter rejects insertion ---");
{
  const progressValues: number[] = [];
  let completed = false;
  let cancelReason: string | null = null;

  const machine = new SyringeInsertionStateMachine(
    {
      gripHoldFrames: 3,
      maxInsertionDepth: 0.30,
      minStraightness: 0.85, // High threshold — jitter should fail this
      minSpeed: 0.05,
      maxSpeed: 5.0,
    },
    {
      onProgress: (p) => progressValues.push(p),
      onComplete: () => { completed = true; },
      onCancel: (r) => { cancelReason = r; },
    },
  );

  // Phase 1: Grip hold (stationary)
  for (let i = 0; i < 4; i++) {
    machine.processFrame(makeFrame(buildPrecisionGripFrame(0.80), i * 30));
  }

  // Phase 2: Forward motion WITH large lateral jitter
  // The hand zigzags left and right while moving forward,
  // which should produce low straightness
  const jitterSequence = [
    { y: 0.78, x: 0.60 },  // right
    { y: 0.76, x: 0.35 },  // far left
    { y: 0.74, x: 0.65 },  // far right
    { y: 0.72, x: 0.30 },  // far left
    { y: 0.70, x: 0.70 },  // far right
    { y: 0.68, x: 0.35 },  // far left
    { y: 0.66, x: 0.65 },  // far right
    { y: 0.64, x: 0.30 },  // far left
  ];

  for (let i = 0; i < jitterSequence.length; i++) {
    machine.processFrame(
      makeFrame(
        buildPrecisionGripFrame(jitterSequence[i].y, jitterSequence[i].x),
        (i + 4) * 30,
      ),
    );
  }

  assert(!completed, "Jittery motion does NOT complete insertion");
  // Should have either cancelled with 'jitter' or never made significant progress
  const madeSignificantProgress = progressValues.some(p => p > 0.5);
  assert(!madeSignificantProgress, "Jittery motion does NOT make significant progress");
}

// ==========================================================================
// Test 4: Reversal/retraction — should cancel, not silently reset
// ==========================================================================
console.log("\n--- Test 4: Reversal cancels with 'reversal' ---");
{
  const progressValues: number[] = [];
  let completed = false;
  let cancelReason: string | null = null;

  const machine = new SyringeInsertionStateMachine(
    {
      gripHoldFrames: 3,
      maxInsertionDepth: 0.30,
      minStraightness: 0.80,
      minSpeed: 0.05,
      maxSpeed: 5.0,
    },
    {
      onProgress: (p) => progressValues.push(p),
      onComplete: () => { completed = true; },
      onCancel: (r) => { cancelReason = r; },
    },
  );

  // Phase 1: Grip hold
  for (let i = 0; i < 4; i++) {
    machine.processFrame(makeFrame(buildPrecisionGripFrame(0.80), i * 30));
  }

  // Phase 2: Forward motion (wristY decreasing = forward)
  machine.processFrame(makeFrame(buildPrecisionGripFrame(0.77), 120));
  machine.processFrame(makeFrame(buildPrecisionGripFrame(0.74), 150));
  machine.processFrame(makeFrame(buildPrecisionGripFrame(0.71), 180));

  // Phase 3: REVERSAL — hand moves backward (wristY increasing)
  // This is a significant retraction, not tracking noise
  machine.processFrame(makeFrame(buildPrecisionGripFrame(0.76), 210));
  machine.processFrame(makeFrame(buildPrecisionGripFrame(0.81), 240));

  assert(!completed, "Reversal does NOT complete insertion");
  assert(cancelReason === "reversal", "Cancel reason is 'reversal' (not silent reset)");
}

// ==========================================================================
// Test 5: Pre-trigger guard — no progress during grip-hold phase
// ==========================================================================
console.log("\n--- Test 5: Pre-trigger guard (no progress during hold) ---");
{
  const progressValues: number[] = [];
  let completed = false;
  let cancelReason: string | null = null;

  const machine = new SyringeInsertionStateMachine(
    {
      gripHoldFrames: 5,       // More frames to hold
      maxInsertionDepth: 0.20,
      minStraightness: 0.80,
      minSpeed: 0.05,
      maxSpeed: 5.0,
    },
    {
      onProgress: (p) => progressValues.push(p),
      onComplete: () => { completed = true; },
      onCancel: (r) => { cancelReason = r; },
    },
  );

  // Feed frames that have BOTH precision grip AND forward motion,
  // but fewer than gripHoldFrames. The hand is already moving forward
  // during the hold period — progress should NOT fire until hold completes.
  const earlyMotionFrames = [
    { y: 0.80, t: 0 },
    { y: 0.78, t: 30 },   // forward motion already happening
    { y: 0.76, t: 60 },   // still moving forward
    { y: 0.74, t: 90 },   // still moving forward
  ];

  for (const f of earlyMotionFrames) {
    machine.processFrame(makeFrame(buildPrecisionGripFrame(f.y), f.t));
  }

  // At this point we've had 4 grip frames (below threshold of 5),
  // even though the hand was moving forward
  assert(
    progressValues.length === 0,
    "No onProgress fires during grip-hold phase even with forward motion",
  );
  assert(machine.getState() === "IDLE", "State is still IDLE before hold threshold reached");
  assert(!completed, "No completion during hold phase");
  assert(cancelReason === null, "No cancel during hold phase");

  // Now reach the hold threshold
  machine.processFrame(makeFrame(buildPrecisionGripFrame(0.72), 120));

  // The machine should now be in GRIP_HELD, ready to start tracking
  // but no progress should have fired from the pre-hold motion
  assert(
    machine.getState() === "GRIP_HELD" || machine.getState() === "TRACKING",
    "State transitions after hold threshold",
  );
}

// ==========================================================================
// Summary
// ==========================================================================
console.log("\n" + "=".repeat(50));
console.log(`Results: ${passed} passed, ${failed} failed`);
console.log(
  passed > 0 && failed === 0
    ? "✅ ALL SYRINGE INSERTION TESTS PASSED"
    : "❌ SOME SYRINGE INSERTION TESTS FAILED"
);
process.exit(failed === 0 ? 0 : 1);
