import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { UserStore } from '../src/store/userStore.js';

const baseProfile = {
  provider: 'google',
  providerId: 'g-1',
  email: 'a@example.com',
  emailVerified: true,
  name: 'Alice',
  avatarUrl: null,
};

async function tempFile(t) {
  const dir = await mkdtemp(join(tmpdir(), 'oauth-store-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return join(dir, 'users.json');
}

test('upsertFromProfile creates a user and persists it', async (t) => {
  const file = await tempFile(t);
  const store = await UserStore.open(file);

  const user = await store.upsertFromProfile(baseProfile);
  assert.equal(user.provider, 'google');
  assert.equal(user.providerId, 'g-1');
  assert.ok(user.id);

  const saved = JSON.parse(await readFile(file, 'utf8'));
  assert.equal(saved.users.length, 1);
  assert.equal(saved.users[0].id, user.id);
});

test('upsertFromProfile updates an existing provider identity', async () => {
  const store = UserStore.inMemory();
  const first = await store.upsertFromProfile(baseProfile);
  const second = await store.upsertFromProfile({ ...baseProfile, name: 'Alice Updated', email: 'new@example.com' });

  assert.equal(second.id, first.id);
  assert.equal(second.name, 'Alice Updated');
  assert.equal(second.email, 'new@example.com');
  assert.equal(store.users.length, 1);
});

test('the same email on different providers creates separate users', async () => {
  const store = UserStore.inMemory();
  const google = await store.upsertFromProfile(baseProfile);
  const github = await store.upsertFromProfile({ ...baseProfile, provider: 'github', providerId: 'gh-1' });

  assert.notEqual(google.id, github.id);
  assert.equal(store.users.length, 2);
});

test('getById returns stored users', async () => {
  const store = UserStore.inMemory();
  const user = await store.upsertFromProfile(baseProfile);
  assert.equal(store.getById(user.id), user);
  assert.equal(store.getById('missing'), null);
});

test('open fails loudly on a corrupt store file', async (t) => {
  const file = await tempFile(t);
  await writeFile(file, '{not json');
  await assert.rejects(() => UserStore.open(file));
});
