import { GestureRegistry, defaultRegistry } from "../registry/GestureRegistry";
import { isOpenPalm, isFist, isPoint, isPinch, isPeaceSign, isShoot } from "./static";
import { evaluateSwipeLeft, evaluateSwipeRight } from "./dynamic/swipe";
import { evaluateClick } from "./dynamic/click";

/**
 * Registers all built-in static and dynamic gesture classifiers into the specified registry.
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
  registry.overrideGesture("SwipeLeft", {
    evaluate: evaluateSwipeLeft,
    windowMs: 600,
    cooldownMs: 700,
  });

  registry.overrideGesture("SwipeRight", {
    evaluate: evaluateSwipeRight,
    windowMs: 600,
    cooldownMs: 700,
  });

  registry.overrideGesture("Click", {
    evaluate: (_trajectory, buffer) => (buffer ? evaluateClick(buffer) : { detected: false, confidence: 0 }),
    windowMs: 600,
    cooldownMs: 450,
  });
}

// Auto-register built-ins into the default global registry upon import
registerBuiltInGestures(defaultRegistry);
