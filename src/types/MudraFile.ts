/**
 * Schema for stored .mudra gesture files (JSON serializable).
 * Fully normalized for scale, translation, and orientation invariance.
 */
export interface TwoHandVectorData {
  left: number[];
  right: number[];
}

export interface TwoHandSequenceData {
  left: number[][];
  right: number[][];
}

export type GestureType =
  | "one_hand_static"
  | "two_hand_static"
  | "one_hand_dynamic"
  | "two_hand_dynamic"
  | "static"
  | "dynamic";

export interface MudraFile {
  version: "1.0";
  name: string;
  type: GestureType;
  /** Number of hands required: 1 (single-hand) or 2 (two-hand). Default 1. */
  handsCount?: 1 | 2;
  /** Which hand the gesture applies to (for single-hand): "Left", "Right", or "Any" (default "Any"). */
  handedness?: "Left" | "Right" | "Any";
  /**
   * For single-hand static: Array containing 1 normalized 5D vector [[i, m, r, p, t]].
   * For single-hand dynamic: Array of normalized 5D vectors recorded across sequence frames.
   */
  data?: number[][];
  /**
   * For two-hand static/dynamic: Separate 5D vectors or vector sequences for left and right hands.
   */
  twoHandData?: {
    left: number[] | number[][];
    right: number[] | number[][];
  };
  /**
   * Target normalized distance between wrists (relative to average palm size) for two-hand static poses.
   */
  interHandDistance?: number;
  /**
   * Expected spatial relationship between hands for two-hand poses.
   */
  spatialRelation?: "LeftRight" | "RightLeft" | "Stacked" | "Touching" | "Any";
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
