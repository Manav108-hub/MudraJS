# API Reference — MudraJS

## Table of Contents

- [Installation](#installation)
- [MudraSDK](#mudrasdk)
  - [Constructor Options](#constructor-options)
  - [Methods](#methods)
  - [Events](#events)
- [MediaPipeSource](#mediapipesource)
- [MudraRecorder](#mudrarecorder)
- [GestureRegistry](#gestureregistry)
- [.mudra File Format](#mudra-file-format)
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
  twoHanded: true,
  bufferWindowMs: 600,
  cooldownMs: 700,
});
```

### Constructor Options

```typescript
new MudraSDK(options?: MudraSDKOptions)
```

| Option                | Type                               | Default       | Description                                                                      |
| --------------------- | ---------------------------------- | ------------- | -------------------------------------------------------------------------------- |
| `builtin`             | `boolean`                          | `true`        | Set `false` to clear all built-in gestures on init, starting with a clean slate  |
| `staticHysteresis`    | `number`                           | `3`           | Consecutive frames required to confirm a static gesture transition               |
| `bufferWindowMs`      | `number`                           | `600`         | Rolling buffer window for dynamic gesture detection (ms)                         |
| `cooldownMs`          | `number`                           | `700`         | Cooldown after a dynamic gesture fires (ms)                                      |
| `minConfidence`       | `number`                           | `0.5`         | Skip frames with detection confidence below this (0–1)                           |
| `handFoundHysteresis` | `number`                           | `3`           | Consecutive frames with hand present before emitting `handFound`                 |
| `handLostHysteresis`  | `number`                           | `5`           | Consecutive frames without hand before emitting `handLost`                       |
| `customTemplates`     | `Array<{name, vector, threshold}>` | `undefined`   | Additional static gesture templates (see [Custom Templates](#custom-static-gesture-templates)) |
| `referenceVector`     | `{x, y, z}`                       | `{0, -1, 0}`  | Reference vector for `toolAngle` computation in `onFrame`                        |
| `twoHanded`           | `boolean`                          | `false`       | Enable two-hand mode with independent per-hand pipelines                         |
| `gestures`            | `MudraFile[] \| object[]`          | `undefined`   | Array of `.mudra` file objects to auto-register on construction                  |
| `syncLocalStorage`    | `boolean`                          | `false`       | Auto-load gestures saved in `localStorage` key `mudra_studio_saved`              |

#### The `builtin` Option

By default, MudraJS loads all built-in gestures (OpenPalm, Fist, SwipeLeft, etc.) into the global `defaultRegistry` on import. Setting `builtin: false` clears the registry before your SDK instance initializes, so only gestures you explicitly register will be recognized:

```typescript
// Clean-slate SDK — no built-in gestures
const sdk = new MudraSDK({ builtin: false });

// Now register only what you need
defaultRegistry.registerMudraFile(myCustomGesture);
```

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
  .on("SwipeLeft", (e) => nextSlide());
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

Feed both hands in a single frame (**two-hand mode**). Requires `twoHanded: true` in constructor options. Each hand runs its own independent static + dynamic pipeline, and registered two-hand `.mudra` gestures are evaluated when both hands are visible.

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
  console.log(features.velocity); // wrist speed in units/sec
  console.log(features.handedness); // "Left" | "Right"
  console.log(features.featureVector); // raw 5D angle vector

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

Reset all internal state — gesture history, dynamic buffers, hand presence tracking. Call when switching scenes or users.

#### `.removeAllListeners(event?)`

Remove all listeners for a specific event, or all listeners for all events if no event name is given.

#### `MudraSDK.loadMudraFile(url)` → `Promise<MudraFile>` (static)

Fetches a `.json` gesture file over HTTP, registers it into the `defaultRegistry`, and returns the parsed `MudraFile`.

```typescript
await MudraSDK.loadMudraFile("/gestures/CustomGesture.json");
sdk.on("CustomGesture", (e) => console.log("Detected!"));
```

#### `MudraSDK.loadMudraFiles(urls)` → `Promise<MudraFile[]>` (static)

Fetches and registers multiple gesture files at once.

```typescript
await MudraSDK.loadMudraFiles([
  "/gestures/ThumbsUp.json",
  "/gestures/Namaste.json",
]);
```

### Events

#### One-Hand Static Gesture Events

Fired when a static hand pose is recognized (after hysteresis confirmation).

| Event               | Callback Signature              | Description                                     |
| ------------------- | ------------------------------- | ----------------------------------------------- |
| `'OpenPalm'`        | `(event: GestureEvent) => void` | All 5 fingers extended                          |
| `'Fist'`            | `(event: GestureEvent) => void` | All 5 fingers curled                            |
| `'Peace Sign'`      | `(event: GestureEvent) => void` | Index & Middle extended, others curled           |
| `'Shoot'`           | `(event: GestureEvent) => void` | Gun shape (thumb + index)                       |
| `'Point'`           | `(event: GestureEvent) => void` | Index finger pointing                           |
| `'Pinch'`           | `(event: GestureEvent) => void` | Thumb + index pinched together                  |
| `'PincerGrip'`      | `(event: GestureEvent) => void` | Thumb + index pinched, others curled            |
| `'ThreeFingerGrip'` | `(event: GestureEvent) => void` | Thumb + index + middle pinched                  |
| `'gestureClear'`    | `() => void`                    | No static gesture matched (returned to neutral) |

#### One-Hand Dynamic Gesture Events

Fired when a motion gesture is detected across multiple frames.

| Event          | Callback Signature              | Description                     |
| -------------- | ------------------------------- | ------------------------------- |
| `'SwipeLeft'`  | `(event: GestureEvent) => void` | Fast horizontal leftward swipe  |
| `'SwipeRight'` | `(event: GestureEvent) => void` | Fast horizontal rightward swipe |

#### Two-Hand Static Gesture Events

Fired when a two-hand pose is detected (requires `twoHanded: true`).

| Event              | Callback Signature              | Description                      |
| ------------------ | ------------------------------- | -------------------------------- |
| `'DoubleOpenPalm'` | `(event: GestureEvent) => void` | Both hands showing open palms    |
| `'HeartPose'`      | `(event: GestureEvent) => void` | Hands forming a heart shape      |

#### Two-Hand Dynamic Gesture Events

Fired when a two-hand motion gesture is detected (requires `twoHanded: true`).

| Event       | Callback Signature              | Description                |
| ----------- | ------------------------------- | -------------------------- |
| `'Stretch'` | `(event: GestureEvent) => void` | Both hands spreading apart |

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
| `modelComplexity`        | `0 \| 1`                  | `1`          | 0 = lite (faster), 1 = full (more accurate)   |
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

## MudraRecorder

Records gesture data from live hand landmarks, producing `.mudra` JSON files that can be saved, shared, and loaded later.

```typescript
import { MudraRecorder } from "mudra.js";

const recorder = new MudraRecorder();
```

### Recording Methods

MudraRecorder supports all 4 gesture types:

#### `recordStatic(name, options?)` → `Promise<MudraFile>`

Records a **one-hand static** gesture. Runs a countdown, captures hand pose over 1 second, and averages the 5D vectors.

```typescript
const mudraFile = await recorder.recordStatic("ThumbsUp", {
  countdownSec: 3,
  handedness: "Right",
});
// mudraFile.type === "one_hand_static"
// mudraFile.data === [[0.85, 0.20, 0.20, 0.20, 0.20]]
```

#### `recordDynamic(name, options?)` → `Promise<MudraFile>`

Records a **one-hand dynamic** gesture. Captures a sequence of 5D vectors and wrist trajectory over the recording duration.

```typescript
const mudraFile = await recorder.recordDynamic("CircleGesture", {
  countdownSec: 3,
  recordDurationSec: 3,
});
// mudraFile.type === "one_hand_dynamic"
// mudraFile.data === [[...], [...], ...]     // 5D vector sequence
// mudraFile.trajectory === [[dx, dy], ...]   // normalized wrist path
```

#### `recordTwoHandStatic(name, options?)` → `Promise<MudraFile>`

Records a **two-hand static** pose. Captures and averages 5D vectors for both hands simultaneously.

```typescript
const mudraFile = await recorder.recordTwoHandStatic("DoubleFist");
// mudraFile.type === "two_hand_static"
// mudraFile.twoHandData === { left: [...], right: [...] }
```

#### `recordTwoHandDynamic(name, options?)` → `Promise<MudraFile>`

Records a **two-hand dynamic** gesture. Captures synchronized 5D vector sequences from both hands.

```typescript
const mudraFile = await recorder.recordTwoHandDynamic("Clap");
// mudraFile.type === "two_hand_dynamic"
// mudraFile.twoHandData === { left: [[...], ...], right: [[...], ...] }
```

### Recorder Options

```typescript
interface MudraRecorderOptions {
  countdownSec?: number; // Default: 5
  recordDurationSec?: number; // Default: 3 (dynamic only)
  sampleFps?: number; // Default: 30
  handedness?: "Left" | "Right" | "Any"; // Default: "Any"
}
```

### Frame Feeding During Recording

While a recording session is active, you must feed landmark data into the recorder every frame:

```typescript
// For one-hand recording:
recorder.processFrame(landmarks);

// For two-hand recording:
recorder.processTwoHandFrame(leftLandmarks, rightLandmarks);
```

### State Management

```typescript
// Subscribe to state changes
const unsubscribe = recorder.onStateChange((payload) => {
  switch (payload.state) {
    case "countdown":
      console.log(`Starting in ${payload.countdownRemainingSec}s`);
      break;
    case "recording":
      console.log(`Recording: ${payload.recordProgressPercent}%`);
      break;
    case "completed":
      console.log("Done!", payload.mudraFile);
      break;
  }
});

// Check current state
recorder.getState(); // "idle" | "countdown" | "recording" | "completed"

// Cancel active recording
recorder.cancel();

// Cleanup
unsubscribe();
```

### Export and Load

```typescript
// Export as downloadable JSON file (browser only)
MudraRecorder.exportMudraFile(mudraFile);
MudraRecorder.exportMudraFile(mudraFile, "custom_name.json");

// Load at runtime via HTTP
await MudraSDK.loadMudraFile("/gestures/ThumbsUp.json");

// Or pass directly to registry
defaultRegistry.registerMudraFile(mudraFile);

// Or parse from JSON string
defaultRegistry.registerMudraJSON(jsonString);
```

---

## GestureRegistry

Extensible system for registering custom gestures alongside the built-ins. Access the global default registry via `defaultRegistry`.

```typescript
import { defaultRegistry } from "mudra.js";
// Or via UMD: Mudra.defaultRegistry
```

### `registerStaticGesture(name, classifierFn)`

Register a custom one-hand static gesture. The classifier receives a `Landmark[]` and must return `{ detected: boolean, confidence: number }`.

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

Register a custom one-hand dynamic gesture. The evaluator receives a `Trajectory` object with displacement, speed, direction, and straightness.

```typescript
defaultRegistry.registerDynamicGesture("SwipeUp", {
  windowMs: 500,
  cooldownMs: 600,
  evaluate: (trajectory) => {
    if (
      trajectory.direction === "up" &&
      trajectory.speed >= 1.0 &&
      trajectory.straightness >= 0.8
    ) {
      return { detected: true, confidence: 0.9 };
    }
    return { detected: false, confidence: 0 };
  },
});
```

### `registerMudraFile(mudraFile)`

Register a gesture from a `.mudra` file object. Automatically creates the appropriate static or dynamic classifier.

```typescript
defaultRegistry.registerMudraFile({
  version: "1.0",
  name: "MyPose",
  type: "one_hand_static",
  data: [[0.95, 0.20, 0.20, 0.20, 0.95]],
  threshold: 0.30,
});
```

### `registerMudraJSON(jsonString)`

Parse a JSON string into a MudraFile and register it.

```typescript
const json = localStorage.getItem("savedGesture");
if (json) defaultRegistry.registerMudraJSON(json);
```

### `overrideGesture(name, classifierOrConfig)`

Replace an existing gesture's classifier. Use when you want to improve a built-in gesture's detection.

```typescript
defaultRegistry.overrideGesture("OpenPalm", (landmarks) => {
  // Your improved detection logic
  return { detected: true, confidence: 0.99 };
});
```

### `overrideDynamicGesture(name, config)`

Replace an existing dynamic gesture's configuration.

### `hasGesture(name)` → `boolean`

Check if a gesture name is already registered (static or dynamic).

### `unregisterGesture(name)` → `boolean`

Remove a gesture from the registry entirely.

### `evaluateStatic(name, landmarks)` → `GestureResult`

Manually evaluate a registered static gesture against specific landmarks.

### `evaluateDynamic(name, trajectory, buffer?)` → `GestureResult`

Manually evaluate a registered dynamic gesture against trajectory data.

### `getMudraFile(name)` → `MudraFile | undefined`

Get the original MudraFile object for a registered gesture.

### `getAllMudraFiles()` → `Map<string, MudraFile>`

Get all registered MudraFile objects.

### `getAllStaticGestures()` → `ReadonlyMap<string, StaticGestureClassifier>`

Get all registered static gesture classifiers.

### `getAllDynamicGestures()` → `ReadonlyMap<string, DynamicGestureConfig>`

Get all registered dynamic gesture configurations.

### `clear()`

Remove all registered gestures (static, dynamic, and MudraFiles). This is what `builtin: false` calls internally.

> **Note:** Calling `registerStaticGesture` / `registerDynamicGesture` with a name that's already registered will throw an error. Use `overrideGesture` for deliberate replacement.

---

## .mudra File Format

The `.mudra` file format is a JSON schema for storing gesture definitions. It enables a record → save → load workflow for custom gestures.

### Gesture Types

| Type                | `type` Value       | `handsCount` | Description                            |
| ------------------- | ------------------ | ------------ | -------------------------------------- |
| One-Hand Static     | `one_hand_static`  | 1            | Single-frame pose from one hand        |
| Two-Hand Static     | `two_hand_static`  | 2            | Both hands held in a static pose       |
| One-Hand Dynamic    | `one_hand_dynamic` | 1            | Motion gesture tracked over frames     |
| Two-Hand Dynamic    | `two_hand_dynamic` | 2            | Coordinated two-hand motion            |

> **Legacy compatibility:** The values `"static"` and `"dynamic"` are still accepted as aliases for `"one_hand_static"` and `"one_hand_dynamic"`.

### Schema

```typescript
interface MudraFile {
  version: "1.0";
  name: string;
  type: "one_hand_static" | "two_hand_static" | "one_hand_dynamic" | "two_hand_dynamic";
  handsCount?: 1 | 2;
  handedness?: "Left" | "Right" | "Any";
  data?: number[][];              // Single-hand: 5D vectors
  twoHandData?: {                 // Two-hand: separate vectors per hand
    left: number[] | number[][];
    right: number[] | number[][];
  };
  interHandDistance?: number;      // Normalized wrist-to-wrist distance
  spatialRelation?: "LeftRight" | "RightLeft" | "Stacked" | "Touching" | "Any";
  trajectory?: number[][];         // Normalized wrist displacement [dx, dy]
  threshold?: number;              // Euclidean distance match threshold
  durationMs?: number;             // Duration for dynamic gestures
  sampleCount?: number;            // Number of recorded samples
  createdAt?: string;              // ISO timestamp
}
```

### Examples

**One-hand static** (Peace Sign):

```json
{
  "version": "1.0",
  "name": "Peace Sign",
  "type": "one_hand_static",
  "handedness": "Any",
  "data": [[0.95, 0.95, 0.20, 0.20, 0.20]],
  "threshold": 0.35
}
```

**Two-hand static** (HeartPose):

```json
{
  "version": "1.0",
  "name": "HeartPose",
  "type": "two_hand_static",
  "handsCount": 2,
  "twoHandData": {
    "left": [0.40, 0.55, 0.30, 0.30, 0.30],
    "right": [0.40, 0.55, 0.30, 0.30, 0.30]
  },
  "interHandDistance": 0.25,
  "threshold": 0.35
}
```

---

## Gesture Reference

### Static Gestures — 5D Angle Vectors

Recognized from a single frame using 5D angle-vector template matching (orientation-independent). Each element represents the extension ratio of a finger: Index, Middle, Ring, Pinky, Thumb (0 = fully curled, 1 = fully extended).

| Gesture             | Approx 5D Vector                 | Threshold | Description          |
| ------------------- | -------------------------------- | --------- | -------------------- |
| **OpenPalm**        | `[0.95, 0.95, 0.95, 0.95, 0.95]` | 0.30      | All fingers extended |
| **Fist**            | `[0.20, 0.20, 0.20, 0.20, 0.20]` | 0.30      | All fingers curled   |
| **Peace Sign**      | `[0.95, 0.95, 0.20, 0.20, 0.20]` | 0.35      | V-sign               |
| **Shoot**           | `[0.95, 0.20, 0.20, 0.20, 0.95]` | 0.35      | Gun shape            |
| **Point**           | `[0.95, 0.20, 0.20, 0.20, 0.25]` | 0.30      | Pointing finger      |
| **Pinch**           | `[0.45, 0.60, 0.60, 0.60, 0.45]` | 0.30      | Thumb + index tip together |
| **PincerGrip**      | `[0.45, 0.25, 0.25, 0.25, 0.20]` | 0.30      | Syringe/scalpel hold |
| **ThreeFingerGrip** | `[0.45, 0.45, 0.25, 0.25, 0.20]` | 0.30      | Three-finger hold    |

#### Custom Static Gesture Templates

Inject domain-specific poses without writing a classifier function:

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

### `FrameFeatures`

```typescript
interface FrameFeatures {
  landmarks?: Landmark[];
  gripType: StaticGestureName | null;
  toolAngle: number; // degrees (0–180)
  velocity: number; // wrist speed (units/sec)
  handedness: "Left" | "Right";
  featureVector: number[]; // raw 5D angle vector
  timestamp: number;
  coordination?: HandCoordination; // only in two-hand mode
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

The return type for all gesture classifiers (static and dynamic):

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
type DynamicGestureName = "SwipeLeft" | "SwipeRight" | (string & {});
type GestureName = StaticGestureName | DynamicGestureName | (string & {});
```

### `GestureType`

```typescript
type GestureType =
  | "one_hand_static"
  | "two_hand_static"
  | "one_hand_dynamic"
  | "two_hand_dynamic"
  | "static"    // legacy alias for one_hand_static
  | "dynamic";  // legacy alias for one_hand_dynamic
```

### `Trajectory`

The trajectory object passed to dynamic gesture evaluators:

```typescript
interface Trajectory {
  displacement: { x: number; y: number; z: number }; // net displacement
  netDistance: number; // straight-line distance
  durationMs: number; // time elapsed
  speed: number; // netDistance per second (units/sec)
  direction: "left" | "right" | "up" | "down";
  straightness: number; // 0–1 (1 = perfectly straight)
}
```

### `MudraRecorderOptions`

```typescript
interface MudraRecorderOptions {
  countdownSec?: number; // Default: 5
  recordDurationSec?: number; // Default: 3
  sampleFps?: number; // Default: 30
  handedness?: "Left" | "Right" | "Any"; // Default: "Any"
}
```

### `RecorderState`

```typescript
type RecorderState = "idle" | "countdown" | "recording" | "completed";
```

### `RecorderEventPayload`

```typescript
interface RecorderEventPayload {
  state: RecorderState;
  countdownRemainingSec?: number; // during countdown
  recordProgressPercent?: number; // during recording (0-100)
  mudraFile?: MudraFile; // on completion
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
  matchStaticGestureTemplate, // (featureVector, template) => GestureResult

  // Dynamic engines
  DynamicGestureEngine, // stateful dynamic detector (swipe)
  FrameBuffer, // rolling frame buffer
  computeTrajectory, // (frames) => Trajectory | null

  // Dynamic evaluators
  evaluateSwipeLeft, // (trajectory, buffer) => GestureResult
  evaluateSwipeRight, // (trajectory, buffer) => GestureResult

  // Sequence matching
  SequenceMatcher, // 5D vector + trajectory matching engine

  // Utilities
  isFingerExtended, // (landmarks, fingerName) => boolean
  isFingerCurled, // (landmarks, fingerName) => boolean
  getAllFingerStates, // (landmarks) => Record<FingerName, {extended, curled}>
  distance, // (a, b) => number
  angleAt, // (a, b, c) => degrees
  palmSize, // (landmarks) => number

  // Registry
  GestureRegistry, // class for managing gesture classifiers
  defaultRegistry, // the global default registry instance

  // Recorder
  MudraRecorder, // gesture recording & export utility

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
  sdk.on("SwipeLeft", () => console.log("👈 Swipe Left!"));

  source.start();
</script>
```

### Two-Hand Mode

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

  // One-hand gestures (with handedness)
  sdk.on("OpenPalm", (e) => console.log(`👋 Palm on ${e.handedness} hand`));

  // Two-hand gestures
  sdk.on("HeartPose", () => console.log("❤️ Heart!"));
  sdk.on("DoubleOpenPalm", () => console.log("🙌 Double palm!"));

  // Per-frame telemetry
  sdk.onFrame((f) => {
    if (f.coordination) {
      console.log(`Hands ${f.coordination.interHandDistance.toFixed(2)} apart`);
    }
  });

  source.start();
</script>
```

### Custom Gestures with Clean Slate

```html
<script src="dist/mudra.umd.js"></script>
<script>
  // Start with no built-in gestures
  const sdk = new Mudra.MudraSDK({ builtin: false, twoHanded: true });

  // Load only the gestures you need
  async function init() {
    await Mudra.MudraSDK.loadMudraFiles([
      "/gestures/ThumbsUp.json",
      "/gestures/Namaste.json",
    ]);

    sdk.on("ThumbsUp", () => console.log("👍"));
    sdk.on("Namaste", () => console.log("🙏"));

    const source = new Mudra.MediaPipeSource(sdk, {
      videoElement: document.getElementById("video"),
      drawSkeleton: true,
    });
    await source.start();
  }

  init();
</script>
```

### Recording and Saving Custom Gestures

```javascript
import { MudraSDK, MediaPipeSource, MudraRecorder, defaultRegistry } from "mudra.js";

const sdk = new MudraSDK();
const recorder = new MudraRecorder();

// Wire up camera
const source = new MediaPipeSource(sdk, {
  videoElement: document.getElementById("video"),
});

// Feed frames to recorder during recording
sdk.onFrame((f) => {
  recorder.processFrame(f.landmarks);
});

// Record a static gesture
recorder.onStateChange((p) => {
  if (p.state === "countdown") console.log(`${p.countdownRemainingSec}...`);
  if (p.state === "recording") console.log(`Recording: ${p.recordProgressPercent}%`);
  if (p.state === "completed") {
    console.log("Done!", p.mudraFile);
    // Save to file
    MudraRecorder.exportMudraFile(p.mudraFile);
    // Or register immediately
    defaultRegistry.registerMudraFile(p.mudraFile);
  }
});

await source.start();
const mudraFile = await recorder.recordStatic("MyGesture", { countdownSec: 3 });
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
