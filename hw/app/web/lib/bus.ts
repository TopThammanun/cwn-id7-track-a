import { EventEmitter } from "node:events";

// One emitter per Node process, shared by the Dispatcher (instrumentation bundle) and route handlers.
const g = globalThis as unknown as { __hwBus?: EventEmitter; __hwGeneration?: number };

export function bus(): EventEmitter {
  if (!g.__hwBus) {
    g.__hwBus = new EventEmitter();
    g.__hwBus.setMaxListeners(1000);
  }
  return g.__hwBus;
}

/** Bumped by /api/test/reset so in-flight work from before the reset cannot touch telemetry. */
export function generation(): number {
  return g.__hwGeneration ?? 0;
}

export function bumpGeneration(): number {
  g.__hwGeneration = generation() + 1;
  return g.__hwGeneration;
}
