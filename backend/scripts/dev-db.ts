import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';
import { config } from '../src/config';
import { applySchemaAndSeed } from '../src/db/migrate';

// Starts a real PostgreSQL (embedded-postgres binaries) using DATABASE_URL's port/credentials.
async function main() {
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const url = new URL(config.databaseUrl);
  const port = Number(url.port || 5432);
  const user = decodeURIComponent(url.username || 'postgres');
  const password = decodeURIComponent(url.password || 'postgres');
  const dbName = url.pathname.replace(/^\//, '') || 'bookworm';
  const dataDir = path.resolve(__dirname, '../.pgdata');

  const pg = new EmbeddedPostgres({ databaseDir: dataDir, user, password, port, persistent: true, onLog: () => {}, onError: () => {} });
  if (!fs.existsSync(path.join(dataDir, 'PG_VERSION'))) {
    console.log('Initialising data directory at', dataDir);
    await pg.initialise();
  }
  await pg.start();
  try {
    await pg.createDatabase(dbName);
    console.log(`Created database "${dbName}"`);
  } catch {
    /* already exists */
  }

  // First run: apply schema + seed automatically.
  const client = new Client({ connectionString: config.databaseUrl });
  await client.connect();
  const exists = await client.query("SELECT to_regclass('public.users') AS t");
  await client.end();
  if (!exists.rows[0].t) {
    await applySchemaAndSeed(config.databaseUrl);
    console.log('Applied db/schema.sql and db/seed.sql');
  }
  console.log(`PostgreSQL ready on port ${port} (database "${dbName}"). Press Ctrl+C to stop.`);

  const stop = async () => {
    await pg.stop();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
