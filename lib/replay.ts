import { configurations, metrics, type Metric, type Run, type Variant } from './contracts';
import type { ResultSet } from './results';

// These schedule visual playback only. Raw recorded milliseconds remain the
// measured values; old artifacts without timings use a reveal fallback.
export const translationRevealAt = (variant: Variant) => Math.max(1, variant.translation?.milliseconds ?? 600);
export function judgmentRevealAt(variant: Variant, metric: Metric, phaseEnd = 0) {
  return Math.max(phaseEnd, translationRevealAt(variant)) + metrics.slice(0, metrics.indexOf(metric) + 1).reduce((sum, item) => sum + Math.max(1, variant.judges[item]?.milliseconds ?? 250), 0);
}
function translationPhaseEnd(run: Run) {
  return run.executionProtocol ? Math.max(0, ...run.variants.map(translationRevealAt)) : 0;
}
export function replayDuration(run: Run) {
  return Math.max(0, ...run.variants.map(variant => judgmentRevealAt(variant, 'profile-fit', translationPhaseEnd(run)))) + 800;
}
export function nextReplayId(samples: ResultSet['samples'], current: string) {
  if (!samples.length) return '';
  const index = samples.findIndex(sample => sample.runId === current);
  return samples[(index + 1) % samples.length].runId;
}
export function replayPrefix(samples: ResultSet['samples']) {
  const counts = metrics.map(() => configurations.map(() => ({ passes: 0, valid: 0 })));
  const times = configurations.map(() => ({ milliseconds: 0, count: 0 }));
  for (const sample of samples) {
    sample.scores.forEach((row, metric) => row.forEach((score, lane) => {
      if (score !== null) { counts[metric][lane].valid++; counts[metric][lane].passes += score; }
    }));
    sample.durations.forEach((duration, lane) => { if (duration !== null) { times[lane].count++; times[lane].milliseconds += duration; } });
  }
  return { counts, times };
}
export function revealedRun(run: Run | undefined, elapsed: number): Run | undefined {
  if (!run) return undefined;
  return { ...run, variants: run.variants.map(variant => ({
    ...variant,
    translation: elapsed >= translationRevealAt(variant) ? variant.translation : undefined,
    judges: Object.fromEntries(metrics.filter(metric => elapsed >= judgmentRevealAt(variant, metric, translationPhaseEnd(run))).map(metric => [metric, variant.judges[metric]])),
  })) };
}
