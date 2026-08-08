import { Landmark } from "../types";
import { MudraFile, MudraRecorderOptions, RecorderState, RecorderEventPayload } from "../types/MudraFile";
import { extractFeatureVector } from "../gestures/static/index";
import { palmSize } from "../utils/geometry";

type StateCallback = (payload: RecorderEventPayload) => void;

/**
 * MudraRecorder manages gesture recording sessions with countdown timers,
 * vector normalization, dynamic trajectory capture, and JSON export.
 */
export class MudraRecorder {
  private state: RecorderState = "idle";
  private listeners: Set<StateCallback> = new Set();
  private recordingBuffer: { vector: number[]; wrist: Landmark }[] = [];
  private countdownIntervalId?: any;
  private recordIntervalId?: any;

  /** Subscribe to recorder state changes (countdown ticks, recording progress, completion). */
  onStateChange(callback: StateCallback): () => void {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  private notify(payload: RecorderEventPayload): void {
    this.state = payload.state;
    for (const callback of this.listeners) {
      callback(payload);
    }
  }

  /** Gets current recorder state. */
  getState(): RecorderState {
    return this.state;
  }

  private twoHandRecordingBuffer: { leftVector: number[]; rightVector: number[] }[] = [];

  /**
   * Process a two-hand frame during recording.
   */
  processTwoHandFrame(leftLandmarks: Landmark[] | null, rightLandmarks: Landmark[] | null): void {
    if (this.state !== "recording" || !leftLandmarks || leftLandmarks.length < 21 || !rightLandmarks || rightLandmarks.length < 21) {
      return;
    }
    const leftVector = extractFeatureVector(leftLandmarks);
    const rightVector = extractFeatureVector(rightLandmarks);
    this.twoHandRecordingBuffer.push({ leftVector, rightVector });
    const wrist = { ...rightLandmarks[0] };
    this.recordingBuffer.push({ vector: rightVector, wrist });
  }

  /**
   * Process a frame during recording. Call this inside your requestAnimationFrame / MediaPipe loop.
   */
  processFrame(landmarks: Landmark[] | null): void {
    if (this.state !== "recording" || !landmarks || landmarks.length < 21) {
      return;
    }
    const vector = extractFeatureVector(landmarks);
    const wrist = { ...landmarks[0] };
    this.recordingBuffer.push({ vector, wrist });
  }

  /**
   * Records a static gesture:
   * 1. Runs a countdown (e.g. 5 seconds).
   * 2. Captures landmarks over 1 second.
   * 3. Averages the captured vectors to produce 1 normalized static 5D vector.
   */
  async recordStatic(name: string, options: MudraRecorderOptions = {}): Promise<MudraFile> {
    this.cancel();
    const countdownSec = options.countdownSec ?? 5;
    this.recordingBuffer = [];

    // Step 1: Countdown phase
    await this.runCountdown(countdownSec);

    // Step 2: Recording phase (capture frames for 1 second)
    this.notify({ state: "recording", recordProgressPercent: 0 });
    const captureMs = 1000;
    const startTime = Date.now();

    await new Promise<void>((resolve) => {
      this.recordIntervalId = setInterval(() => {
        const elapsed = Date.now() - startTime;
        const percent = Math.min(100, Math.round((elapsed / captureMs) * 100));
        this.notify({ state: "recording", recordProgressPercent: percent });
        if (elapsed >= captureMs) {
          clearInterval(this.recordIntervalId);
          resolve();
        }
      }, 50);
    });

    // Step 3: Vector Averaging
    if (this.recordingBuffer.length === 0) {
      this.notify({ state: "idle" });
      throw new Error("[MudraRecorder] No hand landmarks were detected during static recording.");
    }

    const vectorDim = 5;
    const averagedVector: number[] = Array(vectorDim).fill(0);
    for (const item of this.recordingBuffer) {
      for (let d = 0; d < vectorDim; d++) {
        averagedVector[d] += item.vector[d];
      }
    }
    for (let d = 0; d < vectorDim; d++) {
      averagedVector[d] = Math.round((averagedVector[d] / this.recordingBuffer.length) * 10000) / 10000;
    }

    const mudraFile: MudraFile = {
      version: "1.0",
      name: name.trim() || "CustomStaticGesture",
      type: "one_hand_static",
      handedness: options.handedness || "Any",
      data: [averagedVector],
      threshold: 0.30,
      createdAt: new Date().toISOString(),
    };

    this.notify({ state: "completed", mudraFile });
    return mudraFile;
  }

  /**
   * Records a two-hand static pose:
   * 1. Runs a countdown (e.g. 5 seconds).
   * 2. Captures both Left and Right hand vectors over 1 second window.
   * 3. Averages the vectors and exports a two-hand MudraFile.
   */
  async recordTwoHandStatic(name: string, options: MudraRecorderOptions = {}): Promise<MudraFile> {
    this.cancel();
    const countdownSec = options.countdownSec ?? 5;
    this.recordingBuffer = [];
    this.twoHandRecordingBuffer = [];

    await this.runCountdown(countdownSec);

    this.notify({ state: "recording", recordProgressPercent: 0 });
    this.recordingBuffer = [];
    this.twoHandRecordingBuffer = [];

    await new Promise<void>((resolve) => {
      let elapsedMs = 0;
      const durationMs = 1000;
      this.recordIntervalId = setInterval(() => {
        elapsedMs += 100;
        const progress = Math.min(100, Math.round((elapsedMs / durationMs) * 100));
        this.notify({ state: "recording", recordProgressPercent: progress });

        if (elapsedMs >= durationMs) {
          clearInterval(this.recordIntervalId);
          resolve();
        }
      }, 100);
    });

    if (this.twoHandRecordingBuffer.length === 0) {
      this.notify({ state: "idle" });
      throw new Error("[MudraRecorder] No two-hand landmarks were detected during recording.");
    }

    const count = this.twoHandRecordingBuffer.length;
    const avgLeft = [0, 0, 0, 0, 0];
    const avgRight = [0, 0, 0, 0, 0];
    for (const item of this.twoHandRecordingBuffer) {
      for (let i = 0; i < 5; i++) {
        avgLeft[i] += item.leftVector[i];
        avgRight[i] += item.rightVector[i];
      }
    }
    for (let i = 0; i < 5; i++) {
      avgLeft[i] = Math.round((avgLeft[i] / count) * 10000) / 10000;
      avgRight[i] = Math.round((avgRight[i] / count) * 10000) / 10000;
    }

    const mudraFile: MudraFile = {
      version: "1.0",
      name: name.trim() || "CustomTwoHandGesture",
      type: "two_hand_static",
      handsCount: 2,
      twoHandData: {
        left: avgLeft,
        right: avgRight,
      },
      threshold: 0.30,
      createdAt: new Date().toISOString(),
    };

    this.notify({ state: "completed", mudraFile });
    return mudraFile;
  }

  /**
   * Records a two-hand dynamic gesture:
   * 1. Runs a countdown (e.g. 5 seconds).
   * 2. Captures two-hand vector sequence over recordDurationSec (e.g. 3 seconds).
   * 3. Exports a two-hand dynamic MudraFile.
   */
  async recordTwoHandDynamic(name: string, options: MudraRecorderOptions = {}): Promise<MudraFile> {
    this.cancel();
    const countdownSec = options.countdownSec ?? 5;
    const recordDurationSec = options.recordDurationSec ?? 3;
    this.recordingBuffer = [];
    this.twoHandRecordingBuffer = [];

    await this.runCountdown(countdownSec);

    this.notify({ state: "recording", recordProgressPercent: 0 });
    this.recordingBuffer = [];
    this.twoHandRecordingBuffer = [];

    const captureMs = recordDurationSec * 1000;
    await new Promise<void>((resolve) => {
      let elapsedMs = 0;
      this.recordIntervalId = setInterval(() => {
        elapsedMs += 100;
        const progress = Math.min(100, Math.round((elapsedMs / captureMs) * 100));
        this.notify({ state: "recording", recordProgressPercent: progress });

        if (elapsedMs >= captureMs) {
          clearInterval(this.recordIntervalId);
          resolve();
        }
      }, 100);
    });

    if (this.twoHandRecordingBuffer.length < 3) {
      this.notify({ state: "idle" });
      throw new Error("[MudraRecorder] Insufficient two-hand frames recorded during dynamic capture.");
    }

    const leftSequence = this.twoHandRecordingBuffer.map((f) => f.leftVector);
    const rightSequence = this.twoHandRecordingBuffer.map((f) => f.rightVector);

    const mudraFile: MudraFile = {
      version: "1.0",
      name: name.trim() || "CustomTwoHandDynamicGesture",
      type: "two_hand_dynamic",
      handsCount: 2,
      twoHandData: {
        left: leftSequence,
        right: rightSequence,
      },
      threshold: 0.35,
      durationMs: captureMs,
      sampleCount: leftSequence.length,
      createdAt: new Date().toISOString(),
    };

    this.notify({ state: "completed", mudraFile });
    return mudraFile;
  }

  /**
   * Records a dynamic gesture:
   * 1. Runs a countdown (e.g. 5 seconds).
   * 2. Captures frame stream across recordDurationSec (e.g. 3 seconds).
   * 3. Produces a sequence of normalized 5D vectors + normalized wrist trajectory.
   */
  async recordDynamic(name: string, options: MudraRecorderOptions = {}): Promise<MudraFile> {
    this.cancel();
    const countdownSec = options.countdownSec ?? 5;
    const recordDurationSec = options.recordDurationSec ?? 3;
    this.recordingBuffer = [];

    // Step 1: Countdown phase
    await this.runCountdown(countdownSec);

    // Step 2: Recording phase
    this.notify({ state: "recording", recordProgressPercent: 0 });
    const captureMs = recordDurationSec * 1000;
    const startTime = Date.now();

    await new Promise<void>((resolve) => {
      this.recordIntervalId = setInterval(() => {
        const elapsed = Date.now() - startTime;
        const percent = Math.min(100, Math.round((elapsed / captureMs) * 100));
        this.notify({ state: "recording", recordProgressPercent: percent });
        if (elapsed >= captureMs) {
          clearInterval(this.recordIntervalId);
          resolve();
        }
      }, 50);
    });

    if (this.recordingBuffer.length < 5) {
      this.notify({ state: "idle" });
      throw new Error("[MudraRecorder] Insufficient hand data captured for dynamic gesture.");
    }

    // Step 3: Process sequence & normalize trajectory relative to initial wrist & palm size
    const vectorSequence = this.recordingBuffer.map((b) => b.vector);
    const startWrist = this.recordingBuffer[0].wrist;
    const pSize = palmSize([startWrist]);
    const scale = pSize > 0 ? pSize : 1.0;

    const trajectory = this.recordingBuffer.map((b) => [
      Math.round(((b.wrist.x - startWrist.x) / scale) * 10000) / 10000,
      Math.round(((b.wrist.y - startWrist.y) / scale) * 10000) / 10000,
    ]);

    const mudraFile: MudraFile = {
      version: "1.0",
      name: name.trim() || "CustomDynamicGesture",
      type: "one_hand_dynamic",
      handedness: options.handedness || "Any",
      data: vectorSequence,
      trajectory,
      threshold: 0.35,
      durationMs: captureMs,
      sampleCount: vectorSequence.length,
      createdAt: new Date().toISOString(),
    };

    this.notify({ state: "completed", mudraFile });
    return mudraFile;
  }

  private runCountdown(seconds: number): Promise<void> {
    return new Promise((resolve) => {
      let remaining = seconds;
      this.notify({ state: "countdown", countdownRemainingSec: remaining });

      this.countdownIntervalId = setInterval(() => {
        remaining -= 1;
        if (remaining > 0) {
          this.notify({ state: "countdown", countdownRemainingSec: remaining });
        } else {
          clearInterval(this.countdownIntervalId);
          resolve();
        }
      }, 1000);
    });
  }

  /** Cancel active countdown or recording session. */
  cancel(): void {
    if (this.countdownIntervalId) clearInterval(this.countdownIntervalId);
    if (this.recordIntervalId) clearInterval(this.recordIntervalId);
    this.recordingBuffer = [];
    if (this.state !== "idle") {
      this.notify({ state: "idle" });
    }
  }

  /** Exports a MudraFile object as a downloadable .json file in browser. */
  static exportMudraFile(mudraFile: MudraFile, filename?: string): void {
    const jsonStr = JSON.stringify(mudraFile, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || `${mudraFile.name.replace(/\s+/g, "_")}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}
