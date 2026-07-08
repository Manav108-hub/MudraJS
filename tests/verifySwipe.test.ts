import { HandFrame } from "../src/types";
import { DynamicGestureEngine } from "../src/gestures/dynamic";

/** Builds a synthetic frame where only the wrist (landmark 0) x-position matters. */
function buildFrame(wristX: number, timestamp: number): HandFrame {
  const landmarks = new Array(21).fill(null).map(() => ({ x: 0.5, y: 0.5, z: 0 }));
  landmarks[0] = { x: wristX, y: 0.5, z: 0 };
  return { landmarks, timestamp };
}

function runSequence(engine: DynamicGestureEngine, xs: number[], timestamps: number[]) {
  let result: string | null = null;
  for (let i = 0; i < xs.length; i++) {
    const gesture = engine.processFrame(buildFrame(xs[i], timestamps[i]));
    if (gesture) result = gesture;
  }
  return result;
}

// --- Scenario 1: Fast, straight swipe right (0.2 -> 0.6 over 200ms) ---
const fastSwipe = runSequence(
  new DynamicGestureEngine(),
  [0.2, 0.3, 0.4, 0.5, 0.6],
  [0, 50, 100, 150, 200]
);
console.log("Fast straight swipe right:", fastSwipe, "(expect SwipeRight)");

// --- Scenario 2: Same distance, but slow deliberate reposition (2000ms) ---
const slowReposition = runSequence(
  new DynamicGestureEngine(),
  [0.2, 0.3, 0.4, 0.5, 0.6],
  [0, 500, 1000, 1500, 2000]
);
console.log("Slow reposition (same distance):", slowReposition, "(expect null)");

// --- Scenario 3: Oscillating motion, same final net distance, but never a straight path ---
// Each step is small enough that no early sub-window independently qualifies as a swipe
// (this is what makes it a fair test of the straightness check specifically, rather than
// accidentally testing "does a real swipe hide inside a longer sequence" instead).
const jittery = runSequence(
  new DynamicGestureEngine(),
  [0.40, 0.50, 0.30, 0.55, 0.25, 0.66],
  [0, 30, 60, 90, 120, 150]
);
console.log("Oscillating motion (fast, same-ish net distance, wavy path):", jittery, "(expect null)");

// --- Scenario 4: Fast straight swipe LEFT (mirror of scenario 1) ---
const fastSwipeLeft = runSequence(
  new DynamicGestureEngine(),
  [0.6, 0.5, 0.4, 0.3, 0.2],
  [0, 50, 100, 150, 200]
);
console.log("Fast straight swipe left:", fastSwipeLeft, "(expect SwipeLeft)");

// --- Scenario 5: Cooldown — a second fast swipe right immediately after the first should NOT fire ---
const cooldownEngine = new DynamicGestureEngine();
const firstFire = runSequence(cooldownEngine, [0.2, 0.3, 0.4, 0.5, 0.6], [0, 50, 100, 150, 200]);
// second swipe starts only 100ms after the first fired (well within the 700ms cooldown)
const secondAttempt = runSequence(cooldownEngine, [0.2, 0.3, 0.4, 0.5, 0.6], [300, 350, 400, 450, 500]);
console.log("First swipe:", firstFire, "(expect SwipeRight)");
console.log("Second swipe within cooldown:", secondAttempt, "(expect null)");

const allPassed =
  fastSwipe === "SwipeRight" &&
  slowReposition === null &&
  jittery === null &&
  fastSwipeLeft === "SwipeLeft" &&
  firstFire === "SwipeRight" &&
  secondAttempt === null;

console.log("\n" + (allPassed ? "✅ ALL CHECKS PASSED" : "❌ SOME CHECKS FAILED"));
process.exit(allPassed ? 0 : 1);
