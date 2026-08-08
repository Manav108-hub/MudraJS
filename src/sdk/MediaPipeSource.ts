import { MudraSDK } from "./MudraSDK";

/**
 * Convenience helper that wires MediaPipe Hands + a camera to a MudraSDK
 * instance. This is the "batteries included" option — if you already have
 * MediaPipe running, just call `sdk.processFrame()` directly instead.
 *
 * MediaPipe is loaded from CDN at runtime (not bundled), so no additional
 * npm install is needed. Alternatively, install `@mediapipe/hands` as a
 * peer dependency for offline usage.
 *
 * ```ts
 * const sdk = new MudraSDK();
 * sdk.on('OpenPalm', () => console.log('Palm!'));
 *
 * const source = new MediaPipeSource(sdk, {
 *   videoElement: document.getElementById('video') as HTMLVideoElement,
 *   drawSkeleton: true, // Enables live hand skeleton drawing
 * });
 * await source.start();
 * ```
 */

/** Options for MediaPipeSource. */
export interface MediaPipeSourceOptions {
  /** The <video> element to use for camera feed. */
  videoElement: HTMLVideoElement;
  /** Optional <canvas> element for rendering hand skeleton overlay. */
  canvasElement?: HTMLCanvasElement;
  /** Whether to draw hand skeleton overlay on canvas. Default false. */
  drawSkeleton?: boolean;
  /** Color of skeleton connection lines. Default "#38bdf8" (cyan). */
  skeletonColor?: string;
  /** Color of joint dots. Default "#facc15" (yellow). */
  jointColor?: string;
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
  private sdk: MudraSDK;
  private options: Required<Omit<MediaPipeSourceOptions, "canvasElement">> & {
    canvasElement?: HTMLCanvasElement;
  };
  private hands: any = null;
  private camera: any = null;
  private running = false;
  private canvasElement: HTMLCanvasElement | null = null;
  /** Track whether we created the canvas (so we can remove it on stop). */
  private ownedCanvas: HTMLCanvasElement | null = null;

