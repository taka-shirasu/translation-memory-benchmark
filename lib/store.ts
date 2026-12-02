import { link, mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Run, RunSummary } from './contracts';
const root = () => path.join(process.cwd(), 'runs');
const filename = (id: string) => {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('Invalid run ID');
  return path.join(root(), `${id}.json`);
};
export async function saveRun(run: Run) {
  run.updatedAt = new Date().toISOString();
  await mkdir(root(), { recursive: true, mode: 0o700 });
  const destination = filename(run.id);
  const temporary = `${destination}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(run, null, 2), { mode: 0o600 });
  await rename(temporary, destination);
}
export async function getRun(id: string): Promise<Run> {
  return JSON.parse(await readFile(filename(id), 'utf8'));
}
export async function createRun(run: Run): Promise<Run> {
  await mkdir(root(), { recursive: true, mode: 0o700 });
  const temporary = `${filename(run.id)}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(run, null, 2), { mode: 0o600 });
  try {
    // Atomic create-if-absent. Concurrent tabs receive the same original run.
    await link(temporary, filename(run.id));
    return run;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    return getRun(run.id);
  } finally { await unlink(temporary); }
}
export async function readSavedRuns(): Promise<Run[]> {
  await mkdir(root(), { recursive: true, mode: 0o700 });
  const files = (await readdir(root())).filter(file => /^[0-9a-f-]{36}\.json$/.test(file)).sort().reverse();
  const runs: Run[] = [];
  for (let offset = 0; offset < files.length; offset += 40) {
    runs.push(...await Promise.all(files.slice(offset, offset + 40).map(file => getRun(file.slice(0, -5)))));
  }
  return runs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
export async function listRuns(): Promise<RunSummary[]> {
  const summaries = (await readSavedRuns()).map(run => {
    return { id: run.id, createdAt: run.createdAt, status: run.status, sampleId: run.request.sample.id, completed: run.variants.filter(item => item.status === 'complete').length, total: run.variants.length, reviewed: run.request.sample.reviewed };
  });
  return summaries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
