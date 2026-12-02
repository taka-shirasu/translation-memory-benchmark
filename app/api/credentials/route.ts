import { readFile, writeFile, rename } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { z } from 'zod';
import { failure, requireLocal } from '../../../lib/local';
import { credentials } from '../../../lib/providers';

const schema = z.object({ openai: z.string().trim().max(4096), google: z.string().trim().max(4096) }).strict();
const state = globalThis as typeof globalThis & { evalCredentialWrite?: Promise<void> };
export async function POST(request: Request) {
  try { requireLocal(request); } catch { return failure('Local access only', 403); }
  let keys: z.infer<typeof schema>;
  try {
    const text = await request.text();
    if (text.length > 10000) return failure('Invalid key values');
    keys = schema.parse(JSON.parse(text));
    if ([keys.openai, keys.google].some(key => /[\r\n\u0000]/.test(key))) return failure('Keys must be single-line values');
  } catch { return failure('Invalid key values'); }
  const write = async () => {
    const file = path.join(process.cwd(), '.env.local');
    let content = await readFile(file, 'utf8').catch((error: NodeJS.ErrnoException) => { if (error.code === 'ENOENT') return ''; throw error; });
    const values = { OPENAI_API_KEY: keys.openai, GOOGLE_GENERATIVE_AI_API_KEY: keys.google };
    for (const [name, value] of Object.entries(values)) {
      if (!value) continue; // An empty input preserves a configured secret.
      const line = `${name}=${JSON.stringify(value)}`;
      const pattern = new RegExp(`^${name}=.*$`, 'm');
      content = pattern.test(content) ? content.replace(pattern, () => line) : `${content.trimEnd()}\n${line}\n`;
    }
    const temporary = `${file}.${randomUUID()}.tmp`;
    await writeFile(temporary, content, { mode: 0o600 });
    await rename(temporary, file);
    for (const [name, value] of Object.entries(values)) if (value) process.env[name] = value;
  };
  try {
    const pending = (state.evalCredentialWrite || Promise.resolve()).catch(() => {}).then(write);
    state.evalCredentialWrite = pending;
    await pending;
    return Response.json({ credentials: credentials() });
  } catch { return failure('Could not save local credentials', 500); }
}