  constructor(sdk: MudraSDK, options: MediaPipeSourceOptions) {
    this.sdk = sdk;
    this.options = {
      videoElement: options.videoElement,
      canvasElement: options.canvasElement,
      drawSkeleton: options.drawSkeleton ?? false,
      skeletonColor: options.skeletonColor ?? "#38bdf8",
      jointColor: options.jointColor ?? "#facc15",
      facingMode: options.facingMode ?? "user",
      maxHands: options.maxHands ?? 1,
      modelComplexity: options.modelComplexity ?? 1,
      minDetectionConfidence: options.minDetectionConfidence ?? 0.6,
      minTrackingConfidence: options.minTrackingConfidence ?? 0.6,
      mediapipeCdnBase:
        options.mediapipeCdnBase ??
        "https://cdn.jsdelivr.net/npm/@mediapipe/hands/",
    };
    if (options.canvasElement) {
      this.canvasElement = options.canvasElement;
    }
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

    if (this.options.drawSkeleton) {
      this.setupCanvasIfNeeded();
    }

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

    let isProcessing = false;
    let lastFrameTime = 0;

    // Start camera
    this.camera = new Camera(this.options.videoElement, {
      onFrame: async () => {
        if (!this.running || !this.hands) return;

        // Watchdog: If MediaPipe stalls for > 1000ms, force-reset lock
        if (isProcessing) {
          if (Date.now() - lastFrameTime > 1000) {
            isProcessing = false;
          } else {
            return;
          }
        }

        isProcessing = true;
        lastFrameTime = Date.now();
        try {
          await this.hands.send({ image: this.options.videoElement });
        } catch (e) {
          console.warn("MediaPipeSource hands.send error:", e);
        } finally {
          isProcessing = false;
        }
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

    if (this.ownedCanvas) {
      this.ownedCanvas.remove();
      this.ownedCanvas = null;
      this.canvasElement = null;
    } else if (this.canvasElement) {
      const ctx = this.canvasElement.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, this.canvasElement.width, this.canvasElement.height);
      }
    }
  }

  /** Enable or disable skeleton drawing dynamically at runtime. */
  setDrawSkeleton(enabled: boolean): void {
    this.options.drawSkeleton = enabled;
    if (enabled) {
      this.setupCanvasIfNeeded();
    } else if (this.canvasElement) {
      const ctx = this.canvasElement.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, this.canvasElement.width, this.canvasElement.height);
      }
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

  private setupCanvasIfNeeded(): void {
    if (this.canvasElement) return;
    if (typeof document === "undefined") return;

    const video = this.options.videoElement;
    let container: HTMLElement | null = video.parentElement;

    if (!container || container === document.body) {
      container = document.createElement("div");
      container.style.position = "relative";
      container.style.display = "inline-block";
      container.style.lineHeight = "0";
      if (video.parentElement) {
        video.parentElement.insertBefore(container, video);
      }
      container.appendChild(video);
    } else {
      if (getComputedStyle(container).position === "static") {
        container.style.position = "relative";
      }
    }

    const canvas = document.createElement("canvas");
    canvas.style.position = "absolute";
    canvas.style.top = "0";
    canvas.style.left = "0";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.pointerEvents = "none";

    container.appendChild(canvas);
    this.canvasElement = canvas;
    this.ownedCanvas = canvas;
  }

  private renderSkeleton(results: any): void {
    if (!this.canvasElement) return;
    const ctx = this.canvasElement.getContext("2d");
    if (!ctx) return;

    const video = this.options.videoElement;
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;

    if (this.canvasElement.width !== width || this.canvasElement.height !== height) {
      this.canvasElement.width = width;
      this.canvasElement.height = height;
    }

    const videoTransform = video.style.transform || getComputedStyle(video).transform;
    if (videoTransform && videoTransform !== "none") {
      this.canvasElement.style.transform = videoTransform;
    }

    ctx.save();
    ctx.clearRect(0, 0, width, height);

    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
      const drawConnectors = (window as any).drawConnectors;
      const drawLandmarks = (window as any).drawLandmarks;
      const handConnections =
        (window as any).HAND_CONNECTIONS ||
        (typeof Hands !== "undefined" ? Hands.HAND_CONNECTIONS : []);

      for (let i = 0; i < results.multiHandLandmarks.length; i++) {
        const landmarks = results.multiHandLandmarks[i];
        const score = results.multiHandedness?.[i]?.score;
        if (!this.isValidHandLandmarks(landmarks, score)) continue;

        if (typeof drawConnectors === "function") {
          drawConnectors(ctx, landmarks, handConnections, {
            color: this.options.skeletonColor,
            lineWidth: 3,
          });
        }
        if (typeof drawLandmarks === "function") {
          drawLandmarks(ctx, landmarks, {
            color: this.options.jointColor,
            radius: 4,
          });
        }
      }
    }
    ctx.restore();
  }

  /** Validates landmark cluster geometry & confidence score to filter facial/hair false positives. */
  private isValidHandLandmarks(landmarks: any[], score?: number): boolean {
    if (!landmarks || landmarks.length < 21) return false;

    // Filter low-confidence false positives (like face/beard/hair cluster detections)
    if (score !== undefined && score < 0.65) {
      return false;
    }

    let minX = 1, maxX = 0, minY = 1, maxY = 0;
    for (const p of landmarks) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const width = maxX - minX;
    const height = maxY - minY;
    if (width < 0.04 || height < 0.04) return false;

    // Palm distance check (Wrist 0 to Middle MCP 9) to ensure real palm structure
    const w0 = landmarks[0];
    const m9 = landmarks[9];
    const palmDist = Math.hypot(m9.x - w0.x, m9.y - w0.y);
    if (palmDist < 0.02) return false;

    return true;
  }

