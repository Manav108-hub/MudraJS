// --- SDK (primary public API) ---
export { GestureSDK } from "./sdk/GestureSDK";
export { MediaPipeSource } from "./sdk/MediaPipeSource";
export type { MediaPipeSourceOptions } from "./sdk/MediaPipeSource";

// --- Types ---
export type {
  Landmark,
  HandFrame,
  StaticGestureName,
  DynamicGestureName,
  GestureName,
  GestureEvent,
  DepthPushEvent,
  DepthPushConfig,
  StrokeConfig,
  StrokeEvent,
  FrameFeatures,
  TwoHandFrame,
  HandCoordination,
  GestureSDKOptions,
  SDKEventMap,
} from "./types";
export { LANDMARK } from "./types";

// --- Low-level API (for advanced users who want direct classifier access) ---
export { classifyStaticGesture, isOpenPalm, isFist, extractFeatureVector } from "./gestures/static/index";
export type { StaticGestureTemplate } from "./gestures/static/templates";
export { DynamicGestureEngine } from "./gestures/dynamic/index";
export { FrameBuffer, computeTrajectory } from "./gestures/dynamic/index";
export { DepthPushEngine } from "./gestures/dynamic/index";
export type { DepthPushEngineEvent } from "./gestures/dynamic/index";
export type { Trajectory, Direction } from "./gestures/dynamic/trajectory";

// --- Utilities (for advanced users extending the SDK) ---
export { isFingerExtended, isFingerCurled, getAllFingerStates } from "./utils/fingerState";
export type { FingerName } from "./utils/fingerState";
export { distance, angleAt, palmSize } from "./utils/geometry";
