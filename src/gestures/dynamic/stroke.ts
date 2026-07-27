import { HandFrame, StaticGestureName, StrokeConfig, DynamicGestureName } from "../../types";
import { FrameBuffer } from "./frameBuffer";
import { computeTrajectory, Trajectory, Direction } from "./trajectory";
import { classifyStaticGesture } from "../static/index";
import { StaticGestureTemplate } from "../static/templates";

/** Resolved StrokeConfig with defaults applied. */
interface ResolvedStrokeConfig {
  requiredGrip: StaticGestureName;
  minDistance: number;
  minSpeed: number;
  minStraightness: number;
}

/** Result payload from the stroke classifier. */
export interface StrokeResult {
  type: DynamicGestureName;
  direction: Direction;
  straightness: number;
  speed: number;
}

/**
 * Classifies the current frame buffer as a Stroke (gated swipe) or null.
 *
 * A Stroke is lateral hand motion that ONLY fires when a specified static grip
 * (e.g. PincerGrip holding a scalpel) is active throughout the entire motion window.
 *
 * The gate check runs `classifyStaticGesture` on every frame in the buffer.
 * If any frame fails the grip check, the stroke is rejected.
 *
 * Thresholds are intentionally lower than Swipe:
 * - Shorter distance (incisions are shorter than swipes)
 * - Slower speed (incisions are controlled, not fast flicks)
 *
 * @param buffer  The current frame buffer
 * @param config  Resolved stroke configuration
 * @param customTemplates  Optional custom templates to pass to the static classifier
 * @returns StrokeResult with direction/straightness/speed, or null
 */
export function classifyStroke(
  buffer: FrameBuffer,
  config: ResolvedStrokeConfig,
  customTemplates?: StaticGestureTemplate[],
): StrokeResult | null {
  const frames = buffer.getFrames();
  if (frames.length < 3) return null;

  // 1. Grip gate: every frame in the buffer must match the required grip
  for (const frame of frames) {
    const grip = classifyStaticGesture(frame.landmarks, customTemplates);
    if (grip !== config.requiredGrip) {
      return null; // gate fails — at least one frame doesn't hold the required grip
    }
  }

  // 2. Trajectory analysis (reuses existing computeTrajectory)
  const trajectory = computeTrajectory(frames);
  if (!trajectory) return null;

  // 3. Apply stroke-specific thresholds (lower than swipe defaults)
  if (trajectory.netDistance < config.minDistance) return null;
  if (trajectory.speed < config.minSpeed) return null;
  if (trajectory.straightness < config.minStraightness) return null;

  // 4. Stroke fires for any direction (not just horizontal like swipe)
  return {
    type: "strokeComplete",
    direction: trajectory.direction,
    straightness: trajectory.straightness,
    speed: trajectory.speed,
  };
}

/** Resolves a StrokeConfig with sensible defaults. */
export function resolveStrokeConfig(config: StrokeConfig): ResolvedStrokeConfig {
  return {
    requiredGrip: config.requiredGrip,
    minDistance: config.minDistance ?? 0.15,
    minSpeed: config.minSpeed ?? 0.4,
    minStraightness: config.minStraightness ?? 0.70,
  };
}
