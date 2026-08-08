import {
  GestureResult,
  StaticGestureClassifier,
  DynamicGestureConfig,
  Landmark,
} from "../types";
import { MudraFile } from "../types/MudraFile";
import { SequenceMatcher } from "../utils/SequenceMatcher";
import { extractFeatureVector } from "../gestures/static/index";

/**
 * Registry for managing static, dynamic gesture classifiers,
 * and declarative .mudra JSON files.
 */
export class GestureRegistry {
  private staticGestures = new Map<string, StaticGestureClassifier>();
  private dynamicGestures = new Map<string, DynamicGestureConfig>();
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

    const isOneHandStatic = mudraFile.type === "one_hand_static" || mudraFile.type === "static" || (mudraFile.type === "two_hand_static" && mudraFile.handsCount === 1);
    const isTwoHandStatic = mudraFile.type === "two_hand_static" || (mudraFile.handsCount === 2 && (mudraFile.type === "static" || mudraFile.type === "one_hand_static"));
    const isOneHandDynamic = mudraFile.type === "one_hand_dynamic" || mudraFile.type === "dynamic";

    if (isOneHandStatic) {
      const classifier: StaticGestureClassifier = (landmarks) =>
        SequenceMatcher.matchStatic(landmarks, mudraFile);
      this.overrideGesture(name, classifier);
    } else if (isTwoHandStatic) {
      const classifier: StaticGestureClassifier = () => {
        // Will be evaluated in two-hand pipeline
        return { detected: false, confidence: 0 };
      };
      this.overrideGesture(name, classifier);
    } else if (isOneHandDynamic) {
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

  /** Returns all registered MudraFiles. */
  getAllMudraFiles(): Map<string, MudraFile> {
    return this.mudraFiles;
  }

  /** Registers a new static gesture classifier. */
  registerStaticGesture(name: string, classifierFn: StaticGestureClassifier): void {
    if (this.hasGesture(name)) {
      throw new Error(`[GestureRegistry] Gesture '${name}' is already registered.`);
    }
    this.staticGestures.set(name, classifierFn);
  }

  /** Registers a new dynamic gesture classifier. */
  registerDynamicGesture(name: string, config: DynamicGestureConfig): void {
    if (this.hasGesture(name)) {
      throw new Error(`[GestureRegistry] Gesture '${name}' is already registered.`);
    }
    this.dynamicGestures.set(name, config);
  }

  /** Registers or replaces a dynamic gesture config. */
  overrideDynamicGesture(name: string, config: DynamicGestureConfig): void {
    this.staticGestures.delete(name);
    this.dynamicGestures.set(name, config);
  }

  /** Deliberately replaces an existing static or dynamic gesture. */
  overrideGesture(name: string, entry: StaticGestureClassifier | DynamicGestureConfig): void {
    if (typeof entry === "function") {
      this.dynamicGestures.delete(name);
      this.staticGestures.set(name, entry);
    } else if ("evaluate" in entry) {
      this.staticGestures.delete(name);
      this.dynamicGestures.set(name, entry as DynamicGestureConfig);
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

  /** Removes a registered gesture by name. */
  unregisterGesture(name: string): boolean {
    const staticRemoved = this.staticGestures.delete(name);
    const dynamicRemoved = this.dynamicGestures.delete(name);
    const fileRemoved = this.mudraFiles.delete(name);
    return staticRemoved || dynamicRemoved || fileRemoved;
  }

  /** Evaluates a registered static gesture against landmarks. */
  evaluateStatic(name: string, landmarks: Landmark[]): GestureResult {
    const classifier = this.staticGestures.get(name);
    if (!classifier) {
      return { detected: false, confidence: 0 };
    }
    return classifier(landmarks);
  }

  /** Evaluates a registered dynamic gesture. */
  evaluateDynamic(name: string, trajectory: any, buffer?: any): GestureResult {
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
    this.mudraFiles.clear();
  }
}

/** Global default registry instance used across the SDK. */
export const defaultRegistry = new GestureRegistry();
