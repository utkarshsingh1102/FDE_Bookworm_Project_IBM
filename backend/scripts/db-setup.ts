import { config } from '../src/config';
import { applySchemaAndSeed } from '../src/db/migrate';

applySchemaAndSeed(config.databaseUrl)
  .then(() => {
    console.log('Database ready: db/schema.sql and db/seed.sql applied.');
    console.log('Demo login: demo@bookworm.test / Password123!');
  })
  .catch((err) => {
    console.error('db:setup failed:', err.message);
    process.exit(1);
  });
