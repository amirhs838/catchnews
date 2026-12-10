import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deliverNewsroomPost } from '../src/lib/news/publish-delivery';

const config = { url: 'https://bimenews.example/wp-json/newsroom/v1/post', token: 'test-token-only' };
const accepted = { ok: true, id: 'newsroom-catchnews-7', slug: 'example-nw7', status: 'DRAFT' };

test('requires a valid destination acknowledgement and sends existing auth headers', async () => {
  for (const status of [200, 201]) {
    const fetcher: typeof fetch = async (_url, init) => {
      assert.equal(init?.redirect, 'error');
      assert.equal(new Headers(init?.headers).get('authorization'), `Bearer ${config.token}`);
      assert.equal(new Headers(init?.headers).get('x-newsroom-token'), config.token);
      return Response.json(accepted, { status });
    };
    const result = await deliverNewsroomPost(config, { test: true }, fetcher);
    assert.equal(result.forwarded, true);
    assert.equal(result.destination?.status, 'DRAFT');
  }
});

test('an HTML login page or generic 200 response is not a successful delivery', async () => {
  for (const response of [new Response('<html>login</html>'), Response.json({ ok: true }), Response.json({ ...accepted, ok: false })]) {
    const result = await deliverNewsroomPost(config, {}, async () => response);
    assert.equal(result.forwarded, false);
  }
});

test('destination validation errors are returned to editor', async () => {
  const result = await deliverNewsroomPost(config, {}, async () => Response.json({ error: 'دسته‌بندی نامعتبر است' }, { status: 422 }));
  assert.equal(result.forwarded, false);
  assert.equal(result.forwardStatus, 422);
  assert.match(result.forwardError, /دسته‌بندی نامعتبر/);
});

test('missing configuration, insecure destinations and network failures cannot succeed', async () => {
  let calls = 0;
  const network: typeof fetch = async () => { calls++; throw new Error('do not expose network details'); };
  for (const bad of [{ ...config, url: '' }, { ...config, token: '' }, { ...config, url: 'http://site.example' }, { ...config, url: 'https://user:pass@site.example' }]) {
    assert.equal((await deliverNewsroomPost(bad, {}, network)).forwarded, false);
  }
  assert.equal(calls, 0);
  const failure = await deliverNewsroomPost(config, {}, network);
  assert.equal(failure.forwarded, false);
  assert.equal(failure.forwardError.includes('network details'), false);
});
