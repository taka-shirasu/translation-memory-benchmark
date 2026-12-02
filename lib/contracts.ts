import { z } from 'zod';

export const configurations = ['baseline', 'speech-vocabulary', 'translation-glossary', 'short-context', 'full-context', 'preferences', 'real-time-memory', 'all-layers', 'compact-all-layers'] as const;
export const translationModels = ['gpt-4o-mini', 'gpt-6-luna', 'gpt-6.2-astra'] as const;
export const translationModelSchema = z.enum(translationModels);
export type TranslationModel = typeof translationModels[number];
export const translationModelLabels: Record<TranslationModel, string> = { 'gpt-4o-mini': 'GPT-4o mini', 'gpt-6-luna': 'GPT-6 Luna', 'gpt-6.2-astra': 'GPT-6.2 Astra' };
export const metrics = ['contextual-awareness', 'terminology-accuracy', 'profile-fit'] as const;
export type Configuration = typeof configurations[number];
export const memoryConfigurations: readonly Configuration[] = ['real-time-memory', 'all-layers', 'compact-all-layers'];
export type Metric = typeof metrics[number];
export const labels: Record<Configuration | Metric, string> = {
  baseline: 'Baseline', 'speech-vocabulary': 'Speech vocabulary', 'translation-glossary': 'Translation glossary',
  'short-context': 'Short context', 'full-context': 'Full context', preferences: 'Preferences',
  'real-time-memory': 'Real-time memory', 'all-layers': 'All layers', 'compact-all-layers': 'Compact all layers',
  'contextual-awareness': 'Contextual awareness', 'terminology-accuracy': 'Terminology accuracy', 'profile-fit': 'Profile fit',
};
export const sampleSchema = z.object({
  id: z.string().trim().min(1).max(100),
  title: z.string().max(300).optional(),
  datasetRevision: z.string().trim().min(1).max(100).optional(),
  sourceLanguage: z.string().trim().min(1).max(60), targetLanguage: z.string().trim().min(1).max(60),
  transcript: z.string().trim().min(1).max(12000), reference: z.string().trim().min(1).max(12000),
  preparedMemory: z.object({ summary: z.string().trim().min(1).max(400), tokens: z.number().int().min(1).max(50), tokenizer: z.literal('o200k_base'), beforeHash: z.string().regex(/^[a-f0-9]{64}$/), generator: z.literal('local'), model: z.string().min(1), sourceFile: z.string().min(1) }).strict().optional(),
  before: z.array(z.string().max(12000)).max(30), after: z.array(z.string().max(12000)).max(30),
  applicableGlossary: z.array(z.object({ source: z.string().trim().min(1).max(300), target: z.string().trim().min(1).max(300) }).strict()).max(100),
  reviewed: z.boolean(),
}).strict();
export const requestSchema = z.object({
  profileId: z.enum(['demo-listener']),
  sample: sampleSchema,
  configurations: z.array(z.enum(configurations)).min(1).max(configurations.length).refine(items => new Set(items).size === items.length, 'Duplicate configuration'),
  recordingId: z.uuid().optional(),
  translationModel: translationModelSchema.optional(),
}).strict();
export const judgmentSchema = z.object({ score: z.union([z.literal(0), z.literal(1)]), reason: z.string().trim().min(1).max(2000) }).strict();
export type Sample = z.infer<typeof sampleSchema>;
export type RunRequest = z.infer<typeof requestSchema>;
export type Judgment = z.infer<typeof judgmentSchema>;
export type Usage = { inputTokens?: number; outputTokens?: number; totalTokens?: number; inputTokenDetails?: { cacheReadTokens?: number } };
export type CallRecord = { system: string; input: unknown; output?: string; judgment?: Judgment; usage?: Usage; modelId?: string; milliseconds?: number; reused?: boolean; startedAt?: string; completedAt?: string; requestId?: string; error?: string };
export type Variant = { configuration: Configuration; status: 'queued' | 'running' | 'complete' | 'error' | 'stopped'; translationStartedAt?: string; translation?: CallRecord; judges: Partial<Record<Metric, CallRecord>>; error?: string };
export type Run = {
  id: string; createdAt: string; updatedAt: string; request: RunRequest;
  executionProtocol?: 'parallel-translation-then-judges-v1' | 'summarized-memory-then-parallel-translation-then-judges-v2' | 'prepared-codex-memory-then-parallel-translation-then-judges-v3';
  memory?: { status: 'running' | 'complete' | 'error' | 'stopped'; summary?: string; prepared?: Sample['preparedMemory']; call?: CallRecord; error?: string };
  settings: { translationModel: string; translationReasoning: string; judgeModel: string; judgeThinking: string };
  profile: Record<string, string>; prompts: Record<string, string>; promptHash: string;
  variants: Variant[]; status: 'queued' | 'running' | 'complete' | 'partial';
};
export type RunSummary = Pick<Run, 'id' | 'createdAt' | 'status'> & { sampleId: string; completed: number; total: number; reviewed: boolean };
