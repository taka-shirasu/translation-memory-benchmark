import { addChunk, downloadRecording, finishRecording } from '../../../../lib/recordings';
import { failure, requireLocal } from '../../../../lib/local';
const state = globalThis as typeof globalThis & { evalVideoLocks?: Set<string> };
const locks = state.evalVideoLocks ??= new Set<string>();
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try { requireLocal(request); } catch { return failure('Local access only', 403); }
  const { id } = await params;
  if (locks.has(id)) return failure('Recording write is busy', 409);
  locks.add(id);
  try {
    const index = Number(new URL(request.url).searchParams.get('index'));
    if (!Number.isSafeInteger(index) || index < 0) return failure('Invalid chunk');
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (!bytes.length || bytes.length > 8_000_000) return failure('Chunk exceeds the size limit');
    await addChunk(id, index, bytes);
    return Response.json({ saved: true });
  } catch { return failure('Could not save recording chunk'); }
  finally { locks.delete(id); }
}
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try { requireLocal(request); } catch { return failure('Local access only', 403); }
  try { await finishRecording((await params).id); return Response.json({ saved: true }); } catch { return failure('Recording not found', 404); }
}
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try { requireLocal(request); } catch { return failure('Local access only', 403); }
  try { return await downloadRecording((await params).id); } catch { return failure('Recording not found', 404); }
}
