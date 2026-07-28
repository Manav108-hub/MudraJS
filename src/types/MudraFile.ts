/**
 * Schema for stored .mudra gesture files (JSON serializable).
 * Fully normalized for scale, translation, and orientation invariance.
 */
export interface MudraFile {
  version: "1.0";
  name: string;
  type: "static" | "dynamic";
  /** Which hand the gesture applies to: "Left", "Right", or "Any" (default "Any"). */
  handedness?: "Left" | "Right" | "Any";
  /**
   * For static: Array containing 1 normalized 5D vector [[i, m, r, p, t]].
   * For dynamic: Array of normalized 5D vectors recorded across sequence frames.
   */
  data: number[][];
  /**
   * Optional normalized wrist displacement trajectory [dx, dy] relative to palmSize per frame.
   * Only used for dynamic gestures requiring directional motion validation.
   */
  trajectory?: number[][];
  /**
   * Recommended Euclidean distance threshold for matching.
   * Default: 0.30 for static, 0.35 for dynamic.
   */
  threshold?: number;
  /**
   * Total duration in ms for dynamic gestures.
   */
  durationMs?: number;
  /**
   * Number of samples recorded in the sequence.
   */
  sampleCount?: number;
  /**
   * Creation timestamp ISO string.
   */
  createdAt?: string;
}

export interface MudraRecorderOptions {
  /** Countdown time in seconds before recording starts. Default 5. */
  countdownSec?: number;
  /** Duration in seconds for dynamic gesture recording. Default 3. */
  recordDurationSec?: number;
  /** Sample rate FPS for dynamic gesture recording. Default 30. */
  sampleFps?: number;
  /** Target hand ("Left", "Right", or "Any"). Default "Any". */
  handedness?: "Left" | "Right" | "Any";
}

export type RecorderState = "idle" | "countdown" | "recording" | "completed";

export interface RecorderEventPayload {
  state: RecorderState;
  countdownRemainingSec?: number;
  recordProgressPercent?: number;
  mudraFile?: MudraFile;
}
