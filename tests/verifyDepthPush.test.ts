import { GestureSDK } from "../src/sdk/GestureSDK";
import { GestureEvent, DepthPushEvent, Landmark } from "../src/types";

// --- Helpers ---

/**
 * Builds a synthetic 21-point hand with controllable index and middle finger
 * Z-depth push ratios. A pushRatio of 0 means retracted, 1 means fully pushed.
 */
function buildDepthFrame(
  indexPushRatio: number,
  middlePushRatio: number,
): Landmark[] {
  const landmarks: Landmark[] = new Array(21)
    .fill(null)
    .map(() => ({ x: 0.5, y: 0.5, z: 0 }));

  // Index MCP (5) and Tip (8)
  landmarks[5] = { x: 0.4, y: 0.6, z: 0.0 };
  landmarks[8] = { x: 0.4, y: 0.3, z: 0.0 - 0.15 * indexPushRatio };

  // Middle MCP (9) and Tip (12)
  landmarks[9] = { x: 0.5, y: 0.6, z: 0.0 };
  landmarks[12] = { x: 0.5, y: 0.3, z: 0.0 - 0.15 * middlePushRatio };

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
