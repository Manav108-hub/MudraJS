import { defaultRegistry } from "../src/registry/GestureRegistry";
import { computeTrajectory } from "../src/gestures/dynamic/trajectory";
import { FrameBuffer } from "../src/gestures/dynamic/frameBuffer";
import { HandFrame } from "../src/types";

// Register custom Wave gesture with Peak-to-Trough logic
defaultRegistry.registerDynamicGesture("Wave", {
  evaluate: (_trajectory, buffer) => {
    if (!buffer) return { detected: false, confidence: 0 };
    const frames = buffer.getFrames();
    if (frames.length < 6) return { detected: false, confidence: 0 };

    const xs = frames.map((f) => f.landmarks[0].x);

    const peaks = [];
    for (let i = 1; i < xs.length - 1; i++) {
      const isLocalMax = xs[i] >= xs[i - 1] && xs[i] >= xs[i + 1];
      const isLocalMin = xs[i] <= xs[i - 1] && xs[i] <= xs[i + 1];
      if (isLocalMax || isLocalMin) {
        if (peaks.length === 0 || Math.abs(xs[i] - peaks[peaks.length - 1]) >= 0.04) {
          peaks.push(xs[i]);
        }
      }
    }

    if (peaks.length >= 3) {
      const confidence = Math.min(1.0, 0.7 + peaks.length * 0.08);
      return { detected: true, confidence: Math.round(confidence * 100) / 100 };
    }

    return { detected: false, confidence: 0 };
  },
});

function buildFrame(wristX: number, timestamp: number): HandFrame {
  const landmarks = new Array(21).fill(null).map(() => ({ x: 0.5, y: 0.5, z: 0 }));
  landmarks[0] = { x: wristX, y: 0.5, z: 0 };
  landmarks[5] = { x: wristX, y: 0.4, z: 0 };  // Index MCP
  landmarks[8] = { x: wristX, y: 0.2, z: 0 };  // Index TIP (extended)
  return { landmarks, timestamp };
}

// Complete side-to-side oscillation sequence (Left -> Right -> Left -> Right -> Return)
const buffer = new FrameBuffer(600);
const waveXs = [0.30, 0.38, 0.45, 0.38, 0.30, 0.38, 0.45, 0.38];
const timestamps = [0, 50, 100, 150, 200, 250, 300, 350];

for (let i = 0; i < waveXs.length; i++) {
  buffer.push(buildFrame(waveXs[i], timestamps[i]));
}

const trajectory = computeTrajectory(buffer.getFrames());
const result = defaultRegistry.evaluateDynamic("Wave", trajectory!, buffer);

console.log("Wave Evaluation Result:", result);
