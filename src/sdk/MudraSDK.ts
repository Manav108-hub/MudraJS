import {
  Landmark,
  FrameFeatures,
  TwoHandFrame,
  HandCoordination,
  MudraSDKOptions,
  LANDMARK,
} from "../types";
import { HandPipeline, HandPipelineEvent } from "./HandPipeline";
import { EventEmitter } from "./EventEmitter";
import { distance3D } from "../utils/vectorMath";
import { defaultRegistry } from "../registry/GestureRegistry";
import { MudraFile } from "../types/MudraFile";

/** Velocity threshold (normalized units/sec) below which a hand is "steady". */
const STEADY_VELOCITY_THRESHOLD = 0.3;

/**
 * MudraSDK — the primary public API of the MudraJS gesture recognition library.
 *
 * Tracks single or dual hands, classifies static poses and dynamic gestures,
 * and emits events for each recognized gesture.
 */
export class MudraSDK extends EventEmitter {
  private primaryPipeline: HandPipeline;
  private secondaryPipeline: HandPipeline | null = null;
  private twoHanded: boolean;
  private options: MudraSDKOptions;

  // onFrame feature stream
  private frameCallbacks: Set<(features: FrameFeatures) => void> = new Set();

  constructor(options: MudraSDKOptions = {}) {
    super();
    this.options = options;
    this.twoHanded = options.twoHanded ?? false;

    // Auto-register custom gestures passed in options
    if (options.gestures && Array.isArray(options.gestures)) {
      for (const gesture of options.gestures) {
        if (typeof gesture === "string") {
          defaultRegistry.registerMudraJSON(gesture);
        } else if (gesture && typeof gesture === "object") {
          defaultRegistry.registerMudraFile(gesture as MudraFile);
        }
      }
    }

    // Auto-sync gestures saved in localStorage if enabled
    if (options.syncLocalStorage && typeof localStorage !== "undefined") {
      try {
        const raw = localStorage.getItem("mudra_studio_saved");
        if (raw) {
          const files = JSON.parse(raw);
          if (Array.isArray(files)) {
            for (const file of files) {
              defaultRegistry.registerMudraFile(file);
            }
          }
        }
      } catch (e) {
        // Ignore localStorage sync errors
      }
    }

    // Primary pipeline: handles "Right" hand in single-hand mode
    this.primaryPipeline = new HandPipeline("Right", options);

    // Secondary pipeline: created in two-hand mode
    if (this.twoHanded) {
      this.secondaryPipeline = new HandPipeline("Left", options);
    }
  }

