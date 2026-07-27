import {
  GestureResult,
  StaticGestureClassifier,
  DynamicGestureConfig,
  Landmark,
} from "../types";
import { Trajectory } from "../gestures/dynamic/trajectory";
import type { FrameBuffer } from "../gestures/dynamic/frameBuffer";

/**
 * Registry for managing static and dynamic gesture classifiers.
 * Enforces unique gesture registration and explicit override syntax.
 */
export class GestureRegistry {
  private staticGestures = new Map<string, StaticGestureClassifier>();
  private dynamicGestures = new Map<string, DynamicGestureConfig>();

  /**
   * Registers a new static gesture classifier.
   * Throws an error if a gesture with the given name is already registered.
   */
  registerStaticGesture(name: string, classifierFn: StaticGestureClassifier): void {
    if (this.hasGesture(name)) {
      throw new Error(
        `[GestureRegistry] Gesture '${name}' is already registered. Use overrideGesture('${name}', fn) for deliberate replacement.`,
      );
    }
    this.staticGestures.set(name, classifierFn);
  }

  /**
   * Registers a new dynamic gesture classifier.
   * Throws an error if a gesture with the given name is already registered.
   */
  registerDynamicGesture(name: string, config: DynamicGestureConfig): void {
    if (this.hasGesture(name)) {
      throw new Error(
        `[GestureRegistry] Gesture '${name}' is already registered. Use overrideGesture('${name}', config) for deliberate replacement.`,
      );
    }
    this.dynamicGestures.set(name, config);
  }

  /**
   * Deliberately replaces an existing gesture (static or dynamic) or adds a new one.
   */
  overrideGesture(name: string, entry: StaticGestureClassifier | DynamicGestureConfig): void {
    if (typeof entry === "function") {
      this.dynamicGestures.delete(name);
      this.staticGestures.set(name, entry);
    } else {
      this.staticGestures.delete(name);
      this.dynamicGestures.set(name, entry);
    }
  }

  /** Gets a registered static gesture classifier by name. */
  getStaticGesture(name: string): StaticGestureClassifier | undefined {
    return this.staticGestures.get(name);
  }

  /** Gets a registered dynamic gesture config by name. */
  getDynamicGesture(name: string): DynamicGestureConfig | undefined {
    return this.dynamicGestures.get(name);
  }

  /** Checks if a gesture (static or dynamic) is registered. */
  hasGesture(name: string): boolean {
    return this.staticGestures.has(name) || this.dynamicGestures.has(name);
  }

  /** Removes a registered gesture by name. Returns true if found and removed. */
  unregisterGesture(name: string): boolean {
    const staticRemoved = this.staticGestures.delete(name);
    const dynamicRemoved = this.dynamicGestures.delete(name);
    return staticRemoved || dynamicRemoved;
  }

  /** Evaluates a registered static gesture against landmarks. */
  evaluateStatic(name: string, landmarks: Landmark[]): GestureResult {
    const classifier = this.staticGestures.get(name);
    if (!classifier) {
      return { detected: false, confidence: 0 };
    }
    return classifier(landmarks);
  }

  /** Evaluates a registered dynamic gesture against a trajectory and buffer. */
  evaluateDynamic(name: string, trajectory: Trajectory, buffer?: FrameBuffer): GestureResult {
    const config = this.dynamicGestures.get(name);
    if (!config) {
      return { detected: false, confidence: 0 };
    }
    return config.evaluate(trajectory, buffer);
  }

  /** Returns all registered static gestures as a read-only map. */
  getAllStaticGestures(): ReadonlyMap<string, StaticGestureClassifier> {
    return this.staticGestures;
  }

  /** Returns all registered dynamic gestures as a read-only map. */
  getAllDynamicGestures(): ReadonlyMap<string, DynamicGestureConfig> {
    return this.dynamicGestures;
  }

  /** Clears all registered gestures. */
  clear(): void {
    this.staticGestures.clear();
    this.dynamicGestures.clear();
  }
}

/** Global default registry instance used across the SDK. */
export const defaultRegistry = new GestureRegistry();
