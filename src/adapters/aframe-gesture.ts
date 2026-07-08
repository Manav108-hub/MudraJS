/**
 * A-Frame component: gesture-controls
 *
 * Wraps GestureSDK into an A-Frame component so gesture events become
 * standard A-Frame events on the entity.
 *
 * Usage (after loading the SDK UMD bundle or importing as ESM):
 *
 * ```html
 * <script src="gesture-sdk.umd.js"></script>
 * <script src="aframe-gesture.js"></script>
 *
 * <a-entity gesture-controls="facingMode: user; maxHands: 1">
 * </a-entity>
 * ```
 *
 * Events emitted on the entity:
 *   - 'gesture-openpalm'   detail: GestureEvent
 *   - 'gesture-fist'       detail: GestureEvent
 *   - 'gesture-swipeleft'  detail: GestureEvent
 *   - 'gesture-swiperight' detail: GestureEvent
 *   - 'gesture-detected'   detail: GestureEvent (any gesture)
 *   - 'hand-found'
 *   - 'hand-lost'
 */

import { GestureSDK } from "../sdk/GestureSDK";
import { MediaPipeSource } from "../sdk/MediaPipeSource";
import { GestureEvent, GestureName } from "../types";

// Ensure AFRAME is available (loaded before this script)
declare const AFRAME: any;

/**
 * Registers the gesture-controls component with A-Frame.
 * Call this once after both A-Frame and the SDK are loaded.
 */
export function registerGestureComponent(): void {
  if (typeof AFRAME === "undefined") {
    console.warn(
      "gesture-sdk: A-Frame not found. Load A-Frame before registering gesture-controls.",
    );
    return;
  }

  AFRAME.registerComponent("gesture-controls", {
    schema: {
      facingMode: { type: "string", default: "user" },
      maxHands: { type: "int", default: 1 },
      modelComplexity: { type: "int", default: 1 },
      minDetectionConfidence: { type: "number", default: 0.6 },
      minTrackingConfidence: { type: "number", default: 0.6 },
      staticDebounceMs: { type: "int", default: 300 },
      bufferWindowMs: { type: "int", default: 600 },
      cooldownMs: { type: "int", default: 700 },
    },

    init(this: any) {
      // Create a hidden video element for the camera feed
      this.videoEl = document.createElement("video");
      this.videoEl.setAttribute("playsinline", "");
      this.videoEl.style.display = "none";
      document.body.appendChild(this.videoEl);

      // Create SDK
      this.sdk = new GestureSDK({
        staticDebounceMs: this.data.staticDebounceMs,
        bufferWindowMs: this.data.bufferWindowMs,
        cooldownMs: this.data.cooldownMs,
      });

      // Wire gesture events → A-Frame events
      const gestureNames: GestureName[] = [
        "OpenPalm",
        "Fist",
        "SwipeLeft",
        "SwipeRight",
      ];
      for (const name of gestureNames) {
        this.sdk.on(name, (event: GestureEvent) => {
          this.el.emit(`gesture-${name.toLowerCase()}`, event, false);
        });
      }
      this.sdk.on("gesture", (event: GestureEvent) => {
        this.el.emit("gesture-detected", event, false);
      });
      this.sdk.on("handFound", () => {
        this.el.emit("hand-found", null, false);
      });
      this.sdk.on("handLost", () => {
        this.el.emit("hand-lost", null, false);
      });

      // Create MediaPipe source
      this.source = new MediaPipeSource(this.sdk, {
        videoElement: this.videoEl,
        facingMode: this.data.facingMode as "user" | "environment",
        maxHands: this.data.maxHands,
        modelComplexity: this.data.modelComplexity as 0 | 1,
        minDetectionConfidence: this.data.minDetectionConfidence,
        minTrackingConfidence: this.data.minTrackingConfidence,
      });

      // Start camera + MediaPipe
      this.source.start().catch((err: Error) => {
        console.error("gesture-controls: failed to start:", err);
      });
    },

    remove(this: any) {
      if (this.source) {
        this.source.stop();
      }
      if (this.videoEl && this.videoEl.parentNode) {
        this.videoEl.parentNode.removeChild(this.videoEl);
      }
      if (this.sdk) {
        this.sdk.removeAllListeners();
      }
    },
  });
}
