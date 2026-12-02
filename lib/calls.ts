import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { CallRecord, Run } from './contracts';
import type { Invoke } from './engine';

const state = globalThis as typeof globalThis & { evalCallPromises?: Map<string, Promise<CallRecord>> };
const inFlight = state.evalCallPromises ??= new Map<string, Promise<CallRecord>>();

// Reserve BEFORE contacting the provider. A crash/timeout never justifies an
// automatic retry: the request may already have been processed and charged.
export function oncePerCall(settings: Run['settings'], invoke: Invoke): Invoke {
  return async options => {
    const modelSettings = options.kind !== 'judge'
      ? { model: settings.translationModel, reasoning: settings.translationReasoning }
      : { model: settings.judgeModel, thinking: settings.judgeThinking };
    const hash = createHash('sha256').update(JSON.stringify({ modelSettings, ...options })).digest('hex');
    const active = inFlight.get(hash);
    if (active) return { ...await active, reused: true };
    const execute = async () => {
      const folder = path.join(process.cwd(), 'runs', 'calls');
      await mkdir(folder, { recursive: true, mode: 0o700 });
      const reservation = path.join(folder, `${hash}.lock`);
      const resultFile = path.join(folder, `${hash}.json`);
      try { await writeFile(reservation, new Date().toISOString(), { flag: 'wx', mode: 0o600 }); }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        try {
          const result: CallRecord = JSON.parse(await readFile(resultFile, 'utf8'));
          return { ...result, reused: true };
        } catch { throw new Error('This call was already attempted. Its outcome needs review; it will not be retried automatically.'); }
      }
      const result = await invoke(options);
      await writeFile(resultFile, JSON.stringify(result), { flag: 'wx', mode: 0o600 });
      return result;
    };
    const pending = execute();
    inFlight.set(hash, pending);
    try { return await pending; } finally { inFlight.delete(hash); }
  };
}
