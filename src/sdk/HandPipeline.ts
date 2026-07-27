import {
  Landmark,
  HandFrame,
  GestureEvent,
  DepthPushEvent,
  StrokeEvent,
  FrameFeatures,
  StaticGestureName,
  GestureName,
  DynamicGestureName,
  LANDMARK,
  GestureSDKOptions,
} from "../types";
import { classifyStaticGesture, extractFeatureVector } from "../gestures/static";
import { StaticGestureTemplate } from "../gestures/static/templates";
import { DynamicGestureEngine, DynamicEngineResult } from "../gestures/dynamic";
import { defaultRegistry } from "../registry/GestureRegistry";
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
 * Per-hand event — wraps a gesture/event result with handedness so the
 * GestureSDK can emit it on the correct channels.
 */
export interface HandPipelineEvent {
  type: "static" | "staticClear" | "dynamic" | "handFound" | "handLost";
  gesture?: GestureName | DynamicGestureName;
  event?: GestureEvent | DepthPushEvent | StrokeEvent;
  handedness: "Left" | "Right";
}

/**
 * Internal per-hand processing pipeline.
 *
 * Holds all mutable state for one hand: dynamic gesture engine, static
 * debounce, hand presence hysteresis, and frame-to-frame wrist tracking.
 *
 * GestureSDK creates one of these for single-hand mode, or two for
 * two-hand mode. Each pipeline operates independently.
 */
export class HandPipeline {
  private dynamicEngine: DynamicGestureEngine;
  private customTemplates?: StaticGestureTemplate[];

  // Static gesture debouncing & hysteresis
  private staticDebounceMs: number;
  private staticHysteresis: number;
  private lastStaticGesture: StaticGestureName | null = null;
  private lastStaticFiredAt: number = 0;
  private pendingStaticGesture: StaticGestureName | null = null;
  private pendingStaticCount: number = 0;
  private latestRawStaticGesture: StaticGestureName | null = null;

  // Hand presence tracking with hysteresis
  private minConfidence: number;
  private handFoundThreshold: number;
  private handLostThreshold: number;
  private handPresent: boolean = false;
  private consecutivePresent: number = 0;
  private consecutiveAbsent: number = 0;

  // Frame-to-frame tracking for velocity
  private referenceVector: Vec3;
  prevWrist: Vec3 | null = null;
  prevTimestamp: number = 0;

  /** The handedness this pipeline is tracking. */
  readonly handedness: "Left" | "Right";

