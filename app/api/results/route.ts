import { translationModelSchema } from '../../../lib/contracts';
import { readSavedRuns } from '../../../lib/store';
import { groupResults } from '../../../lib/results';
import { failure, requireLocal } from '../../../lib/local';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  try { requireLocal(request); } catch { return failure('Local access only', 403); }
  const requestedModel = new URL(request.url).searchParams.get('translationModel');
  const selection = requestedModel === null ? undefined : translationModelSchema.safeParse(requestedModel);
  if (selection && !selection.success) return failure('Unsupported translation model.');
  const runs = await readSavedRuns();
  return Response.json(groupResults(selection?.success ? runs.filter(run => run.settings.translationModel === selection.data) : runs));
}
