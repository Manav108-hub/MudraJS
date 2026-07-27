import { GestureSDK } from "../src/sdk/GestureSDK";
import { FrameFeatures, Landmark, TwoHandFrame, LANDMARK } from "../src/types";

// --- Helpers ---

/** Builds a synthetic OpenPalm hand at a given wrist position. */
function buildOpenPalmHand(wristX: number, wristY: number = 0.9): Landmark[] {
  const landmarks: Landmark[] = new Array(21);
  landmarks[0] = { x: wristX, y: wristY, z: 0 };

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

/** Builds a Fist hand at a given wrist position. */
function buildFistHand(wristX: number): Landmark[] {
  const landmarks: Landmark[] = new Array(21);
  landmarks[0] = { x: wristX, y: 0.9, z: 0 };

  // Thumb — curled in (close to index MCP, short extension ratio)
  landmarks[1] = { x: wristX - 0.05, y: 0.75, z: 0 };
  landmarks[2] = { x: wristX - 0.08, y: 0.65, z: 0 };
  landmarks[3] = { x: wristX - 0.10, y: 0.61, z: 0 };
  landmarks[4] = { x: wristX - 0.12, y: 0.62, z: 0 };

  // All 4 fingers curled: tip folds back toward MCP (acute angle at PIP)
  const fingerConfigs = [
    { mcp: 5, pip: 6, dip: 7, tip: 8, xOff: -0.10 },
    { mcp: 9, pip: 10, dip: 11, tip: 12, xOff: 0.0 },
    { mcp: 13, pip: 14, dip: 15, tip: 16, xOff: 0.10 },
    { mcp: 17, pip: 18, dip: 19, tip: 20, xOff: 0.18 },
  ];
  for (const f of fingerConfigs) {
    landmarks[f.mcp] = { x: wristX + f.xOff, y: 0.6, z: 0 };
    landmarks[f.pip] = { x: wristX + f.xOff + 0.02, y: 0.55, z: 0 };
    landmarks[f.dip] = { x: wristX + f.xOff + 0.04, y: 0.6, z: 0 };
    landmarks[f.tip] = { x: wristX + f.xOff + 0.05, y: 0.62, z: 0 };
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
// Test 1: processTwoHandFrame emits independent events per hand
// ==========================================================================
console.log("\n--- Test 1: Independent events per hand ---");
{
  const sdk = new GestureSDK({ twoHanded: true, handFoundHysteresis: 1, staticHysteresis: 1 });
  const gestureEvents: any[] = [];

  sdk.on("gesture", (e: any) => gestureEvents.push(e));

  const frame: TwoHandFrame = {
    left: { landmarks: buildFistHand(0.3) },
    right: { landmarks: buildOpenPalmHand(0.7) },
    timestamp: 100,
  };

  sdk.processTwoHandFrame(frame);

  assert(gestureEvents.length === 2, `Got 2 gesture events (got ${gestureEvents.length})`);

  const gestures = gestureEvents.map((e) => e.gesture);
  assert(gestures.includes("OpenPalm"), "OpenPalm detected (right hand)");
  assert(gestures.includes("Fist"), "Fist detected (left hand)");
}

// ==========================================================================
// Test 2: handedness is correct on emitted events
// ==========================================================================
console.log("\n--- Test 2: Correct handedness on events ---");
{
  const sdk = new GestureSDK({ twoHanded: true, handFoundHysteresis: 1, staticHysteresis: 1 });
  const gestureEvents: any[] = [];

  sdk.on("gesture", (e: any) => gestureEvents.push(e));

  const frame: TwoHandFrame = {
    left: { landmarks: buildFistHand(0.3) },
    right: { landmarks: buildOpenPalmHand(0.7) },
    timestamp: 100,
  };

  sdk.processTwoHandFrame(frame);

  const palmEvent = gestureEvents.find((e) => e.gesture === "OpenPalm");
  const fistEvent = gestureEvents.find((e) => e.gesture === "Fist");

  assert(palmEvent?.handedness === "Right", `OpenPalm handedness is Right (got ${palmEvent?.handedness})`);
  assert(fistEvent?.handedness === "Left", `Fist handedness is Left (got ${fistEvent?.handedness})`);
}

// ==========================================================================
// Test 3: Only right hand present — left pipeline stays silent
// ==========================================================================
console.log("\n--- Test 3: Only right hand present ---");
{
  const sdk = new GestureSDK({ twoHanded: true, handFoundHysteresis: 1, staticHysteresis: 1 });
  const gestureEvents: any[] = [];

  sdk.on("gesture", (e: any) => gestureEvents.push(e));

  const frame: TwoHandFrame = {
    left: null,
    right: { landmarks: buildOpenPalmHand(0.5) },
    timestamp: 100,
  };

  sdk.processTwoHandFrame(frame);

  assert(gestureEvents.length === 1, `Got 1 event (got ${gestureEvents.length})`);
  assert(gestureEvents[0].gesture === "OpenPalm", "OpenPalm detected");
  assert(gestureEvents[0].handedness === "Right", "Handedness is Right");
}

// ==========================================================================
// Test 4: Only left hand present — right pipeline stays silent
// ==========================================================================
console.log("\n--- Test 4: Only left hand present ---");
{
  const sdk = new GestureSDK({ twoHanded: true, handFoundHysteresis: 1, staticHysteresis: 1 });
  const gestureEvents: any[] = [];

  sdk.on("gesture", (e: any) => gestureEvents.push(e));

  const frame: TwoHandFrame = {
    left: { landmarks: buildFistHand(0.3) },
    right: null,
    timestamp: 100,
  };

  sdk.processTwoHandFrame(frame);

  assert(gestureEvents.length === 1, `Got 1 event (got ${gestureEvents.length})`);
  assert(gestureEvents[0].gesture === "Fist", "Fist detected");
  assert(gestureEvents[0].handedness === "Left", "Handedness is Left");
}

// ==========================================================================
// Test 5: onFrame fires per visible hand in two-hand mode
// ==========================================================================
console.log("\n--- Test 5: onFrame fires per visible hand ---");
{
  const sdk = new GestureSDK({ twoHanded: true, handFoundHysteresis: 1, staticHysteresis: 1 });
  const features: FrameFeatures[] = [];

  sdk.onFrame((f) => features.push(f));

  const frame: TwoHandFrame = {
    left: { landmarks: buildFistHand(0.3) },
    right: { landmarks: buildOpenPalmHand(0.7) },
    timestamp: 100,
  };

  sdk.processTwoHandFrame(frame);

  assert(features.length === 2, `onFrame fired twice (got ${features.length})`);

  const rightFeature = features.find((f) => f.handedness === "Right");
  const leftFeature = features.find((f) => f.handedness === "Left");

  assert(rightFeature !== undefined, "Got Right hand features");
  assert(leftFeature !== undefined, "Got Left hand features");
  assert(rightFeature?.gripType === "OpenPalm", `Right grip is OpenPalm (got ${rightFeature?.gripType})`);
  assert(leftFeature?.gripType === "Fist", `Left grip is Fist (got ${leftFeature?.gripType})`);
}

// ==========================================================================
// Test 6: HandCoordination populated when both hands visible
// ==========================================================================
console.log("\n--- Test 6: HandCoordination when both hands visible ---");
{
  const sdk = new GestureSDK({ twoHanded: true, handFoundHysteresis: 1, staticHysteresis: 1 });
  const features: FrameFeatures[] = [];

  sdk.onFrame((f) => features.push(f));

  // Feed 2 frames so velocity can be computed for stabilization check
  sdk.processTwoHandFrame({
    left: { landmarks: buildFistHand(0.3) },
    right: { landmarks: buildOpenPalmHand(0.7) },
    timestamp: 0,
  });
  sdk.processTwoHandFrame({
    left: { landmarks: buildFistHand(0.3) }, // Same position = steady
    right: { landmarks: buildOpenPalmHand(0.7) },
    timestamp: 33,
  });

  // Features from last frame should have coordination
  const lastFeatures = features.slice(-2);

  const rightFeature = lastFeatures.find((f) => f.handedness === "Right");
  const leftFeature = lastFeatures.find((f) => f.handedness === "Left");

  assert(rightFeature?.coordination !== undefined, "Right features have coordination data");
  assert(leftFeature?.coordination !== undefined, "Left features have coordination data");

  if (rightFeature?.coordination) {
    assert(
      typeof rightFeature.coordination.interHandDistance === "number",
      "interHandDistance is a number",
    );
    assert(
      rightFeature.coordination.interHandDistance > 0.3,
      `interHandDistance > 0.3 (got ${rightFeature.coordination.interHandDistance.toFixed(2)})`,
    );
    assert(
      rightFeature.coordination.stabilizingHandSteady === true,
      `Stabilizing hand is steady (same position both frames)`,
    );
  }
}

// ==========================================================================
// Test 7: coordination is undefined when only one hand visible
// ==========================================================================
console.log("\n--- Test 7: No coordination with single hand ---");
{
  const sdk = new GestureSDK({ twoHanded: true, handFoundHysteresis: 1, staticHysteresis: 1 });
  const features: FrameFeatures[] = [];

  sdk.onFrame((f) => features.push(f));

  sdk.processTwoHandFrame({
    left: null,
    right: { landmarks: buildOpenPalmHand(0.5) },
    timestamp: 100,
  });

  assert(features.length === 1, `Got 1 feature (got ${features.length})`);
  assert(features[0].coordination === undefined, "coordination is undefined with single hand");
}

// ==========================================================================
// Test 8: Backward compat — processFrame still works (single-hand mode)
// ==========================================================================
console.log("\n--- Test 8: processFrame backward compat ---");
{
  const sdk = new GestureSDK({ handFoundHysteresis: 1, staticHysteresis: 1 });
  const gestureEvents: any[] = [];

  sdk.on("gesture", (e: any) => gestureEvents.push(e));

  sdk.processFrame(buildOpenPalmHand(0.5), 100, "Right", 0.95);

  assert(gestureEvents.length === 1, `Got 1 gesture event (got ${gestureEvents.length})`);
  assert(gestureEvents[0].gesture === "OpenPalm", "OpenPalm detected via processFrame");
}

// ==========================================================================
// Test 9: Independent handFound / handLost per hand
// ==========================================================================
console.log("\n--- Test 9: Independent handFound/handLost per hand ---");
{
  const sdk = new GestureSDK({ twoHanded: true, handFoundHysteresis: 2, handLostHysteresis: 2 });
  const handFoundEvents: string[] = [];
  const handLostEvents: string[] = [];

  sdk.on("handFound", () => handFoundEvents.push("found"));
  sdk.on("handLost", () => handLostEvents.push("lost"));

  // Frame 1: both hands
  sdk.processTwoHandFrame({
    left: { landmarks: buildFistHand(0.3) },
    right: { landmarks: buildOpenPalmHand(0.7) },
    timestamp: 0,
  });
  assert(handFoundEvents.length === 0, "No handFound yet (hysteresis=2, frame 1)");

  // Frame 2: both hands — should trigger handFound
  sdk.processTwoHandFrame({
    left: { landmarks: buildFistHand(0.3) },
    right: { landmarks: buildOpenPalmHand(0.7) },
    timestamp: 33,
  });
  assert(handFoundEvents.length === 2, `Two handFound events at frame 2 (got ${handFoundEvents.length})`);

  // Frame 3: remove left hand
  sdk.processTwoHandFrame({
    left: null,
    right: { landmarks: buildOpenPalmHand(0.7) },
    timestamp: 66,
  });
  assert(handLostEvents.length === 0, "No handLost yet (hysteresis=2, frame 1 absent)");

  // Frame 4: left hand still absent
  sdk.processTwoHandFrame({
    left: null,
    right: { landmarks: buildOpenPalmHand(0.7) },
    timestamp: 100,
  });
  assert(handLostEvents.length === 1, `One handLost event (got ${handLostEvents.length})`);
}

// ==========================================================================
// Test 10: reset() clears both pipelines
// ==========================================================================
console.log("\n--- Test 10: reset() clears both pipelines ---");
{
  const sdk = new GestureSDK({ twoHanded: true, handFoundHysteresis: 1 });
  let handFoundCount = 0;

  sdk.on("handFound", () => handFoundCount++);

  // Build presence
  sdk.processTwoHandFrame({
    left: { landmarks: buildFistHand(0.3) },
    right: { landmarks: buildOpenPalmHand(0.7) },
    timestamp: 0,
  });
  assert(handFoundCount === 2, `Two handFound before reset (got ${handFoundCount})`);

  // Reset
  sdk.reset();
  handFoundCount = 0;

  // Should need to re-establish hand presence
  sdk.processTwoHandFrame({
    left: { landmarks: buildFistHand(0.3) },
    right: { landmarks: buildOpenPalmHand(0.7) },
    timestamp: 100,
  });
  assert(handFoundCount === 2, `Two handFound after reset (got ${handFoundCount})`);
}

// ==========================================================================
// Summary
// ==========================================================================
console.log("\n" + "=".repeat(50));
console.log(`Results: ${passed} passed, ${failed} failed`);
console.log(
  passed > 0 && failed === 0
    ? "✅ ALL TWO-HAND TESTS PASSED"
    : "❌ SOME TWO-HAND TESTS FAILED"
);
process.exit(failed === 0 ? 0 : 1);
