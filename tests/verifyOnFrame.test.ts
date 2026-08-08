import { MudraSDK as GestureSDK } from "../src/sdk/MudraSDK";
import { FrameFeatures, Landmark, LANDMARK } from "../src/types";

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

/** Builds a hand with controllable index Z-depth for testing depth field. */
function buildDepthHand(indexTipZ: number): Landmark[] {
  const lm = buildOpenPalmHand(0.5);
  // Override index tip Z to control depth
  lm[LANDMARK.INDEX_TIP] = { x: lm[LANDMARK.INDEX_TIP].x, y: lm[LANDMARK.INDEX_TIP].y, z: indexTipZ };
  return lm;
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
// Test 1: onFrame callback fires every frame
// ==========================================================================
console.log("\n--- Test 1: onFrame fires every frame ---");
{
  const sdk = new GestureSDK({ handFoundHysteresis: 1 });
  const frames: FrameFeatures[] = [];

  sdk.onFrame((f) => frames.push(f));

  // Feed 5 frames
  for (let i = 0; i < 5; i++) {
    const lm = buildOpenPalmHand(0.5);
    sdk.processFrame(lm, i * 33, "Right", 0.95);
  }

  assert(frames.length === 5, `onFrame called 5 times (got ${frames.length})`);
}

// ==========================================================================
// Test 2: FrameFeatures has all required fields
// ==========================================================================
console.log("\n--- Test 2: FrameFeatures field completeness ---");
{
  const sdk = new GestureSDK({ handFoundHysteresis: 1 });
  let features: FrameFeatures | null = null;

  sdk.onFrame((f) => { features = f; });

  const lm = buildOpenPalmHand(0.5);
  sdk.processFrame(lm, 100, "Right", 0.95);

  assert(features !== null, "onFrame callback received data");
  if (features) {
    const f = features as FrameFeatures;
    assert(typeof f.gripType === "string" || f.gripType === null, "gripType is string or null");
    assert(typeof f.toolAngle === "number" && !isNaN(f.toolAngle), "toolAngle is a valid number");
    assert(typeof f.depth === "number", "depth is a number");
    assert(typeof f.velocity === "number", "velocity is a number");
    assert(f.handedness === "Right", `handedness is "Right" (got ${f.handedness})`);
    assert(Array.isArray(f.featureVector) && f.featureVector.length === 5, "featureVector is 5D array");
    assert(f.timestamp === 100, `timestamp matches (got ${f.timestamp})`);
  }
}

// ==========================================================================
// Test 3: gripType reflects current static gesture
// ==========================================================================
console.log("\n--- Test 3: gripType reflects static classification ---");
{
  const sdk = new GestureSDK({ handFoundHysteresis: 1 });
  let features: FrameFeatures | null = null;

  sdk.onFrame((f) => { features = f; });

  const lm = buildOpenPalmHand(0.5);
  sdk.processFrame(lm, 100, "Right", 0.95);

  assert(features !== null && features!.gripType === "OpenPalm", `gripType is "OpenPalm" (got: ${features?.gripType})`);
}

// ==========================================================================
// Test 4: velocity computed from 2-frame sequence
// ==========================================================================
console.log("\n--- Test 4: velocity from 2-frame wrist displacement ---");
{
  const sdk = new GestureSDK({ handFoundHysteresis: 1 });
  const velocities: number[] = [];

  sdk.onFrame((f) => velocities.push(f.velocity));

  // Frame 1: wrist at 0.3, t=0ms
  sdk.processFrame(buildOpenPalmHand(0.3), 0, "Right", 0.95);
  // Frame 2: wrist at 0.5, t=100ms (delta=0.2 in 0.1s = 2.0 units/sec)
  sdk.processFrame(buildOpenPalmHand(0.5), 100, "Right", 0.95);

  assert(velocities[0] === 0, "First frame velocity is 0 (no previous frame)");
  assert(velocities[1] > 1.5 && velocities[1] < 2.5, `Second frame velocity ≈ 2.0 (got ${velocities[1].toFixed(2)})`);
}

// ==========================================================================
// Test 5: depth reflects index finger Z-offset
// ==========================================================================
console.log("\n--- Test 5: depth from index finger Z ---");
{
  const sdk = new GestureSDK({ handFoundHysteresis: 1 });
  const depths: number[] = [];

  sdk.onFrame((f) => depths.push(f.depth));

  // Index MCP z = 0 (default), Tip z = -0.1 (pushed forward)
  // depth = MCP.z - TIP.z = 0 - (-0.1) = 0.1
  sdk.processFrame(buildDepthHand(-0.1), 100, "Right", 0.95);

  assert(Math.abs(depths[0] - 0.1) < 0.01, `depth ≈ 0.1 when tip pushed forward (got ${depths[0].toFixed(3)})`);
}

// ==========================================================================
// Test 6: toolAngle computation
// ==========================================================================
console.log("\n--- Test 6: toolAngle against reference vector ---");
{
  // Default reference: { x: 0, y: -1, z: 0 } (pointing up in screen coords = toward top)
  // Our OpenPalm hand has wrist at (0.5, 0.9) and middle tip at (0.5, 0.3)
  // Tool axis = (0.5-0.5, 0.3-0.9, 0) = (0, -0.6, 0) → same direction as ref (0, -1, 0)
  // Angle should be ≈ 0°
  const sdk = new GestureSDK({ handFoundHysteresis: 1 });
  let angle = -1;

  sdk.onFrame((f) => { angle = f.toolAngle; });
  sdk.processFrame(buildOpenPalmHand(0.5), 100, "Right", 0.95);

  assert(angle >= 0 && angle < 10, `toolAngle ≈ 0° when hand points same as ref (got ${angle.toFixed(1)}°)`);
}

// ==========================================================================
// Test 7: offFrame unregisters callback
// ==========================================================================
console.log("\n--- Test 7: offFrame unregisters callback ---");
{
  const sdk = new GestureSDK({ handFoundHysteresis: 1 });
  let callCount = 0;

  const cb = () => { callCount++; };
  sdk.onFrame(cb);

  sdk.processFrame(buildOpenPalmHand(0.5), 0, "Right", 0.95);
  assert(callCount === 1, "Callback called before offFrame");

  sdk.offFrame(cb);
  sdk.processFrame(buildOpenPalmHand(0.5), 33, "Right", 0.95);
  assert(callCount === 1, "Callback NOT called after offFrame");
}

// ==========================================================================
// Test 8: Custom referenceVector
// ==========================================================================
console.log("\n--- Test 8: Custom referenceVector ---");
{
  // Reference vector pointing right: { x: 1, y: 0, z: 0 }
  // Our tool axis is (0, -0.6, 0) → perpendicular → angle ≈ 90°
  const sdk = new GestureSDK({
    handFoundHysteresis: 1,
    referenceVector: { x: 1, y: 0, z: 0 },
  });
  let angle = -1;

  sdk.onFrame((f) => { angle = f.toolAngle; });
  sdk.processFrame(buildOpenPalmHand(0.5), 100, "Right", 0.95);

  assert(angle > 80 && angle < 100, `toolAngle ≈ 90° with perpendicular ref (got ${angle.toFixed(1)}°)`);
}

// ==========================================================================
// Summary
// ==========================================================================
console.log("\n" + "=".repeat(50));
console.log(`Results: ${passed} passed, ${failed} failed`);
console.log(
  passed > 0 && failed === 0
    ? "✅ ALL ONFRAME TESTS PASSED"
    : "❌ SOME ONFRAME TESTS FAILED"
);
process.exit(failed === 0 ? 0 : 1);