  private onResults(results: any): void {
    if (this.options.drawSkeleton) {
      this.renderSkeleton(results);
    }

    if (
      !results.multiHandLandmarks ||
      results.multiHandLandmarks.length === 0
    ) {
      this.sdk.processFrame(null, Date.now());
      return;
    }

    // Two-hand mode: build a TwoHandFrame from all detected hands
    if (this.options.maxHands >= 2 && results.multiHandLandmarks.length >= 1) {
      const validHands: { landmarks: any[]; score?: number; rawLabel?: string }[] = [];

      for (let i = 0; i < results.multiHandLandmarks.length; i++) {
        const rawLms = results.multiHandLandmarks[i];
        const score = results.multiHandedness?.[i]?.score;
        if (!this.isValidHandLandmarks(rawLms, score)) continue;

        const landmarks = this.mirrorLandmarksIfNeeded(rawLms);
        const rawLabel = results.multiHandedness?.[i]?.label;
        validHands.push({ landmarks, score, rawLabel });
      }

      let left: { landmarks: any[]; confidence?: number } | null = null;
      let right: { landmarks: any[]; confidence?: number } | null = null;

      if (validHands.length >= 2) {
        // Sort by X-coordinate of wrist (landmarks[0].x) for robust dual hand assignment
        const sorted = [...validHands].sort((a, b) => a.landmarks[0].x - b.landmarks[0].x);
        left = { landmarks: sorted[0].landmarks, confidence: sorted[0].score };
        right = { landmarks: sorted[1].landmarks, confidence: sorted[1].score };
      } else if (validHands.length === 1) {
        const h = validHands[0];
        const physicalHandedness = this.getPhysicalHandedness(h.rawLabel);
        if (physicalHandedness === "Left") {
          left = { landmarks: h.landmarks, confidence: h.score };
        } else {
          right = { landmarks: h.landmarks, confidence: h.score };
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
    const rawLms = results.multiHandLandmarks[0];
    const landmarks = this.mirrorLandmarksIfNeeded(rawLms);
    const rawLabel = results.multiHandedness?.[0]?.label;
    const handedness = this.getPhysicalHandedness(rawLabel);
    const confidence = results.multiHandedness?.[0]?.score;

    this.sdk.processFrame(landmarks, Date.now(), handedness, confidence);
  }

  /** Mirror X coordinates for front-facing selfie cameras to match CSS transform: scaleX(-1) visual orientation. */
  private mirrorLandmarksIfNeeded(landmarks: any[]): any[] {
    if (this.options.facingMode !== "user" || !landmarks) return landmarks;
    return landmarks.map((p) => ({
      ...p,
      x: 1.0 - p.x,
    }));
  }

  /**
   * Normalizes MediaPipe's raw 3rd-person handedness label to match the user's
   * physical hand (Left / Right).
   *
   * MediaPipe Hands models are trained from a 3rd-person camera perspective.
   * For front-facing selfie cameras (`facingMode === "user"`), MediaPipe's raw "Left"
   * label corresponds to the user's physical RIGHT hand.
   */
  private getPhysicalHandedness(rawLabel?: string): "Left" | "Right" {
    const isFrontCamera = this.options.facingMode === "user";
    if (rawLabel === "Left") {
      return isFrontCamera ? "Right" : "Left";
    }
    return isFrontCamera ? "Left" : "Right";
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

    if (this.options.drawSkeleton) {
      scripts.push(
        "https://cdn.jsdelivr.net/npm/@mediapipe/drawing_utils/drawing_utils.js"
      );
    }

    for (const src of scripts) {
      if (!document.querySelector(`script[src="${src}"]`)) {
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

    // Wait until Hands and Camera global constructors are available
    const maxWaitMs = 10000;
    const startTime = Date.now();
    while (typeof Hands === "undefined" || typeof Camera === "undefined") {
      if (Date.now() - startTime > maxWaitMs) {
        throw new Error("Timeout loading MediaPipe CDN scripts. Please check internet connection.");
      }
      await new Promise((r) => setTimeout(r, 50));
    }
  }
}
