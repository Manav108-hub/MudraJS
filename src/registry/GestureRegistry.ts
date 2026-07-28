import {
  GestureResult,
  StaticGestureClassifier,
  DynamicGestureConfig,
  TwoHandGestureConfig,
  Landmark,
} from "../types";
import { MudraFile } from "../types/MudraFile";
import { SequenceMatcher } from "../utils/SequenceMatcher";
import { extractFeatureVector } from "../gestures/static/index";
import { Trajectory } from "../gestures/dynamic/trajectory";
import type { FrameBuffer } from "../gestures/dynamic/frameBuffer";
import type { TwoHandBuffer } from "../gestures/dynamic/twoHandBuffer";

/**
 * Registry for managing static, dynamic, two-hand gesture classifiers,
 * and declarative .mudra JSON files.
 */
export class GestureRegistry {
  private staticGestures = new Map<string, StaticGestureClassifier>();
  private dynamicGestures = new Map<string, DynamicGestureConfig>();
  private twoHandGestures = new Map<string, TwoHandGestureConfig>();
  private mudraFiles = new Map<string, MudraFile>();

  /**
   * Registers a declarative .mudra file schema (Static or Dynamic).
   */
  registerMudraFile(mudraFile: MudraFile): void {
    if (!mudraFile || !mudraFile.name || !mudraFile.type) {
      throw new Error("[GestureRegistry] Invalid MudraFile object provided.");
    }
    const name = mudraFile.name;
    this.mudraFiles.set(name, mudraFile);

    if (mudraFile.type === "static") {
      const classifier: StaticGestureClassifier = (landmarks) =>
        SequenceMatcher.matchStatic(landmarks, mudraFile);
      this.overrideGesture(name, classifier);
    } else if (mudraFile.type === "dynamic") {
      const config: DynamicGestureConfig = {
        evaluate: (_trajectory, buffer) => {
          if (!buffer) return { detected: false, confidence: 0 };
          const frames = buffer.getFrames();
          const liveBuffer = frames.map((f) => ({
            vector: extractFeatureVector(f.landmarks),
            wrist: f.landmarks[0],
          }));
          return SequenceMatcher.matchDynamic(liveBuffer, mudraFile);
        },
        windowMs: mudraFile.durationMs || 3000,
        cooldownMs: 600,
      };
      this.overrideDynamicGesture(name, config);
    }
  }

  /** Parses a JSON string into a MudraFile and registers it. */
  registerMudraJSON(jsonString: string): void {
    const parsed = JSON.parse(jsonString) as MudraFile;
    this.registerMudraFile(parsed);
  }

  /** Gets a registered MudraFile by name. */
  getMudraFile(name: string): MudraFile | undefined {
    return this.mudraFiles.get(name);
  }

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
   * Registers a new two-hand gesture classifier.
   * Throws an error if a gesture with the given name is already registered.
   */
  registerTwoHandGesture(name: string, config: TwoHandGestureConfig): void {
    if (this.hasGesture(name)) {
      throw new Error(
        `[GestureRegistry] Gesture '${name}' is already registered. Use overrideTwoHandGesture('${name}', config) for deliberate replacement.`,
      );
    }
    this.twoHandGestures.set(name, config);
  }

  /** Registers or replaces a dynamic gesture config. */
  overrideDynamicGesture(name: string, config: DynamicGestureConfig): void {
    this.staticGestures.delete(name);
    this.twoHandGestures.delete(name);
    this.dynamicGestures.set(name, config);
  }

  /** Registers or replaces a two-hand gesture config. */
  overrideTwoHandGesture(name: string, config: TwoHandGestureConfig): void {
    this.staticGestures.delete(name);
    this.dynamicGestures.delete(name);
    this.twoHandGestures.set(name, config);
  }

  /**
   * Deliberately replaces an existing gesture (static, dynamic, or two-hand) or adds a new one.
   */
  overrideGesture(name: string, entry: StaticGestureClassifier | DynamicGestureConfig | TwoHandGestureConfig): void {
    if (typeof entry === "function") {
      this.dynamicGestures.delete(name);
      this.twoHandGestures.delete(name);
      this.staticGestures.set(name, entry);
    } else if ("evaluate" in entry) {
      this.staticGestures.delete(name);
      if (this.twoHandGestures.has(name)) {
        this.dynamicGestures.delete(name);
        this.twoHandGestures.set(name, entry as TwoHandGestureConfig);
      } else {
        this.twoHandGestures.delete(name);
        this.dynamicGestures.set(name, entry as DynamicGestureConfig);
      }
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

  /** Gets a registered two-hand gesture config by name. */
  getTwoHandGesture(name: string): TwoHandGestureConfig | undefined {
    return this.twoHandGestures.get(name);
  }

  /** Checks if a gesture (static, dynamic, or two-hand) is registered. */
  hasGesture(name: string): boolean {
    return (
      this.staticGestures.has(name) ||
      this.dynamicGestures.has(name) ||
      this.twoHandGestures.has(name)
    );
  }

  /** Removes a registered gesture by name. Returns true if found and removed. */
  unregisterGesture(name: string): boolean {
    const staticRemoved = this.staticGestures.delete(name);
    const dynamicRemoved = this.dynamicGestures.delete(name);
    const twoHandRemoved = this.twoHandGestures.delete(name);
    return staticRemoved || dynamicRemoved || twoHandRemoved;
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

  /** Evaluates a registered two-hand gesture against a TwoHandBuffer. */
  evaluateTwoHand(name: string, buffer: TwoHandBuffer): GestureResult {
    const config = this.twoHandGestures.get(name);
    if (!config) {
      return { detected: false, confidence: 0 };
    }
    return config.evaluate(buffer);
  }

  /** Returns all registered static gestures as a read-only map. */
  getAllStaticGestures(): ReadonlyMap<string, StaticGestureClassifier> {
    return this.staticGestures;
  }

  /** Returns all registered dynamic gestures as a read-only map. */
  getAllDynamicGestures(): ReadonlyMap<string, DynamicGestureConfig> {
    return this.dynamicGestures;
  }

  /** Returns all registered two-hand gestures as a read-only map. */
  getAllTwoHandGestures(): ReadonlyMap<string, TwoHandGestureConfig> {
    return this.twoHandGestures;
  }

  /** Clears all registered gestures. */
  clear(): void {
    this.staticGestures.clear();
    this.dynamicGestures.clear();
    this.twoHandGestures.clear();
  }
}

/** Global default registry instance used across the SDK. */
export const defaultRegistry = new GestureRegistry();
