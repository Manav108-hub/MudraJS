import { defaultRegistry } from "../src/registry/GestureRegistry";
import { computeTrajectory } from "../src/gestures/dynamic/trajectory";
import { HandFrame } from "../src/types";

// Register custom SwipeUp gesture
defaultRegistry.registerDynamicGesture("SwipeUp", {
  evaluate: (trajectory) => {
    const isUp = trajectory.direction === "up";
    const isFast = trajectory.speed > 1.2;
    const isStraight = trajectory.straightness > 0.7;
    const isSignificant = Math.abs(trajectory.displacement.y) > 0.2;
    if (isUp && isFast && isStraight && isSignificant) {
      return { detected: true, confidence: 0.9 };
    }
    return { detected: false, confidence: 0 };
  },
});

// Build synthetic upward motion frames (Y moving from 0.6 -> 0.2 over 200ms)
function buildUpwardFrame(wristY: number, timestamp: number): HandFrame {
  const landmarks = new Array(21).fill(null).map(() => ({ x: 0.5, y: 0.5, z: 0 }));
  landmarks[0] = { x: 0.5, y: wristY, z: 0 };
  return { landmarks, timestamp };
}

const frames: HandFrame[] = [
  buildUpwardFrame(0.6, 0),
  buildUpwardFrame(0.5, 50),
  buildUpwardFrame(0.4, 100),
  buildUpwardFrame(0.3, 150),
  buildUpwardFrame(0.2, 200),
];

const trajectory = computeTrajectory(frames);
const result = defaultRegistry.evaluateDynamic("SwipeUp", trajectory!);

console.log("SwipeUp Evaluation Result:", result);
// Output: { detected: true, confidence: 0.9 }
