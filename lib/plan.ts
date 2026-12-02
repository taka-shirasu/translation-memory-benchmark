import type { Sample } from './contracts';
export function nextSamples(samples: Sample[], completed: string[], blocked: string[], limit: number) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 10000) throw new Error('Choose a whole sample count between 1 and 10,000.');
  const excluded = new Set([...completed, ...blocked]);
  return samples.filter(sample => !excluded.has(sample.id)).slice(0, limit);
}
