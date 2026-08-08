import type { FrameBuffer } from "./gestures/dynamic/frameBuffer";
import type { Trajectory } from "./gestures/dynamic/trajectory";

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
 * a capture timestamp (ms).
 */
export interface HandFrame {
  landmarks: Landmark[]; // length 21, indices per MediaPipe Hands spec
  timestamp: number;
  handedness?: "Left" | "Right";
}

/** Names of MediaPipe's 21 landmark indices. */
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
  | (string & {});

/** Any gesture the SDK can emit. */
export type GestureName = StaticGestureName | DynamicGestureName | (string & {});

/**
 * Per-frame feature data emitted by the onFrame callback.
 */
export interface FrameFeatures {
  landmarks?: Landmark[];
  gripType: StaticGestureName | null;
  toolAngle: number;
  velocity: number;
  handedness: "Left" | "Right";
  featureVector: number[];
  timestamp: number;
  coordination?: HandCoordination;
}

/** Two-hand frame: one frame containing landmarks for left and/or right hand. */
export interface TwoHandFrame {
  left: { landmarks: Landmark[]; confidence?: number } | null;
  right: { landmarks: Landmark[]; confidence?: number } | null;
  timestamp: number;
}

export interface HandCoordination {
  stabilizingHandSteady: boolean;
  interHandDistance: number;
}

export interface GestureEvent {
  gesture: GestureName;
  timestamp: number;
  landmarks: Landmark[];
  handedness?: "Left" | "Right";
}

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
  Pinch: (event: GestureEvent) => void;
  gesture: (event: GestureEvent) => void;
  gestureClear: () => void;
  handFound: () => void;
  handLost: () => void;
}

export interface MudraSDKOptions {
  /** If false, clears all built-in gestures from the registry on init so only user-registered gestures exist. Default true. */
  builtin?: boolean;
  staticHysteresis?: number;
  bufferWindowMs?: number;
  cooldownMs?: number;
  minConfidence?: number;
  handFoundHysteresis?: number;
  handLostHysteresis?: number;
  customTemplates?: Array<{ name: string; vector: number[]; threshold: number }>;
  referenceVector?: { x: number; y: number; z: number };
  twoHanded?: boolean;
  /** Array of MudraFile objects or JSON gesture schemas to auto-register on init. */
  gestures?: any[];
  /** If true, auto-syncs any custom gestures saved in browser localStorage. Default false. */
  syncLocalStorage?: boolean;
}

export type GestureSDKOptions = MudraSDKOptions;
