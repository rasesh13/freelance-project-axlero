/**
 * ==============================================================================
 * WORKVERSE PLATFORM — UNIFIED MASTER TEST RUNNER & VERIFICATION CLI
 * ==============================================================================
 * Orchestrates database relational checks, API integration tests,
 * ownership isolation tests, and isolated database backup verification.
 */

const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const startTime = Date.now();

console.log('\n======================================================================');
console.log('🛡️  WORKVERSE FULL PLATFORM AUTOMATED TEST SUITE RUNNER');
console.log(`⏰ Started At: ${new Date().toISOString()}`);
console.log('======================================================================\n');

function runStep(title, scriptName, env = process.env) {
  console.log(`\n\x1b[35m>>> RUNNING STAGE: ${title} (${scriptName})\x1b[0m\n`);

  const scriptPath = path.resolve(__dirname, scriptName);

  const result = spawnSync(process.execPath, [scriptPath], {
    stdio: 'inherit',
    env,
  });

  if (result.error) {
    console.error(`Stage "${title}" could not start:`, result.error);
    return false;
  }

  if (result.status !== 0) {
    console.error(
      `\n\x1b[31mStage "${title}" failed with exit code ${result.status}.\x1b[0m\n`
    );
    return false;
  }

  return true;
}

async function isServerRunning(baseUrl) {
  try {
    const res = await fetch(`${baseUrl}/api/health`);
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForServer(baseUrl, maxRetries = 25) {
  for (let i = 0; i < maxRetries; i++) {
    if (await isServerRunning(baseUrl)) return true;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }

  return false;
}

async function main() {
  const testPort = 5052;
  const testBaseUrl = `http://127.0.0.1:${testPort}`;

  const testDbPath = path.join(
    os.tmpdir(),
    `workverse-integration-${process.pid}.sqlite`
  );

  const testBackupDir = path.join(
    os.tmpdir(),
    `workverse-test-backups-${process.pid}`
  );

  const testEnv = {
    ...process.env,
    NODE_ENV: 'test',
    PORT: String(testPort),
    TEST_API_URL: testBaseUrl,
    WORKVERSE_DB_PATH: testDbPath,
    WORKVERSE_SEED_DEMO_DATA: 'true',
    JWT_SECRET: 'workverse-isolated-integration-test',
  };

  let spawnedServer = null;
  let failed = false;

  try {
    // Start isolated integration server
    console.log(
      `\x1b[36m⚙️ Starting isolated integration server on port ${testPort}...\x1b[0m`
    );

    const serverPath = path.resolve(__dirname, 'server.js');

    spawnedServer = spawn(process.execPath, [serverPath], {
      stdio: 'ignore',
      env: testEnv,
    });

    const ready = await waitForServer(testBaseUrl);

    if (!ready) {
      throw new Error(
        `Failed to start isolated backend server on port ${testPort}`
      );
    }

    // Stage 1: Database integrity
    const dbPassed = runStep(
      'Database Relational Integrity & Schema Audit',
      'test-db.js',
      testEnv
    );

    if (!dbPassed) {
      throw new Error('Database integrity stage failed');
    }

    // Stage 2: API integration
    const apiPassed = runStep(
      'REST API End-to-End Integration Suite',
      'test-api.js',
      testEnv
    );

    if (!apiPassed) {
      throw new Error('REST API stage failed');
    }

    // Stop integration server before ownership tests
    spawnedServer.kill();
    spawnedServer = null;

    // Stage 3: Ownership and data isolation
    const isolationPassed = runStep(
      'Live User Ownership & Data Isolation Suite',
      'test-live-data.js',
      testEnv
    );

    if (!isolationPassed) {
      throw new Error('User data isolation stage failed');
    }

    // Stage 4: Isolated database backup verification
    const backupEnv = {
      ...testEnv,
      WORKVERSE_BACKUP_DIR: testBackupDir,
    };

    const backupPassed = runStep(
      'Isolated Database Backup Verification',
      'backup.js',
      backupEnv
    );

    if (!backupPassed) {
      throw new Error('Database backup verification failed');
    }

    console.log(
      '\n\x1b[32mAll four verification stages passed successfully.\x1b[0m'
    );

  } catch (error) {
    failed = true;
    console.error('\nTest runner fatal error:', error);

  } finally {
    // Stop any remaining isolated server
    if (spawnedServer) {
      spawnedServer.kill();
      spawnedServer = null;
    }

    // Clean temporary test database
    for (const file of [
      testDbPath,
      `${testDbPath}-wal`,
      `${testDbPath}-shm`,
    ]) {
      try {
        fs.rmSync(file, { force: true });
      } catch (error) {
        console.error(`Database cleanup warning: ${file}`, error.message);
        failed = true;
      }
    }

    // Clean temporary test backups
    try {
      fs.rmSync(testBackupDir, {
        recursive: true,
        force: true,
      });
    } catch (error) {
      console.error('Backup cleanup warning:', error.message);
      failed = true;
    }
  }

  if (failed) {
    console.error('\n❌ WORKVERSE PLATFORM VERIFICATION FAILED.');
    process.exit(1);
  }

  const durationSec = ((Date.now() - startTime) / 1000).toFixed(2);

  console.log('\n======================================================================');
  console.log('🏆 WORKVERSE PLATFORM VERIFICATION SUMMARY:');
  console.log('   • Stage 1 (Database Relational Schema):   \x1b[32mPASSED\x1b[0m');
  console.log('   • Stage 2 (REST API Integration Suite):   \x1b[32mPASSED\x1b[0m');
  console.log('   • Stage 3 (User Data Isolation Suite):    \x1b[32mPASSED\x1b[0m');
  console.log('   • Stage 4 (Database Backup Verification): \x1b[32mPASSED\x1b[0m');
  console.log(`   • Total Test Duration:                    ${durationSec}s`);
  console.log('======================================================================\n');

  process.exit(0);
}

main().catch((error) => {
  console.error('Unexpected test runner error:', error);
  process.exit(1);
});
