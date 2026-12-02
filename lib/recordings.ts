import { appendFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { Readable } from 'node:stream';

type Recording = { id: string; mime: 'video/webm' | 'video/mp4'; next: number; createdAt: string; finishedAt?: string };
const folder = () => path.join(process.cwd(), 'runs', 'recordings');
const base = (id: string) => {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('Invalid recording ID');
  return path.join(folder(), id);
};
async function manifest(recording: Recording) {
  const file = `${base(recording.id)}.json`;
  const temporary = `${file}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(recording), { mode: 0o600 });
  await rename(temporary, file);
}
async function read(id: string): Promise<Recording> { return JSON.parse(await readFile(`${base(id)}.json`, 'utf8')); }
export async function newRecording(mime: Recording['mime']) {
  await mkdir(folder(), { recursive: true, mode: 0o700 });
  const recording: Recording = { id: randomUUID(), mime, next: 0, createdAt: new Date().toISOString() };
  await manifest(recording);
  return recording;
}
export async function addChunk(id: string, index: number, bytes: Uint8Array) {
  const recording = await read(id);
  if (recording.finishedAt || recording.next !== index) throw new Error('Unexpected chunk');
  await appendFile(`${base(id)}.${recording.mime === 'video/webm' ? 'webm' : 'mp4'}`, bytes, { mode: 0o600 });
  recording.next++;
  await manifest(recording);
}
export async function finishRecording(id: string) {
  const recording = await read(id);
  recording.finishedAt = new Date().toISOString();
  await manifest(recording);
}
export async function downloadRecording(id: string) {
  const recording = await read(id);
  if (!recording.next) throw new Error('No recording data');
  const extension = recording.mime === 'video/webm' ? 'webm' : 'mp4';
  const body = Readable.toWeb(createReadStream(`${base(id)}.${extension}`)) as ReadableStream<Uint8Array>;
  return new Response(body, { headers: { 'Content-Type': recording.mime, 'Content-Disposition': `attachment; filename="eval-${id}.${extension}"`, 'Cache-Control': 'no-store' } });
}
