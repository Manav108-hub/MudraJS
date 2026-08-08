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

## Gesture Nomenclature

MudraJS classifies gestures into **4 categories**:

| Type                 | Description                                       | Example Gestures                     |
| -------------------- | ------------------------------------------------- | ------------------------------------ |
| **One-Hand Static**  | Single-frame pose from one hand                   | OpenPalm, Fist, Point, Pinch        |
| **Two-Hand Static**  | Both hands held in a static pose                  | DoubleOpenPalm, HeartPose            |
| **One-Hand Dynamic** | Motion gesture tracked over multiple frames       | SwipeLeft, SwipeRight                |
| **Two-Hand Dynamic** | Both hands moving in a coordinated motion pattern | Stretch (hands moving apart)         |

This nomenclature maps directly to the `.mudra` file schema's `type` field: `one_hand_static`, `two_hand_static`, `one_hand_dynamic`, `two_hand_dynamic`.

## Built-in Gestures

### One-Hand Static Gestures

| Gesture           | What it detects                                   |
| ----------------- | ------------------------------------------------- |
| `OpenPalm`        | All 5 fingers extended                            |
| `Fist`            | All 5 fingers curled                              |
| `Peace Sign`      | Index & Middle extended, Ring & Pinky curled       |
| `Shoot`           | Gun shape (Thumb + Index extended)                |
| `Point`           | Single extended index finger                      |
| `Pinch`           | Thumb + Index pinched together                    |
| `PincerGrip`      | Thumb + Index pinched, middle/ring/pinky curled   |
| `ThreeFingerGrip` | Thumb + Index + Middle pinched, ring/pinky curled |

### Two-Hand Static Gestures

| Gesture          | What it detects                                 |
| ---------------- | ----------------------------------------------- |
| `DoubleOpenPalm` | Both hands showing open palms                   |
| `HeartPose`      | Hands forming a heart shape together            |

### One-Hand Dynamic Gestures

| Gesture      | What it detects                      |
| ------------ | ------------------------------------ |
| `SwipeLeft`  | Fast horizontal leftward hand motion |
| `SwipeRight` | Fast horizontal rightward hand motion|

### Two-Hand Dynamic Gestures

| Gesture    | What it detects                    |
| ---------- | ---------------------------------- |
| `Stretch`  | Both hands spreading apart         |

### Continuous Data (per-frame stream via `onFrame`)

| Feature         | Description                                                        |
| --------------- | ------------------------------------------------------------------ |
| `gripType`      | Currently detected static gesture (or null)                        |
| `toolAngle`     | Angle between tool axis and reference vector (degrees)             |
| `velocity`      | Instantaneous wrist speed (units/sec)                              |
| `featureVector` | Raw 5D angle vector for advanced consumers                         |
| `handedness`    | `"Left"` or `"Right"`                                              |
| `coordination`  | Two-hand data: inter-hand distance and stabilizing hand steadiness |

## How It Works

```
Camera → MediaPipe Hands → 21 landmarks → MudraJS → Named events
                                             ↑
                                   Your app subscribes here
```

**Architecture:**

```
┌─────────────────────────────────────────────────────────┐
│                       MudraSDK                          │
│  ┌──────────────┐   ┌──────────────┐                    │
│  │  HandPipeline │   │ HandPipeline │  (two-hand mode)  │
│  │   (Primary)   │   │ (Secondary)  │                   │
│  └──────┬───────┘   └──────┬───────┘                    │
│         │                  │                             │
│  ┌──────┴──────────────────┴───────┐                    │
│  │       GestureRegistry           │                    │
│  │  ┌────────┐ ┌────────┐         │                    │
│  │  │ Static │ │Dynamic │ .mudra  │                    │
│  │  │Classif.│ │Configs │  Files  │                    │
│  │  └────────┘ └────────┘         │                    │
│  └─────────────────────────────────┘                    │
│         │                                               │
│  ┌──────┴──────────┐  ┌──────────────────┐             │
│  │ SequenceMatcher  │  │ DynamicGesture   │             │
│  │ (5D templates)   │  │ Engine (swipes)  │             │
│  └─────────────────┘  └──────────────────┘             │
└─────────────────────────────────────────────────────────┘
```

- **Static gestures** use 5D angle-vector template matching (orientation-independent)
- **Dynamic gestures** use a rolling frame buffer with trajectory analysis
- **Two-hand gestures** run independent pipelines per hand + shared coordination evaluation via `SequenceMatcher`
- **`.mudra` files** define gestures declaratively as JSON (record → save → load)
- **onFrame** emits continuous per-frame features for rendering/haptics

## Two-Hand Mode

```javascript
const sdk = new MudraSDK({ twoHanded: true });

// Static/dynamic events include handedness
sdk.on("OpenPalm", (e) => {
  console.log(`Palm on ${e.handedness} hand`);
});

// Two-hand gestures
sdk.on("HeartPose", (e) => console.log("Heart!"));
sdk.on("DoubleOpenPalm", (e) => console.log("Double Open Palm!"));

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

## Disabling Built-in Gestures

If you want a clean slate with only your own custom gestures:

```javascript
const sdk = new MudraSDK({ builtin: false });
// Registry is now empty — only gestures you register will be recognized
```

## Custom Gestures

### Option 1: Register a Classifier Function

```javascript
import { defaultRegistry } from "mudra.js";

