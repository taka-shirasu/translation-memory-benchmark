import { measuredTranslationTime } from './timing';
import { hasAttempt } from './model-runs';
import { configurations, metrics, type Run, type Sample } from './contracts';
import { readSavedRuns } from './store';
export async function loadProgress(samples: Sample[], profileId: 'demo-listener', settings: Run['settings'], _profile: Run['profile'], _prompts: Run['prompts']) {
  const counts = metrics.map(() => configurations.map(() => ({ passes: 0, valid: 0 })));
  const times = configurations.map(() => ({ milliseconds: 0, count: 0 }));
  const completedIds: string[] = [];
  const blockedIds: string[] = [];
  const sampleIds = new Set(samples.map(sample => sample.id));
  // Restore this translator's observations even if prompts/configurations have
  // since changed. Another translator always gets its own independent first pass.
  const saved = (await readSavedRuns()).filter(run => run.request.profileId === profileId && run.settings.translationModel === settings.translationModel && sampleIds.has(run.request.sample.id) && hasAttempt(run));
  const bySample = new Map<string, Run>();
  for (const run of saved) {
    const previous = bySample.get(run.request.sample.id);
    if (!previous || (previous.status !== 'complete' && run.status === 'complete')) bySample.set(run.request.sample.id, run);
  }
  for (const sample of samples) {
    const run = bySample.get(sample.id);
    if (!run) continue;
    if (run.status === 'complete') completedIds.push(sample.id);
    else blockedIds.push(sample.id);
    for (const variant of run.variants) {
      const lane = configurations.indexOf(variant.configuration);
      // Historical lanes removed/renamed later have no current score column.
      if (lane < 0) continue;
      metrics.forEach((metric, index) => {
        const judgment = variant.judges[metric]?.judgment;
        if (judgment) { counts[index][lane].valid++; counts[index][lane].passes += judgment.score; }
      });
      const duration = measuredTranslationTime(variant.translation);
      if (duration !== undefined) { times[lane].count++; times[lane].milliseconds += duration; }
    }
  }
  return { completedIds, blockedIds, counts, times };
}
