// node:sqlite is a Node built-in. We pull it via `process.getBuiltinModule`
// instead of a top-level `import` because vitest's bundled Vite 5 resolver
// strips the `node:` prefix during transform and then fails to load 'sqlite'.
// `import type` is erased by esbuild, so the types come through cleanly.
import type { DatabaseSync as DatabaseSyncCtor } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import type { DrillRecipe } from '../src/types/recipe';
import type { Folder } from '../src/types/folder';
import type { Attempt } from '../src/types/attempt';

const sqlite = (
  process as unknown as {
    getBuiltinModule: (id: string) => typeof import('node:sqlite');
  }
).getBuiltinModule('node:sqlite');
const { DatabaseSync } = sqlite;
type DatabaseSync = InstanceType<typeof DatabaseSyncCtor>;

export interface StreakRecord {
  currentStreak: number;
  lastPracticeDay: string;
}

export interface User {
  id: string;
  email: string;
  username: string;
  passwordHash: string;
  createdAt: number;
}

export class UniqueConstraintError extends Error {
  field: 'email' | 'username';
  constructor(field: 'email' | 'username') {
    super(`unique_constraint:${field}`);
    this.name = 'UniqueConstraintError';
    this.field = field;
  }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expires_at ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS recipes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT,
  tonic TEXT NOT NULL,
  mode TEXT NOT NULL,
  length INTEGER NOT NULL,
  allowed_scale_degrees TEXT NOT NULL,
  clef TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  folder_id TEXT,
  low_note TEXT,
  high_note TEXT
);
CREATE INDEX IF NOT EXISTS recipes_user_id ON recipes(user_id);
CREATE INDEX IF NOT EXISTS recipes_created_at ON recipes(created_at);

CREATE TABLE IF NOT EXISTS folders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS folders_user_id ON folders(user_id);
CREATE INDEX IF NOT EXISTS folders_created_at ON folders(created_at);

CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  answer_interface TEXT NOT NULL,
  melody TEXT NOT NULL,
  answer TEXT NOT NULL,
  score REAL NOT NULL,
  started_at INTEGER NOT NULL,
  completed_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS attempts_user_id ON attempts(user_id);
CREATE INDEX IF NOT EXISTS attempts_recipe_id ON attempts(recipe_id);
CREATE INDEX IF NOT EXISTS attempts_completed_at ON attempts(completed_at);

