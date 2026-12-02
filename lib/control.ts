import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
const filename = (id: string) => {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('Invalid run ID');
  return path.join(process.cwd(), 'runs', `${id}.stop`);
};
// A separate marker avoids overwriting the executor's in-memory checkpoints.
export async function requestStop(id: string) {
  await writeFile(filename(id), new Date().toISOString(), { mode: 0o600 });
}
export async function stopRequested(id: string) {
  try { await readFile(filename(id)); return true; }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false; throw error; }
}
