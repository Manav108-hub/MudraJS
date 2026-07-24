/**
 * A single hand landmark point, as produced by MediaPipe Hands.
 * x, y are normalized [0, 1] relative to image width/height.
 * z is depth, roughly on the same scale, relative to the wrist (landmark 0).
 */
export interface Landmark {
  x: number;
  y: number;
  z: number;
}

/**
 * One frame of hand tracking data: all 21 MediaPipe landmarks plus
 * a capture timestamp (ms). Timestamp matters for dynamic gestures later,
 * but we include it now so HandFrame doesn't need to change shape in Phase 3.
 */
export interface HandFrame {
  landmarks: Landmark[]; // length 21, indices per MediaPipe Hands spec
  timestamp: number;
  handedness?: "Left" | "Right";
}

/** Names of MediaPipe's 21 landmark indices, for readability elsewhere in the SDK. */
export const LANDMARK = {
  WRIST: 0,
  THUMB_CMC: 1,
  THUMB_MCP: 2,
  THUMB_IP: 3,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_DIP: 7,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_DIP: 11,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_PIP: 14,
  RING_DIP: 15,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_PIP: 18,
  PINKY_DIP: 19,
  PINKY_TIP: 20,
} as const;

import type { FrameBuffer } from "./gestures/dynamic/frameBuffer";
import type { Trajectory } from "./gestures/dynamic/trajectory";

/** Standardized result shape returned by all gesture classifiers (built-in & custom). */
export interface GestureResult {
  detected: boolean;
  confidence: number;
}

/** Static gesture classifier function signature. */
export type StaticGestureClassifier = (landmarks: Landmark[]) => GestureResult;

/** Dynamic gesture evaluator configuration. */
export interface DynamicGestureConfig {
  evaluate: (trajectory: Trajectory, buffer?: FrameBuffer) => GestureResult;
  windowMs?: number;
  cooldownMs?: number;
}

/** Static gesture names recognized by the SDK. */
export type StaticGestureName = "OpenPalm" | "Fist" | "Peace Sign" | "Shoot" | "Point" | "Pinch" | "PincerGrip" | "ThreeFingerGrip" | (string & {});

/** Dynamic gesture names recognized by the SDK. */
export type DynamicGestureName =
  | "SwipeLeft"
  | "SwipeRight"
  | "Click"
  | "insertionStart"
  | "insertionComplete"
  | "withdrawal"
  | "withdrawalComplete"
  | "strokeStart"
  | "strokeComplete"
  | "syringeProgress"
  | "syringeComplete"
  | "syringeCancel"
  | (string & {});

/** Any gesture the SDK can emit. */
export type GestureName = StaticGestureName | DynamicGestureName | (string & {});

/**
 * Per-frame feature data emitted by the onFrame callback.
 * Provides continuous hand state information for consumers that need
 * every-frame data (e.g. tool angle for rendering, depth for haptics).
 */
export interface FrameFeatures {
  /** Current static grip classification, or null if none matches. */
  gripType: StaticGestureName | null;
  /** Angle (degrees) between the tool axis (wrist→middle tip) and the caller-supplied reference vector. */
  toolAngle: number;
  /** Current relative Z-depth value (knuckle.z - tip.z for the tracking finger, default index). */
  depth: number;
  /** Instantaneous wrist speed (normalized units/sec, computed from last 2 frames). */
  velocity: number;
  /** Which hand. */
  handedness: "Left" | "Right";
  /** Raw 5D feature vector for advanced consumers. */
  featureVector: number[];
  /** Frame timestamp (ms). */
  timestamp: number;
  /** Two-hand coordination data (only populated when twoHanded: true and both hands visible). */
  coordination?: HandCoordination;
}

/** Two-hand frame: one frame containing landmarks for left and/or right hand. */
export interface TwoHandFrame {
  /** Left hand data, or null if not detected this frame. */
  left: { landmarks: Landmark[]; confidence?: number } | null;
  /** Right hand data, or null if not detected this frame. */
  right: { landmarks: Landmark[]; confidence?: number } | null;
  /** Frame timestamp in ms. */
  timestamp: number;
}

