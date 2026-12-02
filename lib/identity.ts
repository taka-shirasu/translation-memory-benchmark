import { createHash } from 'node:crypto';
import type { Run, RunRequest } from './contracts';
export function executionId(request: RunRequest, settings: Run['settings'], profile: Run['profile'], prompts: Run['prompts']) {
  const hash = createHash('sha256').update(JSON.stringify({
    profileId: request.profileId, sample: request.sample,
    configurations: [...request.configurations].sort(), settings, profile, prompts,
  })).digest('hex');
  // Deterministic UUID-shaped identifier; recording ID is deliberately excluded.
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}
