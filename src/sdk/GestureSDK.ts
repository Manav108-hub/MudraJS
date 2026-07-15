import {
  Landmark,
  HandFrame,
  GestureEvent,
  DepthPushEvent,
  StrokeEvent,
  FrameFeatures,
  GestureSDKOptions,
  StaticGestureName,
  GestureName,
  DynamicGestureName,
  LANDMARK,
} from "../types";
import { classifyStaticGesture, extractFeatureVector } from "../gestures/static";
import { StaticGestureTemplate } from "../gestures/static/templates";
import { DynamicGestureEngine } from "../gestures/dynamic";
import { EventEmitter } from "./EventEmitter";
import { angleBetweenVectors, subtract, Vec3 } from "../utils/vectorMath";

/** DepthPush lifecycle event names — these carry a depth field. */
const DEPTH_PUSH_EVENTS = new Set<DynamicGestureName>([
  "insertionStart",
  "insertionComplete",
  "withdrawal",
  "withdrawalComplete",
]);

/** Stroke event names — these carry trajectory data. */
const STROKE_EVENTS = new Set<DynamicGestureName>([
  "strokeStart",
  "strokeComplete",
]);

/**
 * GestureSDK — the public API of the gesture recognition library.
 *
 * This class is the single entry point consumers interact with. It takes
 * raw 21-point hand landmarks (from MediaPipe or any other source) and
 * emits named gesture events that developers subscribe to like DOM events.
 *
 * ```ts
 * const sdk = new GestureSDK();
 * sdk.on('OpenPalm', (e) => showMenu());
 * sdk.on('Fist',     (e) => hideMenu());
 * sdk.on('SwipeLeft', (e) => prevSlide());
 *
 * // DepthPush lifecycle (requires explicit config)
 * const sdk2 = new GestureSDK({ depthPushConfig: { pushThreshold: 0.06 } });
 * sdk2.on('insertionStart', (e) => console.log('pushing at depth', e.depth));
 * sdk2.on('insertionComplete', (e) => console.log('inserted!'));
 *
 * // Feed frames from MediaPipe (or use MediaPipeSource for convenience)
 * sdk.processFrame(landmarks, Date.now());
 * ```
 *
 * Design: the SDK does NOT depend on MediaPipe or manage a camera. It's a
 * pure "frames in → events out" processor, keeping it framework-agnostic
 * and easy to test. The separate MediaPipeSource class handles camera wiring.
 */
export class GestureSDK extends EventEmitter {
  private dynamicEngine: DynamicGestureEngine;
  private customTemplates?: StaticGestureTemplate[];

  // Static gesture debouncing
  private staticDebounceMs: number;
  private lastStaticGesture: StaticGestureName | null = null;
  private lastStaticFiredAt: number = 0;

  // Hand presence tracking with hysteresis
  private minConfidence: number;
  private handFoundThreshold: number;
  private handLostThreshold: number;
  private handPresent: boolean = false;
  private consecutivePresent: number = 0;
  private consecutiveAbsent: number = 0;

  // onFrame feature stream
  private frameCallbacks: Set<(features: FrameFeatures) => void> = new Set();
  private referenceVector: Vec3;
  private prevWrist: Vec3 | null = null;
  private prevTimestamp: number = 0;

  constructor(options: GestureSDKOptions = {}) {
    super();
    this.staticDebounceMs = options.staticDebounceMs ?? 300;
    this.minConfidence = options.minConfidence ?? 0.5;
    this.handFoundThreshold = options.handFoundHysteresis ?? 3;
    this.handLostThreshold = options.handLostHysteresis ?? 5;
    this.customTemplates = options.customTemplates as StaticGestureTemplate[] | undefined;
    this.referenceVector = options.referenceVector ?? { x: 0, y: -1, z: 0 };

    this.dynamicEngine = new DynamicGestureEngine(
      options.bufferWindowMs ?? 600,
      options.cooldownMs ?? 700,
      options.depthPushConfig,
      options.strokeConfig,
      this.customTemplates,
    );
  }