CREATE TABLE IF NOT EXISTS user_streaks (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  current_streak INTEGER NOT NULL,
  last_practice_day TEXT NOT NULL
);
`;

interface RecipeRow {
  id: string;
  user_id: string;
  name: string | null;
  tonic: string;
  mode: string;
  length: number;
  allowed_scale_degrees: string;
  clef: string;
  created_at: number;
  folder_id: string | null;
  low_note: string | null;
  high_note: string | null;
}

interface FolderRow {
  id: string;
  user_id: string;
  name: string;
  created_at: number;
}

interface AttemptRow {
  id: string;
  user_id: string;
  recipe_id: string;
  mode: string;
  answer_interface: string;
  melody: string;
  answer: string;
  score: number;
  started_at: number;
  completed_at: number;
}

interface UserRow {
  id: string;
  email: string;
  username: string;
  password_hash: string;
  created_at: number;
}

interface StreakRow {
  user_id: string;
  current_streak: number;
  last_practice_day: string;
}

interface TableInfoRow {
  name: string;
}

function rowToRecipe(r: RecipeRow): DrillRecipe {
  return {
    id: r.id,
    ...(r.name !== null && { name: r.name }),
    tonic: r.tonic,
    mode: r.mode as DrillRecipe['mode'],
    length: r.length,
    allowedScaleDegrees: JSON.parse(r.allowed_scale_degrees),
    clef: r.clef as DrillRecipe['clef'],
    createdAt: r.created_at,
    ...(r.folder_id !== null && { folderId: r.folder_id }),
    ...(r.low_note !== null && { lowNote: r.low_note }),
    ...(r.high_note !== null && { highNote: r.high_note }),
  };
}

function rowToFolder(r: FolderRow): Folder {
  return { id: r.id, name: r.name, createdAt: r.created_at };
}

function rowToAttempt(r: AttemptRow): Attempt {
  return {
    id: r.id,
    recipeId: r.recipe_id,
    mode: r.mode as Attempt['mode'],
    answerInterface: r.answer_interface as Attempt['answerInterface'],
    melody: JSON.parse(r.melody),
    answer: JSON.parse(r.answer),
    score: r.score as Attempt['score'],
    startedAt: r.started_at,
    completedAt: r.completed_at,
  };
}

function rowToUser(r: UserRow): User {
  return {
    id: r.id,
    email: r.email,
    username: r.username,
    passwordHash: r.password_hash,
    createdAt: r.created_at,
  };
}

function isYesterday(candidate: string, today: string): boolean {
  const toNoonUtc = (s: string): number => {
    const parts = s.split('-');
    const y = Number(parts[0] ?? '2000');
    const m = Number(parts[1] ?? '1');
    const d = Number(parts[2] ?? '1');
    return Date.UTC(y, m - 1, d, 12, 0, 0);
  };
  return toNoonUtc(today) - toNoonUtc(candidate) === 86_400_000;
}

function classifyUniqueError(err: unknown): UniqueConstraintError | null {
  const msg = err instanceof Error ? err.message : String(err);
  if (!/UNIQUE constraint failed/i.test(msg)) return null;
  if (/users\.email/i.test(msg)) return new UniqueConstraintError('email');
  if (/users\.username/i.test(msg)) return new UniqueConstraintError('username');
  return null;
}

export class Store {
  private db: DatabaseSync;

  constructor(filename: string) {
    if (filename !== ':memory:') {
      mkdirSync(dirname(filename), { recursive: true });
    }
    this.db = new DatabaseSync(filename);
    this.migrate();
    this.db.exec(SCHEMA);
  }

  /**
   * One-shot migration: if legacy un-scoped tables exist but no `users` table,
   * drop them so the multi-user schema can be re-created cleanly.
   */
  private migrate(): void {
    const rows = this.db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as unknown as TableInfoRow[];
    const names = new Set(rows.map((r) => r.name));
    const hasUsers = names.has('users');
    const hasLegacy =
      names.has('recipes') ||
      names.has('folders') ||
      names.has('attempts') ||
      names.has('meta');
    if (!hasUsers && hasLegacy) {
      this.db.exec(`
        DROP TABLE IF EXISTS attempts;
        DROP TABLE IF EXISTS folders;
        DROP TABLE IF EXISTS recipes;
        DROP TABLE IF EXISTS meta;
      `);
    }
  }

  close(): void {
    this.db.close();
  }

  // ── users ─────────────────────────────────────────────────────────────────

  createUser(args: {
    email: string;
    username: string;
    passwordHash: string;
  }): { id: string; email: string; username: string } {
    const id = randomUUID();
    const createdAt = Date.now();
    try {
      this.db
        .prepare(
          `INSERT INTO users (id, email, username, password_hash, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .run(id, args.email, args.username, args.passwordHash, createdAt);
    } catch (err) {
      const classified = classifyUniqueError(err);
      if (classified) throw classified;
      throw err;
    }
    return { id, email: args.email, username: args.username };
  }

  getUserByEmail(email: string): User | undefined {
    const row = this.db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(email) as UserRow | undefined;
    return row ? rowToUser(row) : undefined;
  }

  getUserByUsername(username: string): User | undefined {
    const row = this.db
      .prepare('SELECT * FROM users WHERE username = ?')
      .get(username) as UserRow | undefined;
    return row ? rowToUser(row) : undefined;
  }

  getUserById(id: string): User | undefined {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as
      | UserRow
      | undefined;
    return row ? rowToUser(row) : undefined;
  }

  // ── sessions ──────────────────────────────────────────────────────────────

  createSession(userId: string, ttlMs: number): { id: string; expiresAt: number } {
    const id = randomBytes(32).toString('hex');
    const now = Date.now();
    const expiresAt = now + ttlMs;
    this.db
      .prepare(
        `INSERT INTO sessions (id, user_id, expires_at, created_at)
         VALUES (?, ?, ?, ?)`,
      )
      .run(id, userId, expiresAt, now);
    return { id, expiresAt };
  }

  getSessionUser(
    sessionId: string,
  ): { user: User; expiresAt: number } | undefined {
    const row = this.db
      .prepare(
        `SELECT s.expires_at AS s_expires_at,
                u.id AS u_id, u.email AS u_email, u.username AS u_username,
                u.password_hash AS u_password_hash, u.created_at AS u_created_at
           FROM sessions s
           JOIN users u ON u.id = s.user_id
          WHERE s.id = ?`,
      )
      .get(sessionId) as
      | {
          s_expires_at: number;
          u_id: string;
          u_email: string;
          u_username: string;
          u_password_hash: string;
          u_created_at: number;
        }
      | undefined;
    if (!row) return undefined;
    if (row.s_expires_at < Date.now()) return undefined;
    return {
      user: {
        id: row.u_id,
        email: row.u_email,
        username: row.u_username,
        passwordHash: row.u_password_hash,
        createdAt: row.u_created_at,
      },
      expiresAt: row.s_expires_at,
    };
  }

  deleteSession(sessionId: string): void {
    this.db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
  }

  deleteExpiredSessions(now: number): void {
    this.db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
  }

  // ── recipes ────────────────────────────────────────────────────────────────

  listRecipes(userId: string): DrillRecipe[] {
    const rows = this.db
      .prepare('SELECT * FROM recipes WHERE user_id = ? ORDER BY created_at ASC')
      .all(userId) as unknown as RecipeRow[];
    return rows.map(rowToRecipe);
  }

  getRecipe(userId: string, id: string): DrillRecipe | undefined {
    const row = this.db
      .prepare('SELECT * FROM recipes WHERE user_id = ? AND id = ?')
      .get(userId, id) as RecipeRow | undefined;
    return row ? rowToRecipe(row) : undefined;
  }

  saveRecipe(userId: string, r: DrillRecipe): void {
    this.db
      .prepare(
        `INSERT INTO recipes
         (id, user_id, name, tonic, mode, length, allowed_scale_degrees, clef, created_at, folder_id, low_note, high_note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           tonic = excluded.tonic,
           mode = excluded.mode,
           length = excluded.length,
           allowed_scale_degrees = excluded.allowed_scale_degrees,
           clef = excluded.clef,
           created_at = excluded.created_at,
           folder_id = excluded.folder_id,
           low_note = excluded.low_note,
           high_note = excluded.high_note
         WHERE recipes.user_id = excluded.user_id`,
      )
      .run(
        r.id,
        userId,
        r.name ?? null,
        r.tonic,
        r.mode,
        r.length,
        JSON.stringify(r.allowedScaleDegrees),
        r.clef,
        r.createdAt,
        r.folderId ?? null,
        r.lowNote ?? null,
        r.highNote ?? null,
      );
  }

  delRecipe(userId: string, id: string): void {
    this.db
      .prepare('DELETE FROM recipes WHERE user_id = ? AND id = ?')
      .run(userId, id);
  }

  // ── folders ────────────────────────────────────────────────────────────────

  listFolders(userId: string): Folder[] {
    const rows = this.db
      .prepare('SELECT * FROM folders WHERE user_id = ? ORDER BY created_at ASC')
      .all(userId) as unknown as FolderRow[];
    return rows.map(rowToFolder);
  }

  getFolder(userId: string, id: string): Folder | undefined {
    const row = this.db
      .prepare('SELECT * FROM folders WHERE user_id = ? AND id = ?')
      .get(userId, id) as FolderRow | undefined;
    return row ? rowToFolder(row) : undefined;
  }

  saveFolder(userId: string, f: Folder): void {
    this.db
      .prepare(
        `INSERT INTO folders (id, user_id, name, created_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, created_at = excluded.created_at
         WHERE folders.user_id = excluded.user_id`,
      )
      .run(f.id, userId, f.name, f.createdAt);
  }

  delFolder(userId: string, id: string): void {
    const tx = this.db.prepare('BEGIN');
    const commit = this.db.prepare('COMMIT');
    const rollback = this.db.prepare('ROLLBACK');
    tx.run();
    try {
      this.db
        .prepare(
          'UPDATE recipes SET folder_id = NULL WHERE user_id = ? AND folder_id = ?',
        )
        .run(userId, id);
      this.db
        .prepare('DELETE FROM folders WHERE user_id = ? AND id = ?')
        .run(userId, id);
      commit.run();
    } catch (err) {
      rollback.run();
      throw err;
    }
  }

  // ── attempts ───────────────────────────────────────────────────────────────

  appendAttempt(userId: string, a: Attempt): void {
    this.db
      .prepare(
        `INSERT INTO attempts
         (id, user_id, recipe_id, mode, answer_interface, melody, answer, score, started_at, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        a.id,
        userId,
        a.recipeId,
        a.mode,
        a.answerInterface,
        JSON.stringify(a.melody),
        JSON.stringify(a.answer ?? null),
        a.score,
        a.startedAt,
        a.completedAt,
      );
  }

  listRecentAttempts(userId: string, limit: number): Attempt[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM attempts WHERE user_id = ? ORDER BY completed_at DESC LIMIT ?',
      )
      .all(userId, limit) as unknown as AttemptRow[];
    return rows.map(rowToAttempt);
  }

  listAttemptsByRecipe(userId: string, recipeId: string): Attempt[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM attempts WHERE user_id = ? AND recipe_id = ? ORDER BY completed_at ASC',
      )
      .all(userId, recipeId) as unknown as AttemptRow[];
    return rows.map(rowToAttempt);
  }

  // ── streak ─────────────────────────────────────────────────────────────────

  readStreak(userId: string): StreakRecord | null {
    const row = this.db
      .prepare('SELECT * FROM user_streaks WHERE user_id = ?')
      .get(userId) as StreakRow | undefined;
    if (!row) return null;
    return {
      currentStreak: row.current_streak,
      lastPracticeDay: row.last_practice_day,
    };
  }

  tickStreak(userId: string, today: string): StreakRecord {
    const prev =
      this.readStreak(userId) ?? { currentStreak: 0, lastPracticeDay: '' };
    if (prev.lastPracticeDay === today) return prev;
    const updated: StreakRecord = {
      currentStreak: isYesterday(prev.lastPracticeDay, today)
        ? prev.currentStreak + 1
        : 1,
      lastPracticeDay: today,
    };
    this.db
      .prepare(
        `INSERT INTO user_streaks (user_id, current_streak, last_practice_day)
         VALUES (?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           current_streak = excluded.current_streak,
           last_practice_day = excluded.last_practice_day`,
      )
      .run(userId, updated.currentStreak, updated.lastPracticeDay);
    return updated;
  }
}
