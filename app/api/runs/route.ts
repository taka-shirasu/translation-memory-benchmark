import { hasAttempt, sameSampleModel } from '../../../lib/model-runs';
import { loadPreparedMemory } from '../../../lib/prepared-memory';
import { memoryConfigurations, requestSchema, type Run } from '../../../lib/contracts';
import { fingerprint } from '../../../lib/engine';
import { loadMaterials } from '../../../lib/materials';
import { credentials, settings } from '../../../lib/providers';
import { createRun, listRuns, readSavedRuns } from '../../../lib/store';
import { executionId } from '../../../lib/identity';
import { failure, requireLocal } from '../../../lib/local';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  try { requireLocal(request); } catch { return failure('Local access only', 403); }
  return Response.json(await listRuns());
}
export async function POST(request: Request) {
  try { requireLocal(request); } catch { return failure('Local access only', 403); }
  const text = await request.text();
  if (text.length > 200_000) return failure('Sample exceeds the 200 KB limit');
  let payload;
  try { payload = requestSchema.parse(JSON.parse(text)); } catch { return failure('Invalid sample. Check required fields, glossary pairs, and configurations.'); }
  if (payload.configurations.some(configuration => memoryConfigurations.includes(configuration)) && payload.sample.before.some(turn => turn.trim())) {
    try { payload.sample.preparedMemory = await loadPreparedMemory(payload.sample); }
    catch { return failure('Prepared memory is missing or stale. Prepare the Before summary locally before starting.'); }
  }
  const keys = credentials();
  const materials = await loadMaterials(payload.profileId);
  const modelSettings = settings(payload.translationModel);
  if (!keys.openai || (modelSettings.judgeModel.startsWith('gemini-') && !keys.google)) return failure('Add the required provider API key in the local API keys section.');
  const now = new Date().toISOString();
  const run: Run = {
    id: executionId(payload, modelSettings, materials.profile, materials.prompts), createdAt: now, updatedAt: now, request: payload, settings: modelSettings, ...materials,
    promptHash: fingerprint(materials.profile, materials.prompts),
    variants: payload.configurations.map(configuration => ({ configuration, status: 'queued', judges: {} })), status: 'queued',
  };
  const attempted = (await readSavedRuns()).find(previous => sameSampleModel(previous, payload.profileId, payload.sample.id, modelSettings.translationModel) && hasAttempt(previous));
  if (attempted) return Response.json(attempted);
  const saved = await createRun(run);
  return Response.json(saved, { status: saved === run ? 201 : 200 });
}
