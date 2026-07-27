import {
  Landmark,
  FrameFeatures,
  TwoHandFrame,
  HandCoordination,
  MudraSDKOptions,
  GestureEvent,
  LANDMARK,
} from "../types";
import { HandPipeline, HandPipelineEvent } from "./HandPipeline";
import { TwoHandEngine } from "../gestures/dynamic/twoHandEngine";
import { EventEmitter } from "./EventEmitter";
import { distance3D } from "../utils/vectorMath";

/** Velocity threshold (normalized units/sec) below which a hand is "steady". */
const STEADY_VELOCITY_THRESHOLD = 0.3;

/**
 * MudraSDK — the primary public API of the MudraJS gesture recognition library.
 *
 * Tracks one or two hands, classifies static poses and dynamic gestures,
 * and emits events for each recognized gesture.
 *
 * **Single-hand mode** (default):
 * ```ts
 * const sdk = new MudraSDK();
 * sdk.on('OpenPalm', (e) => console.log(e));
 * sdk.processFrame(landmarks, Date.now());
 * ```
 *
 * **Two-hand mode**:
 * ```ts
 * const sdk = new MudraSDK({ twoHanded: true });
 * sdk.on('OpenPalm', (e) => console.log(e.handedness)); // "Left" or "Right"
 * sdk.processTwoHandFrame({ left: {...}, right: {...}, timestamp: Date.now() });
 * ```
 *
 * Design: the SDK does NOT depend on MediaPipe or manage a camera. It's a
 * pure "frames in → events out" processor, keeping it framework-agnostic
 * and easy to test. The separate MediaPipeSource class handles camera wiring.
 */
export class MudraSDK extends EventEmitter {
  private primaryPipeline: HandPipeline;
  private secondaryPipeline: HandPipeline | null = null;
  private twoHandEngine: TwoHandEngine | null = null;
  private twoHanded: boolean;
  private options: MudraSDKOptions;

  // onFrame feature stream
  private frameCallbacks: Set<(features: FrameFeatures) => void> = new Set();

  constructor(options: MudraSDKOptions = {}) {
    super();
    this.options = options;
    this.twoHanded = options.twoHanded ?? false;

    // Primary pipeline: handles "Right" hand in single-hand mode
    this.primaryPipeline = new HandPipeline("Right", options);

    // Secondary pipeline and 2-hand engine: only created in two-hand mode
    if (this.twoHanded) {
      this.secondaryPipeline = new HandPipeline("Left", options);
      this.twoHandEngine = new TwoHandEngine(options.bufferWindowMs, options.cooldownMs);
    }
  }

  /**
   * Feed one frame of hand landmarks into the SDK (single-hand mode).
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
    const pipelineEvents = this.primaryPipeline.processFrame(landmarks, timestamp, confidence);
    this.emitPipelineEvents(pipelineEvents);

    // onFrame feature stream + wrist tracking
    if (landmarks && landmarks.length >= 21) {
      if (this.frameCallbacks.size > 0) {
        const features = this.primaryPipeline.computeFeatures(landmarks, timestamp);
        for (const cb of this.frameCallbacks) {
          cb(features);
        }
      }
      this.primaryPipeline.updateWristTracking(landmarks, timestamp);
    }
  }

  /**
   * Feed two-hand landmarks into the SDK (two-hand mode).
   *
   * Each hand runs independent classifiers. Events include `handedness`
   * field so the consumer knows which hand fired.
   *
   * @param frame  A TwoHandFrame containing left and/or right hand data.
   */
  processTwoHandFrame(frame: TwoHandFrame): void {
    if (!this.secondaryPipeline) {
      // Fallback: if not in two-hand mode, just process right hand
      const rightLm = frame.right?.landmarks ?? frame.left?.landmarks ?? null;
      const confidence = frame.right?.confidence ?? frame.left?.confidence;
      this.processFrame(rightLm, frame.timestamp, "Right", confidence);
      return;
    }

    // Process left hand
    const leftEvents = this.secondaryPipeline.processFrame(
      frame.left?.landmarks ?? null,
      frame.timestamp,
      frame.left?.confidence,
    );
    this.emitPipelineEvents(leftEvents);

    // Process right hand
    const rightEvents = this.primaryPipeline.processFrame(
      frame.right?.landmarks ?? null,
      frame.timestamp,
      frame.right?.confidence,
    );
    this.emitPipelineEvents(rightEvents);

    // Process two-hand dynamic gestures (Clap, Stretch, Compress, custom 2-hand gestures)
    if (this.twoHandEngine) {
      const twoHandResults = this.twoHandEngine.processFrame(frame);
      for (const res of twoHandResults) {
        const lm = frame.right?.landmarks ?? frame.left?.landmarks ?? [];
        const evt: GestureEvent = {
          gesture: res.gesture,
          timestamp: frame.timestamp,
          landmarks: lm,
        };
        this.emit(res.gesture, evt);
        this.emit("gesture", evt);
      }
    }

    // onFrame: emit features for each visible hand, with coordination data
    const leftLm = frame.left?.landmarks;
    const rightLm = frame.right?.landmarks;

    if (this.frameCallbacks.size > 0) {
      // Compute coordination if both hands are visible
      let coordination: HandCoordination | undefined;
      if (leftLm && leftLm.length >= 21 && rightLm && rightLm.length >= 21) {
        coordination = this.computeCoordination(leftLm, rightLm);
      }

      if (rightLm && rightLm.length >= 21) {
        const features = this.primaryPipeline.computeFeatures(rightLm, frame.timestamp);
        features.coordination = coordination;
        for (const cb of this.frameCallbacks) {
          cb(features);
        }
      }

      if (leftLm && leftLm.length >= 21) {
        const features = this.secondaryPipeline.computeFeatures(leftLm, frame.timestamp);
        features.coordination = coordination;
        for (const cb of this.frameCallbacks) {
          cb(features);
        }
      }
    }

    // Update wrist tracking AFTER computing features
    if (rightLm && rightLm.length >= 21) {
      this.primaryPipeline.updateWristTracking(rightLm, frame.timestamp);
    }
    if (leftLm && leftLm.length >= 21) {
      this.secondaryPipeline.updateWristTracking(leftLm, frame.timestamp);
    }
  }

