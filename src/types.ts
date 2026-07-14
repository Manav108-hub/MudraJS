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

/** Static gesture names recognized in V1. */
export type StaticGestureName = "OpenPalm" | "Fist" | "Peace Sign" | "Shoot" | "Point";

/** Dynamic gesture names recognized in V1. */
export type DynamicGestureName = "SwipeLeft" | "SwipeRight" | "Click";

/** Any gesture the SDK can emit. */
export type GestureName = StaticGestureName | DynamicGestureName;

/** Payload delivered to every gesture callback. */
export interface GestureEvent {
  gesture: GestureName;
  timestamp: number;
  landmarks: Landmark[];
  handedness?: "Left" | "Right";
}

/** All events the SDK can emit, mapped to their callback signatures. */
export interface SDKEventMap {
  OpenPalm: (event: GestureEvent) => void;
  Fist: (event: GestureEvent) => void;
  "Peace Sign": (event: GestureEvent) => void;
  Shoot: (event: GestureEvent) => void;
  Point: (event: GestureEvent) => void;
  SwipeLeft: (event: GestureEvent) => void;
  SwipeRight: (event: GestureEvent) => void;
  Click: (event: GestureEvent) => void;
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
}
