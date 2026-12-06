import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';

/** Directory holding schema.sql and seed.sql (repo-root /db by default). */
export function dbDir(): string {
  return process.env.DB_DIR ?? path.resolve(__dirname, '../../../db');
}

/** Applies db/schema.sql then db/seed.sql (both idempotent). */
export async function applySchemaAndSeed(connectionString: string): Promise<void> {
  const schema = fs.readFileSync(path.join(dbDir(), 'schema.sql'), 'utf8');
  const seed = fs.readFileSync(path.join(dbDir(), 'seed.sql'), 'utf8');
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query(schema);
    await client.query(seed);
  } finally {
    await client.end();
  }
}

/** Reloads only the seed data (truncates and reloads); used to reset state between tests. */
export async function reseed(connectionString: string): Promise<void> {
  const seed = fs.readFileSync(path.join(dbDir(), 'seed.sql'), 'utf8');
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query(seed);
  } finally {
    await client.end();
  }
}
