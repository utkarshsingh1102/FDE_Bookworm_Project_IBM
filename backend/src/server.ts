import { createApp } from './app';
import { config } from './config';
import { closePool, getPool } from './db/pool';

async function main() {
  try {
    await getPool().query('SELECT 1');
  } catch (err) {
    console.error(`Cannot reach the database at ${config.databaseUrl.replace(/:[^:@/]*@/, ':***@')}.`);
    console.error('Start one with `npm run dev:db` (embedded) or `docker compose up -d db`, then `npm run db:setup`.');
    console.error((err as Error).message);
    process.exit(1);
  }
  const server = createApp().listen(config.port, () => {
    console.log(`Book Worm API listening on http://localhost:${config.port}/api/v1`);
  });
  const shutdown = () => {
    server.close(() => {
      closePool().finally(() => process.exit(0));
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main();
