import type { Run } from './contracts';
// A new translator may evaluate the same sample once. Prompt/judge changes do
// not authorize repeating a paid attempt with the same translation model.
export function sameSampleModel(run: Run, profileId: string, sampleId: string, translationModel: string) {
  return run.request.profileId === profileId && run.request.sample.id === sampleId && run.settings.translationModel === translationModel;
}
export function hasAttempt(run: Run) {
  return Boolean(run.memory || run.variants.some(variant => variant.status !== 'queued' || variant.translation));
}
export function sampleModelKey(run: Run) {
  return JSON.stringify([run.request.profileId, run.request.sample.id, run.settings.translationModel]);
}
