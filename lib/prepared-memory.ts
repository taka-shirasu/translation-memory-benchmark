import { inputDirectory } from './input-directory';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Sample } from './contracts';
export const beforeHash = (before: string[]) => createHash('sha256').update(JSON.stringify(before)).digest('hex');
export function parsePreparedMemory(document: string, sample: Pick<Sample, 'id' | 'before'>): NonNullable<Sample['preparedMemory']> {
  const field = (name: string) => {
    const prefix = `- ${name}: `;
    return document.split('\n').find(line => line.startsWith(prefix))?.slice(prefix.length).trim();
  };
  const summary = document.split(/^## Summary\s*$/m)[1]?.trim();
  const hash = field('Before SHA-256');
  if (!document.startsWith(`# ${sample.id} —`)) throw new Error(`Wrong prepared memory ID for ${sample.id}`);
  if (hash !== beforeHash(sample.before)) throw new Error(`Stale prepared memory for ${sample.id}`);
  if (!summary || summary.length > 400) throw new Error(`Missing or oversized prepared memory for ${sample.id}`);
  if (field('Summary SHA-256') !== createHash('sha256').update(summary).digest('hex')) throw new Error(`Changed prepared summary for ${sample.id}`);
  if (!field('Model')) throw new Error(`Missing summary provenance for ${sample.id}`);
  const tokens = Number(field('Tokens (o200k_base)'));
  if (!Number.isInteger(tokens) || tokens < 1 || tokens > 50) throw new Error(`Invalid desktop token budget for ${sample.id}`);
  if (field('Generator') !== 'prepared locally') throw new Error(`Invalid summary provenance for ${sample.id}`);
  return { summary, tokens, tokenizer: 'o200k_base', beforeHash: hash, generator: 'local', model: field('Model') || 'unspecified', sourceFile: `dataset/memory/${sample.id}.md` };
}
export async function loadPreparedMemory(sample: Sample) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(sample.id)) throw new Error('Invalid prepared memory sample ID');
  return parsePreparedMemory(await readFile(path.join(inputDirectory(), 'dataset', 'memory', `${sample.id}.md`), 'utf8'), sample);
}
