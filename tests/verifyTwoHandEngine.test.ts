import { defaultRegistry } from "../src/registry/GestureRegistry";
import { TwoHandBuffer } from "../src/gestures/dynamic/twoHandBuffer";
import { evaluateClap, evaluateStretch, evaluateCompress } from "../src/gestures/dynamic/twoHand";
import { GestureSDK } from "../src/sdk/GestureSDK";
import { TwoHandFrame, Landmark } from "../src/types";

function buildHand(wristX: number, wristY: number = 0.5): { landmarks: Landmark[]; confidence: number } {
  const landmarks = new Array(21).fill(null).map(() => ({ x: wristX, y: wristY, z: 0 }));
  return { landmarks, confidence: 0.95 };
}

console.log("=== Testing TwoHand Engine & Gestures ===");

// --- Test 1: Built-in Clap Evaluation ---
{
  const buffer = new TwoHandBuffer(600);
  // Hands start apart (left=0.2, right=0.8, dist=0.6) and move together (left=0.45, right=0.55, dist=0.1)
  const timestamps = [0, 50, 100, 150, 200];
  const leftXs = [0.20, 0.28, 0.35, 0.40, 0.45];
  const rightXs = [0.80, 0.72, 0.65, 0.60, 0.55];

  for (let i = 0; i < timestamps.length; i++) {
    buffer.push({
      left: buildHand(leftXs[i]),
      right: buildHand(rightXs[i]),
      timestamp: timestamps[i],
    });
  }

  const res = evaluateClap(buffer);
  console.log("Test 1 (Clap):", res);
  if (!res.detected) throw new Error("Clap failed to detect");
}

// --- Test 2: Built-in Stretch Evaluation ---
{
  const buffer = new TwoHandBuffer(600);
  // Hands start close (dist=0.1) and move far apart (dist=0.6)
  const timestamps = [0, 50, 100, 150, 200];
  const leftXs = [0.45, 0.40, 0.35, 0.28, 0.20];
  const rightXs = [0.55, 0.60, 0.65, 0.72, 0.80];

  for (let i = 0; i < timestamps.length; i++) {
    buffer.push({
      left: buildHand(leftXs[i]),
      right: buildHand(rightXs[i]),
      timestamp: timestamps[i],
    });
  }

  const res = evaluateStretch(buffer);
  console.log("Test 2 (Stretch):", res);
  if (!res.detected) throw new Error("Stretch failed to detect");
}

// --- Test 3: Custom Two-Hand Gesture via SDK ---
{
  // Register custom 2-hand gesture: "DoubleHighFive"
  defaultRegistry.registerTwoHandGesture("DoubleHighFive", {
    evaluate: (buf) => {
      const frames = buf.getFrames();
      const valid = frames.filter((f) => f.left && f.right);
      if (valid.length < 3) return { detected: false, confidence: 0 };
      // Check if both hands are high on the Y axis (wrist Y < 0.25)
      const last = valid[valid.length - 1];
      if (last.left!.landmarks[0].y < 0.25 && last.right!.landmarks[0].y < 0.25) {
        return { detected: true, confidence: 0.99 };
      }
      return { detected: false, confidence: 0 };
    },
  });

  const sdk = new GestureSDK({ twoHanded: true, staticHysteresis: 1 });
  let detectedGesture = "";

  sdk.on("DoubleHighFive", (e) => {
    detectedGesture = e.gesture;
  });

  // Feed frames with high Y positions
  for (let t = 0; t <= 200; t += 50) {
    sdk.processTwoHandFrame({
      left: buildHand(0.3, 0.15),
      right: buildHand(0.7, 0.15),
      timestamp: t,
    });
  }

  console.log("Test 3 (Custom DoubleHighFive via SDK):", detectedGesture);
  if (detectedGesture !== "DoubleHighFive") throw new Error("Custom DoubleHighFive failed to fire");
}

console.log("✅ ALL TWO-HAND ENGINE TESTS PASSED!");
