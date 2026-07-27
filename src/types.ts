import type { TwoHandBuffer } from "./gestures/dynamic/twoHandBuffer";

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

/** Two-hand gesture evaluator configuration. */
export interface TwoHandGestureConfig {
  evaluate: (buffer: TwoHandBuffer) => GestureResult;
  cooldownMs?: number;
}

/** Static gesture names recognized by the SDK. */
export type StaticGestureName = "OpenPalm" | "Fist" | "Peace Sign" | "Shoot" | "Point" | "Pinch" | "PincerGrip" | "ThreeFingerGrip" | (string & {});

/** Two-hand gesture names recognized by the SDK. */
export type TwoHandGestureName = "Clap" | "Stretch" | "Compress" | (string & {});

/** Dynamic gesture names recognized by the SDK. */
export type DynamicGestureName =
  | "SwipeLeft"
  | "SwipeRight"
  | "Click"
  | "strokeStart"
  | "strokeComplete"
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
  Pinch: (event: GestureEvent) => void;
  /** Two-hand: both hands clap together. */
  Clap: (event: GestureEvent) => void;
  /** Two-hand: both hands stretch apart. */
  Stretch: (event: GestureEvent) => void;
  /** Two-hand: both hands compress together. */
  Compress: (event: GestureEvent) => void;
  /** Stroke lifecycle: gated lateral motion detected, stroke in progress. */
  strokeStart: (event: StrokeEvent) => void;
  /** Stroke lifecycle: gated lateral motion completed. */
  strokeComplete: (event: StrokeEvent) => void;
  /** Fires for ANY recognized gesture. */
  gesture: (event: GestureEvent) => void;
  /** Fires when a recognized static gesture is no longer detected (hand returned to neutral). */
  gestureClear: () => void;
  /** Hand entered the frame (after hysteresis). */
  handFound: () => void;
  /** Hand left the frame (after hysteresis). */
  handLost: () => void;
}

/** Configuration options for MudraSDK. */
export interface MudraSDKOptions {
  /** Consecutive frames required to confirm a static gesture transition. Default 2. */
  staticHysteresis?: number;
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
  /** Configuration for the Stroke (gated swipe) engine. Enables grip-gated lateral motion events. */
  strokeConfig?: StrokeConfig;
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

/** Legacy alias for MudraSDKOptions */
export type GestureSDKOptions = MudraSDKOptions;