  /**
   * Report that no hand was detected this frame.
   * Equivalent to `processFrame(null, timestamp)` — useful when your
   * frame source explicitly tells you "no hands" rather than just
   * omitting the call.
   */
  reportNoHand(): void {
    const events = this.primaryPipeline.processFrame(null, Date.now());
    this.emitPipelineEvents(events);

    if (this.secondaryPipeline) {
      const events2 = this.secondaryPipeline.processFrame(null, Date.now());
      this.emitPipelineEvents(events2);
    }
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
    this.primaryPipeline.reset();
    if (this.secondaryPipeline) {
      this.secondaryPipeline.reset();
    }
    if (this.twoHandEngine) {
      this.twoHandEngine.reset();
    }
  }

  // --- Private helpers ---

  /**
   * Emit all events from a HandPipeline onto the SDK's EventEmitter.
   */
  private emitPipelineEvents(events: HandPipelineEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case "static":
          this.emit(ev.gesture!, ev.event!);
          this.emit("gesture", ev.event!);
          break;
        case "staticClear":
          this.emit("gestureClear");
          break;
        case "dynamic":
          this.emit(ev.gesture!, ev.event!);
          this.emit("gesture", ev.event!);
          break;
        case "handFound":
          this.emit("handFound");
          break;
        case "handLost":
          this.emit("handLost");
          break;
      }
    }
  }

  /**
   * Compute coordination data between two hands.
   */
  private computeCoordination(
    leftLm: Landmark[],
    rightLm: Landmark[],
  ): HandCoordination {
    const leftWrist = leftLm[LANDMARK.WRIST];
    const rightWrist = rightLm[LANDMARK.WRIST];

    // Inter-hand distance
    const interHandDistance = distance3D(leftWrist, rightWrist);

    // Determine which hand is the "stabilizing" hand (the non-tool hand).
    // We check the secondary (left) pipeline's velocity.
    const leftVelocity = this.computeWristVelocity(
      this.secondaryPipeline!,
      leftWrist,
    );

    const stabilizingHandSteady = leftVelocity < STEADY_VELOCITY_THRESHOLD;

    return {
      stabilizingHandSteady,
      interHandDistance,
    };
  }

  /**
   * Compute wrist velocity for a pipeline (used for coordination).
   */
  private computeWristVelocity(pipeline: HandPipeline, currentWrist: Landmark): number {
    if (pipeline.prevWrist === null) return 0;
    const dt = (Date.now() - pipeline.prevTimestamp) / 1000;
    if (dt <= 0) return 0;
    const dx = currentWrist.x - pipeline.prevWrist.x;
    const dy = currentWrist.y - pipeline.prevWrist.y;
    const dz = currentWrist.z - pipeline.prevWrist.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) / dt;
  }
}

/** Legacy alias for MudraSDK */
export { MudraSDK as GestureSDK };
