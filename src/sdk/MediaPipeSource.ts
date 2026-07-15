import { GestureSDK } from "./GestureSDK";

/**
 * Convenience helper that wires MediaPipe Hands + a camera to a GestureSDK
 * instance. This is the "batteries included" option — if you already have
 * MediaPipe running, just call `sdk.processFrame()` directly instead.
 *
 * MediaPipe is loaded from CDN at runtime (not bundled), so no additional
 * npm install is needed. Alternatively, install `@mediapipe/hands` as a
 * peer dependency for offline usage.
 *
 * ```ts
 * const sdk = new GestureSDK();
 * sdk.on('OpenPalm', () => console.log('Palm!'));
 *
 * const source = new MediaPipeSource(sdk, {
 *   videoElement: document.getElementById('video') as HTMLVideoElement,
 * });
 * await source.start();
 * ```
 */

/** Options for MediaPipeSource. */
export interface MediaPipeSourceOptions {
  /** The <video> element to use for camera feed. */
  videoElement: HTMLVideoElement;
  /** Camera facing mode. Default 'user' (front). */
  facingMode?: "user" | "environment";
  /** Maximum number of hands to detect. Default 1. */
  maxHands?: number;
  /** MediaPipe model complexity (0 = lite, 1 = full). Default 1. */
  modelComplexity?: 0 | 1;
  /** Minimum detection confidence (0-1). Default 0.6. */
  minDetectionConfidence?: number;
  /** Minimum tracking confidence (0-1). Default 0.6. */
  minTrackingConfidence?: number;
  /** CDN base URL for MediaPipe WASM files. */
  mediapipeCdnBase?: string;
}

// MediaPipe types (loaded from CDN, not available at compile time)
declare const Hands: any;
declare const Camera: any;

export class MediaPipeSource {
  private sdk: GestureSDK;
  private options: Required<MediaPipeSourceOptions>;
  private hands: any = null;
  private camera: any = null;
  private running = false;

  constructor(sdk: GestureSDK, options: MediaPipeSourceOptions) {
    this.sdk = sdk;
    this.options = {
      videoElement: options.videoElement,
      facingMode: options.facingMode ?? "user",
      maxHands: options.maxHands ?? 1,
      modelComplexity: options.modelComplexity ?? 1,
      minDetectionConfidence: options.minDetectionConfidence ?? 0.6,
      minTrackingConfidence: options.minTrackingConfidence ?? 0.6,
      mediapipeCdnBase:
        options.mediapipeCdnBase ??
        "https://cdn.jsdelivr.net/npm/@mediapipe/hands/",
    };
  }

  /**
   * Load MediaPipe models and start the camera.
   * Resolves once the camera is streaming and MediaPipe is ready.
   *
   * @throws If camera permission is denied or MediaPipe fails to load.
   */
  async start(): Promise<void> {
    if (this.running) return;

    // Ensure MediaPipe scripts are loaded
    await this.ensureMediaPipeLoaded();

    // Initialize MediaPipe Hands
    this.hands = new Hands({
      locateFile: (file: string) => `${this.options.mediapipeCdnBase}${file}`,
    });

    this.hands.setOptions({
      maxNumHands: this.options.maxHands,
      modelComplexity: this.options.modelComplexity,
      minDetectionConfidence: this.options.minDetectionConfidence,
      minTrackingConfidence: this.options.minTrackingConfidence,
    });

    this.hands.onResults((results: any) => this.onResults(results));

    // Start camera
    this.camera = new Camera(this.options.videoElement, {
      onFrame: async () => {
        await this.hands.send({ image: this.options.videoElement });
      },
      width: 640,
      height: 480,
      facingMode: this.options.facingMode,
    });

    await this.camera.start();
    this.running = true;
  }

  /** Stop the camera and MediaPipe processing. */
  async stop(): Promise<void> {
    if (!this.running) return;
    this.running = false;

    if (this.camera) {
      try {
        await this.camera.stop();
      } catch (e) {
        console.warn("MediaPipeSource: failed to stop camera:", e);
      }
      this.camera = null;
    }

    if (this.hands) {
      this.hands.close();
      this.hands = null;
    }
  }

  /** Toggle between front and back camera. Restarts the camera. */
  async switchCamera(): Promise<void> {
    this.options.facingMode =
      this.options.facingMode === "user" ? "environment" : "user";
    if (this.running) {
      await this.stop();
      await this.start();
    }
  }

  /** Current camera facing mode. */
  get facingMode(): "user" | "environment" {
    return this.options.facingMode;
  }

  /** Whether the source is currently running. */
  get isRunning(): boolean {
    return this.running;
  }

  // --- Private ---

  private onResults(results: any): void {
    if (
      !results.multiHandLandmarks ||
      results.multiHandLandmarks.length === 0
    ) {
      this.sdk.processFrame(null, Date.now());
      return;
    }

    // Two-hand mode: build a TwoHandFrame from all detected hands
    if (this.options.maxHands >= 2 && results.multiHandLandmarks.length >= 1) {
      let left: { landmarks: any[]; confidence?: number } | null = null;
      let right: { landmarks: any[]; confidence?: number } | null = null;

      for (let i = 0; i < results.multiHandLandmarks.length; i++) {
        const landmarks = results.multiHandLandmarks[i];
        const label = results.multiHandedness?.[i]?.label;
        const score = results.multiHandedness?.[i]?.score;

        // MediaPipe labels are mirrored for front camera, but we pass them as-is
        if (label === "Left") {
          left = { landmarks, confidence: score };
        } else {
          right = { landmarks, confidence: score };
        }
      }

      this.sdk.processTwoHandFrame({
        left,
        right,
        timestamp: Date.now(),
      });
      return;
    }

    // Single-hand mode (original path)
    const landmarks = results.multiHandLandmarks[0];
    const handedness =
      results.multiHandedness?.[0]?.label === "Left"
        ? ("Left" as const)
        : ("Right" as const);
    const confidence = results.multiHandedness?.[0]?.score;

    this.sdk.processFrame(landmarks, Date.now(), handedness, confidence);
  }

  /**
   * Dynamically loads MediaPipe scripts from CDN if they aren't already
   * available on the page. This is a one-time operation.
   */
  private async ensureMediaPipeLoaded(): Promise<void> {
    if (typeof Hands !== "undefined" && typeof Camera !== "undefined") return;

    const scripts = [
      "https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils/camera_utils.js",
      "https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js",
    ];

    for (const src of scripts) {
      if (document.querySelector(`script[src="${src}"]`)) continue;
      await new Promise<void>((resolve, reject) => {
        const el = document.createElement("script");
        el.src = src;
        el.crossOrigin = "anonymous";
        el.onload = () => resolve();
        el.onerror = () =>
          reject(new Error(`Failed to load MediaPipe script: ${src}`));
        document.head.appendChild(el);
      });
    }
  }
}
