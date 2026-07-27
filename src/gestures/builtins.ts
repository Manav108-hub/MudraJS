import { GestureRegistry, defaultRegistry } from "../registry/GestureRegistry";
import { isOpenPalm, isFist, isPoint, isPinch, isPeaceSign, isShoot } from "./static";
import { evaluateSwipeLeft, evaluateSwipeRight } from "./dynamic/swipe";
import { evaluateClick } from "./dynamic/click";
import { evaluateClap, evaluateStretch, evaluateCompress } from "./dynamic/twoHand";

/**
 * Registers all built-in static, dynamic, and two-hand gesture classifiers into the specified registry.
 * By default registers into defaultRegistry.
 */
export function registerBuiltInGestures(registry: GestureRegistry = defaultRegistry): void {
  // Built-in Static Gestures
  registry.overrideGesture("OpenPalm", isOpenPalm);
  registry.overrideGesture("Fist", isFist);
  registry.overrideGesture("Point", isPoint);
  registry.overrideGesture("Pinch", isPinch);
  registry.overrideGesture("Peace Sign", isPeaceSign);
  registry.overrideGesture("Shoot", isShoot);

  // Built-in Dynamic Gestures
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

  registry.overrideDynamicGesture("Click", {
    evaluate: (_trajectory, buffer) => (buffer ? evaluateClick(buffer) : { detected: false, confidence: 0 }),
    windowMs: 600,
    cooldownMs: 450,
  });

  // Built-in Two-Hand Gestures
  registry.overrideTwoHandGesture("Clap", {
    evaluate: evaluateClap,
    cooldownMs: 800,
  });

  registry.overrideTwoHandGesture("Stretch", {
    evaluate: evaluateStretch,
    cooldownMs: 800,
  });

  registry.overrideTwoHandGesture("Compress", {
    evaluate: evaluateCompress,
    cooldownMs: 800,
  });
}

// Auto-register built-ins into the default global registry upon import
registerBuiltInGestures(defaultRegistry);
