# MudraJS

A JavaScript/TypeScript library that turns [MediaPipe Hands](https://google.github.io/mediapipe/solutions/hands.html) landmarks into named gesture events for WebVR/XR and 3D applications.

**MudraJS is not a hand tracker** — MediaPipe does that. This library is the recognition + event layer on top: feed it 21-point hand landmarks, get back named gesture events you can subscribe to like DOM events.

## Install

```bash
npm install mudra.js
```

Or use the UMD bundle via `<script>` tag (see [API_DOCS.md](API_DOCS.md#option-2-script-tag-umd)).

## Quick Start

```javascript
import { GestureSDK, MediaPipeSource } from 'mudra.js';

// 1. Create SDK
const sdk = new GestureSDK({
  bufferWindowMs: 600,
  cooldownMs: 350
});

// 2. Subscribe to gestures
sdk.on('OpenPalm',    (e) => showMenu());
sdk.on('Fist',        (e) => hideMenu());
sdk.on('Peace Sign',  (e) => console.log("Peace!"));
sdk.on('PincerGrip',  (e) => equipSyringe());
sdk.on('Click',       (e) => selectObject());
sdk.on('SwipeLeft',   (e) => prevSlide());
sdk.on('SwipeRight',  (e) => nextSlide());

// 3. Connect to camera (optional helper — or feed frames manually)
const source = new MediaPipeSource(sdk, {
  videoElement: document.getElementById('video'),
  drawSkeleton: true, // (Optional) Enable live hand skeleton overlay
});
await source.start();
```

That's it. The SDK handles debouncing, hand presence tracking, and all the internal state.

## Supported Gestures

### Static Gestures (single-frame pose recognition)

| Gesture | What it detects |
|---------|-----------------|
| `OpenPalm` | All 5 fingers extended |
| `Fist` | All 5 fingers curled |
| `Peace Sign` | Index & Middle extended, Ring & Pinky curled, Thumb tucked |
| `Shoot` | Single/double-finger gun shape (Thumb extended up) |
| `Point` | Single extended index, other fingers curled |
| `PincerGrip` | Thumb + index pinched, middle/ring/pinky curled (syringe hold) |
| `ThreeFingerGrip` | Thumb + index + middle pinched, ring/pinky curled |

### Dynamic Gestures (multi-frame motion recognition)

| Gesture | What it detects |
|---------|-----------------|
| `Click` | Z-depth push-and-pull tapping motion (Air Tap) |
| `SwipeLeft` | Fast horizontal leftward hand motion |
| `SwipeRight` | Fast horizontal rightward hand motion |
| `insertionStart` | DepthPush: finger begins pushing forward (IDLE → PUSHING) |
| `insertionComplete` | DepthPush: push crosses threshold (PUSHING → INSERTED) |
| `withdrawal` | DepthPush: finger begins pulling back (INSERTED → WITHDRAWING) |
| `withdrawalComplete` | DepthPush: pull crosses threshold (WITHDRAWING → IDLE) |
| `strokeStart` | Stroke: grip-gated lateral motion begins |
| `strokeComplete` | Stroke: grip-gated lateral motion completed |

### Continuous Data (per-frame stream)

| Feature | Description |
|---------|-------------|
| `gripType` | Currently detected static grip (or null) |
| `toolAngle` | Angle between tool axis and reference vector (degrees) |
| `depth` | Relative Z-depth of index finger |
| `velocity` | Instantaneous wrist speed (units/sec) |
| `coordination` | Two-hand data: inter-hand distance, stabilizing hand steadiness |

## How It Works

```
Camera → MediaPipe Hands → 21 landmarks → MudraJS → Named events
                                             ↑
                                   Your app subscribes here
```

- **Static gestures** use 5D angle-vector template matching (orientation-independent)
- **Dynamic gestures** use a rolling frame buffer with trajectory analysis
- **DepthPush** uses a 4-state lifecycle engine (IDLE → PUSHING → INSERTED → WITHDRAWING)
- **Stroke** gates lateral motion behind a required grip (e.g. PincerGrip)
- **onFrame** emits continuous per-frame features for rendering/haptics
- **Two-hand** mode runs independent pipelines per hand with coordination data

## Two-Hand Mode

```javascript
const sdk = new GestureSDK({ twoHanded: true });

// Events include handedness
sdk.on('OpenPalm', (e) => {
  console.log(`Palm on ${e.handedness} hand`);
});

// Continuous features include coordination
sdk.onFrame((f) => {
  if (f.coordination) {
    console.log(`Hands ${f.coordination.interHandDistance} apart`);
    console.log(`Stabilizing hand steady: ${f.coordination.stabilizingHandSteady}`);
  }
});

// Feed two-hand frames
sdk.processTwoHandFrame({
  left: { landmarks: leftHandLm },
  right: { landmarks: rightHandLm },
  timestamp: Date.now(),
});
```

## Virtual Lab Integration

MudraJS powers tool-based gesture interactions (syringe injection, scalpel incision) without being coupled to any 3D framework:

```javascript
const sdk = new GestureSDK({
  depthPushConfig: {},  // Enable lifecycle events
  strokeConfig: { requiredGrip: 'PincerGrip' },
  twoHanded: true,
});

// Injection workflow
sdk.on('PincerGrip', () => equipSyringe());
sdk.on('insertionStart', (e) => startInjectionAnim());
sdk.on('insertionComplete', (e) => completeInjection(e.depth));
sdk.on('withdrawalComplete', () => removeSyringe());

// Incision workflow
sdk.on('strokeComplete', (e) => cutAlongPath(e.direction, e.speed));

// Real-time tool rendering
sdk.onFrame((f) => {
  updateToolAngle(f.toolAngle);
  updateDepthGauge(f.depth);
});
```

## API

See **[API_DOCS.md](API_DOCS.md)** for the full reference, including:
- `GestureSDK` — constructor options, `.on()/.off()`, `.onFrame()`, `.processTwoHandFrame()`
- `MediaPipeSource` — camera + MediaPipe wiring
- Low-level classifier access
- Advanced configuration

## Demos

```bash
# Serve locally
npx serve .

# Then open:
# http://localhost:3000/examples/index.html     — Camera + gesture + telemetry demo
# http://localhost:3000/examples/aframe-demo.html — A-Frame 3D scene with gesture controls
```

For phone testing (requires HTTPS for camera):
```bash
npm run serve-https
```

## Build

```bash
npm run build     # TypeScript compile + bundle
npm run verify    # Run all tests (89 tests across 8 suites)
```

## Project Structure

```
src/
├── sdk/
│   ├── GestureSDK.ts          # Main SDK class (event API, two-hand mode)
│   ├── HandPipeline.ts        # Per-hand processing pipeline (internal)
│   ├── MediaPipeSource.ts     # MediaPipe + camera helper
│   └── EventEmitter.ts        # Typed event emitter
├── gestures/
│   ├── static/                # OpenPalm, Fist, Peace, Shoot, Point, PincerGrip, ThreeFingerGrip
│   └── dynamic/               # Swipe, Click, DepthPush, Stroke, frame buffer, trajectory
├── utils/
│   ├── geometry.ts            # Distance, angle, palm size
│   ├── fingerState.ts         # Finger extension/curl detection
│   └── vectorMath.ts          # 3D vector math (angle, subtract, distance)
└── types.ts                   # All TypeScript types
```

## License

MIT
