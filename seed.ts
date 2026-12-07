import 'dotenv/config';
import { connectDatabase } from '../config/db.ts';
import { ensureAdminFromEnv, seedDemoCatalog } from './seedData.ts';

async function run() {
  await connectDatabase();
  await ensureAdminFromEnv();
  await seedDemoCatalog(true);
  console.log('[Seed] Completed successfully.');
  process.exit(0);
}

run().catch((err) => {
  console.error('[Seed] Error:', err);
  process.exit(1);
});
