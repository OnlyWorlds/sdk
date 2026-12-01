// The feed on an account token: changes and changesHead name the client's world, with the Bearer token.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OwV2Client } from '../dist/index.js';

function fake(body, headers = {}) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init });
    return { ok: true, status: 200, headers: new Headers(headers), async text() { return JSON.stringify(body); }, async json() { return body; } };
  };
  return { fetch, calls };
}

const page = { changes: [], cursor: 7, has_more: false, head: 7 };

test('changes on an account token with world: GET /changes/?...&world=<id>, the Bearer, no API-Key or API-Pin', async () => {
  const f = fake(page);
  const c = new OwV2Client({ apiKey: 'ow_a_acct', world: 'w 1', fetch: f.fetch });
  const got = await c.changes({ since: '3' });
  assert.equal(got.cursor, '7');
  assert.equal(f.calls.length, 1);
  const u = new URL(f.calls[0].url);
  assert.equal(u.pathname, '/api/v2/changes/');
  assert.equal(u.searchParams.get('world'), 'w 1');
  assert.equal(u.searchParams.get('since'), '3');
  assert.deepEqual(Object.keys(f.calls[0].init.headers), ['Authorization']);
  assert.equal(f.calls[0].init.headers.Authorization, 'Bearer ow_a_acct');
});

test('changesHead on an account token with world: head=true and world=<id>, the Bearer', async () => {
  const f = fake({ head: 7, cursor: 7 }, { ETag: 'W/"h7"' });
  const c = new OwV2Client({ apiKey: 'ow_a_acct', world: 'w1', fetch: f.fetch });
  const got = await c.changesHead();
  assert.deepEqual([got.head, got.cursor, got.unchanged], [7, '7', false]);
  const u = new URL(f.calls[0].url);
  assert.deepEqual([u.searchParams.get('head'), u.searchParams.get('world')], ['true', 'w1']);
  assert.equal(f.calls[0].init.headers.Authorization, 'Bearer ow_a_acct');
});

test('changes and changesHead on an account token without world: a TypeError before anything is sent', async () => {
  const f = fake(page);
  const c = new OwV2Client({ apiKey: 'ow_a_acct', fetch: f.fetch });
  await assert.rejects(c.changes(), (e) => e instanceof TypeError && /world/.test(e.message));
  await assert.rejects(c.changesHead(), (e) => e instanceof TypeError && /world/.test(e.message));
  assert.equal(f.calls.length, 0);
});

test('changes on a world key: unchanged, the key and no world=', async () => {
  const f = fake(page);
  const c = new OwV2Client({ apiKey: 'ow_r_test', fetch: f.fetch });
  await c.changes();
  const u = new URL(f.calls[0].url);
  assert.equal(u.searchParams.get('world'), null);
  assert.deepEqual(Object.keys(f.calls[0].init.headers), ['API-Key']);
});
