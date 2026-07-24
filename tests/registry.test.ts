import {
  GestureRegistry,
  defaultRegistry,
  isOpenPalm,
  isFist,
  isPoint,
  isPinch,
  Landmark,
  Trajectory,
  GestureResult,
} from "../src/index";

function assert(condition: boolean, msg: string) {
  if (!condition) {
    console.error(`❌ FAIL: ${msg}`);
    process.exit(1);
  }
  console.log(`  ✅ ${msg}`);
}

/** Mock synthetic open palm landmarks */
function makeOpenPalmLandmarks(): Landmark[] {
  const landmarks: Landmark[] = [];
  landmarks[0] = { x: 0.5, y: 0.8, z: 0 }; // WRIST
  landmarks[1] = { x: 0.45, y: 0.75, z: 0 };
  landmarks[2] = { x: 0.4, y: 0.7, z: 0 };
  landmarks[3] = { x: 0.35, y: 0.65, z: 0 };
  landmarks[4] = { x: 0.3, y: 0.6, z: 0 }; // THUMB_TIP

  // Index (5-8) straight up
  landmarks[5] = { x: 0.45, y: 0.6, z: 0 };
  landmarks[6] = { x: 0.45, y: 0.5, z: 0 };
  landmarks[7] = { x: 0.45, y: 0.4, z: 0 };
  landmarks[8] = { x: 0.45, y: 0.3, z: 0 }; // INDEX_TIP

  // Middle (9-12) straight up
  landmarks[9] = { x: 0.5, y: 0.6, z: 0 };
  landmarks[10] = { x: 0.5, y: 0.5, z: 0 };
  landmarks[11] = { x: 0.5, y: 0.4, z: 0 };
  landmarks[12] = { x: 0.5, y: 0.3, z: 0 }; // MIDDLE_TIP

  // Ring (13-16) straight up
  landmarks[13] = { x: 0.55, y: 0.6, z: 0 };
  landmarks[14] = { x: 0.55, y: 0.5, z: 0 };
  landmarks[15] = { x: 0.55, y: 0.4, z: 0 };
  landmarks[16] = { x: 0.55, y: 0.3, z: 0 }; // RING_TIP

  // Pinky (17-20) straight up
  landmarks[17] = { x: 0.6, y: 0.6, z: 0 };
  landmarks[18] = { x: 0.6, y: 0.5, z: 0 };
  landmarks[19] = { x: 0.6, y: 0.4, z: 0 };
  landmarks[20] = { x: 0.6, y: 0.3, z: 0 }; // PINKY_TIP

  return landmarks;
}

/** Mock synthetic pinch landmarks (thumb tip near index tip) */
function makePinchLandmarks(): Landmark[] {
  const lm = makeOpenPalmLandmarks();
  // Move thumb tip (4) right next to index tip (8)
  lm[4] = { x: 0.451, y: 0.301, z: 0 };
  return lm;
}

console.log("=== Test 1: Classifier Result Shape ({ detected, confidence }) ===");
const palmLm = makeOpenPalmLandmarks();
const palmRes = isOpenPalm(palmLm);
assert(typeof palmRes.detected === "boolean", "isOpenPalm returns detected boolean");
assert(typeof palmRes.confidence === "number", "isOpenPalm returns confidence number");
assert(palmRes.detected === true, "isOpenPalm returns detected: true for open palm");
assert(palmRes.confidence > 0.5, "isOpenPalm returns high confidence for open palm");

const fistRes = isFist(palmLm);
assert(fistRes.detected === false, "isFist returns detected: false for open palm");

const pinchLm = makePinchLandmarks();
const pinchRes = isPinch(pinchLm);
assert(pinchRes.detected === true, "isPinch returns detected: true for pinch pose");
assert(pinchRes.confidence > 0.5, "isPinch returns high confidence for pinch pose");

console.log("\n=== Test 2: Registry Registration & Duplicate Error Throwing ===");
const reg = new GestureRegistry();

reg.registerStaticGesture("CustomPalm", isOpenPalm);
assert(reg.hasGesture("CustomPalm"), "registerStaticGesture registers gesture");

let threwStatic = false;
try {
  reg.registerStaticGesture("CustomPalm", isOpenPalm);
} catch (err: any) {
  threwStatic = true;
  assert(err.message.includes("already registered"), "Duplicate registerStaticGesture throws error");
}
assert(threwStatic, "registerStaticGesture threw on duplicate name");

reg.registerDynamicGesture("CustomSwipe", {
  evaluate: (t: Trajectory): GestureResult => ({ detected: t.speed > 1.0, confidence: 0.9 }),
});
assert(reg.hasGesture("CustomSwipe"), "registerDynamicGesture registers dynamic gesture");

let threwDynamic = false;
try {
  reg.registerDynamicGesture("CustomSwipe", {
    evaluate: (t: Trajectory): GestureResult => ({ detected: false, confidence: 0 }),
  });
} catch (err: any) {
  threwDynamic = true;
  assert(err.message.includes("already registered"), "Duplicate registerDynamicGesture throws error");
}
assert(threwDynamic, "registerDynamicGesture threw on duplicate name");

console.log("\n=== Test 3: Gesture Override (overrideGesture) ===");
let customEvaluated = false;
reg.overrideGesture("CustomPalm", (lm: Landmark[]): GestureResult => {
  customEvaluated = true;
  return { detected: true, confidence: 1.0 };
});
const evalRes = reg.evaluateStatic("CustomPalm", palmLm);
assert(evalRes.detected === true && evalRes.confidence === 1.0, "overrideGesture updated static classifier");
assert(customEvaluated, "overridden static classifier executed");

console.log("\n=== Test 4: Default Global Registry Built-ins ===");
assert(defaultRegistry.hasGesture("OpenPalm"), "defaultRegistry has OpenPalm");
assert(defaultRegistry.hasGesture("Fist"), "defaultRegistry has Fist");
assert(defaultRegistry.hasGesture("Point"), "defaultRegistry has Point");
assert(defaultRegistry.hasGesture("Pinch"), "defaultRegistry has Pinch");
assert(defaultRegistry.hasGesture("SwipeLeft"), "defaultRegistry has SwipeLeft");
assert(defaultRegistry.hasGesture("SwipeRight"), "defaultRegistry has SwipeRight");

console.log("\n==================================================");
console.log("Results: ALL REGISTRY & CLASSIFIER TESTS PASSED ✅");
