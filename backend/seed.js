/**
 * ==============================================================================
 * WORKVERSE PLATFORM — STANDALONE DATABASE SEED & RESET CLI UTILITY
 * ==============================================================================
 * Re-initializes or refreshes the SQLite database with full production demo seeds.
 */

const path = require('node:path');

function runSeed() {
  if (process.env.WORKVERSE_SEED_DEMO_DATA !== 'true') {
    throw new Error('Set WORKVERSE_SEED_DEMO_DATA=true to opt in to demo fixtures.');
  }

  const isFresh = process.argv.includes('--fresh');
  const selectedDbPath = process.env.WORKVERSE_DB_PATH && path.resolve(process.env.WORKVERSE_DB_PATH);
  if (isFresh && (!selectedDbPath || selectedDbPath === path.resolve(__dirname, 'database.sqlite'))) {
    throw new Error('Fresh reset requires WORKVERSE_DB_PATH to point to a separate demo database.');
  }

  const { db, seedDatabase } = require('./db');
  console.log('\n======================================================================');
  console.log('🌱 WORKVERSE DATABASE SEEDING UTILITY');
  console.log('======================================================================\n');

  if (isFresh) {
    console.log('⚠️  --fresh flag supplied. Cleaning existing transient records...');
    const tablesToClean = [
      'messages',
      'message_threads',
      'files',
      'time_logs',
      'wallet_transactions',
      'bookmarks',
      'notifications',
    ];

    db.exec('BEGIN IMMEDIATE');
    try {
      for (const t of tablesToClean) {
        db.prepare(`DELETE FROM ${t}`).run();
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    console.log('✔ Transient tables cleaned.\n');
  }

  // Execute idempotent seed
  seedDatabase();

  const tables = [
    'users',
    'talents',
    'projects',
    'kanban_tasks',
    'contracts',
    'proposals',
    'payments',
    'pricing_plans',
    'resources',
  ];

  console.log('📊 Current Seed Record Inventory:');
  for (const t of tables) {
    const count = db.prepare(`SELECT COUNT(*) as c FROM ${t}`).get().c;
    console.log(`  • ${t.padEnd(20)}: ${String(count).padStart(3)} records`);
  }

  console.log('\n======================================================================');
  console.log('🎉 DATABASE SEEDING COMPLETED SUCCESSFULLY!');
  console.log('======================================================================\n');
}

if (require.main === module) {
  try {
    runSeed();
    process.exit(0);
  } catch (err) {
    console.error('Seeding fatal error:', err);
    process.exit(1);
  }
}

module.exports = { runSeed };
