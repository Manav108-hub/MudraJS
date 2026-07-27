import { SDKEventMap } from "../types";

/**
 * Minimal typed event emitter — no external dependencies.
 *
 * Modeled after Node's EventEmitter / DOM EventTarget, but type-safe:
 * the compiler enforces that event names match SDKEventMap keys and
 * callbacks match the corresponding signatures.
 */
export class EventEmitter {
  private listeners: {
    [K in keyof SDKEventMap]?: Set<SDKEventMap[K]>;
  } = {};

  /**
   * Subscribe to an event. Returns `this` for chaining.
   *
   * ```ts
   * sdk.on('OpenPalm', (e) => console.log(e.gesture));
   * ```
   */
  on<K extends keyof SDKEventMap>(event: K, callback: SDKEventMap[K]): this {
    if (!this.listeners[event]) {
      this.listeners[event] = new Set() as any;
    }
    (this.listeners[event] as Set<SDKEventMap[K]>).add(callback);
    return this;
  }

  /**
   * Unsubscribe a previously registered callback.
   * If the callback was never registered, this is a silent no-op.
   */
  off<K extends keyof SDKEventMap>(event: K, callback: SDKEventMap[K]): this {
    (this.listeners[event] as Set<SDKEventMap[K]> | undefined)?.delete(callback);
    return this;
  }

  /**
   * Emit an event, calling all registered listeners with the provided args.
   * Listeners are called synchronously in registration order.
   */
  protected emit<K extends keyof SDKEventMap>(
    event: K,
    ...args: Parameters<SDKEventMap[K]>
  ): void {
    const set = this.listeners[event] as Set<SDKEventMap[K]> | undefined;
    if (!set) return;
    for (const cb of set) {
      try {
        // Each listener signature matches Parameters<SDKEventMap[K]>, so this is safe.
        (cb as (...a: Parameters<SDKEventMap[K]>) => void)(...args);
      } catch (err) {
        console.error(`[MudraSDK] Listener error on "${String(event)}":`, err);
      }
    }
  }

  /** Remove all listeners for a specific event, or all events if none specified. */
  removeAllListeners(event?: keyof SDKEventMap): void {
    if (event) {
      delete this.listeners[event];
    } else {
      this.listeners = {};
    }
  }
}
