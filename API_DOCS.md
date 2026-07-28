# API Reference — MudraJS

## Table of Contents

- [Installation](#installation)
- [MudraSDK](#gesturesdk)
  - [Constructor Options](#constructor-options)
  - [Methods](#methods)
  - [Events](#events)
- [MediaPipeSource](#mediapipesource)
- [GestureRegistry](#gestureregistry)
- [Gesture Reference](#gesture-reference)
- [Types](#types)
- [Low-Level API](#low-level-api)
- [Examples](#examples)

---

## Installation

### Option 1: npm (ESM / TypeScript)

```bash
npm install mudra.js
```

```typescript
import { MudraSDK, MediaPipeSource } from "mudra.js";
```

### Option 2: Script tag (UMD)

```html
<script src="dist/mudra.umd.js"></script>
<script>
  // All exports are available under the global `Mudra` namespace
  const sdk = new Mudra.MudraSDK();
  sdk.on("OpenPalm", (e) => console.log("Palm!", e));
</script>
```

### Option 3: CDN with MediaPipe (complete setup)

```html
<!-- MediaPipe (required) -->
<script
  src="https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils/camera_utils.js"
  crossorigin="anonymous"
></script>
<script
  src="https://cdn.jsdelivr.net/npm/@mediapipe/drawing_utils/drawing_utils.js"
  crossorigin="anonymous"
></script>
<script
  src="https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js"
  crossorigin="anonymous"
></script>

<!-- MudraJS -->
<script src="dist/mudra.umd.js"></script>
```

---

## MudraSDK

The main class. Takes raw hand landmarks in, emits gesture events out.

```typescript
import { MudraSDK } from "mudra.js";

const sdk = new MudraSDK({
  bufferWindowMs: 600,
  cooldownMs: 350,
  twoHanded: true,
});
```

### Constructor Options

```typescript
new MudraSDK(options?: MudraSDKOptions)
```

| Option                | Type                               | Default      | Description                                                                                    |
| --------------------- | ---------------------------------- | ------------ | ---------------------------------------------------------------------------------------------- |
| `staticHysteresis`    | `number`                           | `3`          | Consecutive frames required to confirm a static gesture transition                             |
| `bufferWindowMs`      | `number`                           | `600`        | Rolling buffer window for dynamic gesture detection (ms)                                       |
| `cooldownMs`          | `number`                           | `700`        | Cooldown after a dynamic gesture fires (ms)                                                    |
| `minConfidence`       | `number`                           | `0.5`        | Skip frames with detection confidence below this (0–1)                                         |
| `handFoundHysteresis` | `number`                           | `3`          | Consecutive frames with hand present before emitting `handFound`                               |
| `handLostHysteresis`  | `number`                           | `5`          | Consecutive frames without hand before emitting `handLost`                                     |
| `strokeConfig`        | `StrokeConfig`                     | `undefined`  | Enable grip-gated Stroke events (see [Stroke Config](#stroke-gated-swipe))                     |
| `customTemplates`     | `Array<{name, vector, threshold}>` | `undefined`  | Additional static gesture templates (see [Custom Templates](#custom-static-gesture-templates)) |
| `referenceVector`     | `{x, y, z}`                        | `{0, -1, 0}` | Reference vector for `toolAngle` computation in `onFrame`                                      |
| `twoHanded`           | `boolean`                          | `false`      | Enable two-hand mode with independent per-hand pipelines                                       |

### Methods

#### `.on(event, callback)` → `this`

Subscribe to a gesture or meta event. Returns `this` for chaining.

```typescript
sdk.on("OpenPalm", (event: GestureEvent) => {
  console.log(`Palm on ${event.handedness} hand at ${event.timestamp}`);
});

// Chaining
sdk
  .on("Fist", (e) => hideMenu())
  .on("OpenPalm", (e) => showMenu())
  .on("Click", (e) => selectItem());
```

#### `.off(event, callback)` → `this`

Remove a previously registered callback. Silent no-op if not registered.

```typescript
const handler = (e) => console.log(e);
sdk.on("Fist", handler);
sdk.off("Fist", handler); // Handler no longer fires
```

#### `.processFrame(landmarks, timestamp, handedness?, confidence?)`

Feed one frame of hand data into the SDK (**single-hand mode**).

```typescript
sdk.processFrame(
  landmarks, // Landmark[] (21 points) or null if no hand
  Date.now(), // timestamp in ms
  "Right", // optional: "Left" | "Right"
  0.95, // optional: detection confidence (0-1)
);
```

Pass `null` as landmarks when no hand is detected — this drives the `handLost` hysteresis.

#### `.processTwoHandFrame(frame)`

Feed both hands in a single frame (**two-hand mode**). Requires `twoHanded: true` in constructor options. Each hand runs its own independent static + dynamic pipeline, and a shared `TwoHandEngine` evaluates two-hand gestures like Clap/Stretch/Compress.

```typescript
sdk.processTwoHandFrame({
  left: { landmarks: leftLm, confidence: 0.95 }, // or null if not detected
  right: { landmarks: rightLm, confidence: 0.92 }, // or null if not detected
  timestamp: Date.now(),
});
```

#### `.onFrame(callback)`

Register a per-frame callback. Fires **every frame** with continuous feature data. Use for rendering, haptics, or real-time UI.

```typescript
sdk.onFrame((features: FrameFeatures) => {
  console.log(features.gripType); // "PincerGrip" | "OpenPalm" | null
  console.log(features.toolAngle); // degrees (0–180)
  console.log(features.depth); // relative Z-depth of index finger
  console.log(features.velocity); // wrist speed in units/sec
  console.log(features.handedness); // "Left" | "Right"

  // Two-hand coordination (only when both hands are visible)
  if (features.coordination) {
    console.log(features.coordination.interHandDistance);
    console.log(features.coordination.stabilizingHandSteady);
  }
});
```

#### `.offFrame(callback)`

Unregister a per-frame callback.

#### `.reportNoHand()`

Explicitly report no hand detected. Equivalent to `processFrame(null, Date.now())`.

#### `.reset()`

Reset all internal state — gesture history, dynamic buffers, hand presence tracking, two-hand engine. Call when switching scenes or users.

#### `.removeAllListeners(event?)`

Remove all listeners for a specific event, or all listeners for all events if no event name is given.

### Events

#### Static Gesture Events

Fired when a static hand pose is recognized (after hysteresis confirmation).

| Event               | Callback Signature              | Description                                     |
| ------------------- | ------------------------------- | ----------------------------------------------- |
| `'OpenPalm'`        | `(event: GestureEvent) => void` | All 5 fingers extended                          |
| `'Fist'`            | `(event: GestureEvent) => void` | All 5 fingers curled                            |
| `'Peace Sign'`      | `(event: GestureEvent) => void` | Index & Middle extended, others curled          |
| `'Shoot'`           | `(event: GestureEvent) => void` | Gun shape (thumb + index)                       |
| `'Point'`           | `(event: GestureEvent) => void` | Index finger pointing                           |
| `'Pinch'`           | `(event: GestureEvent) => void` | Thumb + index pinched together                  |
| `'PincerGrip'`      | `(event: GestureEvent) => void` | Thumb + index pinched, others curled            |
| `'ThreeFingerGrip'` | `(event: GestureEvent) => void` | Thumb + index + middle pinched                  |
| `'gestureClear'`    | `() => void`                    | No static gesture matched (returned to neutral) |

#### Dynamic Gesture Events

Fired when a motion gesture is detected across multiple frames.

| Event              | Callback Signature              | Description                         |
| ------------------ | ------------------------------- | ----------------------------------- |
| `'SwipeLeft'`      | `(event: GestureEvent) => void` | Fast horizontal leftward swipe      |
| `'SwipeRight'`     | `(event: GestureEvent) => void` | Fast horizontal rightward swipe     |
| `'Click'`          | `(event: GestureEvent) => void` | Z-depth push-pull Air Tap           |
| `'strokeStart'`    | `(event: StrokeEvent) => void`  | Grip-gated lateral motion begins    |
| `'strokeComplete'` | `(event: StrokeEvent) => void`  | Grip-gated lateral motion completes |

#### Two-Hand Gesture Events

Fired when a two-hand gesture is detected (requires `twoHanded: true`).

| Event        | Callback Signature              | Description                        |
| ------------ | ------------------------------- | ---------------------------------- |
| `'Clap'`     | `(event: GestureEvent) => void` | Both hands moving rapidly together |
| `'Stretch'`  | `(event: GestureEvent) => void` | Both hands spreading apart         |
| `'Compress'` | `(event: GestureEvent) => void` | Both hands moving together slowly  |

#### Meta Events

| Event         | Callback Signature              | Description                               |
| ------------- | ------------------------------- | ----------------------------------------- |
| `'gesture'`   | `(event: GestureEvent) => void` | Fires for **any** recognized gesture      |
| `'handFound'` | `() => void`                    | Hand entered the frame (after hysteresis) |
| `'handLost'`  | `() => void`                    | Hand left the frame (after hysteresis)    |

---

## MediaPipeSource

Convenience helper that wires MediaPipe Hands + a camera to a MudraSDK instance. Loads MediaPipe from CDN at runtime — no `npm install` for MediaPipe needed.

### Constructor

```typescript
new MediaPipeSource(sdk: MudraSDK, options: MediaPipeSourceOptions)
```

| Option                   | Type                      | Default      | Description                                    |
| ------------------------ | ------------------------- | ------------ | ---------------------------------------------- |
| `videoElement`           | `HTMLVideoElement`        | _required_   | The `<video>` element for camera feed          |
| `canvasElement`          | `HTMLCanvasElement`       | `undefined`  | Optional `<canvas>` for skeleton overlay       |
| `drawSkeleton`           | `boolean`                 | `false`      | Draw live 21-point hand skeleton on canvas     |
| `skeletonColor`          | `string`                  | `'#38bdf8'`  | Color for skeleton connection lines            |
| `jointColor`             | `string`                  | `'#facc15'`  | Color for joint dots                           |
| `facingMode`             | `'user' \| 'environment'` | `'user'`     | Front or back camera                           |
| `maxHands`               | `number`                  | `1`          | Max hands to detect. Set `2` for two-hand mode |
| `modelComplexity`        | `0 \| 1`                  | `1`          | 0 = lite (faster), 1 = full (more accurate)    |
| `minDetectionConfidence` | `number`                  | `0.6`        | MediaPipe detection confidence                 |
| `minTrackingConfidence`  | `number`                  | `0.6`        | MediaPipe tracking confidence                  |
| `mediapipeCdnBase`       | `string`                  | jsdelivr CDN | Override CDN URL for MediaPipe WASM files      |

> **Note:** When `maxHands >= 2`, `MediaPipeSource` automatically calls `sdk.processTwoHandFrame()` instead of `sdk.processFrame()`, correctly mapping detected hands to left/right using MediaPipe's handedness labels (with mirror correction for front camera).

### Methods

| Method                                    | Description                                                          |
| ----------------------------------------- | -------------------------------------------------------------------- |
| `start(): Promise<void>`                  | Load MediaPipe models and start camera                               |
| `stop(): Promise<void>`                   | Stop camera and MediaPipe processing (cleans up auto-created canvas) |
| `switchCamera(): Promise<void>`           | Toggle between front and back camera (restarts camera)               |
| `setDrawSkeleton(enabled: boolean): void` | Dynamically enable/disable hand skeleton drawing at runtime          |

### Properties

| Property     | Type                      | Description                            |
| ------------ | ------------------------- | -------------------------------------- |
| `facingMode` | `'user' \| 'environment'` | Current camera facing mode             |
| `isRunning`  | `boolean`                 | Whether the source is currently active |

### Usage Example

```typescript
const sdk = new MudraSDK({ twoHanded: true });
const source = new MediaPipeSource(sdk, {
  videoElement: document.getElementById("video"),
  maxHands: 2,
  drawSkeleton: true,
  skeletonColor: "#4ade80",
});

await source.start();

// Later...
await source.stop();
```

---

## GestureRegistry

Extensible system for registering custom gestures alongside the built-ins. Access the global default registry via `defaultRegistry`.

```typescript
import { defaultRegistry } from "mudra.js";
// Or via UMD: Mudra.defaultRegistry
```

### `registerStaticGesture(name, classifierFn)`

Register a custom static (single-frame) gesture. The classifier receives a `Landmark[]` and must return `{ detected: boolean, confidence: number }`.

```typescript
defaultRegistry.registerStaticGesture("ThumbsUp", (landmarks) => {
  if (!landmarks || landmarks.length < 21)
    return { detected: false, confidence: 0 };
  const thumbUp = landmarks[4].y < landmarks[2].y;
  const indexCurled = landmarks[8].y > landmarks[5].y;
  if (thumbUp && indexCurled) {
    return { detected: true, confidence: 0.9 };
  }
  return { detected: false, confidence: 0 };
});
```

### `registerDynamicGesture(name, config)`

Register a custom dynamic (multi-frame) gesture. The evaluator receives a `Trajectory` object with displacement, speed, direction, and straightness.

```typescript
defaultRegistry.registerDynamicGesture("FastSliceDown", {
  windowMs: 400,
  cooldownMs: 600,
  evaluate: (trajectory) => {
    if (
      trajectory.direction === "down" &&
      trajectory.speed >= 1.0 &&
      trajectory.straightness >= 0.8
    ) {
      return { detected: true, confidence: 0.9 };
    }
    return { detected: false, confidence: 0 };
  },
});
```

### `registerTwoHandGesture(name, config)`

Register a custom two-hand gesture. The evaluator receives a `TwoHandBuffer` containing recent frames with left/right hand data.

```typescript
defaultRegistry.registerTwoHandGesture("DoubleHighFive", {
  cooldownMs: 1000,
  evaluate: (buffer) => {
    const frames = buffer.getFrames();
    const both = frames.filter((f) => f.left && f.right);
    if (both.length < 3) return { detected: false, confidence: 0 };
    // Detection logic using both.left.landmarks and both.right.landmarks
    return { detected: true, confidence: 0.9 };
  },
});
```

### `overrideGesture(name, classifierOrConfig)`

Replace an existing gesture's classifier. Use when you want to improve a built-in gesture's detection.

### `hasGesture(name)` → `boolean`

Check if a gesture name is already registered (static, dynamic, or two-hand).

> **Note:** Calling `registerStaticGesture` / `registerDynamicGesture` / `registerTwoHandGesture` with a name that's already registered will throw an error. Use `overrideGesture` for deliberate replacement.

---

## Gesture Reference

### Static Gestures

Recognized from a single frame using 5D angle-vector template matching (orientation-independent).

| Gesture             | Approx 5D Vector                 | Threshold | Description          |
| ------------------- | -------------------------------- | --------- | -------------------- |
| **OpenPalm**        | `[0.95, 0.95, 0.95, 0.95, 0.95]` | 0.30      | All fingers extended |
| **Fist**            | `[0.20, 0.20, 0.20, 0.20, 0.20]` | 0.30      | All fingers curled   |
| **Peace Sign**      | `[0.95, 0.95, 0.20, 0.20, 0.20]` | 0.35      | V-sign               |
| **Shoot**           | `[0.95, 0.20, 0.20, 0.20, 0.95]` | 0.35      | Gun shape            |
| **Point**           | `[0.95, 0.20, 0.20, 0.20, 0.25]` | 0.30      | Pointing finger      |
| **PincerGrip**      | `[0.45, 0.25, 0.25, 0.25, 0.20]` | 0.30      | Syringe/scalpel hold |
| **ThreeFingerGrip** | `[0.45, 0.45, 0.25, 0.25, 0.20]` | 0.30      | Three-finger hold    |

#### Custom Static Gesture Templates

Inject domain-specific grips without forking the SDK:

```javascript
const sdk = new MudraSDK({
  customTemplates: [
    {
      name: "MyCustomGrip",
      vector: [0.8, 0.3, 0.3, 0.3, 0.5],
      threshold: 0.25,
    },
  ],
});
sdk.on("MyCustomGrip", (e) => console.log("Custom grip detected!"));
```

### Dynamic Gestures

Recognized from frame sequences using trajectory analysis.

| Gesture             | Detection Criteria                                  | Payload        |
| ------------------- | --------------------------------------------------- | -------------- |
| **SwipeLeft/Right** | Distance ≥ 0.25, speed ≥ 0.8/s, straightness ≥ 0.75 | `GestureEvent` |
| **Click**           | Z-depth push+pull cycle, co-movement filtered       | `GestureEvent` |

### Stroke (Gated Swipe)

Lateral motion gated behind a required static grip. The grip must be held across the entire frame buffer. Requires `strokeConfig` in SDK options.

| Config            | Type     | Default    | Description                                         |
| ----------------- | -------- | ---------- | --------------------------------------------------- |
| `requiredGrip`    | `string` | _required_ | Static grip that must be held (e.g. `"PincerGrip"`) |
| `minDistance`     | `number` | `0.15`     | Minimum lateral displacement                        |
| `minSpeed`        | `number` | `0.4`      | Minimum speed (units/sec)                           |
| `minStraightness` | `number` | `0.70`     | Minimum path straightness ratio                     |

```javascript
const sdk = new MudraSDK({
  strokeConfig: {
    requiredGrip: "PincerGrip",
    minDistance: 0.15,
    minSpeed: 0.4,
    minStraightness: 0.7,
  },
});

sdk.on("strokeComplete", (e) => {
  console.log(`Stroke ${e.direction} at speed ${e.speed}`);
});
```

### Two-Hand Gestures

Built-in two-hand gestures (detected by `TwoHandEngine` when `twoHanded: true`):

| Gesture      | Detection                                                      |
| ------------ | -------------------------------------------------------------- |
| **Clap**     | Rapid convergence of both hands' wrist positions               |
| **Stretch**  | Both hands moving apart with increasing inter-hand distance    |
| **Compress** | Both hands moving together with decreasing inter-hand distance |

---

## Types

### `Landmark`

```typescript
interface Landmark {
  x: number; // normalized [0, 1] relative to image width
  y: number; // normalized [0, 1] relative to image height
  z: number; // depth, relative to wrist
}
```

### `HandFrame`

```typescript
interface HandFrame {
  landmarks: Landmark[]; // length 21
  timestamp: number; // ms
  handedness?: "Left" | "Right";
}
```

### `GestureEvent`

```typescript
interface GestureEvent {
  gesture: GestureName;
  timestamp: number;
  landmarks: Landmark[];
  handedness?: "Left" | "Right";
}
```

### `StrokeEvent`

```typescript
interface StrokeEvent extends GestureEvent {
  direction: "left" | "right" | "up" | "down";
  straightness: number; // 0–1, path straightness ratio
  speed: number; // units/sec
}
```

### `FrameFeatures`

```typescript
interface FrameFeatures {
  gripType: StaticGestureName | null;
  toolAngle: number; // degrees (0–180)
  depth: number; // index finger relative Z-depth
  velocity: number; // wrist speed (units/sec)
  handedness: "Left" | "Right";
  featureVector: number[]; // raw 5D angle vector
  timestamp: number;
  coordination?: HandCoordination; // only in two-hand mode, when both hands visible
}
```

### `TwoHandFrame`

```typescript
interface TwoHandFrame {
  left: { landmarks: Landmark[]; confidence?: number } | null;
  right: { landmarks: Landmark[]; confidence?: number } | null;
  timestamp: number;
}
```

### `HandCoordination`

```typescript
interface HandCoordination {
  stabilizingHandSteady: boolean; // non-tool hand velocity < threshold
  interHandDistance: number; // wrist-to-wrist distance (normalized)
}
```

### `GestureResult`

The return type for all gesture classifiers (static, dynamic, two-hand):

```typescript
interface GestureResult {
  detected: boolean;
  confidence: number; // 0–1
}
```

### `GestureName`

```typescript
type StaticGestureName =
  | "OpenPalm"
  | "Fist"
  | "Peace Sign"
  | "Shoot"
  | "Point"
  | "Pinch"
  | "PincerGrip"
  | "ThreeFingerGrip"
  | (string & {});
type DynamicGestureName =
  | "SwipeLeft"
  | "SwipeRight"
  | "Click"
  | "strokeStart"
  | "strokeComplete"
  | (string & {});
type TwoHandGestureName = "Clap" | "Stretch" | "Compress" | (string & {});
type GestureName = StaticGestureName | DynamicGestureName | (string & {});
```

### `Trajectory`

The trajectory object passed to dynamic gesture evaluators:

```typescript
interface Trajectory {
  displacement: { x: number; y: number }; // net X/Y displacement
  speed: number; // average speed (units/sec)
  direction: "left" | "right" | "up" | "down";
  straightness: number; // 0–1 (1 = perfectly straight)
}
```

---

## Low-Level API

For advanced users who want direct access to the classifiers without the SDK wrapper:

```javascript
import {
  // Static classifiers
  classifyStaticGesture, // (landmarks, customTemplates?) => StaticGestureName | null
  extractFeatureVector, // (landmarks) => number[] (5D vector)
  isOpenPalm, // (landmarks) => GestureResult
  isFist, // (landmarks) => GestureResult
  isPoint, // (landmarks) => GestureResult
  isPinch, // (landmarks) => GestureResult
  isPeaceSign, // (landmarks) => GestureResult
  isShoot, // (landmarks) => GestureResult

  // Dynamic engines
  DynamicGestureEngine, // stateful dynamic detector (swipe/click/stroke)
  TwoHandEngine, // stateful two-hand gesture detector
  FrameBuffer, // rolling frame buffer
  TwoHandBuffer, // rolling two-hand frame buffer
  computeTrajectory, // (frames) => Trajectory | null

  // Dynamic evaluators
  evaluateSwipeLeft, // (trajectory, buffer) => GestureResult
  evaluateSwipeRight, // (trajectory, buffer) => GestureResult
  evaluateClick, // (buffer) => GestureResult
  evaluateClap, // (twoHandBuffer) => GestureResult
  evaluateStretch, // (twoHandBuffer) => GestureResult
  evaluateCompress, // (twoHandBuffer) => GestureResult

  // Utilities
  isFingerExtended, // (landmarks, fingerName) => boolean
  isFingerCurled, // (landmarks, fingerName) => boolean
  distance, // (a, b) => number
  angleAt, // (a, b, c) => degrees
  palmSize, // (landmarks) => number

  // Registry
  GestureRegistry, // class for managing gesture classifiers
  defaultRegistry, // the global default registry instance

  // Constants
  LANDMARK, // { WRIST: 0, THUMB_CMC: 1, ..., PINKY_TIP: 20 }
} from "mudra.js";
```

---

## Examples

### Minimal Single-Hand Setup

```html
<video id="video" playsinline autoplay muted></video>
<script src="dist/mudra.umd.js"></script>
<script>
  const sdk = new Mudra.MudraSDK();
  const source = new Mudra.MediaPipeSource(sdk, {
    videoElement: document.getElementById("video"),
    drawSkeleton: true,
  });

  sdk.on("OpenPalm", () => console.log("👋 Palm!"));
  sdk.on("Fist", () => console.log("✊ Fist!"));
  sdk.on("Click", () => console.log("👆 Click!"));

  source.start();
</script>
```

### Two-Hand Mode with Custom Gestures

```html
<video id="video" playsinline autoplay muted></video>
<script src="dist/mudra.umd.js"></script>
<script>
  const sdk = new Mudra.MudraSDK({ twoHanded: true });
  const source = new Mudra.MediaPipeSource(sdk, {
    videoElement: document.getElementById("video"),
    maxHands: 2,
    drawSkeleton: true,
  });

  // Built-in two-hand gestures
  sdk.on("Clap", () => console.log("👏 Clap!"));
  sdk.on("Stretch", () => console.log("🤲 Stretch!"));

  // Custom gesture via registry
  Mudra.defaultRegistry.registerStaticGesture("ThumbsUp", (lm) => {
    if (!lm || lm.length < 21) return { detected: false, confidence: 0 };
    const thumbUp = lm[4].y < lm[2].y;
    const othersCurled = lm[8].y > lm[5].y && lm[12].y > lm[9].y;
    return thumbUp && othersCurled
      ? { detected: true, confidence: 0.9 }
      : { detected: false, confidence: 0 };
  });

  sdk.on("ThumbsUp", () => console.log("👍 Thumbs up!"));

  // Per-frame telemetry
  sdk.onFrame((f) => {
    if (f.coordination) {
      console.log(`Hands ${f.coordination.interHandDistance.toFixed(2)} apart`);
    }
  });

  source.start();
</script>
```

### Manual MediaPipe Wiring (without MediaPipeSource)

```javascript
const sdk = new MudraSDK({ twoHanded: true });

// Your own MediaPipe setup
const hands = new Hands({
  locateFile: (f) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${f}`,
});
hands.setOptions({ maxNumHands: 2, modelComplexity: 1 });

hands.onResults((results) => {
  if (!results.multiHandLandmarks?.length) {
    sdk.processTwoHandFrame({ left: null, right: null, timestamp: Date.now() });
    return;
  }

  let left = null,
    right = null;
  for (let i = 0; i < results.multiHandLandmarks.length; i++) {
    const lm = results.multiHandLandmarks[i];
    // Note: MediaPipe labels are mirrored for front camera
    const label =
      results.multiHandedness?.[i]?.label === "Left" ? "Right" : "Left";
    const score = results.multiHandedness?.[i]?.score;
    if (label === "Left") left = { landmarks: lm, confidence: score };
    else right = { landmarks: lm, confidence: score };
  }

  sdk.processTwoHandFrame({ left, right, timestamp: Date.now() });
});

// Start camera...
```

### A-Frame Integration

```html
<script src="https://aframe.io/releases/1.6.0/aframe.min.js"></script>
<script src="dist/mudra.umd.js"></script>

<a-scene>
  <a-box id="cube" position="0 1.5 -3" color="#4CC3D9"></a-box>

  <script>
    const sdk = new Mudra.GestureSDK();
    const source = new Mudra.MediaPipeSource(sdk, {
      videoElement: document.createElement("video"),
      drawSkeleton: false,
    });

    const cube = document.getElementById("cube");
    sdk.on("SwipeLeft", () => cube.setAttribute("position", "-2 1.5 -3"));
    sdk.on("SwipeRight", () => cube.setAttribute("position", "2 1.5 -3"));
    sdk.on("Click", () =>
      cube.setAttribute(
        "color",
        "#" + Math.floor(Math.random() * 16777215).toString(16),
      ),
    );

    source.start();
  </script>
</a-scene>
```