  /**
   * Helper static method: Fetches a .json gesture file over HTTP and registers it automatically.
   */
  static async loadMudraFile(url: string): Promise<MudraFile> {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to load mudra file from ${url}: HTTP status ${res.status}`);
    }
    const data: MudraFile = await res.json();
    defaultRegistry.registerMudraFile(data);
    return data;
  }

  /**
   * Helper static method: Fetches multiple .json gesture files over HTTP and registers them.
   */
  static async loadMudraFiles(urls: string[]): Promise<MudraFile[]> {
    return Promise.all(urls.map((url) => MudraSDK.loadMudraFile(url)));
  }

  /**
   * Feed one frame of hand landmarks into the SDK (single-hand mode).
   */
  processFrame(
    landmarks: Landmark[] | null,
    timestamp: number,
    handedness?: "Left" | "Right",
    confidence?: number,
  ): void {
    const pipelineEvents = this.primaryPipeline.processFrame(landmarks, timestamp, confidence);
    this.emitPipelineEvents(pipelineEvents);

    // onFrame feature stream + wrist tracking
    if (landmarks && landmarks.length >= 21) {
      if (this.frameCallbacks.size > 0) {
        const features = this.primaryPipeline.computeFeatures(landmarks, timestamp);
        for (const cb of this.frameCallbacks) {
          cb(features);
        }
      }
      this.primaryPipeline.updateWristTracking(landmarks, timestamp);
    }
  }

  /**
   * Feed two-hand landmarks into the SDK (two-hand mode).
   */
  processTwoHandFrame(frame: TwoHandFrame): void {
    if (!this.secondaryPipeline) {
      const rightLm = frame.right?.landmarks ?? frame.left?.landmarks ?? null;
      const confidence = frame.right?.confidence ?? frame.left?.confidence;
      this.processFrame(rightLm, frame.timestamp, "Right", confidence);
      return;
    }

    // Process left hand
    const leftEvents = this.secondaryPipeline.processFrame(
      frame.left?.landmarks ?? null,
      frame.timestamp,
      frame.left?.confidence,
    );
    this.emitPipelineEvents(leftEvents);

    // Process right hand
    const rightEvents = this.primaryPipeline.processFrame(
      frame.right?.landmarks ?? null,
      frame.timestamp,
      frame.right?.confidence,
    );
    this.emitPipelineEvents(rightEvents);

    // onFrame: emit features for each visible hand, with coordination data
    const leftLm = frame.left?.landmarks;
    const rightLm = frame.right?.landmarks;

    if (this.frameCallbacks.size > 0) {
      let coordination: HandCoordination | undefined;
      if (leftLm && leftLm.length >= 21 && rightLm && rightLm.length >= 21) {
        coordination = this.computeCoordination(leftLm, rightLm);
      }

      if (rightLm && rightLm.length >= 21) {
        const features = this.primaryPipeline.computeFeatures(rightLm, frame.timestamp);
        features.coordination = coordination;
        for (const cb of this.frameCallbacks) {
          cb(features);
        }
      }

      if (leftLm && leftLm.length >= 21) {
        const features = this.secondaryPipeline.computeFeatures(leftLm, frame.timestamp);
        features.coordination = coordination;
        for (const cb of this.frameCallbacks) {
          cb(features);
        }
      }
    }

    if (rightLm && rightLm.length >= 21) {
      this.primaryPipeline.updateWristTracking(rightLm, frame.timestamp);
    }
    if (leftLm && leftLm.length >= 21) {
      this.secondaryPipeline.updateWristTracking(leftLm, frame.timestamp);
    }
  }

  reportNoHand(): void {
    const events = this.primaryPipeline.processFrame(null, Date.now());
    this.emitPipelineEvents(events);

    if (this.secondaryPipeline) {
      const events2 = this.secondaryPipeline.processFrame(null, Date.now());
      this.emitPipelineEvents(events2);
    }
  }

  onFrame(callback: (features: FrameFeatures) => void): void {
    this.frameCallbacks.add(callback);
  }

  offFrame(callback: (features: FrameFeatures) => void): void {
    this.frameCallbacks.delete(callback);
  }

  reset(): void {
    this.primaryPipeline.reset();
    if (this.secondaryPipeline) {
      this.secondaryPipeline.reset();
    }
  }

  private emitPipelineEvents(events: HandPipelineEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case "static":
          this.emit(ev.gesture!, ev.event!);
          this.emit("gesture", ev.event!);
          break;
        case "staticClear":
          this.emit("gestureClear");
          break;
        case "dynamic":
          this.emit(ev.gesture!, ev.event!);
          this.emit("gesture", ev.event!);
          break;
        case "handFound":
          this.emit("handFound");
          break;
        case "handLost":
          this.emit("handLost");
          break;
      }
    }
  }

  private computeCoordination(leftLm: Landmark[], rightLm: Landmark[]): HandCoordination {
    const interHandDistance = distance3D(leftLm[LANDMARK.WRIST], rightLm[LANDMARK.WRIST]);
    const leftVel = this.secondaryPipeline ? this.secondaryPipeline.getWristVelocity() : 0;
    const rightVel = this.primaryPipeline.getWristVelocity();
    const stabilizingHandSteady = Math.min(leftVel, rightVel) < STEADY_VELOCITY_THRESHOLD;

    return {
      stabilizingHandSteady,
      interHandDistance: Math.round(interHandDistance * 1000) / 1000,
    };
  }
}

/** Legacy alias for MudraSDK */
export { MudraSDK as GestureSDK };
