// --- SDK (primary public API) ---
export { MudraSDK, GestureSDK } from "./sdk/MudraSDK";
export { MediaPipeSource } from "./sdk/MediaPipeSource";
export type { MediaPipeSourceOptions } from "./sdk/MediaPipeSource";
export { MudraRecorder } from "./sdk/MudraRecorder";

// --- Registry & Built-ins ---
export { GestureRegistry, defaultRegistry } from "./registry/GestureRegistry";
export { registerBuiltInGestures } from "./gestures/builtins";
export { SequenceMatcher } from "./utils/SequenceMatcher";
export type { MudraFile, MudraRecorderOptions, RecorderState, RecorderEventPayload } from "./types/MudraFile";

// --- Types ---
export type {
  Landmark,
  HandFrame,
  GestureResult,
  StaticGestureClassifier,
  DynamicGestureConfig,
  TwoHandGestureConfig,
  StaticGestureName,
  DynamicGestureName,
  TwoHandGestureName,
  GestureName,
  GestureEvent,
  StrokeConfig,
  StrokeEvent,
  FrameFeatures,
  TwoHandFrame,
  HandCoordination,
  MudraSDKOptions,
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
export { evaluateClap, evaluateStretch, evaluateCompress } from "./gestures/dynamic/twoHand";
export { TwoHandBuffer } from "./gestures/dynamic/twoHandBuffer";
export { TwoHandEngine } from "./gestures/dynamic/twoHandEngine";

// --- Low-level API & Trajectory Tooling ---
export { DynamicGestureEngine, FrameBuffer, computeTrajectory } from "./gestures/dynamic/index";
export type { Trajectory, Direction } from "./gestures/dynamic/trajectory";

// --- Utilities (for advanced users extending the SDK) ---
export { isFingerExtended, isFingerCurled, getAllFingerStates } from "./utils/fingerState";
export type { FingerName } from "./utils/fingerState";
export { distance, angleAt, palmSize } from "./utils/geometry";
