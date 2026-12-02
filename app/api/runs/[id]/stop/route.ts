import { getRun } from '../../../../../lib/store';
import { requestStop } from '../../../../../lib/control';
import { failure, requireLocal } from '../../../../../lib/local';
export const dynamic = 'force-dynamic';
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try { requireLocal(request); } catch { return failure('Local access only', 403); }
  const { id } = await params;
  try { await getRun(id); } catch { return failure('Run not found', 404); }
  await requestStop(id);
  return Response.json({ stopped: true });
}
