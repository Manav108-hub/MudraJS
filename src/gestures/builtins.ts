import { GestureRegistry, defaultRegistry } from "../registry/GestureRegistry";
import { MudraFile } from "../types/MudraFile";
import { evaluateSwipeLeft, evaluateSwipeRight } from "./dynamic/swipe";

import OpenPalmJson from "../mudras/static/OpenPalm.json";
import FistJson from "../mudras/static/Fist.json";
import PeaceSignJson from "../mudras/static/PeaceSign.json";
import ShootJson from "../mudras/static/Shoot.json";
import PointJson from "../mudras/static/Point.json";
import PinchJson from "../mudras/static/Pinch.json";
import PincerGripJson from "../mudras/static/PincerGrip.json";
import ThreeFingerGripJson from "../mudras/static/ThreeFingerGrip.json";
import DoubleOpenPalmJson from "../mudras/two_hand/DoubleOpenPalm.json";
import HeartPoseJson from "../mudras/two_hand/HeartPose.json";

const BUILTIN_STATIC_MUDRAS: MudraFile[] = [
  OpenPalmJson as MudraFile,
  FistJson as MudraFile,
  PeaceSignJson as MudraFile,
  ShootJson as MudraFile,
  PointJson as MudraFile,
  PinchJson as MudraFile,
  PincerGripJson as MudraFile,
  ThreeFingerGripJson as MudraFile,
  DoubleOpenPalmJson as MudraFile,
  HeartPoseJson as MudraFile,
];

/**
 * Registers all built-in static .mudra JSON files and dynamic gestures into the specified registry.
 * By default registers into defaultRegistry.
 */
export function registerBuiltInGestures(registry: GestureRegistry = defaultRegistry): void {
  // Static Gestures loaded directly from JSON files in src/mudras/static/
  for (const mudraFile of BUILTIN_STATIC_MUDRAS) {
    registry.registerMudraFile(mudraFile);
  }

  // Dynamic Gestures
  registry.overrideDynamicGesture("SwipeLeft", {
    evaluate: evaluateSwipeLeft,
    windowMs: 600,
    cooldownMs: 700,
  });

  registry.overrideDynamicGesture("SwipeRight", {
    evaluate: evaluateSwipeRight,
    windowMs: 600,
    cooldownMs: 700,
  });
}

// Auto-register built-ins into the default global registry upon import
registerBuiltInGestures(defaultRegistry);
