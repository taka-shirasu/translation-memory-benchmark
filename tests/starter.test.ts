import assert from 'node:assert/strict';
import { test } from 'node:test';
import { configurations, metrics, type Run } from '../lib/contracts';
import { loadDataset } from '../lib/dataset';
import { evaluateBatch, fingerprint } from '../lib/engine';
import { loadMaterials } from '../lib/materials';
import { settings } from '../lib/providers';

test('starter reaches all nine translations and three judgments per translation offline', async () => {
  const { profileId, samples: [sample] } = await loadDataset();
  const materials = await loadMaterials(profileId);
  const run: Run = {
    ...materials, id: 'offline', createdAt: '', updatedAt: '', status: 'queued',
    request: { profileId, sample, configurations: [...configurations] },
    settings: settings(), promptHash: fingerprint(materials.profile, materials.prompts),
    variants: configurations.map(configuration => ({ configuration, status: 'queued', judges: {} })),
  };
  await evaluateBatch(run, configurations.slice(), async ({ kind, system, input }) => {
    if (kind === 'judge') return { system, input, judgment: { score: 1, reason: 'Mock judgment' } };
    assert.ok(!JSON.stringify(input).includes(sample.after[0]));
    return { system, input, output: 'Mock translation' };
  }, async () => {});
  for (const variant of run.variants) {
    assert.equal(variant.status, 'complete');
    assert.equal(Object.keys(variant.judges).length, metrics.length);
  }
});
