import { hasAttempt, sameSampleModel, sampleModelKey } from '../../../../../lib/model-runs';
import { getRun, saveRun, readSavedRuns } from '../../../../../lib/store';
import { evaluateBatch } from '../../../../../lib/engine';
import { makeInvoke, credentials } from '../../../../../lib/providers';
import { failure, requireLocal } from '../../../../../lib/local';
import { stopRequested } from '../../../../../lib/control';
import { oncePerCall } from '../../../../../lib/calls';
export const dynamic = 'force-dynamic';
export const maxDuration = 400;
// One localhost process owns execution. A duplicate request cannot double-spend.
const state = globalThis as typeof globalThis & { evalRunLocks?: Set<string>; evalSampleLocks?: Set<string> };
const locks = state.evalRunLocks ??= new Set<string>();
const sampleLocks = state.evalSampleLocks ??= new Set<string>();
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try { requireLocal(request); } catch { return failure('Local access only', 403); }
  const { id } = await params;
  if (locks.has(id)) return failure('This run already has an active configuration.', 409);
  locks.add(id);
  let sampleKey: string | undefined;
  try {
    let run;
    try { run = await getRun(id); } catch { return failure('Run not found', 404); }
    const key = sampleModelKey(run);
    if (sampleLocks.has(key)) return failure('This sample already has an active request.', 409);
    sampleLocks.add(key);
    sampleKey = key;
    const previousAttempt = (await readSavedRuns()).find(previous => previous.id !== id && sameSampleModel(previous, run.request.profileId, run.request.sample.id, run.settings.translationModel) && hasAttempt(previous));
    if (previousAttempt) return failure('This sample was already attempted with this translation model. Its saved result is preserved; it will not be run again.', 409);
    const keys = credentials();
    if (!keys.openai || (run.settings.judgeModel.startsWith('gemini-') && !keys.google)) return failure('Provider credentials are missing.');
    // Completed/error configurations are immutable. Resume only unstarted work.
    const variants = run.variants.filter(item => item.status === 'queued');
    if (run.variants.some(item => item.status === 'running')) return failure('An interrupted configuration is still marked running. Its outcome needs review; it will not be retried automatically.', 409);
    if (!variants.length) return Response.json(run);
    run.status = 'running';
    // Independent lanes start together; serialize disk writes so an older
    // checkpoint cannot overwrite a newer one when model calls finish together.
    let writing = Promise.resolve();
    const checkpoint = () => { writing = writing.then(() => saveRun(run)); return writing; };
    const invoke = oncePerCall(run.settings, makeInvoke(run));
    await evaluateBatch(run, variants.map(variant => variant.configuration), invoke, checkpoint, () => stopRequested(id));
    const pending = run.variants.some(item => item.status === 'queued');
    run.status = pending ? 'queued' : run.variants.every(item => item.status === 'complete') ? 'complete' : 'partial';
    await saveRun(run);
    return Response.json(run);
  } finally { locks.delete(id); if (sampleKey) sampleLocks.delete(sampleKey); }
}
