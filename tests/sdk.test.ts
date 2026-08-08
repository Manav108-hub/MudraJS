import { MudraSDK as GestureSDK } from "../src/sdk/MudraSDK";
import { GestureEvent, Landmark } from "../src/types";
import { defaultRegistry } from "../src/registry/GestureRegistry";
import { registerBuiltInGestures } from "../src/gestures/builtins";

// --- Helpers ---

/** Builds a synthetic 21-point hand in a given pose. */
function buildHand(pose: "openPalm" | "fist"): Landmark[] {
  const wrist: Landmark = { x: 0.5, y: 0.9, z: 0 };
  const landmarks: Landmark[] = new Array(21);
  landmarks[0] = wrist;

  landmarks[1] = { x: 0.45, y: 0.75, z: 0 };
  landmarks[2] = { x: 0.42, y: 0.65, z: 0 };
  if (pose === "openPalm") {
    landmarks[3] = { x: 0.3, y: 0.58, z: 0 };
    landmarks[4] = { x: 0.15, y: 0.5, z: 0 };
  } else {
    landmarks[3] = { x: 0.4, y: 0.61, z: 0 };
    landmarks[4] = { x: 0.38, y: 0.62, z: 0 };
  }

  landmarks[5] = { x: 0.4, y: 0.6, z: 0 };
  if (pose === "openPalm") {
    landmarks[6] = { x: 0.4, y: 0.45, z: 0 };
    landmarks[7] = { x: 0.4, y: 0.37, z: 0 };
    landmarks[8] = { x: 0.4, y: 0.3, z: 0 };
  } else {
    landmarks[6] = { x: 0.42, y: 0.55, z: 0 };
    landmarks[7] = { x: 0.44, y: 0.6, z: 0 };
    landmarks[8] = { x: 0.45, y: 0.62, z: 0 };
  }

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

function buildSwipeFrameLandmarks(wristX: number): Landmark[] {
  const lm = new Array(21).fill(null).map(() => ({ x: 0.5, y: 0.5, z: 0 }));
  lm[0] = { x: wristX, y: 0.5, z: 0 };
  lm[9] = { x: 0.5, y: 0.3, z: 0 }; // middle MCP for palm size calculation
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
// Test 1: handFound / handLost events with hysteresis
// ==========================================================================
console.log("\n--- Test 1: Hand presence with hysteresis ---");
{
  const sdk = new GestureSDK({ handFoundHysteresis: 3, handLostHysteresis: 3 });
  let foundCount = 0;
  let lostCount = 0;
  sdk.on("handFound", () => foundCount++);
  sdk.on("handLost", () => lostCount++);

  const palm = buildHand("openPalm");

  // Send 2 frames — not enough for hysteresis threshold of 3
  sdk.processFrame(palm, 100);
  sdk.processFrame(palm, 200);
  assert(foundCount === 0, "handFound NOT emitted before threshold (2 frames)");

  // 3rd frame triggers handFound
  sdk.processFrame(palm, 300);
  assert(foundCount === 1, "handFound emitted at threshold (3 frames)");

  // Remove hand for 2 frames — not enough
  sdk.processFrame(null, 400);
  sdk.processFrame(null, 500);
  assert(lostCount === 0, "handLost NOT emitted before threshold (2 absent)");

  // 3rd absent frame triggers handLost
  sdk.processFrame(null, 600);
  assert(lostCount === 1, "handLost emitted at threshold (3 absent)");
}

// ==========================================================================
// Test 2: Static gesture events fire and debounce correctly
// ==========================================================================
console.log("\n--- Test 2: Static gesture events + debounce ---");
{
  const sdk = new GestureSDK({
    staticDebounceMs: 200,
    handFoundHysteresis: 1, // low threshold so gestures fire quickly
    staticHysteresis: 1,
  });
  const events: GestureEvent[] = [];
  sdk.on("OpenPalm", (e) => events.push(e));
  sdk.on("Fist", (e) => events.push(e));

  const palm = buildHand("openPalm");
  const fist = buildHand("fist");

  // Frame 1: OpenPalm fires immediately (new gesture)
  sdk.processFrame(palm, 1000);
  assert(events.length === 1, "OpenPalm fires on first detection");
  assert(events[0].gesture === "OpenPalm", "Event gesture name is OpenPalm");

  // Frame 2: Same gesture, within debounce window — should NOT re-fire
  sdk.processFrame(palm, 1050);
  assert(events.length === 1, "OpenPalm debounced (within 200ms window)");

  // Frame 3: Switch to Fist — new gesture, fires immediately regardless of debounce
  sdk.processFrame(fist, 1100);
  assert(events.length === 2, "Fist fires immediately (different gesture)");
  assert(events[1].gesture === "Fist", "Event gesture name is Fist");

  // Frame 4: Switch back to OpenPalm — new gesture again
  sdk.processFrame(palm, 1200);
  assert(events.length === 3, "OpenPalm fires again after switching away and back");

  // Frame 5: Transition to neutral pose (no gesture) — should fire gestureClear
  let clearFired = false;
  sdk.on("gestureClear", () => { clearFired = true; });
  
  // Create a neutral pose landmarks (just index extended, middle/ring/pinky/thumb curled)
  const neutral = buildHand("fist");
  neutral[6] = { x: 0.5, y: 0.45, z: 0 };
  neutral[7] = { x: 0.5, y: 0.37, z: 0 };
  neutral[8] = { x: 0.5, y: 0.3, z: 0 };
  
  sdk.processFrame(neutral, 1300);
  assert(clearFired === true, "gestureClear event fires when transitioning to neutral pose");
}

// ==========================================================================
// Test 3: The catch-all 'gesture' event fires for everything
// ==========================================================================
console.log("\n--- Test 3: Catch-all 'gesture' event ---");
{
  const sdk = new GestureSDK({ handFoundHysteresis: 1, staticHysteresis: 1 });
  const allGestures: string[] = [];
  sdk.on("gesture", (e) => allGestures.push(e.gesture));

  sdk.processFrame(buildHand("openPalm"), 2000);
  sdk.processFrame(buildHand("fist"), 2400);
  assert(allGestures.length === 2, "'gesture' event fired twice (OpenPalm + Fist)");
  assert(
    allGestures[0] === "OpenPalm" && allGestures[1] === "Fist",
    "Correct order: OpenPalm then Fist",
  );
}

// ==========================================================================
// Test 4: Dynamic gestures (swipes) flow through the SDK
// ==========================================================================
console.log("\n--- Test 4: Swipe events through SDK ---");
{
  const sdk = new GestureSDK({ handFoundHysteresis: 1 });
  const swipes: string[] = [];
  sdk.on("SwipeRight", (e) => swipes.push(e.gesture));

  // Send a fast rightward swipe sequence
  const xs = [0.2, 0.3, 0.4, 0.5, 0.6];
  const ts = [3000, 3050, 3100, 3150, 3200];
  for (let i = 0; i < xs.length; i++) {
    sdk.processFrame(buildSwipeFrameLandmarks(xs[i]), ts[i]);
  }
  assert(swipes.length === 1, "SwipeRight fires through SDK pipeline");
  assert(swipes[0] === "SwipeRight", "Swipe event gesture name correct");
}

// ==========================================================================
// Test 5: .off() removes listeners
// ==========================================================================
console.log("\n--- Test 5: .off() removes listeners ---");
{
  const sdk = new GestureSDK({ handFoundHysteresis: 1, staticHysteresis: 1 });
  let count = 0;
  const handler = () => { count++; };
  sdk.on("OpenPalm", handler);

  sdk.processFrame(buildHand("openPalm"), 4000);
  assert(count === 1, "Handler called before .off()");

  sdk.off("OpenPalm", handler);
  sdk.processFrame(buildHand("fist"), 4400);  // switch away
  sdk.processFrame(buildHand("openPalm"), 4800);  // switch back
  assert(count === 1, "Handler NOT called after .off()");
}

// ==========================================================================
// Test 6: Low-confidence frames are skipped
// ==========================================================================
console.log("\n--- Test 6: Low confidence rejection ---");
{
  const sdk = new GestureSDK({ minConfidence: 0.7, handFoundHysteresis: 1, staticHysteresis: 1 });
  let count = 0;
  sdk.on("OpenPalm", () => { count++; });

  // Confidence 0.5 is below threshold 0.7 — should be skipped
  sdk.processFrame(buildHand("openPalm"), 5000, undefined, 0.5);
  sdk.processFrame(buildHand("openPalm"), 5100, undefined, 0.5);
  assert(count === 0, "Low-confidence frames skipped (0.5 < 0.7)");

  // Confidence 0.9 is above threshold — should fire
  sdk.processFrame(buildHand("openPalm"), 5200, undefined, 0.9);
  assert(count === 1, "High-confidence frame processed (0.9 >= 0.7)");
}

// ==========================================================================
// Test 7: reset() clears all state
// ==========================================================================
console.log("\n--- Test 7: reset() ---");
{
  const sdk = new GestureSDK({ handFoundHysteresis: 1 });
  let foundCount = 0;
  sdk.on("handFound", () => foundCount++);

  sdk.processFrame(buildHand("openPalm"), 6000);
  assert(foundCount === 1, "handFound emitted before reset");

  sdk.reset();

  // After reset, hand presence tracking restarts from scratch
  sdk.processFrame(buildHand("openPalm"), 6100);
  assert(foundCount === 2, "handFound emitted again after reset (fresh state)");
}

// ==========================================================================
// Test 8: builtin: false clears registry
// ==========================================================================
console.log("\n--- Test 8: builtin: false ---");
{
  assert(defaultRegistry.hasGesture("OpenPalm") === true, "OpenPalm present before clear");
  new GestureSDK({ builtin: false });
  assert(defaultRegistry.hasGesture("OpenPalm") === false, "builtin: false clears OpenPalm");
  assert(defaultRegistry.getAllMudraFiles().size === 0, "defaultRegistry mudraFiles cleared");

  // Re-register built-ins so remaining/subsequent tests pass
  registerBuiltInGestures(defaultRegistry);
}

// ==========================================================================
// Summary
// ==========================================================================
console.log(`\n${"=".repeat(50)}`);
console.log(`Results: ${passed} passed, ${failed} failed`);
console.log(failed === 0 ? "✅ ALL SDK TESTS PASSED" : "❌ SOME SDK TESTS FAILED");
process.exit(failed === 0 ? 0 : 1);
