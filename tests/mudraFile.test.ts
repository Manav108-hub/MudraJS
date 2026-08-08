import { GestureRegistry } from "../src/registry/GestureRegistry";
import { MudraFile } from "../src/types/MudraFile";
import { SequenceMatcher } from "../src/utils/SequenceMatcher";
import { Landmark } from "../src/types";

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FAILED: ${message}`);
    process.exit(1);
  } else {
    console.log(`✅ PASSED: ${message}`);
  }
}

// Generate dummy 21 landmarks for extended open palm
function makeDummyLandmarks(extended: boolean): Landmark[] {
  const landmarks: Landmark[] = [];
  for (let i = 0; i < 21; i++) {
    landmarks.push({ x: 0.5, y: extended ? 0.2 + (i * 0.01) : 0.8 - (i * 0.01), z: 0 });
  }
  return landmarks;
}

console.log("--- Running .mudra File & SequenceMatcher Tests ---");

// Test 1: Static MudraFile matching
const staticMudra: MudraFile = {
  version: "1.0",
  name: "TestStaticPalm",
  type: "static",
  data: [[1.0, 1.0, 1.0, 1.0, 0.8]],
  threshold: 0.30,
};

const registry = new GestureRegistry();
registry.registerMudraFile(staticMudra);

assert(registry.hasGesture("TestStaticPalm"), "GestureRegistry registers static MudraFile");

const mockLm = makeDummyLandmarks(true);
const staticResult = registry.evaluateStatic("TestStaticPalm", mockLm);
assert(typeof staticResult.detected === "boolean", "Static evaluation returns valid detection result");

// Test 2: Dynamic MudraFile sequence resampling
const seqA = [[0, 0], [1, 1]];
const resampled = SequenceMatcher.resampleSequence(seqA, 5);
assert(resampled.length === 5, "SequenceMatcher resamples sequence to exact count N");
assert(resampled[0][0] === 0 && resampled[4][0] === 1, "Resampled endpoints match original sequence");

// Test 3: JSON serialization & parsing
const jsonStr = JSON.stringify(staticMudra);
registry.registerMudraJSON(jsonStr);
assert(registry.getMudraFile("TestStaticPalm")?.name === "TestStaticPalm", "registerMudraJSON parses and registers JSON");

// Test 4: Two-Hand Static MudraFile matching
const twoHandMudra: MudraFile = {
  version: "1.0",
  name: "TestDoubleOpenPalm",
  type: "two_hand_static",
  handsCount: 2,
  twoHandData: {
    left: [1.0, 1.0, 1.0, 1.0, 0.8],
    right: [1.0, 1.0, 1.0, 1.0, 0.8],
  },
  threshold: 0.30,
};

registry.registerMudraFile(twoHandMudra);
assert(registry.hasGesture("TestDoubleOpenPalm"), "GestureRegistry registers two-hand MudraFile");

const twoHandMatch = SequenceMatcher.matchTwoHandStatic(mockLm, mockLm, twoHandMudra);
assert(typeof twoHandMatch.detected === "boolean", "SequenceMatcher matchTwoHandStatic returns valid result");

console.log("🎉 All .mudra file tests passed!");
