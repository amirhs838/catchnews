import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createConnectionTestHandler } from '../src/lib/news/connection-test';

const token = 'isolated-test-token-never-used-on-a-server';
const body = { url: 'https://bimenews.com/api/newsroom/import', token };
const request = (value: unknown = body) => new Request('https://panel.example/api/newsroom/publish-config/test', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value),
});

test('both supported endpoints send ping only and return successful connection', async () => {
  for (const url of [body.url, 'https://bimenews.com/wp-json/newsroom/v1/post']) {
    const handler = createConnectionTestHandler(async (target, init) => {
      assert.equal(target, url);
      assert.equal(init?.redirect, 'manual');
      assert.deepEqual(JSON.parse(String(init?.body)), { ping: true, type: 'connection_test' });
      assert.equal(new Headers(init?.headers).get('authorization'), `Bearer ${token}`);
      return Response.json({ ok: true, pong: true, mode: 'draft' });
    });
    const response = await handler(request({ ...body, url }));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).ok, true);
  }
});

test('503 and 401 explain configuration versus token mismatch', async () => {
  for (const status of [503, 401]) {
    const result = await (await createConnectionTestHandler(async () => Response.json({ ok: false }, { status }))(request())).json();
    assert.equal(result.ok, false);
    assert.equal(result.httpStatus, status);
    assert.match(result.error, /NEWSROOM_PUBLISH_TOKEN/);
  }
});

test('HTML 404 or login page produces readable errors without echoing HTML or tokens', async () => {
  for (const status of [404, 200]) {
    const response = await createConnectionTestHandler(async () => new Response(`<!DOCTYPE html><p>${token}</p>`, { status }))(request());
    const result = await response.json();
    assert.equal(result.ok, false);
    assert.equal(result.httpStatus, status);
    assert.equal(JSON.stringify(result).includes(token), false);
    assert.equal(result.error.includes('Unexpected token'), false);
  }
});

test('arbitrary destinations, credentials, query strings and missing tokens never trigger a request', async () => {
  let called = false;
  const handler = createConnectionTestHandler(async () => { called = true; throw new Error('unexpected'); });
  for (const url of ['http://127.0.0.1/', 'https://evil.example/', body.url + '?redirect=x', 'https://user:pass@bimenews.com/api/newsroom/import']) {
    assert.equal((await handler(request({ url, token }))).status, 400);
  }
  assert.equal((await handler(request({ ...body, token: '' }))).status, 400);
  assert.equal((await handler(request(null))).status, 400);
  assert.equal((await handler(request({ ...body, extra: 'x'.repeat(8192) }))).status, 400);
  assert.equal(called, false);
});

test('redirects and a generic success response do not pass the ping test', async () => {
  for (const response of [new Response(null, { status: 302, headers: { Location: 'https://evil.example' } }), Response.json({ ok: true })]) {
    const result = await (await createConnectionTestHandler(async () => response)(request())).json();
    assert.equal(result.ok, false);
  }
});

test('network failures return JSON without exposing fetch errors', async () => {
  const handler = createConnectionTestHandler(async () => { throw new Error(token); });
  const response = await handler(request());
  assert.equal(response.status, 502);
  assert.equal((await response.text()).includes(token), false);
});
