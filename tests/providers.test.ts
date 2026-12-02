import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeInvoke } from '../lib/providers';
import type { Run } from '../lib/contracts';

// All provider calls in this test file use a mock transport.
process.env.OPENAI_API_KEY = 'offline-test-only';

test('Luna judging uses OpenAI Responses with medium reasoning and structured scores', async () => {
  const original = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-key-not-a-real-credential';
  let called = false;
  const mockFetch: typeof fetch = async (url, options) => {
    called = true;
    assert.equal(String(url), 'https://api.openai.com/v1/responses');
    const body = JSON.parse(String(options?.body));
    assert.equal(body.model, 'gpt-6-luna');
    assert.equal(body.reasoning.effort, 'medium');
    assert.equal(body.store, false);
    assert.equal(body.text.format.type, 'json_schema');
    return new Response(JSON.stringify({
      id: 'resp_test', object: 'response', created_at: 0, model: 'gpt-6-luna', status: 'completed',
      output: [{ type: 'message', id: 'msg_test', status: 'completed', role: 'assistant', content: [{ type: 'output_text', text: '{"score":1,"reason":"Meaning is preserved."}', annotations: [] }] }],
      usage: { input_tokens: 100, output_tokens: 40, total_tokens: 140, input_tokens_details: { cached_tokens: 0 }, output_tokens_details: { reasoning_tokens: 10 } },
    }), { headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const run = { settings: { translationModel: 'gpt-4o-mini', translationReasoning: 'none', judgeModel: 'gpt-6-luna', judgeThinking: 'medium' } } as Run;
    const result = await makeInvoke(run, mockFetch)({ kind: 'judge', system: 'Score this translation.', input: { translation: 'Test' } });
    assert.equal(called, true);
    assert.deepEqual(result.judgment, { score: 1, reason: 'Meaning is preserved.' });
    assert.equal(result.modelId, 'gpt-6-luna');
  } finally {
    if (original === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = original;
  }
});

test('translator uses 4o-mini without reasoning and records tokens, request ID and wall time', async () => {
  const mockFetch: typeof fetch = async (_url, options) => {
    const body = JSON.parse(String(options?.body));
    assert.equal(body.model, 'gpt-4o-mini');
    assert.equal(body.reasoning, undefined);
    assert.equal(body.store, false);
    return new Response(JSON.stringify({
      id: 'resp_translation', object: 'response', created_at: 0, model: 'gpt-4o-mini-2024-07-18', status: 'completed',
      output: [{ type: 'message', id: 'msg_test', status: 'completed', role: 'assistant', content: [{ type: 'output_text', text: '訳', annotations: [] }] }],
      usage: { input_tokens: 90, output_tokens: 5, total_tokens: 95, input_tokens_details: { cached_tokens: 0 } },
    }), { headers: { 'Content-Type': 'application/json', 'x-request-id': 'request-offline-fixture' } });
  };
  const run = { settings: { translationModel: 'gpt-4o-mini', translationReasoning: 'none', judgeModel: 'gpt-6-luna', judgeThinking: 'medium' } } as Run;
  for (const kind of ['translation'] as const) {
  const result = await makeInvoke(run, mockFetch)({ kind, system: 'Translate', input: 'Hello' });
  assert.equal(result.output, '訳');
  assert.equal(result.usage?.inputTokens, 90);
  assert.equal(result.requestId, 'request-offline-fixture');
  assert.ok(result.startedAt && result.completedAt);
  assert.ok(result.milliseconds! >= 0);
  }
});

test('provider adapter rejects API memory summarization at runtime', async () => {
  let called = false;
  const run = { settings: { translationModel: 'gpt-4o-mini', translationReasoning: 'none', judgeModel: 'gpt-6-luna', judgeThinking: 'medium' } } as Run;
  await assert.rejects(makeInvoke(run, async () => { called = true; throw new Error('Unexpected HTTP'); })({ kind: 'memory' as never, system: 'Summarize', input: 'Before' }), /Only translation and judge/);
  assert.equal(called, false);
});

test('Luna translation uses the selected model and translation reasoning independently of judging', async () => {
  const mockFetch: typeof fetch = async (_url, options) => {
    const body = JSON.parse(String(options?.body));
    assert.equal(body.model, 'gpt-6-luna');
    assert.equal(body.reasoning.effort, 'none');
    assert.notEqual(body.text?.format?.type, 'json_schema');
    return new Response(JSON.stringify({ id: 'resp_luna_translation', object: 'response', created_at: 0, model: 'gpt-6-luna', status: 'completed', output: [{ type: 'message', id: 'msg_test', status: 'completed', role: 'assistant', content: [{ type: 'output_text', text: 'こんにちは', annotations: [] }] }], usage: { input_tokens: 20, output_tokens: 3, total_tokens: 23 } }), { headers: { 'Content-Type': 'application/json' } });
  };
  const run = { settings: { translationModel: 'gpt-6-luna', translationReasoning: 'none', judgeModel: 'gpt-6-luna', judgeThinking: 'medium' } } as Run;
  const result = await makeInvoke(run, mockFetch)({ kind: 'translation', system: 'Translate', input: 'Hello' });
  assert.equal(result.output, 'こんにちは'); assert.equal(result.modelId, 'gpt-6-luna');
  assert.equal(result.judgment, undefined);
});

test('Astra resolves unsupported none/minimal reasoning to low and retains explicit supported efforts', () => {
  const { settings } = require('../lib/providers');
  const original = process.env.TRANSLATION_REASONING;
  try {
    for (const [requested, effective] of [[undefined, 'low'], ['none', 'low'], ['minimal', 'low'], ['medium', 'medium']] as const) {
      if (requested === undefined) delete process.env.TRANSLATION_REASONING; else process.env.TRANSLATION_REASONING = requested;
      assert.equal(settings('gpt-6.2-astra').translationReasoning, effective);
    }
    delete process.env.TRANSLATION_REASONING;
    assert.equal(settings('gpt-6-luna').translationReasoning, 'none');
  } finally { if (original === undefined) delete process.env.TRANSLATION_REASONING; else process.env.TRANSLATION_REASONING = original; }
});
test('Astra translation sends low reasoning and leaves Luna judges on medium', async () => {
  const mockFetch: typeof fetch = async (_url, options) => {
    const body = JSON.parse(String(options?.body));
    assert.equal(body.model, 'gpt-6.2-astra'); assert.equal(body.reasoning.effort, 'low');
    assert.equal(body.store, false); assert.notEqual(body.text?.format?.type, 'json_schema');
    return new Response(JSON.stringify({ id: 'resp_astra_translation', object: 'response', created_at: 0, model: 'gpt-6.2-astra', status: 'completed', output: [{ type: 'message', id: 'msg_test', status: 'completed', role: 'assistant', content: [{ type: 'output_text', text: 'こんにちは', annotations: [] }] }], usage: { input_tokens: 20, output_tokens: 10, total_tokens: 30 } }), { headers: { 'Content-Type': 'application/json' } });
  };
  const run = { settings: { translationModel: 'gpt-6.2-astra', translationReasoning: 'low', judgeModel: 'gpt-6-luna', judgeThinking: 'medium' } } as Run;
  const result = await makeInvoke(run, mockFetch)({ kind: 'translation', system: 'Translate', input: 'Hello' });
  assert.equal(result.output, 'こんにちは'); assert.equal(result.modelId, 'gpt-6.2-astra');
  assert.equal(run.settings.judgeThinking, 'medium');
});
