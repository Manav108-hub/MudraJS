# MudraJS

A JavaScript/TypeScript library that turns [MediaPipe Hands](https://google.github.io/mediapipe/solutions/hands.html) landmarks into named gesture events for WebVR/XR and 3D applications.

**MudraJS is not a hand tracker** — MediaPipe does that. This library is the recognition + event layer on top: feed it 21-point hand landmarks, get back `"OpenPalm"`, `"Fist"`, `"Peace Sign"`, `"Shoot"`, `"Click"`, `"SwipeLeft"`, `"SwipeRight"` events you can subscribe to like DOM events.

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
sdk.on('Shoot',       (e) => fireWeapon());
sdk.on('Click',       (e) => selectObject());
sdk.on('SwipeLeft',   (e) => prevSlide());
sdk.on('SwipeRight',  (e) => nextSlide());

// 3. Connect to camera (optional helper — or feed frames manually)
const source = new MediaPipeSource(sdk, {
  videoElement: document.getElementById('video'),
});
await source.start();
```

That's it. The SDK handles debouncing, hand presence tracking, and all the internal state.

## Supported Gestures (V1)

| Gesture | Type | What it detects |
|---------|------|-----------------|
| `OpenPalm` | Static | All 5 fingers extended |
| `Fist` | Static | All 5 fingers curled |
| `Peace Sign` | Static | Index & Middle extended, Ring & Pinky curled, Thumb tucked |
| `Shoot` | Static | Single-finger or double-finger gun shape (Thumb extended up) |
| `Point` | Static | Single extended index finger, other fingers curled, thumb curled/tucked |
| `Click` | Dynamic | 3D relative Z-depth push-and-pull tapping motion (Air Tap) |
| `SwipeLeft` | Dynamic | Fast horizontal leftward hand motion |
| `SwipeRight` | Dynamic | Fast horizontal rightward hand motion |

## How It Works

```
Camera → MediaPipe Hands → 21 landmarks → MudraJS → Named events
                                             ↑
                                   Your app subscribes here
```

- **Static gestures** are classified per-frame using 5D angle-vector template matching (orientation-independent — works with hand upright, sideways, or tilted)
- **Dynamic gestures** use a rolling frame buffer with trajectory analysis (displacement, speed, straightness ratio) to distinguish swipes, and relative Z-depth filters to capture Air Clicks
- **Debouncing + cooldowns** prevent the same gesture from firing repeatedly

## API

See **[API_DOCS.md](API_DOCS.md)** for the full reference, including:
- `GestureSDK` — constructor options, `.on()/.off()`, events
- `MediaPipeSource` — camera + MediaPipe wiring
- Low-level classifier access
- Advanced configuration

## Demos

```bash
# Serve locally
npx serve .

# Then open:
# http://localhost:3000/examples/index.html     — Camera + gesture detection demo
# http://localhost:3000/examples/aframe-demo.html — A-Frame 3D scene with gesture controls
```

For phone testing (requires HTTPS for camera):
```bash
npm run serve-https
```

## Build

```bash
npm run build     # TypeScript compile + bundle
npm run verify    # Run all tests (static, dynamic, SDK integration)
```

## Project Structure

```
src/
├── sdk/
│   ├── GestureSDK.ts          # Main SDK class (event API)
│   ├── MediaPipeSource.ts     # MediaPipe + camera helper
│   └── EventEmitter.ts        # Typed event emitter
├── gestures/
│   ├── static/                # OpenPalm, Fist, Peace Sign, Shoot classifiers
│   └── dynamic/               # Swipe, Click detection, frame buffer, trajectory
├── utils/                     # Geometry, finger state detection
└── types.ts                   # All TypeScript types
```

## License

MIT
