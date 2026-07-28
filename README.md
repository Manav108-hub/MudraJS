# MudraJS

A JavaScript/TypeScript gesture recognition library built on top of [MediaPipe Hands](https://google.github.io/mediapipe/solutions/hands.html). Feed it 21-point hand landmarks — get back named gesture events you can subscribe to like DOM events.

**MudraJS is not a hand tracker** — MediaPipe does that. This library is the recognition + event layer on top: it classifies hand poses, detects motion gestures, and emits events for your app to respond to.

## Install

```bash
npm install mudra.js
```

Or use the UMD bundle directly in a `<script>` tag:

```html
<script src="dist/mudra.umd.js"></script>
<script>
  const sdk = new Mudra.MudraSDK();
  sdk.on("OpenPalm", (e) => console.log("Palm!"));
</script>
```

## Quick Start

### Automatic Setup (with MediaPipeSource)

The simplest way to get started — `MediaPipeSource` loads MediaPipe from CDN, opens the camera, and pipes landmarks into the SDK automatically:

```javascript
import { MudraSDK, MediaPipeSource } from "mudra.js";

// 1. Create SDK
const sdk = new MudraSDK();

// 2. Subscribe to gestures
sdk.on("OpenPalm", (e) => console.log("Open Palm!"));
sdk.on("Fist", (e) => console.log("Fist!"));
sdk.on("Click", (e) => console.log("Air Click!"));
sdk.on("SwipeLeft", (e) => console.log("Swipe Left!"));
sdk.on("SwipeRight", (e) => console.log("Swipe Right!"));

// 3. Wire up camera + MediaPipe
const source = new MediaPipeSource(sdk, {
  videoElement: document.getElementById("video"),
  drawSkeleton: true,
});
await source.start();
```

### Manual Frame Feeding

If you already have MediaPipe (or any other hand tracker) running:

```javascript
const sdk = new MudraSDK();
sdk.on("gesture", (e) => console.log(e.gesture));

// In your MediaPipe onResults callback:
hands.onResults((results) => {
  if (results.multiHandLandmarks?.length) {
    sdk.processFrame(
      results.multiHandLandmarks[0],
      Date.now(),
      results.multiHandedness?.[0]?.label,
      results.multiHandedness?.[0]?.score,
    );
  } else {
    sdk.processFrame(null, Date.now());
  }
});
```

## Supported Gestures

### Static Gestures (single-frame pose recognition)

| Gesture           | What it detects                                   |
| ----------------- | ------------------------------------------------- |
| `OpenPalm`        | All 5 fingers extended                            |
| `Fist`            | All 5 fingers curled                              |
| `Peace Sign`      | Index & Middle extended, Ring & Pinky curled      |
| `Shoot`           | Gun shape (Thumb + index extended)                |
| `Point`           | Single extended index finger                      |
| `Pinch`           | Thumb + index pinched together                    |
| `PincerGrip`      | Thumb + index pinched, middle/ring/pinky curled   |
| `ThreeFingerGrip` | Thumb + index + middle pinched, ring/pinky curled |

### Dynamic Gestures (multi-frame motion recognition)

| Gesture          | What it detects                                               |
| ---------------- | ------------------------------------------------------------- |
| `Click`          | Z-depth push-and-pull tapping motion (Air Tap)                |
| `SwipeLeft`      | Fast horizontal leftward hand motion                          |
| `SwipeRight`     | Fast horizontal rightward hand motion                         |
| `strokeStart`    | Grip-gated lateral motion begins (requires `strokeConfig`)    |
| `strokeComplete` | Grip-gated lateral motion completed (requires `strokeConfig`) |

### Two-Hand Gestures (requires `twoHanded: true`)

| Gesture    | What it detects                    |
| ---------- | ---------------------------------- |
| `Clap`     | Both hands moving rapidly together |
| `Stretch`  | Both hands spreading apart         |
| `Compress` | Both hands moving together slowly  |

### Continuous Data (per-frame stream via `onFrame`)

| Feature         | Description                                                        |
| --------------- | ------------------------------------------------------------------ |
| `gripType`      | Currently detected static gesture (or null)                        |
| `toolAngle`     | Angle between tool axis and reference vector (degrees)             |
| `depth`         | Relative Z-depth of index finger                                   |
| `velocity`      | Instantaneous wrist speed (units/sec)                              |
| `featureVector` | Raw 5D angle vector for advanced consumers                         |
| `coordination`  | Two-hand data: inter-hand distance and stabilizing hand steadiness |

## How It Works

```
Camera → MediaPipe Hands → 21 landmarks → MudraJS → Named events
                                             ↑
                                   Your app subscribes here
```

- **Static gestures** use 5D angle-vector template matching (orientation-independent)
- **Dynamic gestures** use a rolling frame buffer with trajectory analysis
- **Stroke** gates lateral motion behind a required grip (e.g. PincerGrip)
- **Two-hand** mode runs independent pipelines per hand + a shared `TwoHandEngine` for gestures like Clap/Stretch/Compress
- **onFrame** emits continuous per-frame features for rendering/haptics

## Two-Hand Mode

```javascript
const sdk = new MudraSDK({ twoHanded: true });

// Static/dynamic events include handedness
sdk.on("OpenPalm", (e) => {
  console.log(`Palm on ${e.handedness} hand`);
});

// Two-hand gestures
sdk.on("Clap", (e) => console.log("Clap!"));
sdk.on("Stretch", (e) => console.log("Stretch!"));
sdk.on("Compress", (e) => console.log("Compress!"));

// Continuous features include coordination data
sdk.onFrame((f) => {
  if (f.coordination) {
    console.log(`Hands ${f.coordination.interHandDistance.toFixed(2)} apart`);
    console.log(
      `Stabilizing hand steady: ${f.coordination.stabilizingHandSteady}`,
    );
  }
});

// Feed two-hand frames
sdk.processTwoHandFrame({
  left: { landmarks: leftHandLm },
  right: { landmarks: rightHandLm },
  timestamp: Date.now(),
});
```

### Two-Hand with MediaPipeSource

```javascript
const sdk = new MudraSDK({ twoHanded: true });

const source = new MediaPipeSource(sdk, {
  videoElement: document.getElementById("video"),
  maxHands: 2, // MediaPipeSource auto-routes to processTwoHandFrame()
  drawSkeleton: true,
});

await source.start();
```

## Custom Gestures

### Custom Static Gesture (via Registry)

```javascript
import { defaultRegistry } from "mudra.js";

defaultRegistry.registerStaticGesture("ThumbsUp", (landmarks) => {
  if (!landmarks || landmarks.length < 21)
    return { detected: false, confidence: 0 };
  const thumbUp = landmarks[4].y < landmarks[2].y;
  const indexCurled = landmarks[8].y > landmarks[5].y;
  const middleCurled = landmarks[12].y > landmarks[9].y;
  if (thumbUp && indexCurled && middleCurled) {
    return { detected: true, confidence: 0.95 };
  }
  return { detected: false, confidence: 0 };
});

sdk.on("ThumbsUp", (e) => console.log("Thumbs up!"));
```

### Custom Dynamic Gesture (via Registry)

```javascript
defaultRegistry.registerDynamicGesture("FastSliceDown", {
  windowMs: 400,
  cooldownMs: 600,
  evaluate: (trajectory) => {
    if (
      trajectory.direction === "down" &&
      trajectory.displacement.y > 0.25 &&
      trajectory.speed >= 1.0 &&
      trajectory.straightness >= 0.8
    ) {
      return {
        detected: true,
        confidence: Math.min(1.0, trajectory.speed / 1.5),
      };
    }
    return { detected: false, confidence: 0 };
  },
});
```

### Custom Two-Hand Gesture (via Registry)

```javascript
import { defaultRegistry, TwoHandBuffer } from "mudra.js";

defaultRegistry.registerTwoHandGesture("DoubleHighFive", {
  cooldownMs: 1000,
  evaluate: (buffer) => {
    const frames = buffer.getFrames();
    const both = frames.filter((f) => f.left && f.right);
    if (both.length < 3) return { detected: false, confidence: 0 };
    // Your detection logic here...
    return { detected: true, confidence: 0.9 };
  },
});

sdk.on("DoubleHighFive", (e) => console.log("High five!"));
```

## API

See **[API_DOCS.md](API_DOCS.md)** for the full reference, including:

- `MudraSDK` — constructor options, `.on()/.off()`, `.onFrame()`, `.processTwoHandFrame()`
- `MediaPipeSource` — camera + MediaPipe wiring
- `GestureRegistry` — register/override custom gestures
- Low-level classifier access
- All TypeScript types

## Demos

```bash
# Serve locally
npx serve .

# Then open:
# http://localhost:3000/examples/index.html        — Full camera + gesture + telemetry demo
# http://localhost:3000/examples/test.html          — Minimal test page
# http://localhost:3000/examples/test_3d_scene.html — A-Frame 3D scene demo
```

For phone testing (requires HTTPS for camera):

```bash
npm run serve-https
```

## Build

```bash
npm run build     # TypeScript compile + bundle (UMD + ESM + .d.ts)
npm run verify    # Run all tests
```

## Project Structure

```
gesture-sdk/
├── src/
│   ├── sdk/
│   │   ├── GestureSDK.ts          # Main SDK class (event API, two-hand mode)
│   │   ├── HandPipeline.ts        # Per-hand processing pipeline (internal)
│   │   ├── MediaPipeSource.ts     # MediaPipe + camera helper
│   │   └── EventEmitter.ts        # Typed event emitter
│   ├── gestures/
│   │   ├── static/                # OpenPalm, Fist, Peace, Shoot, Point, Pinch, PincerGrip, ThreeFingerGrip
│   │   ├── dynamic/               # Swipe, Click, Stroke, TwoHand, frame buffer, trajectory
│   │   └── builtins.ts            # Auto-registers all built-in gestures
│   ├── registry/
│   │   └── GestureRegistry.ts     # Extensible gesture registration system
│   ├── utils/
│   │   ├── geometry.ts            # Distance, angle, palm size
│   │   ├── fingerState.ts         # Finger extension/curl detection
│   │   └── vectorMath.ts          # 3D vector math
│   └── types.ts                   # All TypeScript types and interfaces
├── dist/                          # Build output (mudra.umd.js, mudra.esm.js, mudra.d.ts)
├── examples/                      # Demo HTML pages
└── tests/                         # Verification test suites
```

## License

MIT
