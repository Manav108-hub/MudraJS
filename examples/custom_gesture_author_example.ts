/**
 * Worked Example: Custom Gesture Authoring using MudraJS Gesture SDK
 *
 * Demonstrates:
 * 1. Registering a custom static gesture ("ThumbsUp") returning GestureResult { detected, confidence }
 * 2. Registering a custom dynamic gesture ("FastSliceDown") using exposed Trajectory tooling
 * 3. Duplicate registration protection (throwing Error)
 * 4. Deliberately replacing/overriding a gesture using overrideGesture()
 */

import {
  GestureRegistry,
  defaultRegistry,
  Landmark,
  Trajectory,
  GestureResult,
  distance,
} from "../src/index";

// Create a custom registry instance or use defaultRegistry
const registry = new GestureRegistry();

console.log("=== 1. Authoring and Registering a Custom Static Gesture ===");

/**
 * Custom Static Gesture: Thumbs Up
 * Evaluates hand landmarks and returns standard { detected: boolean, confidence: number } shape.
 */
function isThumbsUp(landmarks: Landmark[]): GestureResult {
  if (!landmarks || landmarks.length < 21) {
    return { detected: false, confidence: 0 };
  }

  const thumbExtendedUp = landmarks[4].y < landmarks[3].y && landmarks[3].y < landmarks[2].y;
  const thumbAboveIndexMcp = (landmarks[5].y - landmarks[4].y) > 0.08;
  const indexCurled = landmarks[8].y > landmarks[5].y;
  const middleCurled = landmarks[12].y > landmarks[9].y;
  const ringCurled = landmarks[16].y > landmarks[13].y;
  const pinkyCurled = landmarks[20].y > landmarks[17].y;

  if (thumbExtendedUp && thumbAboveIndexMcp && indexCurled && middleCurled && ringCurled && pinkyCurled) {
    const thumbDist = distance(landmarks[4], landmarks[2]);
    const confidence = Math.min(1.0, Math.max(0.5, thumbDist * 3));
    return { detected: true, confidence: Math.round(confidence * 100) / 100 };
  }

  return { detected: false, confidence: 0 };
}

// Register ThumbsUp into the registry
registry.registerStaticGesture("ThumbsUp", isThumbsUp);
console.log("✅ 'ThumbsUp' static gesture registered successfully.");

console.log("\n=== 2. Authoring and Registering a Custom Dynamic Gesture ===");

/**
 * Custom Dynamic Gesture: Fast Slice Down
 * Uses the exposed Trajectory type (displacement, speed, direction, straightness).
 */
registry.registerDynamicGesture("FastSliceDown", {
  windowMs: 400, // Custom window override
  cooldownMs: 500, // Custom cooldown override
  evaluate: (trajectory: Trajectory): GestureResult => {
    if (
      trajectory.direction === "down" &&
      trajectory.displacement.y > 0.25 &&
      trajectory.speed >= 1.0 &&
      trajectory.straightness >= 0.8
    ) {
      const confidence = Math.min(
        1.0,
        trajectory.straightness * (trajectory.speed / 1.5),
      );
      return { detected: true, confidence: Math.round(confidence * 100) / 100 };
    }

    return { detected: false, confidence: 0 };
  },
});
console.log("✅ 'FastSliceDown' dynamic gesture registered successfully.");

console.log("\n=== 3. Testing Duplicate Registration Error Handling ===");

try {
  // Attempting to register an existing name MUST throw an error
  registry.registerStaticGesture("ThumbsUp", isThumbsUp);
} catch (err: any) {
  console.log("✅ Exception caught as expected:", err.message);
}

console.log("\n=== 4. Deliberate Gesture Replacement using overrideGesture() ===");

// Replacing 'ThumbsUp' with an enhanced classifier using overrideGesture
registry.overrideGesture("ThumbsUp", (landmarks: Landmark[]): GestureResult => {
  const result = isThumbsUp(landmarks);
  if (result.detected) {
    return { detected: true, confidence: 1.0 }; // Force full confidence in custom override
  }
  return result;
});
console.log("✅ 'ThumbsUp' overwritten successfully using overrideGesture().");

console.log("\n=== Registered Gestures in Registry ===");
console.log("Static Gestures:", Array.from(registry.getAllStaticGestures().keys()));
console.log("Dynamic Gestures:", Array.from(registry.getAllDynamicGestures().keys()));
