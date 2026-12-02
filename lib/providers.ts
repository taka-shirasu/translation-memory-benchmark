import { generateText, Output } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { z } from 'zod';
import { judgmentSchema, type Run, type TranslationModel } from './contracts';
import type { Invoke } from './engine';

export function settings(selectedModel?: TranslationModel) {
  const translationModel = selectedModel || process.env.TRANSLATION_MODEL || 'gpt-4o-mini';
  const requestedReasoning = z.enum(['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']).parse(process.env.TRANSLATION_REASONING || 'none');
  // Astra requires at least low; keep the actual effective effort in the snapshot.
  const translationReasoning = translationModel === 'gpt-6.2-astra' && ['none', 'minimal'].includes(requestedReasoning) ? 'low' : requestedReasoning;
  return {
    translationModel,
    translationReasoning,
    judgeModel: process.env.JUDGE_MODEL || 'gpt-6-luna',
    judgeThinking: z.enum(['minimal', 'low', 'medium', 'high', 'xhigh']).parse(process.env.JUDGE_THINKING || 'medium'),
  };
}
export function credentials() {
  return { openai: Boolean(process.env.OPENAI_API_KEY?.trim()), google: Boolean((process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY)?.trim()) };
}
export function makeInvoke(run: Run, providerFetch?: typeof fetch): Invoke {
  const openai = createOpenAI({ apiKey: process.env.OPENAI_API_KEY, fetch: providerFetch });
  const google = createGoogleGenerativeAI({ apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY, fetch: providerFetch });
  return async ({ kind, system, input }) => {
    if (kind !== 'translation' && kind !== 'judge') throw new Error('Only translation and judge API calls are permitted.');
    const started = performance.now();
    const startedAt = new Date().toISOString();
    const isJudge = kind === 'judge';
    const config = run.settings;
    const googleJudge = isJudge && config.judgeModel.startsWith('gemini-');
    const modelId = isJudge ? config.judgeModel : config.translationModel;
    const model = googleJudge ? google(modelId) : openai(modelId);
    const options: Record<string, { [key: string]: string | boolean | null | { thinkingLevel: string } }> = googleJudge
      ? { google: { thinkingConfig: { thinkingLevel: z.enum(['minimal', 'low', 'medium', 'high', 'xhigh']).parse(config.judgeThinking) } } }
      : { openai: { store: false, reasoningSummary: null, ...(/^(gpt-[56]|o[134])/.test(modelId) ? { reasoningEffort: isJudge ? config.judgeThinking : config.translationReasoning } : {}) } };
    const common = { model, system, prompt: typeof input === 'string' ? input : JSON.stringify(input), providerOptions: options, maxRetries: 0, abortSignal: AbortSignal.timeout(90_000) };
    if (isJudge) {
      const result = await generateText({ ...common, output: Output.object({ schema: judgmentSchema }) });
      return { system, input, judgment: result.output, usage: result.usage, modelId: result.response.modelId, milliseconds: Math.round(performance.now() - started), startedAt, completedAt: new Date().toISOString(), requestId: result.response.headers?.['x-request-id'] };
    }
    const result = await generateText(common);
    return { system, input, output: result.text, usage: result.usage, modelId: result.response.modelId, milliseconds: Math.round(performance.now() - started), startedAt, completedAt: new Date().toISOString(), requestId: result.response.headers?.['x-request-id'] };
  };
}
