import { accessSync, constants, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import { EMBEDDED_MIGRATIONS } from "./schema-sql";

type SqliteDatabase = {
  exec(sql: string): void;
  prepare(sql: string): {
    all(...params: unknown[]): Record<string, unknown>[];
    run(...params: unknown[]): unknown;
  };
};

const cache = globalThis as unknown as {
  dbPool?: pg.Pool;
  dbSqlite?: SqliteDatabase;
  dbReady?: Promise<void>;
  dbKind?: "postgres" | "sqlite";
};

export function getDatabaseUrl(): string {
  return (
    process.env.POSTGRES_URL?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    ""
  );
}

export function usingPostgres(): boolean {
  return getDatabaseUrl() !== "";
}

export function storageWarning(): string | null {
  if (usingPostgres()) return null;
  if (process.env.VERCEL) {
    return "Attach a Postgres database (`POSTGRES_URL` or `DATABASE_URL`) in Vercel to persist data";
  }
  return null;
}

function isLocalPostgres(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "::1"
    );
  } catch {
    return url.includes("localhost") || url.includes("127.0.0.1");
  }
}

function postgresPool(): pg.Pool {
  const url = getDatabaseUrl();
  cache.dbPool ??= new pg.Pool({
    connectionString: url,
    max: 5,
    ssl: isLocalPostgres(url) ? undefined : { rejectUnauthorized: false },
  });
  return cache.dbPool;
}

function sqlitePath(): string {
  if (process.env.VERCEL) return "/tmp/bookclub.db";
  try {
    accessSync(process.cwd(), constants.W_OK);
    return path.join(process.cwd(), ".bookclub.db");
  } catch {
    return "/tmp/bookclub.db";
  }
}

function sqliteValue(value: unknown): unknown {
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value instanceof Date) return value.toISOString();
  return value;
}

function toSqliteSql(text: string): string {
  return text
    .replace(/\btimestamptz\b/gi, "TEXT")
    .replace(/\bboolean\b/gi, "INTEGER")
    .replace(/\bnow\(\)/gi, "CURRENT_TIMESTAMP")
    .replace(/\bgreatest\(/gi, "max(");
}

function toSqliteQuery(text: string, params: unknown[]): { sql: string; values: unknown[] } {
  const values: unknown[] = [];
  const sql = toSqliteSql(text).replace(/\$(\d+)/g, (_, index: string) => {
    values.push(sqliteValue(params[Number(index) - 1]));
    return "?";
  });
  return { sql, values };
}

function splitSql(script: string): string[] {
  return script
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean);
}

function sqliteColumns(db: SqliteDatabase, table: string): Set<string> {
  const rows = db.prepare(`pragma table_info(${table})`).all();
  return new Set(rows.map((row) => String(row.name)));
}

function applySqliteStatement(db: SqliteDatabase, statement: string): void {
  const addColumn = statement.match(
    /^alter table (\w+) add column if not exists (\w+) (.+)$/i,
  );
  if (addColumn) {
    const [, table, column, definition] = addColumn;
    if (!sqliteColumns(db, table).has(column)) {
      db.exec(`alter table ${table} add column ${column} ${definition}`);
    }
    return;
  }
  db.exec(toSqliteSql(statement).replace(/\$(\d+)/g, "?"));
}

async function loadSqlite(): Promise<SqliteDatabase> {
  if (cache.dbSqlite) return cache.dbSqlite;
  const imported = await import("better-sqlite3");
  const Database = imported.default;
  const db = new Database(sqlitePath()) as unknown as SqliteDatabase;
  db.exec("pragma journal_mode = WAL");
  cache.dbSqlite = db;
  return db;
}

async function migratePostgres(): Promise<void> {
  const pool = postgresPool();
  await pool.query(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set(
    (await pool.query<{ name: string }>("select name from schema_migrations")).rows.map(
      (row) => row.name,
    ),
  );
  for (const migration of loadMigrations()) {
    if (done.has(migration.name)) continue;
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query(migration.sql);
      await client.query("insert into schema_migrations (name) values ($1)", [
        migration.name,
      ]);
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
}

function loadMigrations(): Array<{ name: string; sql: string }> {
  try {
    const files = readdirSync(path.join(process.cwd(), "migrations"))
      .filter((file) => file.endsWith(".sql"))
      .sort();
    if (files.length > 0) {
      return files.map((file) => ({
        name: file,
        sql: readFileSync(path.join(process.cwd(), "migrations", file), "utf8"),
      }));
    }
  } catch {
    // Serverless bundles may omit the migrations folder; use the embedded copy.
  }
  return EMBEDDED_MIGRATIONS;
}

async function migrateSqlite(): Promise<void> {
  const db = await loadSqlite();
  db.exec("create table if not exists schema_migrations (name text primary key)");
  const done = new Set(
    db
      .prepare("select name from schema_migrations")
      .all()
      .map((row) => String(row.name)),
  );
  for (const migration of loadMigrations()) {
    if (done.has(migration.name)) continue;
    for (const statement of splitSql(migration.sql)) {
      applySqliteStatement(db, statement);
    }
    db.prepare("insert into schema_migrations (name) values (?)").run(migration.name);
  }
}

async function ensureReady(): Promise<void> {
  cache.dbReady ??= (async () => {
    if (usingPostgres()) {
      cache.dbKind = "postgres";
      await migratePostgres();
      return;
    }
    cache.dbKind = "sqlite";
    await migrateSqlite();
  })().catch((error: unknown) => {
    cache.dbReady = undefined;
    throw error;
  });
  await cache.dbReady;
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  await ensureReady();
  if (cache.dbKind === "postgres") {
    return (await postgresPool().query(text, params)).rows as T[];
  }
  const db = await loadSqlite();
  const converted = toSqliteQuery(text, params);
  const statement = db.prepare(converted.sql);
  if (/^\s*select\b/i.test(text) || /\breturning\b/i.test(text)) {
    return statement.all(...converted.values) as T[];
  }
  statement.run(...converted.values);
  return [];
}
