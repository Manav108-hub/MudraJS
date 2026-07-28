/**
 * Cooldown state manager for dynamic gesture engines.
 */
export class DynamicGestureStateMachine {
  private lastFiredTimestamp = 0;

  constructor(private cooldownMs: number = 700) {}

  canFire(now: number): boolean {
    return now - this.lastFiredTimestamp >= this.cooldownMs;
  }

  markFired(now: number): void {
    this.lastFiredTimestamp = now;
  }

  reset(): void {
    this.lastFiredTimestamp = 0;
  }
}