/**
 * Coordination data between two hands.
 * Exposed via FrameFeatures.coordination when both hands are visible.
 * The lab app decides what constitutes "good stabilization" — the SDK just provides the data.
 */
export interface HandCoordination {
  /** Is the non-tool hand currently stationary (velocity below a threshold)? */
  stabilizingHandSteady: boolean;
  /** Euclidean distance between the two hands' wrists (normalized units). */
  interHandDistance: number;
}

/** Payload delivered to every gesture callback. */
export interface GestureEvent {
  gesture: GestureName;
  timestamp: number;
  landmarks: Landmark[];
  handedness?: "Left" | "Right";
}

/** Extended event payload for DepthPush lifecycle events, includes current depth. */
export interface DepthPushEvent extends GestureEvent {
  /** Current relative Z-depth value (knuckle.z - tip.z) at the moment the event fired. */
  depth: number;
}

/**
 * Configuration for the DepthPush engine.
 * All fields are optional — sensible defaults are used for standard "Click" detection.
 */
export interface DepthPushConfig {
  /** Landmark index for the tracking finger's knuckle (MCP). Default: 5 (INDEX_MCP) */
  knuckleLandmark?: number;
  /** Landmark index for the tracking finger's tip. Default: 8 (INDEX_TIP) */
  tipLandmark?: number;
  /** Landmark index for the reference finger's knuckle. Default: 9 (MIDDLE_MCP) */
  refKnuckleLandmark?: number;
  /** Landmark index for the reference finger's tip. Default: 12 (MIDDLE_TIP) */
  refTipLandmark?: number;
  /** Minimum push amplitude (dz rise from baseline) to trigger insertionComplete. Default: 0.04 */
  pushThreshold?: number;
  /** Minimum pull amplitude (dz fall from peak) to trigger withdrawalComplete. Default: 0.04 */
  pullThreshold?: number;
  /** Minimum difference between tracking and reference finger push to pass co-movement filter. Default: 0.04 */
  coMovementDelta?: number;
}

/**
 * Configuration for the Stroke (gated swipe) engine.
 * A Stroke is lateral hand motion that only fires when a specified static grip
 * is active throughout the entire motion window.
 */
export interface StrokeConfig {
  /** Which static grip must be active throughout the motion window. */
  requiredGrip: StaticGestureName;
  /** Minimum net distance (normalized units). Default: 0.15 (lower than swipe — incisions are shorter) */
  minDistance?: number;
  /** Minimum speed (normalized units/sec). Default: 0.4 (slower than swipe — incisions are controlled) */
  minSpeed?: number;
  /** Minimum straightness (0-1). Default: 0.70 */
  minStraightness?: number;
}

/** Extended event payload for Stroke events, includes trajectory data. */
export interface StrokeEvent extends GestureEvent {
  /** Direction of the stroke motion. */
  direction: "left" | "right" | "up" | "down";
  /** Straightness of the stroke path (0-1, where 1 is perfectly straight). */
  straightness: number;
  /** Speed of the stroke (normalized units per second). */
  speed: number;
}

/**
 * Configuration for the SyringeInsertion engine.
 * All fields are optional — sensible defaults are provided.
 */
export interface SyringeInsertionConfig {
  /** Consecutive frames isPrecisionGrip must hold before tracking begins. Default: 5 (~83ms at 60fps) */
  gripHoldFrames?: number;
  /** Normalized forward travel distance that represents progress=1.0. Default: 0.30 */
  maxInsertionDepth?: number;
  /** Minimum straightness (0-1) for the motion path. Default: 0.85 */
  minStraightness?: number;
  /** Minimum speed (normalized units/sec). Default: 0.15 */
  minSpeed?: number;
  /** Maximum speed (normalized units/sec). Default: 1.2 */
  maxSpeed?: number;
}

/** Extended event payload for SyringeInsertion lifecycle events. */
export interface SyringeInsertionEvent extends GestureEvent {
  /** Current insertion progress, normalized 0–1. */
  progress: number;
  /** Cancel reason (only present on syringeCancel events). */
  reason?: "gripLost" | "reversal" | "jitter" | "tooFast" | "tooSlow";
}

