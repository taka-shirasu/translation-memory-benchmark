import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { POST as saveCredentials } from '../app/api/credentials/route';
import { addChunk, downloadRecording, finishRecording, newRecording } from '../lib/recordings';

test('local keys persist privately, stay out of responses, and empty inputs preserve existing values', async () => {
  const originalDirectory = process.cwd();
  const originalOpenai = process.env.OPENAI_API_KEY;
  const originalGoogle = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  const directory = await mkdtemp(path.join(tmpdir(), 'eval-credential-test-'));
  try {
    process.chdir(directory);
    await writeFile('.env.local', 'UNRELATED_SETTING=preserve-me\n', { mode: 0o600 });
    const response = await saveCredentials(new Request('http://localhost:3001/api/credentials', {
      method: 'POST', headers: { origin: 'http://127.0.0.1:3001', 'Content-Type': 'application/json' },
      body: JSON.stringify({ openai: 'fake-openai-test-value', google: 'fake-google-test-value' }),
    }));
    assert.equal(response.status, 200);
    const result = await response.text();
    assert.ok(!result.includes('fake-'));
    assert.deepEqual(JSON.parse(result), { credentials: { openai: true, google: true } });
    const file = await readFile('.env.local', 'utf8');
    assert.ok(file.includes('UNRELATED_SETTING=preserve-me'));
    assert.ok(file.includes('fake-openai-test-value'));
    assert.equal((await stat('.env.local')).mode & 0o777, 0o600);
    await saveCredentials(new Request('http://127.0.0.1:3001/api/credentials', { method: 'POST', body: JSON.stringify({ openai: '', google: '' }) }));
    assert.equal(await readFile('.env.local', 'utf8'), file);
    const invalid = await saveCredentials(new Request('http://127.0.0.1:3001/api/credentials', { method: 'POST', body: JSON.stringify({ openai: 'key\nUNRELATED=bad', google: '' }) }));
    assert.equal(invalid.status, 400);
    assert.equal(await readFile('.env.local', 'utf8'), file);
  } finally {
    process.chdir(originalDirectory);
    if (originalOpenai === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = originalOpenai;
    if (originalGoogle === undefined) delete process.env.GOOGLE_GENERATIVE_AI_API_KEY; else process.env.GOOGLE_GENERATIVE_AI_API_KEY = originalGoogle;
    await rm(directory, { recursive: true });
  }
});

test('video chunks preserve order and download; finalized recordings reject more chunks', async () => {
  const originalDirectory = process.cwd();
  const directory = await mkdtemp(path.join(tmpdir(), 'eval-recording-test-'));
  try {
    process.chdir(directory);
    const recording = await newRecording('video/webm');
    await assert.rejects(addChunk(recording.id, 1, Buffer.from('out-of-order')));
    await addChunk(recording.id, 0, Buffer.from('chunk-one'));
    await addChunk(recording.id, 1, Buffer.from('chunk-two'));
    await finishRecording(recording.id);
    await assert.rejects(addChunk(recording.id, 2, Buffer.from('late')));
    const response = await downloadRecording(recording.id);
    assert.equal(response.headers.get('Content-Type'), 'video/webm');
    assert.equal(await response.text(), 'chunk-onechunk-two');
  } finally {
    process.chdir(originalDirectory);
    await rm(directory, { recursive: true });
  }
});
