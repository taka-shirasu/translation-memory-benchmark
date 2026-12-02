import { inputDirectory } from './input-directory';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { configurations, metrics } from './contracts';

export const profileNames = { 'demo-listener': 'Workshop coordinator' };
const fields = ['short-context', 'full-context', 'preferences', 'glossary', 'speech-vocabulary'] as const;
export async function loadMaterials(profileId: keyof typeof profileNames) {
  const profile = Object.fromEntries(await Promise.all(fields.map(async field => [field, await readFile(path.join(inputDirectory(), 'profile', profileId, `${field}.md`), 'utf8')])));
  const prompts = Object.fromEntries(await Promise.all([
    (async () => ['memory/summary', await readFile(path.join(process.cwd(), 'prompts', 'history-summary.md'), 'utf8')])(),
    ...configurations.map(async id => [`translation/${id}`, await readFile(path.join(process.cwd(), 'prompts', 'translation', `${id}.md`), 'utf8')]),
    ...['shared', ...metrics].map(async id => [`judges/${id}`, await readFile(path.join(process.cwd(), 'prompts', 'judges', `${id}.md`), 'utf8')]),
  ]));
  return { profile, prompts };
}