/** All events the SDK can emit, mapped to their callback signatures. */
export interface SDKEventMap {
  [key: string]: (event: any) => void;
  OpenPalm: (event: GestureEvent) => void;
  Fist: (event: GestureEvent) => void;
  "Peace Sign": (event: GestureEvent) => void;
  Shoot: (event: GestureEvent) => void;
  Point: (event: GestureEvent) => void;
  PincerGrip: (event: GestureEvent) => void;
  ThreeFingerGrip: (event: GestureEvent) => void;
  SwipeLeft: (event: GestureEvent) => void;
  SwipeRight: (event: GestureEvent) => void;
  Click: (event: GestureEvent) => void;
  /** DepthPush lifecycle: push motion begins. */
  insertionStart: (event: DepthPushEvent) => void;
  /** DepthPush lifecycle: push crossed the configured threshold. */
  insertionComplete: (event: DepthPushEvent) => void;
  /** DepthPush lifecycle: pull-back motion begins. */
  withdrawal: (event: DepthPushEvent) => void;
  /** DepthPush lifecycle: pull-back completed, cycle reset. */
  withdrawalComplete: (event: DepthPushEvent) => void;
  /** Stroke lifecycle: gated lateral motion detected, stroke in progress. */
  strokeStart: (event: StrokeEvent) => void;
  /** Stroke lifecycle: gated lateral motion completed. */
  strokeComplete: (event: StrokeEvent) => void;
  /** SyringeInsertion: continuous progress update (0–1). */
  syringeProgress: (event: SyringeInsertionEvent) => void;
  /** SyringeInsertion: insertion reached max depth. */
  syringeComplete: (event: SyringeInsertionEvent) => void;
  /** SyringeInsertion: insertion cancelled (grip lost, reversal, etc.). */
  syringeCancel: (event: SyringeInsertionEvent) => void;
  /** Fires for ANY recognized gesture. */
  gesture: (event: GestureEvent) => void;
  /** Fires when a recognized static gesture is no longer detected (hand returned to neutral). */
  gestureClear: () => void;
  /** Hand entered the frame (after hysteresis). */
  handFound: () => void;
  /** Hand left the frame (after hysteresis). */
  handLost: () => void;
}

/** Configuration options for GestureSDK. */
export interface GestureSDKOptions {
  /** Consecutive frames required to confirm a static gesture transition. Default 2. */
  staticHysteresis?: number;
  /** Don't re-fire the same static gesture within this window (ms). Default 300. */
  staticDebounceMs?: number;
  /** Rolling buffer window for dynamic gesture detection (ms). Default 600. */
  bufferWindowMs?: number;
  /** Cooldown after a dynamic gesture fires (ms). Default 700. */
  cooldownMs?: number;
  /** Minimum confidence to process a frame (0-1). Default 0.5. */
  minConfidence?: number;
  /** Consecutive frames a hand must be present before emitting handFound. Default 3. */
  handFoundHysteresis?: number;
  /** Consecutive frames a hand must be absent before emitting handLost. Default 5. */
  handLostHysteresis?: number;
  /** Configuration for the DepthPush engine. Enables fine-grained insertion/withdrawal events. */
  depthPushConfig?: DepthPushConfig;
  /** Configuration for the Stroke (gated swipe) engine. Enables grip-gated lateral motion events. */
  strokeConfig?: StrokeConfig;
  /** Configuration for the SyringeInsertion engine. Enables precision-grip forward-motion tracking. */
  syringeInsertionConfig?: SyringeInsertionConfig;
  /** Additional static gesture templates to match against (merged with built-ins).
   *  Allows consumers to inject domain-specific grip definitions without forking the SDK. */
  customTemplates?: Array<{ name: string; vector: number[]; threshold: number }>;
  /** Reference vector for toolAngle computation in onFrame.
   *  The tool axis (wrist→middle fingertip) is compared against this vector.
   *  Default: { x: 0, y: -1, z: 0 } (straight up). */
  referenceVector?: { x: number; y: number; z: number };
  /** Enable two-hand mode. When true, use processTwoHandFrame() for dual pipelines. Default false. */
  twoHanded?: boolean;
}
