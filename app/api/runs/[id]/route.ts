import { getRun } from '../../../../lib/store';
import { failure, requireLocal } from '../../../../lib/local';
export const dynamic = 'force-dynamic';
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try { requireLocal(request); } catch { return failure('Local access only', 403); }
  try { return Response.json(await getRun((await params).id)); } catch { return failure('Run not found', 404); }
}
