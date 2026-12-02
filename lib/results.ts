import { measuredTranslationTime } from './timing';
import { configurations, metrics, type Run } from './contracts';

export type ResultSet = {
  id: string; createdAt: string; profileName: string; completed: number;
  counts: { passes: number; valid: number }[][];
  times: { milliseconds: number; count: number }[];
  samples: { runId: string; sampleId: string; translationModel: string; title?: string; status: Run['status']; recordingId?: string; scores: (0 | 1 | null)[][]; durations: (number | null)[] }[];
};
// Read archived snapshots independently of today's prompts, settings or dataset.
// This module deliberately has no provider or execution imports.
export function groupResults(runs: Run[]): ResultSet[] {
  // One saved timeline across batches and experiment revisions. Keep every
  // distinct run, including repeated sample IDs with different saved inputs.
  const unique = new Map<string, Run>();
  for (const run of runs) {
    const previous = unique.get(run.id);
    if (!previous || run.updatedAt >= previous.updatedAt) unique.set(run.id, run);
  }
  const ordered = [...unique.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.request.sample.id.localeCompare(b.request.sample.id) || a.id.localeCompare(b.id));
  const profiles = new Set<string>();
  let group: ResultSet | undefined;
  for (const run of ordered) {
    if (!run.variants.some(variant => variant.translation || Object.keys(variant.judges).length || variant.status === 'error')) continue;
    profiles.add(run.request.profileId);
    if (!group) {
      group = { id: 'all-saved-results', createdAt: run.createdAt, profileName: '', completed: 0, counts: metrics.map(() => configurations.map(() => ({ passes: 0, valid: 0 }))), times: configurations.map(() => ({ milliseconds: 0, count: 0 })), samples: [] };
    }
    if (run.createdAt > group.createdAt) group.createdAt = run.createdAt;
    group.completed += run.status === 'complete' ? 1 : 0;
    group.samples.push({ runId: run.id, sampleId: run.request.sample.id, translationModel: run.settings.translationModel, title: run.request.sample.title, status: run.status, recordingId: run.request.recordingId,
      scores: metrics.map(metric => configurations.map(configuration => run.variants.find(variant => variant.configuration === configuration)?.judges[metric]?.judgment?.score ?? null)),
      durations: configurations.map(configuration => measuredTranslationTime(run.variants.find(variant => variant.configuration === configuration)?.translation) ?? null),
    });
    const counts = group.counts;
    for (const variant of run.variants) {
      const lane = configurations.indexOf(variant.configuration);
      metrics.forEach((metric, index) => {
        const judgment = variant.judges[metric]?.judgment;
        if (judgment) { counts[index][lane].valid++; counts[index][lane].passes += judgment.score; }
      });
      if (measuredTranslationTime(variant.translation) !== undefined) { group.times[lane].count++; group.times[lane].milliseconds += measuredTranslationTime(variant.translation)!; }
    }
  }
  if (!group) return [];
  group.profileName = profiles.size > 1 ? 'All profiles' : 'Workshop coordinator';
  return [group];
}