  constructor(handedness: "Left" | "Right", options: GestureSDKOptions = {}) {
    this.handedness = handedness;
    this.staticDebounceMs = options.staticDebounceMs ?? 300;
    this.staticHysteresis = options.staticHysteresis ?? 3;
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

  /** Whether this pipeline considers its hand to be present. */
  get isHandPresent(): boolean {
    return this.handPresent;
  }

  /** Last classified static gesture for this hand. */
  get currentGrip(): StaticGestureName | null {
    return this.lastStaticGesture;
  }

  /**
   * Process one frame of landmarks for this hand.
   * Returns an array of events to emit.
   */
  processFrame(
    landmarks: Landmark[] | null,
    timestamp: number,
    confidence?: number,
  ): HandPipelineEvent[] {
    const events: HandPipelineEvent[] = [];

    // --- Hand presence tracking ---
    if (!landmarks || landmarks.length < 21) {
      this.handleHandAbsent(events);
      return events;
    }

    // Skip low-confidence frames
    if (confidence !== undefined && confidence < this.minConfidence) {
      return events;
    }

    this.handleHandPresent(events);

    // Don't run classifiers until hand presence is confirmed
    if (!this.handPresent) return events;

    // --- Static gesture classification ---
    let rawStaticGesture: StaticGestureName | null = classifyStaticGesture(landmarks, this.customTemplates);

    if (!rawStaticGesture) {
      let maxConfidence = 0;
      for (const [name, classifier] of defaultRegistry.getAllStaticGestures()) {
        const result = classifier(landmarks);
        if (result.detected && result.confidence > maxConfidence) {
          maxConfidence = result.confidence;
          rawStaticGesture = name as StaticGestureName;
        }
      }
    }

    this.latestRawStaticGesture = rawStaticGesture;

    if (rawStaticGesture) {
      const isNewGesture = rawStaticGesture !== this.lastStaticGesture;

      if (isNewGesture) {
        if (rawStaticGesture === this.pendingStaticGesture) {
          this.pendingStaticCount++;
        } else {
          this.pendingStaticGesture = rawStaticGesture;
          this.pendingStaticCount = 1;
        }

        if (this.pendingStaticCount >= this.staticHysteresis) {
          this.lastStaticGesture = rawStaticGesture;
          this.lastStaticFiredAt = timestamp;
          this.pendingStaticGesture = null;
          this.pendingStaticCount = 0;

          const event: GestureEvent = {
            gesture: rawStaticGesture,
            timestamp,
            landmarks,
            handedness: this.handedness,
          };
          events.push({ type: "static", gesture: rawStaticGesture, event, handedness: this.handedness });
        }
      } else {
        this.pendingStaticGesture = null;
        this.pendingStaticCount = 0;
      }
    } else {
      if (this.lastStaticGesture !== null) {
        if (this.pendingStaticGesture === null) {
          this.pendingStaticGesture = null;
          this.pendingStaticCount = 1;
        } else {
          this.pendingStaticCount++;
        }

        if (this.pendingStaticCount >= this.staticHysteresis) {
          events.push({ type: "staticClear", handedness: this.handedness });
          this.lastStaticGesture = null;
          this.pendingStaticGesture = null;
          this.pendingStaticCount = 0;
        }
      } else {
        this.pendingStaticGesture = null;
        this.pendingStaticCount = 0;
      }
    }

    // --- Dynamic gesture classification ---
    const frame: HandFrame = { landmarks, timestamp, handedness: this.handedness };
    const dynamicResults = this.dynamicEngine.processFrame(frame, this.lastStaticGesture);

    for (const result of dynamicResults) {
      const evt = this.buildDynamicEvent(result, timestamp, landmarks);
      events.push({ type: "dynamic", gesture: result.gesture, event: evt, handedness: this.handedness });
    }

    return events;
  }

  /**
   * Update wrist tracking state. Call this AFTER computeFeatures()
   * so that velocity computation uses the previous frame's wrist position.
   */
  updateWristTracking(landmarks: Landmark[], timestamp: number): void {
    this.prevWrist = landmarks[LANDMARK.WRIST];
    this.prevTimestamp = timestamp;
  }

  /**
   * Compute per-frame features for this hand's latest state.
   */
  computeFeatures(
    landmarks: Landmark[],
    timestamp: number,
    rawStaticGesture: StaticGestureName | null = null,
  ): FrameFeatures {
    const gripType = rawStaticGesture ?? this.latestRawStaticGesture ?? this.lastStaticGesture;

    const wrist = landmarks[LANDMARK.WRIST];
    const middleTip = landmarks[LANDMARK.MIDDLE_TIP];
    const toolAxis = subtract(middleTip, wrist);
    const toolAngle = angleBetweenVectors(toolAxis, this.referenceVector);

    const depth = landmarks[LANDMARK.INDEX_MCP].z - landmarks[LANDMARK.INDEX_TIP].z;

    let velocity = 0;
    if (this.prevWrist !== null) {
      const dt = (timestamp - this.prevTimestamp) / 1000;
      if (dt > 0) {
        const dx = wrist.x - this.prevWrist.x;
        const dy = wrist.y - this.prevWrist.y;
        const dz = wrist.z - this.prevWrist.z;
        velocity = Math.sqrt(dx * dx + dy * dy + dz * dz) / dt;
      }
    }

    const featureVector = extractFeatureVector(landmarks);

    return {
      gripType,
      toolAngle,
      depth,
      velocity,
      handedness: this.handedness,
      featureVector,
      timestamp,
    };
  }

  /** Reset all internal state. */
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

  private handleHandPresent(events: HandPipelineEvent[]): void {
    this.consecutiveAbsent = 0;
    this.consecutivePresent++;

    if (!this.handPresent && this.consecutivePresent >= this.handFoundThreshold) {
      this.handPresent = true;
      events.push({ type: "handFound", handedness: this.handedness });
    }
  }

  private handleHandAbsent(events: HandPipelineEvent[]): void {
    this.consecutivePresent = 0;
    this.consecutiveAbsent++;

    if (this.handPresent && this.consecutiveAbsent >= this.handLostThreshold) {
      this.handPresent = false;
      this.lastStaticGesture = null;
      this.dynamicEngine.reset();
      events.push({ type: "handLost", handedness: this.handedness });
    }
  }

  private buildDynamicEvent(
    result: DynamicEngineResult,
    timestamp: number,
    landmarks: Landmark[],
  ): GestureEvent | DepthPushEvent | StrokeEvent {
    if (DEPTH_PUSH_EVENTS.has(result.gesture)) {
      return {
        gesture: result.gesture,
        timestamp,
        landmarks,
        handedness: this.handedness,
        depth: result.depth ?? 0,
      } as DepthPushEvent;
    }

    if (STROKE_EVENTS.has(result.gesture)) {
      return {
        gesture: result.gesture,
        timestamp,
        landmarks,
        handedness: this.handedness,
        direction: result.direction ?? "right",
        straightness: result.straightness ?? 0,
        speed: result.speed ?? 0,
      } as StrokeEvent;
    }

    return {
      gesture: result.gesture as GestureName,
      timestamp,
      landmarks,
      handedness: this.handedness,
    };
  }
}
