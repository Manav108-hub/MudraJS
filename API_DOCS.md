# API Reference — MudraJS v1.0.0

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

Feed one frame of hand data into the SDK. This is how you connect any hand tracking source to the SDK.

```typescript
sdk.processFrame(
  landmarks,          // Landmark[] (21 points) or null if no hand
  Date.now(),         // timestamp in ms
  'Right',            // optional: "Left" | "Right"
  0.95                // optional: detection confidence (0-1)
);
```

#### `.reportNoHand()`

Explicitly report no hand detected. Equivalent to `processFrame(null, ...)`.

#### `.reset()`

Reset all internal state (gesture history, dynamic buffers, hand presence tracking). Useful when switching scenes or users.

#### `.removeAllListeners(event?)`

Remove all listeners for a specific event, or all listeners for all events.

### Events

| Event | Callback Signature | Description |
|-------|-------------------|-------------|
| `'OpenPalm'` | `(event: GestureEvent) => void` | All 5 fingers extended |
| `'Fist'` | `(event: GestureEvent) => void` | All 5 fingers curled |
| `'SwipeLeft'` | `(event: GestureEvent) => void` | Fast horizontal hand swipe to the left |
| `'SwipeRight'` | `(event: GestureEvent) => void` | Fast horizontal hand swipe to the right |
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
| `facingMode` | `'user' \| 'environment'` | `'user'` | Front or back camera |
| `maxHands` | `number` | `1` | Max hands to detect |
| `modelComplexity` | `0 \| 1` | `1` | 0 = lite (faster), 1 = full (more accurate) |
| `minDetectionConfidence` | `number` | `0.6` | MediaPipe detection confidence |
| `minTrackingConfidence` | `number` | `0.6` | MediaPipe tracking confidence |
| `mediapipeCdnBase` | `string` | jsdelivr CDN | Override CDN URL for MediaPipe WASM files |

### Methods

| Method | Description |
|--------|-------------|
| `start(): Promise<void>` | Load MediaPipe models and start camera |
| `stop(): Promise<void>` | Stop camera and MediaPipe processing |
| `switchCamera(): Promise<void>` | Toggle between front and back camera |

### Properties

| Property | Type | Description |
|----------|------|-------------|
| `facingMode` | `'user' \| 'environment'` | Current camera facing mode |
| `isRunning` | `boolean` | Whether the source is currently active |

---

## Gesture Reference

### Static Gestures

These are recognized from a single frame — the hand is held in a specific pose.

| Gesture | Detection Criteria | Typical Use |
|---------|-------------------|-------------|
| **OpenPalm** | All 5 fingers extended (thumb by distance ratio, others by PIP joint angle > 160°) | Open menu, start interaction |
| **Fist** | All 5 fingers curled (thumb by distance ratio, others by PIP joint angle < 100°) | Close menu, cancel |

### Dynamic Gestures

These are recognized from a sequence of frames — the hand moves through space.

| Gesture | Detection Criteria | Typical Use |
|---------|-------------------|-------------|
| **SwipeLeft** | Horizontal leftward motion, net distance ≥ 0.25, speed ≥ 0.8/s, straightness ≥ 0.75 | Previous item, navigate back |
| **SwipeRight** | Horizontal rightward motion, same thresholds | Next item, navigate forward |

> **Note on mirroring:** Swipe directions are in camera coordinate space (not the mirrored preview). When using a front-facing camera, the raw `SwipeLeft` means the user's hand moved to *their* right. Account for this in your app (the demos handle it automatically).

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
  gesture: GestureName;           // "OpenPalm" | "Fist" | "SwipeLeft" | "SwipeRight"
  timestamp: number;
  landmarks: Landmark[];
  handedness?: "Left" | "Right";
}
```

### `GestureName`

```typescript
type StaticGestureName = "OpenPalm" | "Fist" | "Peace Sign" | "Shoot" | "Point";
type DynamicGestureName = "SwipeLeft" | "SwipeRight" | "Click";
type GestureName = StaticGestureName | DynamicGestureName;
```

---

## Low-Level API

For advanced users who want direct access to the classifiers without the SDK wrapper:

```javascript
import {
  classifyStaticGesture,  // (landmarks) => StaticGestureName | null
  isOpenPalm,             // (landmarks) => boolean
  isFist,                 // (landmarks) => boolean
  DynamicGestureEngine,   // stateful dynamic detector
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
