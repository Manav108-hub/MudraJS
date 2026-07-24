import { GestureSDK } from "../src/sdk/GestureSDK";
import { GestureEvent, DepthPushEvent, Landmark } from "../src/types";

// --- Helpers ---

/**
 * Builds a synthetic 21-point hand that classifies as PincerGrip while
 * allowing controllable index and middle finger Z-depth push ratios.
 *
 * To produce a PincerGrip, the 5D feature vector must be close to
 * [0.50, 0.28, 0.28, 0.28, 0.48]:
 *   - Index angle ~90° (0.50): MCP→PIP→TIP forms a ~90° bend
 *   - Middle/Ring/Pinky ~50° (0.28): curled tightly
 *   - Thumb extension ratio ~0.48: thumb tip close to index MCP
 *
 * The Z-depth push is applied to the index tip and middle tip Z coordinates.
 */
function buildDepthFrame(
  indexPushRatio: number,
  middlePushRatio: number,
): Landmark[] {
  const landmarks: Landmark[] = new Array(21)
    .fill(null)
    .map(() => ({ x: 0.5, y: 0.5, z: 0 }));

  // Wrist (0) — anchor for palmSize (dist to middleMCP = 0.25)
  landmarks[0] = { x: 0.5, y: 0.8, z: 0.0 };

  // Thumb: CMC(1), MCP(2), IP(3), TIP(4)
  // thumbRatio = dist(thumbTip, indexMCP) / palmSize = 0.12 / 0.25 = 0.48
  landmarks[1] = { x: 0.35, y: 0.70, z: 0.0 };
  landmarks[2] = { x: 0.30, y: 0.65, z: 0.0 };
  landmarks[3] = { x: 0.33, y: 0.60, z: 0.0 };
  landmarks[4] = { x: 0.40, y: 0.43, z: 0.0 };  // dist to indexMCP(0.4,0.55) = 0.12

  // --- Index finger: MCP(5), PIP(6), DIP(7), TIP(8) ---
  // angleAt(MCP, PIP, TIP) = 90° → normalized 0.50
  landmarks[5] = { x: 0.4, y: 0.55, z: 0.0 };    // INDEX_MCP
  landmarks[6] = { x: 0.4, y: 0.45, z: 0.0 };    // INDEX_PIP
  landmarks[7] = { x: 0.35, y: 0.45, z: 0.0 };   // INDEX_DIP
  // TIP perpendicular to MCP→PIP at PIP, with Z push for depth tracking
  landmarks[8] = { x: 0.3, y: 0.45, z: 0.0 - 0.15 * indexPushRatio };  // INDEX_TIP

  // --- Middle finger: MCP(9), PIP(10), DIP(11), TIP(12) ---
  // angleAt(MCP, PIP, TIP) ≈ 50° → normalized 0.278
  // TIP = PIP + 0.1 * (sin50°, cos50°) rotated from PIP→MCP direction
  landmarks[9]  = { x: 0.5, y: 0.55, z: 0.0 };   // MIDDLE_MCP
  landmarks[10] = { x: 0.5, y: 0.45, z: 0.0 };   // MIDDLE_PIP
  landmarks[11] = { x: 0.462, y: 0.482, z: 0.0 }; // MIDDLE_DIP
  landmarks[12] = { x: 0.4234, y: 0.5143, z: 0.0 - 0.15 * middlePushRatio }; // MIDDLE_TIP

  // --- Ring finger: MCP(13), PIP(14), DIP(15), TIP(16) ---
  // angleAt(MCP, PIP, TIP) ≈ 50° → normalized 0.278
  landmarks[13] = { x: 0.6, y: 0.55, z: 0.0 };   // RING_MCP
  landmarks[14] = { x: 0.6, y: 0.45, z: 0.0 };   // RING_PIP
  landmarks[15] = { x: 0.562, y: 0.482, z: 0.0 }; // RING_DIP
  landmarks[16] = { x: 0.5234, y: 0.5143, z: 0.0 }; // RING_TIP

  // --- Pinky finger: MCP(17), PIP(18), DIP(19), TIP(20) ---
  // angleAt(MCP, PIP, TIP) ≈ 50° → normalized 0.278
  landmarks[17] = { x: 0.7, y: 0.55, z: 0.0 };   // PINKY_MCP
  landmarks[18] = { x: 0.7, y: 0.45, z: 0.0 };   // PINKY_PIP
  landmarks[19] = { x: 0.662, y: 0.482, z: 0.0 }; // PINKY_DIP
  landmarks[20] = { x: 0.6234, y: 0.5143, z: 0.0 }; // PINKY_TIP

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
// Test 1: DepthPush lifecycle events fire in correct order
// ==========================================================================
console.log("\n--- Test 1: DepthPush lifecycle event ordering ---");
{
  const sdk = new GestureSDK({
    depthPushConfig: {
      pushThreshold: 0.04,
      pullThreshold: 0.04,
      coMovementDelta: 0.04,
    },
    handFoundHysteresis: 1,  // fast hand detection for test
  });

  const events: string[] = [];
  const depths: number[] = [];

  sdk.on("insertionStart", (e: DepthPushEvent) => {
    events.push("insertionStart");
    depths.push(e.depth);
  });
  sdk.on("insertionComplete", (e: DepthPushEvent) => {
    events.push("insertionComplete");
    depths.push(e.depth);
  });
  sdk.on("withdrawal", (e: DepthPushEvent) => {
    events.push("withdrawal");
    depths.push(e.depth);
  });
  sdk.on("withdrawalComplete", (e: DepthPushEvent) => {
    events.push("withdrawalComplete");
    depths.push(e.depth);
  });

  // Simulate: retracted → push → peak → pull back → retracted
  const sequence = [
    // Baseline frames (retracted)
    { index: 0.0, middle: 0.0 },
    { index: 0.0, middle: 0.0 },
    { index: 0.0, middle: 0.0 },
    // Push begins
    { index: 0.3, middle: 0.0 },
    { index: 0.5, middle: 0.0 },
    // Peak
    { index: 0.8, middle: 0.0 },
    { index: 1.0, middle: 0.0 },
    // Pull back begins
    { index: 0.7, middle: 0.0 },
    { index: 0.4, middle: 0.0 },
    // Retracted
    { index: 0.1, middle: 0.0 },
    { index: 0.0, middle: 0.0 },
  ];

  for (let i = 0; i < sequence.length; i++) {
    const lm = buildDepthFrame(sequence[i].index, sequence[i].middle);
    sdk.processFrame(lm, i * 50, "Right", 0.95);
  }

  // Check we got at least insertionStart and insertionComplete
  assert(events.includes("insertionStart"), "insertionStart event fired");
  assert(events.includes("insertionComplete"), "insertionComplete event fired");

  // Check ordering: insertionStart must come before insertionComplete
  const startIdx = events.indexOf("insertionStart");
  const completeIdx = events.indexOf("insertionComplete");
  assert(startIdx < completeIdx, "insertionStart fires before insertionComplete");

  // All depth values should be numbers
  assert(depths.every(d => typeof d === "number"), "All events carry numeric depth values");
}

// ==========================================================================
// Test 2: DepthPush co-movement rejection
// ==========================================================================
console.log("\n--- Test 2: DepthPush co-movement rejection ---");
{
  const sdk = new GestureSDK({
    depthPushConfig: {
      pushThreshold: 0.04,
      pullThreshold: 0.04,
      coMovementDelta: 0.04,
    },
    handFoundHysteresis: 1,
  });

  const events: string[] = [];
  sdk.on("insertionStart", () => events.push("insertionStart"));
  sdk.on("insertionComplete", () => events.push("insertionComplete"));

  // Both fingers push forward together — should be rejected
  const coMoveSequence = [
    { index: 0.0, middle: 0.0 },
    { index: 0.0, middle: 0.0 },
    { index: 0.0, middle: 0.0 },
    { index: 0.5, middle: 0.5 },
    { index: 0.8, middle: 0.8 },
    { index: 1.0, middle: 1.0 },
  ];

  for (let i = 0; i < coMoveSequence.length; i++) {
    const lm = buildDepthFrame(coMoveSequence[i].index, coMoveSequence[i].middle);
    sdk.processFrame(lm, i * 50, "Right", 0.95);
  }

  assert(
    !events.includes("insertionComplete"),
    "Co-movement blocks insertionComplete (both fingers push together)"
  );
}

// ==========================================================================
// Test 3: Legacy Click still fires without depthPushConfig
// ==========================================================================
console.log("\n--- Test 3: Legacy Click backward compatibility ---");
{
  const sdk = new GestureSDK({
    handFoundHysteresis: 1,
  });

  const events: string[] = [];
  sdk.on("Click", () => events.push("Click"));
  sdk.on("insertionStart", () => events.push("insertionStart"));

  // Clean click sequence (same as verifyClick.test.ts)
  const clickSeq = [
    { index: 0.0, middle: 0.0 },
    { index: 0.0, middle: 0.0 },
    { index: 0.5, middle: 0.0 },
    { index: 1.0, middle: 0.0 },
    { index: 0.5, middle: 0.0 },
    { index: 0.0, middle: 0.0 },
    { index: 0.0, middle: 0.0 },
  ];

  for (let i = 0; i < clickSeq.length; i++) {
    const lm = buildDepthFrame(clickSeq[i].index, clickSeq[i].middle);
    sdk.processFrame(lm, i * 50, "Right", 0.95);
  }

  assert(events.includes("Click"), "Click event fires without depthPushConfig");
  assert(
    !events.includes("insertionStart"),
    "DepthPush lifecycle events do NOT fire without depthPushConfig"
  );
}

// ==========================================================================
// Test 4: Custom thresholds override defaults
// ==========================================================================
console.log("\n--- Test 4: Custom threshold overrides ---");
{
  // Use a very high push threshold — normal push should NOT trigger insertionComplete
  const sdk = new GestureSDK({
    depthPushConfig: {
      pushThreshold: 0.50,  // Extremely high — requires a massive push
      pullThreshold: 0.04,
      coMovementDelta: 0.04,
    },
    handFoundHysteresis: 1,
  });

  const events: string[] = [];
  sdk.on("insertionComplete", () => events.push("insertionComplete"));

  // Normal push that would trigger with default threshold (0.04) but not 0.50
  const normalPush = [
    { index: 0.0, middle: 0.0 },
    { index: 0.0, middle: 0.0 },
    { index: 0.0, middle: 0.0 },
    { index: 0.3, middle: 0.0 },
    { index: 0.5, middle: 0.0 },
    { index: 0.3, middle: 0.0 },
    { index: 0.0, middle: 0.0 },
  ];

  for (let i = 0; i < normalPush.length; i++) {
    const lm = buildDepthFrame(normalPush[i].index, normalPush[i].middle);
    sdk.processFrame(lm, i * 50, "Right", 0.95);
  }

  assert(
    !events.includes("insertionComplete"),
    "High pushThreshold (0.50) blocks insertionComplete for normal push"
  );
}

// ==========================================================================
// Test 5: Noisy (non-monotonic) withdrawal still fires withdrawalComplete
// ==========================================================================
console.log("\n--- Test 5: Noisy withdrawal still completes ---");
{
  const sdk = new GestureSDK({
    depthPushConfig: {
      pushThreshold: 0.04,
      pullThreshold: 0.04,
      coMovementDelta: 0,  // disable co-movement so we can focus on withdrawal
    },
    handFoundHysteresis: 1,
  });

  const events: string[] = [];
  sdk.on("insertionStart", () => events.push("insertionStart"));
  sdk.on("insertionComplete", () => events.push("insertionComplete"));
  sdk.on("withdrawal", () => events.push("withdrawal"));
  sdk.on("withdrawalComplete", () => events.push("withdrawalComplete"));

  // Push forward cleanly, then pull back with noisy (non-monotonic) depth
  // The small upward bumps during withdrawal should NOT abort tracking.
  const noisyWithdrawal = [
    // Baseline
    { index: 0.0, middle: 0.0 },
    { index: 0.0, middle: 0.0 },
    { index: 0.0, middle: 0.0 },
    // Push forward
    { index: 0.3, middle: 0.0 },
    { index: 0.5, middle: 0.0 },
    { index: 0.8, middle: 0.0 },
    { index: 1.0, middle: 0.0 },
    // Begin withdrawal — with noisy bumps
    { index: 0.85, middle: 0.0 },  // drop
    { index: 0.88, middle: 0.0 },  // tiny noise bump (should NOT abort)
    { index: 0.75, middle: 0.0 },  // drop more
    { index: 0.78, middle: 0.0 },  // another noise bump
    { index: 0.60, middle: 0.0 },  // drop
    { index: 0.62, middle: 0.0 },  // noise
    { index: 0.40, middle: 0.0 },  // drop
    { index: 0.20, middle: 0.0 },  // drop
    { index: 0.05, middle: 0.0 },  // almost retracted
    { index: 0.0, middle: 0.0 },   // fully retracted
  ];

  for (let i = 0; i < noisyWithdrawal.length; i++) {
    const lm = buildDepthFrame(noisyWithdrawal[i].index, noisyWithdrawal[i].middle);
    sdk.processFrame(lm, i * 50, "Right", 0.95);
  }

  assert(events.includes("insertionStart"), "insertionStart fired during noisy withdrawal test");
  assert(events.includes("insertionComplete"), "insertionComplete fired during noisy withdrawal test");
  assert(events.includes("withdrawal"), "withdrawal fired during noisy withdrawal test");
  assert(
    events.includes("withdrawalComplete"),
    "withdrawalComplete fires despite noisy non-monotonic depth samples"
  );
}

// ==========================================================================
// Test 6: Hand drift in prior buffer window uses stable EMA baseline
// ==========================================================================
console.log("\n--- Test 6: EMA baseline stable under prior hand drift ---");
{
  const sdk = new GestureSDK({
    depthPushConfig: {
      pushThreshold: 0.04,
      pullThreshold: 0.04,
      coMovementDelta: 0,  // disable co-movement to isolate baseline behavior
    },
    handFoundHysteresis: 1,
  });

  const events: string[] = [];
  sdk.on("insertionStart", () => events.push("insertionStart"));
  sdk.on("insertionComplete", () => events.push("insertionComplete"));

  // Simulate gradual hand drift over many frames (the hand slowly moves
  // to a new resting position). The EMA baseline should track this drift.
  // Then do a clean push from the new resting position.
  const driftThenPush = [
    // Initial resting position
    { index: 0.0, middle: 0.0 },
    { index: 0.0, middle: 0.0 },
    { index: 0.0, middle: 0.0 },
    // Gradual drift upward (hand repositioning, NOT a deliberate push)
    { index: 0.05, middle: 0.0 },
    { index: 0.10, middle: 0.0 },
    { index: 0.12, middle: 0.0 },
    { index: 0.15, middle: 0.0 },
    { index: 0.17, middle: 0.0 },
    { index: 0.18, middle: 0.0 },
    { index: 0.18, middle: 0.0 },
    { index: 0.18, middle: 0.0 },
    { index: 0.18, middle: 0.0 },
    { index: 0.18, middle: 0.0 },
    { index: 0.18, middle: 0.0 },
    { index: 0.18, middle: 0.0 },
    { index: 0.18, middle: 0.0 },
    // EMA baseline should now have adapted near 0.18.
    // Now do a real deliberate push from this new resting position.
    { index: 0.35, middle: 0.0 },
    { index: 0.55, middle: 0.0 },
    { index: 0.80, middle: 0.0 },
    { index: 1.0, middle: 0.0 },
  ];

  for (let i = 0; i < driftThenPush.length; i++) {
    const lm = buildDepthFrame(driftThenPush[i].index, driftThenPush[i].middle);
    sdk.processFrame(lm, i * 50, "Right", 0.95);
  }

  assert(events.includes("insertionStart"), "insertionStart fires after hand drift stabilizes");
  assert(
    events.includes("insertionComplete"),
    "insertionComplete fires using stable EMA baseline (not stale buffer start)"
  );
}

// ==========================================================================
// Summary
// ==========================================================================
console.log("\n" + "=".repeat(50));
console.log(`Results: ${passed} passed, ${failed} failed`);
console.log(
  passed > 0 && failed === 0
    ? "✅ ALL DEPTH PUSH TESTS PASSED"
    : "❌ SOME DEPTH PUSH TESTS FAILED"
);
process.exit(failed === 0 ? 0 : 1);
