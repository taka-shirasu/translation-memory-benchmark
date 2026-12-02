import { translationModelSchema } from '../../../lib/contracts';
import { loadMaterials, profileNames } from '../../../lib/materials';
import { credentials, settings } from '../../../lib/providers';
import { failure, requireLocal } from '../../../lib/local';
import { loadDataset } from '../../../lib/dataset';
import { loadProgress } from '../../../lib/progress';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  try { requireLocal(request); } catch { return failure('Local access only', 403); }
  const requestedModel = new URL(request.url).searchParams.get('translationModel');
  const selection = requestedModel === null ? undefined : translationModelSchema.safeParse(requestedModel);
  if (selection && !selection.success) return failure('Unsupported translation model.');
  try {
    const dataset = await loadDataset();
    const materials = await loadMaterials(dataset.profileId);
    const modelSettings = settings(selection?.success ? selection.data : undefined);
    const progress = await loadProgress(dataset.samples, dataset.profileId, modelSettings, materials.profile, materials.prompts);
    return Response.json({ dataset, profileName: profileNames[dataset.profileId], ...materials, progress, credentials: credentials(), settings: modelSettings });
  } catch { return failure('Could not load the local dataset, settings, or prepared memory. Check dataset/samples/ and matching dataset/memory/ files.'); }
}