  /**
   * Feed one frame of hand landmarks into the SDK.
   *
   * Call this once per MediaPipe frame. The SDK runs both the static and
   * dynamic gesture engines and emits events for any recognized gestures.
   *
   * @param landmarks  21-point hand landmarks from MediaPipe (or null if no hand detected)
   * @param timestamp  Frame timestamp in ms (e.g. Date.now() or performance.now())
   * @param handedness Optional "Left" or "Right"
   * @param confidence Optional detection confidence (0-1). Frames below minConfidence are skipped.
   */
  processFrame(
    landmarks: Landmark[] | null,
    timestamp: number,
    handedness?: "Left" | "Right",
    confidence?: number,
  ): void {
    // --- Hand presence tracking ---
    if (!landmarks || landmarks.length < 21) {
      this.handleHandAbsent();
      return;
    }

    // Skip low-confidence frames
    if (confidence !== undefined && confidence < this.minConfidence) {
      this.handleHandAbsent();
      return;
    }

    this.handleHandPresent();

    // Don't run classifiers until hand presence is confirmed (hysteresis)
    if (!this.handPresent) return;

    // --- Static gesture classification ---
    const staticGesture = classifyStaticGesture(landmarks, this.customTemplates);
    if (staticGesture) {
      const isNewGesture = staticGesture !== this.lastStaticGesture;
      const debounceElapsed = timestamp - this.lastStaticFiredAt >= this.staticDebounceMs;

      if (isNewGesture || debounceElapsed) {
        this.lastStaticGesture = staticGesture;
        this.lastStaticFiredAt = timestamp;

        const event: GestureEvent = {
          gesture: staticGesture,
          timestamp,
          landmarks,
          handedness,
        };
        this.emit(staticGesture, event);
        this.emit("gesture", event);
      }
    } else {
      // Hand is visible but no static gesture matches — reset so the next
      // occurrence of the same gesture fires immediately
      if (this.lastStaticGesture !== null) {
        this.emit("gestureClear");
      }
      this.lastStaticGesture = null;
    }

    // --- Dynamic gesture classification ---
    const frame: HandFrame = { landmarks, timestamp, handedness };
    const dynamicResults = this.dynamicEngine.processFrame(frame);

    for (const result of dynamicResults) {
      if (DEPTH_PUSH_EVENTS.has(result.gesture)) {
        // DepthPush lifecycle events carry depth data
        const event: DepthPushEvent = {
          gesture: result.gesture,
          timestamp,
          landmarks,
          handedness,
          depth: result.depth ?? 0,
        };
        this.emit(result.gesture, event as any);
        this.emit("gesture", event);
      } else if (STROKE_EVENTS.has(result.gesture)) {
        // Stroke events carry trajectory data
        const event: StrokeEvent = {
          gesture: result.gesture,
          timestamp,
          landmarks,
          handedness,
          direction: result.direction ?? "right",
          straightness: result.straightness ?? 0,
          speed: result.speed ?? 0,
        };
        this.emit(result.gesture, event as any);
        this.emit("gesture", event);
      } else {
        // Standard discrete events (Swipe, Click)
        const event: GestureEvent = {
          gesture: result.gesture as GestureName,
          timestamp,
          landmarks,
          handedness,
        };
        this.emit(result.gesture, event as any);
        this.emit("gesture", event);
      }
    }

    // --- onFrame feature stream ---
    if (this.frameCallbacks.size > 0) {
      const features = this.computeFrameFeatures(
        landmarks,
        timestamp,
        handedness ?? "Right",
      );
      for (const cb of this.frameCallbacks) {
        cb(features);
      }
    }

    // Track wrist for velocity computation
    this.prevWrist = landmarks[LANDMARK.WRIST];
    this.prevTimestamp = timestamp;
  }

  /**
   * Report that no hand was detected this frame.
   * Equivalent to `processFrame(null, timestamp)` — useful when your
   * frame source explicitly tells you "no hands" rather than just
   * omitting the call.
   */
  reportNoHand(): void {
    this.handleHandAbsent();
  }

  /**
   * Register a per-frame callback. Called once per processFrame() with
   * continuous feature data (gripType, toolAngle, depth, velocity, etc.).
   *
   * Unlike discrete gesture events, this fires EVERY frame — use it for
   * rendering, haptics, or any consumer needing real-time hand state.
   */
  onFrame(callback: (features: FrameFeatures) => void): void {
    this.frameCallbacks.add(callback);
  }

  /** Unregister a per-frame callback. */
  offFrame(callback: (features: FrameFeatures) => void): void {
    this.frameCallbacks.delete(callback);
  }

  /** Reset all internal state. Useful when switching scenes or users. */
  reset(): void {
    this.dynamicEngine.reset();
    this.lastStaticGesture = null;
    this.lastStaticFiredAt = 0;
    this.handPresent = false;
    this.consecutivePresent = 0;
    this.consecutiveAbsent = 0;
    this.prevWrist = null;
    this.prevTimestamp = 0;
  }

  // --- Private helpers ---

  private handleHandPresent(): void {
    this.consecutiveAbsent = 0;
    this.consecutivePresent++;

    if (!this.handPresent && this.consecutivePresent >= this.handFoundThreshold) {
      this.handPresent = true;
      this.emit("handFound");
    }
  }

  private handleHandAbsent(): void {
    this.consecutivePresent = 0;
    this.consecutiveAbsent++;

    if (this.handPresent && this.consecutiveAbsent >= this.handLostThreshold) {
      this.handPresent = false;
      this.lastStaticGesture = null;
      this.dynamicEngine.reset(); // stale trajectory data shouldn't carry over
      this.emit("handLost");
    }
  }

  /**
   * Compute per-frame features for the onFrame callback.
   * This runs AFTER static + dynamic classification, so it can reuse
   * the latest static gesture result without redundant computation.
   */
  private computeFrameFeatures(
    landmarks: Landmark[],
    timestamp: number,
    handedness: "Left" | "Right",
  ): FrameFeatures {
    // 1. Grip type — reuse the last static classification result
    const gripType = this.lastStaticGesture;

    // 2. Tool angle — angle between wrist→middle-tip axis and reference vector
    const wrist = landmarks[LANDMARK.WRIST];
    const middleTip = landmarks[LANDMARK.MIDDLE_TIP];
    const toolAxis = subtract(middleTip, wrist);
    const toolAngle = angleBetweenVectors(toolAxis, this.referenceVector);

    // 3. Depth — relative Z of index finger (knuckle.z - tip.z)
    const depth =
      landmarks[LANDMARK.INDEX_MCP].z - landmarks[LANDMARK.INDEX_TIP].z;

    // 4. Velocity — wrist displacement / time delta (normalized units/sec)
    let velocity = 0;
    if (this.prevWrist !== null) {
      const dt = (timestamp - this.prevTimestamp) / 1000; // seconds
      if (dt > 0) {
        const dx = wrist.x - this.prevWrist.x;
        const dy = wrist.y - this.prevWrist.y;
        const dz = wrist.z - this.prevWrist.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        velocity = dist / dt;
      }
    }

    // 5. Feature vector — 5D from the static classifier
    const featureVector = extractFeatureVector(landmarks);

    return {
      gripType,
      toolAngle,
      depth,
      velocity,
      handedness,
      featureVector,
      timestamp,
    };
  }
}
