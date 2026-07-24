// --- SDK (primary public API) ---
export { GestureSDK } from "./sdk/GestureSDK";
export { MediaPipeSource } from "./sdk/MediaPipeSource";
export type { MediaPipeSourceOptions } from "./sdk/MediaPipeSource";

// --- Registry & Built-ins ---
export { GestureRegistry, defaultRegistry } from "./registry/GestureRegistry";
export { registerBuiltInGestures } from "./gestures/builtins";

// --- Types ---
export type {
  Landmark,
  HandFrame,
  GestureResult,
  StaticGestureClassifier,
  DynamicGestureConfig,
  StaticGestureName,
  DynamicGestureName,
  GestureName,
  GestureEvent,
  DepthPushEvent,
  DepthPushConfig,
  StrokeConfig,
  StrokeEvent,
  SyringeInsertionConfig,
  SyringeInsertionEvent,
  FrameFeatures,
  TwoHandFrame,
  HandCoordination,
  GestureSDKOptions,
  SDKEventMap,
} from "./types";
export { LANDMARK } from "./types";

// --- Static & Dynamic Classifiers ---
export {
  classifyStaticGesture,
  isOpenPalm,
  isFist,
  isPoint,
  isPinch,
  isPeaceSign,
  isShoot,
  matchStaticGestureTemplate,
  extractFeatureVector,
} from "./gestures/static/index";
export type { StaticGestureTemplate } from "./gestures/static/templates";
export { evaluateSwipeLeft, evaluateSwipeRight, classifySwipe } from "./gestures/dynamic/swipe";
export { evaluateClick, classifyClick } from "./gestures/dynamic/click";

// --- Low-level API & Trajectory Tooling ---
export { DynamicGestureEngine } from "./gestures/dynamic/index";
export { FrameBuffer, computeTrajectory } from "./gestures/dynamic/index";
export { DepthPushEngine } from "./gestures/dynamic/index";
export type { DepthPushEngineEvent } from "./gestures/dynamic/index";
export type { Trajectory, Direction } from "./gestures/dynamic/trajectory";

// --- Utilities (for advanced users extending the SDK) ---
export { isFingerExtended, isFingerCurled, getAllFingerStates } from "./utils/fingerState";
export type { FingerName } from "./utils/fingerState";
export { distance, angleAt, palmSize } from "./utils/geometry";

// --- Syringe Insertion module ---
export { isPrecisionGrip } from "./gestures/static/isPrecisionGrip";
export { SyringeInsertionStateMachine } from "./gestures/dynamic/syringeInsertion";
export type { SyringeInsertionCallbacks } from "./gestures/dynamic/syringeInsertion";
export { computeHandRelativeTrajectory } from "./gestures/dynamic/handRelativeTrajectory";
export type { HandRelativeTrajectory } from "./gestures/dynamic/handRelativeTrajectory";
