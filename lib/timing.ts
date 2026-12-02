import type { CallRecord } from './contracts';
// Persisted reuse keeps the original evidence, but is not a new latency observation.
export function measuredTranslationTime(call?: CallRecord): number | undefined {
  return call?.output && !call.reused ? call.milliseconds : undefined;
}
