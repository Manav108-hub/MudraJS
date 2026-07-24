# API Reference — MudraJS

## Table of Contents

- [Quick Start](#quick-start)
- [GestureSDK](#gesturesdk)
- [MediaPipeSource](#mediapipesource)
- [Gesture Reference](#gesture-reference)
- [Types](#types)
- [Low-Level API](#low-level-api)
- [Advanced Usage](#advanced-usage)

---

## Quick Start

### Option 1: npm (ESM)

```bash
npm install mudra.js
```

```javascript
import { GestureSDK, MediaPipeSource } from 'mudra.js';

const sdk = new GestureSDK();

sdk.on('OpenPalm', (e) => console.log('Palm detected!', e));
sdk.on('Fist',     (e) => console.log('Fist detected!', e));
sdk.on('SwipeLeft', (e) => console.log('Swipe left!'));
sdk.on('SwipeRight', (e) => console.log('Swipe right!'));

// Option A: Use MediaPipeSource for automatic camera + MediaPipe wiring
const source = new MediaPipeSource(sdk, {
  videoElement: document.getElementById('video'),
});
await source.start();

// Option B: Feed frames manually from your own MediaPipe setup
// sdk.processFrame(landmarks, Date.now());
```

### Option 2: Script tag (UMD)

```html
<script src="dist/mudra.umd.js"></script>
<script>
  const sdk = new Mudra.GestureSDK();
  sdk.on('OpenPalm', (e) => console.log('Palm!', e));
</script>
```

---

## GestureSDK

The main class. Takes raw hand landmarks in, emits gesture events out.

### Constructor

```typescript
new GestureSDK(options?: GestureSDKOptions)
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `staticDebounceMs` | `number` | `300` | Don't re-fire the same static gesture within this window |
| `bufferWindowMs` | `number` | `600` | Rolling buffer window for dynamic gesture detection |
| `cooldownMs` | `number` | `700` | Cooldown after a dynamic gesture fires |
| `minConfidence` | `number` | `0.5` | Skip frames with confidence below this (0-1) |
| `handFoundHysteresis` | `number` | `3` | Consecutive frames with hand before emitting `handFound` |
| `handLostHysteresis` | `number` | `5` | Consecutive frames without hand before emitting `handLost` |
| `depthPushConfig` | `DepthPushConfig` | `undefined` | Enable DepthPush lifecycle events. Pass `{}` for defaults |
| `strokeConfig` | `StrokeConfig` | `undefined` | Enable grip-gated Stroke events |
| `customTemplates` | `Array<{name, vector, threshold}>` | `undefined` | Additional static gesture templates |
| `referenceVector` | `{x, y, z}` | `{0, -1, 0}` | Reference vector for `toolAngle` in `onFrame` |
| `twoHanded` | `boolean` | `false` | Enable two-hand mode with `processTwoHandFrame()` |

### Methods

#### `.on(event, callback)`

Subscribe to a gesture or meta event. Returns `this` for chaining.

```typescript
sdk.on('OpenPalm', (event: GestureEvent) => { ... });
sdk.on('handFound', () => { ... });
```

#### `.off(event, callback)`

Remove a previously registered callback. Silent no-op if not registered.

```typescript
const handler = (e) => console.log(e);
sdk.on('Fist', handler);
sdk.off('Fist', handler);
```

#### `.processFrame(landmarks, timestamp, handedness?, confidence?)`

Feed one frame of hand data into the SDK (single-hand mode).

```typescript
sdk.processFrame(
  landmarks,          // Landmark[] (21 points) or null if no hand
  Date.now(),         // timestamp in ms
  'Right',            // optional: "Left" | "Right"
  0.95                // optional: detection confidence (0-1)
);
```

#### `.processTwoHandFrame(frame)`

Feed both hands in a single frame (two-hand mode). Each hand runs independent classifiers. Requires `twoHanded: true` in constructor options.

```typescript
sdk.processTwoHandFrame({
  left: { landmarks: leftLm, confidence: 0.95 },   // or null
  right: { landmarks: rightLm, confidence: 0.92 },  // or null
  timestamp: Date.now(),
});
```

#### `.onFrame(callback)`

Register a per-frame callback. Fires EVERY frame with continuous feature data. Use for rendering, haptics, or real-time UI.

```typescript
sdk.onFrame((features: FrameFeatures) => {
  console.log(features.gripType);   // "PincerGrip" | null
  console.log(features.toolAngle);  // degrees
  console.log(features.depth);      // relative Z
  console.log(features.velocity);   // units/sec
});
```

#### `.offFrame(callback)`

Unregister a per-frame callback.

#### `.reportNoHand()`

Explicitly report no hand detected. Equivalent to `processFrame(null, ...)`.

#### `.reset()`

Reset all internal state (gesture history, dynamic buffers, hand presence tracking). Useful when switching scenes or users.

#### `.removeAllListeners(event?)`

Remove all listeners for a specific event, or all listeners for all events.

### Events

#### Static Gesture Events

| Event | Callback Signature | Description |
|-------|-------------------|-------------|
| `'OpenPalm'` | `(event: GestureEvent) => void` | All 5 fingers extended |
| `'Fist'` | `(event: GestureEvent) => void` | All 5 fingers curled |
| `'Peace Sign'` | `(event: GestureEvent) => void` | Index & Middle extended |
| `'Shoot'` | `(event: GestureEvent) => void` | Gun shape |
| `'Point'` | `(event: GestureEvent) => void` | Index finger pointing |
| `'PincerGrip'` | `(event: GestureEvent) => void` | Thumb + index pinched (syringe hold) |
| `'ThreeFingerGrip'` | `(event: GestureEvent) => void` | Thumb + index + middle pinched |
| `'gestureClear'` | `() => void` | No static gesture matched (hand in neutral pose) |

#### Dynamic Gesture Events

| Event | Callback Signature | Description |
|-------|-------------------|-------------|
| `'SwipeLeft'` | `(event: GestureEvent) => void` | Fast horizontal leftward swipe |
| `'SwipeRight'` | `(event: GestureEvent) => void` | Fast horizontal rightward swipe |
| `'Click'` | `(event: GestureEvent) => void` | Z-depth push-pull Air Tap |
| `'insertionStart'` | `(event: DepthPushEvent) => void` | Push begins (requires `depthPushConfig`) |
| `'insertionComplete'` | `(event: DepthPushEvent) => void` | Push crosses threshold |
| `'withdrawal'` | `(event: DepthPushEvent) => void` | Pull-back begins |
| `'withdrawalComplete'` | `(event: DepthPushEvent) => void` | Pull-back crosses threshold |
| `'strokeStart'` | `(event: StrokeEvent) => void` | Grip-gated lateral motion begins |
| `'strokeComplete'` | `(event: StrokeEvent) => void` | Grip-gated lateral motion completes |

#### Meta Events

| Event | Callback Signature | Description |
|-------|-------------------|-------------|
| `'gesture'` | `(event: GestureEvent) => void` | Fires for **any** recognized gesture |
| `'handFound'` | `() => void` | Hand entered the frame (after hysteresis) |
| `'handLost'` | `() => void` | Hand left the frame (after hysteresis) |

---

## MediaPipeSource

Convenience helper that wires MediaPipe Hands + camera to a GestureSDK instance. Loads MediaPipe from CDN at runtime — no bundled dependency needed.

### Constructor

```typescript
new MediaPipeSource(sdk: GestureSDK, options: MediaPipeSourceOptions)
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `videoElement` | `HTMLVideoElement` | *required* | The `<video>` element for camera feed |
| `canvasElement` | `HTMLCanvasElement` | `undefined` | Optional `<canvas>` for rendering skeleton overlay |
| `drawSkeleton` | `boolean` | `false` | Draw live 21-point hand skeleton overlay |
| `skeletonColor` | `string` | `'#38bdf8'` | Color for skeleton connection lines |
| `jointColor` | `string` | `'#facc15'` | Color for joint landmark dots |
| `facingMode` | `'user' \| 'environment'` | `'user'` | Front or back camera |
| `maxHands` | `number` | `1` | Max hands to detect. Set to `2` for two-hand mode |
| `modelComplexity` | `0 \| 1` | `1` | 0 = lite (faster), 1 = full (more accurate) |
| `minDetectionConfidence` | `number` | `0.6` | MediaPipe detection confidence |
| `minTrackingConfidence` | `number` | `0.6` | MediaPipe tracking confidence |
| `mediapipeCdnBase` | `string` | jsdelivr CDN | Override CDN URL for MediaPipe WASM files |

When `maxHands >= 2`, `MediaPipeSource` automatically calls `sdk.processTwoHandFrame()` instead of `sdk.processFrame()`, mapping detected hands to left/right using MediaPipe's handedness labels.

### Methods

| Method | Description |
|--------|-------------|
| `start(): Promise<void>` | Load MediaPipe models and start camera |
| `stop(): Promise<void>` | Stop camera and MediaPipe processing |
| `switchCamera(): Promise<void>` | Toggle between front and back camera |
| `setDrawSkeleton(enabled: boolean): void` | Dynamically enable/disable hand skeleton drawing at runtime |

### Properties

| Property | Type | Description |
|----------|------|-------------|
| `facingMode` | `'user' \| 'environment'` | Current camera facing mode |
| `isRunning` | `boolean` | Whether the source is currently active |

---

## Gesture Reference

### Static Gestures

Recognized from a single frame using 5D angle-vector template matching (orientation-independent).

| Gesture | 5D Vector (approx) | Threshold | Description |
|---------|-------------------|-----------|-------------|
| **OpenPalm** | `[0.95, 0.95, 0.95, 0.95, 0.95]` | 0.30 | All fingers extended |
| **Fist** | `[0.20, 0.20, 0.20, 0.20, 0.20]` | 0.30 | All fingers curled |
| **Peace Sign** | `[0.95, 0.95, 0.20, 0.20, 0.20]` | 0.35 | V-sign |
| **Shoot** | `[0.95, 0.20, 0.20, 0.20, 0.95]` | 0.35 | Gun shape |
| **Point** | `[0.95, 0.20, 0.20, 0.20, 0.25]` | 0.30 | Pointing finger |
| **PincerGrip** | `[0.45, 0.25, 0.25, 0.25, 0.20]` | 0.30 | Syringe/scalpel hold |
| **ThreeFingerGrip** | `[0.45, 0.45, 0.25, 0.25, 0.20]` | 0.30 | Three-finger hold |

#### Custom Templates

Inject domain-specific grips without forking the SDK:

```javascript
const sdk = new GestureSDK({
  customTemplates: [
    { name: 'MyCustomGrip', vector: [0.8, 0.3, 0.3, 0.3, 0.5], threshold: 0.25 }
  ]
});
sdk.on('MyCustomGrip', (e) => console.log('Custom grip!'));
```

### Dynamic Gestures

Recognized from frame sequences using trajectory analysis and state machines.

| Gesture | Detection | Payload |
|---------|-----------|---------|
| **SwipeLeft/Right** | Distance ≥ 0.25, speed ≥ 0.8/s, straightness ≥ 0.75 | `GestureEvent` |
| **Click** | Z-depth push+pull cycle, co-movement filtered | `GestureEvent` |

### DepthPush Lifecycle (requires `depthPushConfig`)

A 4-state machine tracking finger insertion/withdrawal:

```
IDLE → PUSHING → INSERTED → WITHDRAWING → IDLE
       ↑ insertionStart   ↑ withdrawal
                ↑ insertionComplete     ↑ withdrawalComplete
```

| Config | Type | Default | Description |
|--------|------|---------|-------------|
| `knuckleLandmark` | `number` | `5` (INDEX_MCP) | Tracking finger knuckle |
| `tipLandmark` | `number` | `8` (INDEX_TIP) | Tracking finger tip |
| `refKnuckleLandmark` | `number` | `9` (MIDDLE_MCP) | Reference finger knuckle |
| `refTipLandmark` | `number` | `12` (MIDDLE_TIP) | Reference finger tip |
| `pushThreshold` | `number` | `0.04` | Min push to trigger insertionComplete |
| `pullThreshold` | `number` | `0.04` | Min pull to trigger withdrawalComplete |
| `coMovementDelta` | `number` | `0.04` | Min difference to pass co-movement filter |

### Stroke (Gated Swipe) (requires `strokeConfig`)

Lateral motion gated behind a required static grip. The grip must be held across the entire frame buffer.

| Config | Type | Default | Description |
|--------|------|---------|-------------|
| `requiredGrip` | `string` | *required* | Static grip name that must be held (e.g. `"PincerGrip"`) |
| `minDistance` | `number` | `0.15` | Minimum lateral displacement |
| `minSpeed` | `number` | `0.4` | Minimum speed (units/sec) |
| `minStraightness` | `number` | `0.70` | Minimum path straightness ratio |

---

## Types

### `Landmark`

```typescript
interface Landmark {
  x: number;  // normalized [0, 1] relative to image width
  y: number;  // normalized [0, 1] relative to image height
  z: number;  // depth, relative to wrist
}
```

### `HandFrame`

```typescript
interface HandFrame {
  landmarks: Landmark[];          // length 21
  timestamp: number;              // ms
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

### `DepthPushEvent`

```typescript
interface DepthPushEvent extends GestureEvent {
  depth: number;  // current Z-depth at event time
}
```

### `StrokeEvent`

```typescript
interface StrokeEvent extends GestureEvent {
  direction: "left" | "right" | "up" | "down";
  straightness: number;  // 0-1, path straightness ratio
  speed: number;         // units/sec
}
```

### `FrameFeatures`

```typescript
interface FrameFeatures {
  gripType: StaticGestureName | null;
  toolAngle: number;           // degrees
  depth: number;               // index finger Z-depth
  velocity: number;            // wrist speed (units/sec)
  handedness: "Left" | "Right";
  featureVector: number[];     // raw 5D vector
  timestamp: number;
  coordination?: HandCoordination;  // only in two-hand mode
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
  stabilizingHandSteady: boolean;  // non-tool hand velocity < threshold
  interHandDistance: number;        // wrist-to-wrist distance
}
```

### `GestureName`

```typescript
type StaticGestureName = "OpenPalm" | "Fist" | "Peace Sign" | "Shoot" | "Point"
                       | "PincerGrip" | "ThreeFingerGrip";
type DynamicGestureName = "SwipeLeft" | "SwipeRight" | "Click"
                        | "insertionStart" | "insertionComplete"
                        | "withdrawal" | "withdrawalComplete"
                        | "strokeStart" | "strokeComplete";
type GestureName = StaticGestureName | DynamicGestureName;
```

---

## Low-Level API

For advanced users who want direct access to the classifiers without the SDK wrapper:

```javascript
import {
  classifyStaticGesture,  // (landmarks, customTemplates?) => StaticGestureName | null
  extractFeatureVector,    // (landmarks) => number[] (5D vector)
  isOpenPalm,             // (landmarks) => boolean
  isFist,                 // (landmarks) => boolean
  DynamicGestureEngine,   // stateful dynamic detector
  DepthPushEngine,        // stateful depth push lifecycle
  isFingerExtended,       // (landmarks, fingerName) => boolean
  isFingerCurled,         // (landmarks, fingerName) => boolean
  distance,               // (a, b) => number
  angleAt,                // (a, b, c) => degrees
  palmSize,               // (landmarks) => number
} from 'mudra.js';
```

---

## Advanced Usage

### Manual frame feeding

If you have your own MediaPipe setup or another hand tracking source:

```javascript
const sdk = new GestureSDK();
sdk.on('gesture', (e) => console.log(e.gesture));

// Your MediaPipe onResults callback:
hands.onResults((results) => {
  if (results.multiHandLandmarks?.length) {
    sdk.processFrame(
      results.multiHandLandmarks[0],
      Date.now(),
      results.multiHandedness?.[0]?.label,
      results.multiHandedness?.[0]?.score
    );
  } else {
    sdk.processFrame(null, Date.now());
  }
});
```

### Virtual Lab Integration

```javascript
const sdk = new GestureSDK({
  depthPushConfig: {},
  strokeConfig: { requiredGrip: 'PincerGrip' },
  twoHanded: true,
});

// Injection lifecycle
sdk.on('insertionStart',    (e) => startInjectionAnim());
sdk.on('insertionComplete', (e) => completeInjection(e.depth));
sdk.on('withdrawalComplete', () => removeSyringe());

// Incision (grip-gated swipe)
sdk.on('strokeComplete', (e) => cutAlongPath(e.direction, e.speed));

// Continuous telemetry for tool rendering
sdk.onFrame((f) => {
  updateToolAngle(f.toolAngle);
  updateDepthGauge(f.depth);

  if (f.coordination) {
    showStabilizationFeedback(f.coordination.stabilizingHandSteady);
  }
});
```

### Custom thresholds

```javascript
const sdk = new GestureSDK({
  staticDebounceMs: 500,        // slower re-fire for static gestures
  bufferWindowMs: 800,          // longer window = detects slower swipes/clicks
  cooldownMs: 1000,             // longer cooldown between dynamic gestures
  minConfidence: 0.8,           // reject low-confidence detections
  handFoundHysteresis: 5,       // need 5 consecutive frames to confirm hand
  handLostHysteresis: 10,       // wait 10 absent frames before declaring lost
});
```

### Two-hand mode with MediaPipeSource

```javascript
const sdk = new GestureSDK({ twoHanded: true });

const source = new MediaPipeSource(sdk, {
  videoElement: document.getElementById('video'),
  maxHands: 2,  // MediaPipeSource auto-routes to processTwoHandFrame()
});

sdk.on('gesture', (e) => {
  console.log(`${e.gesture} on ${e.handedness} hand`);
});

await source.start();
```

### A-Frame integration

```html
<!-- Load A-Frame and MudraJS -->
<script src="https://aframe.io/releases/1.6.0/aframe.min.js"></script>
<script src="dist/mudra.umd.js"></script>

<a-scene>
  <a-entity id="menu" visible="false">
    <!-- menu content -->
  </a-entity>

  <script>
    const sdk = new Mudra.GestureSDK();
    sdk.on('OpenPalm', () => {
      document.getElementById('menu').setAttribute('visible', true);
    });
    sdk.on('Fist', () => {
      document.getElementById('menu').setAttribute('visible', false);
    });
  </script>
</a-scene>
```
