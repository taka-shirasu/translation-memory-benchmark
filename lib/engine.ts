import { beforeHash } from './prepared-memory';
import { createHash } from 'node:crypto';
import { judgmentSchema, metrics, memoryConfigurations, type CallRecord, type Configuration, type Run, type Sample } from './contracts';

type StopCheck = () => Promise<boolean>;
const neverStop: StopCheck = async () => false;
export type Invoke = (options: { kind: 'translation' | 'judge'; system: string; input: unknown }) => Promise<CallRecord>;
function section(markdown: string, heading: string) {
  const start = markdown.indexOf(`## ${heading}\n`);
  if (start < 0) throw new Error(`Missing ${heading}`);
  const match = markdown.slice(start).match(/```\w*\n([\s\S]*?)\n```/);
  if (!match) throw new Error(`Missing fenced ${heading}`);
  return match[1];
}
export function translationInput(run: Run, configuration: Configuration) {
  if (memoryConfigurations.includes(configuration) && run.memory?.status !== 'complete') throw new Error('A completed memory summary is required before translation.');
  const document = run.prompts[`translation/${configuration}`];
  const values: Record<string, string> = {
    source_language: run.request.sample.sourceLanguage, target_language: run.request.sample.targetLanguage,
    speech_vocabulary: run.profile['speech-vocabulary'], translation_glossary: run.profile.glossary,
    short_context: run.profile['short-context'], full_context: run.profile['full-context'], preferences: run.profile.preferences,
    memory_summary: run.memory?.summary || '(No preceding conversation.)', current_text: run.request.sample.transcript,
  };
  // One substitution pass: sample/profile text cannot introduce new placeholders.
  const fill = (text: string) => text.replace(/{{(\w+)}}/g, (_, key: string) => {
    if (!(key in values)) throw new Error(`Unresolved prompt field: ${key}`);
    return values[key];
  });
  return { system: fill(section(document, 'System prompt')), input: fill(section(document, 'User prompt')) };
}
export function judgeInput(run: Run, metric: typeof metrics[number], output: string) {
  const sample: Sample = run.request.sample;
  const evidence = { sourceLanguage: sample.sourceLanguage, targetLanguage: sample.targetLanguage, before: sample.before, reference: sample.reference, after: sample.after, translation: output };
  const input = metric === 'contextual-awareness' ? { ...evidence, transcript: sample.transcript }
    : metric === 'terminology-accuracy' ? { ...evidence, applicableGlossary: sample.applicableGlossary }
    : { ...evidence, listenerContext: run.profile['full-context'], preferences: run.profile.preferences };
  return { system: `${run.prompts['judges/shared']}\n\n${run.prompts[`judges/${metric}`]}`, input };
}
export function fingerprint(profile: unknown, prompts: unknown) {
  return createHash('sha256').update(JSON.stringify({ profile, prompts })).digest('hex');
}
export async function translateVariant(run: Run, configuration: Configuration, invoke: Invoke, checkpoint: () => Promise<void>, shouldStop: StopCheck = neverStop) {
  const variant = run.variants.find(item => item.configuration === configuration)!;
  if (await shouldStop()) { variant.status = 'stopped'; await checkpoint(); return; }
  variant.status = 'running';
  variant.translationStartedAt = new Date().toISOString();
  await checkpoint();
  let translation: { system: string; input: string } | undefined;
  try {
    translation = translationInput(run, configuration);
    variant.translation = await invoke({ kind: 'translation', ...translation });
    if (!variant.translation.output?.trim()) throw new Error('Empty translation');
  } catch {
    variant.translation = { system: translation?.system ?? '', input: translation?.input ?? '', error: 'Translation request failed. Check provider settings and credentials.' };
    variant.error = variant.translation.error;
    variant.status = 'error';
    await checkpoint();
    return;
  }
  await checkpoint();
}
export async function judgeVariant(run: Run, configuration: Configuration, invoke: Invoke, checkpoint: () => Promise<void>, shouldStop: StopCheck = neverStop) {
  const variant = run.variants.find(item => item.configuration === configuration)!;
  if (!variant.translation?.output || variant.status === 'error' || variant.status === 'stopped') return;
  // Sequential rubric calls within each lane; all translation calls have settled.
  for (const metric of metrics) {
    if (await shouldStop()) { variant.status = 'stopped'; await checkpoint(); return; }
    const evidence = judgeInput(run, metric, variant.translation.output!);
    try {
      const result = await invoke({ kind: 'judge', ...evidence });
      const judgment = judgmentSchema.parse(result.judgment);
      variant.judges[metric] = { ...result, judgment };
    } catch {
      variant.judges[metric] = { ...evidence, error: 'Judge request failed or returned an invalid score. No score recorded.' };
    }
    await checkpoint();
  }
  variant.status = metrics.every(metric => variant.judges[metric]?.judgment) ? 'complete' : 'error';
  await checkpoint();
}

export async function evaluateVariant(run: Run, configuration: Configuration, invoke: Invoke, checkpoint: () => Promise<void>, shouldStop: StopCheck = neverStop) {
  await translateVariant(run, configuration, invoke, checkpoint, shouldStop);
  await judgeVariant(run, configuration, invoke, checkpoint, shouldStop);
}
export async function prepareMemory(run: Run, _invoke: Invoke, checkpoint: () => Promise<void>, shouldStop: StopCheck = neverStop) {
  if (await shouldStop()) { run.memory ??= { status: 'stopped' }; await checkpoint(); return false; }
  if (!run.request.sample.before.some(turn => turn.trim())) {
    run.memory = { status: 'complete', summary: '' };
    await checkpoint();
    return true;
  }
  const prepared = run.request.sample.preparedMemory;
  if (!prepared?.summary.trim() || prepared.summary.length > 400 || !Number.isInteger(prepared.tokens) || prepared.tokens < 1 || prepared.tokens > 50 || prepared.tokenizer !== 'o200k_base' || prepared.beforeHash !== beforeHash(run.request.sample.before)) {
    run.memory = { status: 'error', error: 'Prepared memory is missing or stale. No API summarization or raw-Before fallback is allowed.' };
    await checkpoint();
    return false;
  }
  run.memory = { status: 'complete', summary: prepared.summary, prepared };
  await checkpoint();
  return true;
}
export async function evaluateBatch(run: Run, configurations: Configuration[], invoke: Invoke, checkpoint: () => Promise<void>, shouldStop: StopCheck = neverStop) {
  run.executionProtocol = 'prepared-codex-memory-then-parallel-translation-then-judges-v3';
  if (configurations.some(configuration => memoryConfigurations.includes(configuration))) {
    const ready = await prepareMemory(run, invoke, checkpoint, shouldStop);
    if (!ready || await shouldStop()) {
      for (const configuration of configurations) {
        const variant = run.variants.find(item => item.configuration === configuration)!;
        variant.status = run.memory?.status === 'error' ? 'error' : 'stopped';
        if (variant.status === 'error') variant.error = run.memory?.error || 'Memory preparation was interrupted; review this attempt.';
      }
      await checkpoint();
      return;
    }
  }
  await Promise.all(configurations.map(configuration => translateVariant(run, configuration, invoke, checkpoint, shouldStop)));
  await Promise.all(configurations.map(configuration => judgeVariant(run, configuration, invoke, checkpoint, shouldStop)));
}