// Static gesture via code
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

```javascript
// Dynamic gesture via code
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

### Option 2: Record and Load `.mudra` Files

Use `MudraRecorder` to record gestures from live hand data, then load them later:

```javascript
import { MudraRecorder, MudraSDK, defaultRegistry } from "mudra.js";

const recorder = new MudraRecorder();

// Record a one-hand static gesture
recorder.onStateChange((payload) => {
  console.log(payload.state, payload.countdownRemainingSec);
});
const mudraFile = await recorder.recordStatic("MyGesture");

// Export as downloadable JSON
MudraRecorder.exportMudraFile(mudraFile);

// Load it back at runtime
const sdk = new MudraSDK();
await MudraSDK.loadMudraFile("/gestures/MyGesture.json");
sdk.on("MyGesture", (e) => console.log("My gesture detected!"));
```

### Option 3: Pass Gesture Files on Init

```javascript
import customGesture from "./gestures/custom.json";

const sdk = new MudraSDK({
  gestures: [customGesture], // Auto-registered on construction
});
```

## .mudra File Schema

Gestures are stored as JSON files with the `.mudra` / `.json` extension:

```json
{
  "version": "1.0",
  "name": "MyGesture",
  "type": "one_hand_static",
  "handedness": "Any",
  "data": [[0.95, 0.95, 0.20, 0.20, 0.20]],
  "threshold": 0.30,
  "createdAt": "2026-08-08T00:00:00.000Z"
}
```

| Field              | Type                                                     | Description                                                      |
| ------------------ | -------------------------------------------------------- | ---------------------------------------------------------------- |
| `version`          | `"1.0"`                                                  | Schema version                                                   |
| `name`             | `string`                                                 | Gesture name (used as event name)                                |
| `type`             | `GestureType`                                            | One of: `one_hand_static`, `two_hand_static`, `one_hand_dynamic`, `two_hand_dynamic` |
| `handsCount`       | `1 \| 2`                                                 | Number of hands required                                         |
| `handedness`       | `"Left" \| "Right" \| "Any"`                             | Target hand for single-hand gestures                             |
| `data`             | `number[][]`                                             | 5D vectors (single-hand: 1 for static, N for dynamic)           |
| `twoHandData`      | `{ left: number[], right: number[] }`                    | Separate vectors for two-hand gestures                           |
| `interHandDistance` | `number`                                                 | Normalized wrist distance for two-hand static                    |
| `trajectory`       | `number[][]`                                             | Wrist displacement path for dynamic gestures                     |
| `threshold`        | `number`                                                 | Euclidean distance matching threshold                            |
| `durationMs`       | `number`                                                 | Duration for dynamic gesture recording                           |
| `sampleCount`      | `number`                                                 | Number of recorded samples                                       |

## API

See **[API_DOCS.md](API_DOCS.md)** for the full reference, including:

- `MudraSDK` — constructor options, `.on()/.off()`, `.onFrame()`, `.processTwoHandFrame()`
- `MediaPipeSource` — camera + MediaPipe wiring
- `MudraRecorder` — record, export, and load custom gestures
- `GestureRegistry` — register/override custom gestures
- Low-level classifier access
- All TypeScript types

## Demos

```bash
# Serve locally
npx serve .

# Then open:
# http://localhost:3000/examples/test.html          — Minimal test page
# http://localhost:3000/examples/mudra_studio.html  — Full recording studio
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
│   │   ├── MudraSDK.ts            # Main SDK class (event API, two-hand mode)
│   │   ├── HandPipeline.ts        # Per-hand processing pipeline (internal)
│   │   ├── MediaPipeSource.ts     # MediaPipe + camera helper
│   │   ├── MudraRecorder.ts       # Gesture recording & export
│   │   └── EventEmitter.ts        # Typed event emitter
│   ├── gestures/
│   │   ├── static/                # 5D template classifiers (OpenPalm, Fist, etc.)
│   │   ├── dynamic/               # Swipe evaluators, frame buffer, trajectory
│   │   └── builtins.ts            # Auto-registers all built-in gestures
│   ├── mudras/                    # .mudra JSON gesture definition files
│   │   ├── static/                # One-hand static: OpenPalm, Fist, PeaceSign, etc.
│   │   ├── two_hand/              # Two-hand: DoubleOpenPalm, HeartPose, Stretch
│   │   └── dynamic/               # SwipeLeft, SwipeRight reference files
│   ├── registry/
│   │   └── GestureRegistry.ts     # Extensible gesture registration system
│   ├── utils/
│   │   ├── geometry.ts            # Distance, angle, palm size
│   │   ├── fingerState.ts         # Finger extension/curl detection
│   │   ├── vectorMath.ts          # 3D vector math
│   │   └── SequenceMatcher.ts     # 5D vector + trajectory matching engine
│   ├── types/
│   │   └── MudraFile.ts           # MudraFile schema, GestureType, RecorderOptions
│   └── types.ts                   # Core TypeScript types and interfaces
├── dist/                          # Build output (mudra.umd.js, mudra.esm.js, mudra.d.ts)
├── examples/                      # Demo HTML pages
└── tests/                         # Verification test suites
```

## License

MIT
