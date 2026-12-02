import { newRecording } from '../../../lib/recordings';
import { failure, requireLocal } from '../../../lib/local';
export async function POST(request: Request) {
  try { requireLocal(request); } catch { return failure('Local access only', 403); }
  const { mime } = await request.json().catch(() => ({}));
  if (mime !== 'video/webm' && mime !== 'video/mp4') return failure('Unsupported video format');
  return Response.json(await newRecording(mime), { status: 201 });
}
