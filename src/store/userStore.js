import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

/**
 * Small JSON-file user store. Users are identified by (provider, providerId),
 * never by email, so accounts from different providers stay separate.
 *
 * If you wish, just Swap this class for a database-backed implementation later .the rest of the
 * app only uses open(), getById() and upsertFromProfile().
 */
export class UserStore {
  constructor(file, users = []) {
    this.file = file;
    this.users = users;
    this.writeQueue = Promise.resolve();
  }

  static async open(file) {
    try {
      const parsed = JSON.parse(await readFile(file, 'utf8'));
      if (!parsed || !Array.isArray(parsed.users)) {
        throw new Error(`Invalid user store format in ${file}.`);
      }
      return new UserStore(file, parsed.users);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      await mkdir(dirname(file), { recursive: true });
      const store = new UserStore(file, []);
      await store.#persist();
      return store;
    }
  }

  static inMemory() {
    return new UserStore(null, []);
  }

  getById(id) {
    return this.users.find((user) => user.id === id) ?? null;
  }

  async upsertFromProfile({ provider, providerId, email = null, emailVerified = false, name = null, avatarUrl = null }) {
    const now = new Date().toISOString();
    let user = this.users.find((candidate) => candidate.provider === provider && candidate.providerId === providerId);

    if (user) {
      if (email) {
        user.email = email;
        user.emailVerified = emailVerified;
      }
      if (name) user.name = name;
      if (avatarUrl) user.avatarUrl = avatarUrl;
      user.lastLoginAt = now;
      user.updatedAt = now;
    } else {
      user = {
        id: randomUUID(),
        provider,
        providerId,
        email,
        emailVerified,
        name,
        avatarUrl,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: now,
      };
      this.users.push(user);
    }

    await this.#persist();
    return user;
  }

  #persist() {
    if (!this.file) return Promise.resolve();

    const file = this.file;
    const snapshot = `${JSON.stringify({ users: this.users }, null, 2)}\n`;
    const operation = this.writeQueue.then(async () => {
      const temporary = `${file}.${process.pid}.${Date.now()}.tmp`;
      await writeFile(temporary, snapshot);
      await rename(temporary, file);
    });

    // Keep the queue usable after a failed write while still surfacing the error.
    this.writeQueue = operation.catch(() => {});
    return operation;
  }
}
