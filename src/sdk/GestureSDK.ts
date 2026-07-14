import {
  Landmark,
  HandFrame,
  GestureEvent,
  GestureSDKOptions,
  StaticGestureName,
  GestureName,
} from "../types";
import { classifyStaticGesture } from "../gestures/static";
import { DynamicGestureEngine } from "../gestures/dynamic";
import { EventEmitter } from "./EventEmitter";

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

  constructor(options: GestureSDKOptions = {}) {
    super();
    this.staticDebounceMs = options.staticDebounceMs ?? 300;
    this.minConfidence = options.minConfidence ?? 0.5;
    this.handFoundThreshold = options.handFoundHysteresis ?? 3;
    this.handLostThreshold = options.handLostHysteresis ?? 5;

    this.dynamicEngine = new DynamicGestureEngine(
      options.bufferWindowMs ?? 600,
      options.cooldownMs ?? 700,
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
    const staticGesture = classifyStaticGesture(landmarks);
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
    const dynamicGesture = this.dynamicEngine.processFrame(frame);
    if (dynamicGesture) {
      const event: GestureEvent = {
        gesture: dynamicGesture as GestureName,
        timestamp,
        landmarks,
        handedness,
      };
      this.emit(dynamicGesture, event);
      this.emit("gesture", event);
    }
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

  /** Reset all internal state. Useful when switching scenes or users. */
  reset(): void {
    this.dynamicEngine.reset();
    this.lastStaticGesture = null;
    this.lastStaticFiredAt = 0;
    this.handPresent = false;
    this.consecutivePresent = 0;
    this.consecutiveAbsent = 0;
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
}
