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

const TEST_PORT = 5052;
const TEST_BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const SERVER_START_TIMEOUT = 30000;
const SERVER_STOP_TIMEOUT = 5000;

console.log('\n======================================================================');
console.log('WORKVERSE FULL PLATFORM AUTOMATED TEST SUITE RUNNER');
console.log(`Started At: ${new Date().toISOString()}`);
console.log('======================================================================\n');

// -----------------------------------------------------------------------------
// Run Individual Test Stages
// -----------------------------------------------------------------------------

function runStep(title, scriptName, env = process.env) {
  console.log(`\n>>> RUNNING STAGE: ${title} (${scriptName})\n`);

  const scriptPath = path.resolve(__dirname, scriptName);

  const result = spawnSync(process.execPath, [scriptPath], {
    stdio: 'inherit',
    env,
    timeout: 120000,
  });

  if (result.error) {
    console.error(`Stage "${title}" could not start:`, result.error);
    return false;
  }

  if (result.status !== 0) {
    console.error(
      `\nStage "${title}" failed with exit code ${result.status}.\n`
    );
    return false;
  }

  console.log(`\nStage "${title}" completed successfully.\n`);

  return true;
}

// -----------------------------------------------------------------------------
// Check Server Health
// -----------------------------------------------------------------------------

async function isServerRunning(baseUrl) {
  try {
    const controller = new AbortController();

    const timeout = setTimeout(() => {
      controller.abort();
    }, 2000);

    try {
      const response = await fetch(`${baseUrl}/api/health`, {
        signal: controller.signal,
      });

      return response.ok;
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    return false;
  }
}

// -----------------------------------------------------------------------------
// Wait Until Server Is Ready
// -----------------------------------------------------------------------------

async function waitForServer(
  baseUrl,
  serverProcess,
  maxWaitMs = SERVER_START_TIMEOUT
) {
  const start = Date.now();

  while (Date.now() - start < maxWaitMs) {
    // Check whether the server process has crashed.
    if (
      serverProcess.exitCode !== null ||
      serverProcess.signalCode !== null
    ) {
      throw new Error(
        `Backend server exited unexpectedly. ` +
        `Exit code: ${serverProcess.exitCode}, ` +
        `Signal: ${serverProcess.signalCode}`
      );
    }

    if (await isServerRunning(baseUrl)) {
      console.log('\nBackend server is healthy and ready.\n');
      return true;
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error(
    `Backend server did not become ready within ${maxWaitMs / 1000} seconds.`
  );
}

// -----------------------------------------------------------------------------
// Stop Child Server Process Safely
// -----------------------------------------------------------------------------

async function stopServer(serverProcess) {
  if (!serverProcess || serverProcess.exitCode !== null) {
    return;
  }

  console.log('\nStopping isolated integration server...');

  const closePromise = new Promise((resolve) => {
    serverProcess.once('close', resolve);
  });

  serverProcess.kill('SIGTERM');

  const stopped = await Promise.race([
    closePromise.then(() => true),
    new Promise((resolve) =>
      setTimeout(() => resolve(false), SERVER_STOP_TIMEOUT)
    ),
  ]);

  if (!stopped && serverProcess.exitCode === null) {
    console.warn('Server did not stop gracefully. Sending SIGKILL.');

    serverProcess.kill('SIGKILL');

    await Promise.race([
      closePromise,
      new Promise((resolve) => setTimeout(resolve, 2000)),
    ]);
  }

  console.log('Integration server stopped.\n');
}

// -----------------------------------------------------------------------------
// Main Test Runner
// -----------------------------------------------------------------------------

async function main() {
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
    PORT: String(TEST_PORT),

    TEST_API_URL: TEST_BASE_URL,

    WORKVERSE_DB_PATH: testDbPath,

    WORKVERSE_SEED_DEMO_DATA: 'true',

    JWT_SECRET: 'workverse-isolated-integration-test',
  };

  let spawnedServer = null;
  let failed = false;

  try {
    // -------------------------------------------------------------------------
    // Start Isolated Integration Server
    // -------------------------------------------------------------------------

    console.log(
      `Starting isolated integration server on port ${TEST_PORT}...`
    );

    const serverPath = path.resolve(__dirname, 'server.js');

    spawnedServer = spawn(process.execPath, [serverPath], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: testEnv,
    });

    // Display backend startup logs for debugging.
    spawnedServer.stdout.on('data', (data) => {
      process.stdout.write(`[BACKEND] ${data}`);
    });

    spawnedServer.stderr.on('data', (data) => {
      process.stderr.write(`[BACKEND ERROR] ${data}`);
    });

    spawnedServer.on('error', (error) => {
      console.error('\nFailed to spawn backend server:', error);
    });

    // Wait for server readiness.
    await waitForServer(TEST_BASE_URL, spawnedServer);

    // -------------------------------------------------------------------------
    // Stage 1: Database Integrity
    // -------------------------------------------------------------------------

    const dbPassed = runStep(
      'Database Relational Integrity & Schema Audit',
      'test-db.js',
      testEnv
    );

    if (!dbPassed) {
      throw new Error('Database integrity stage failed.');
    }

    const oauthPassed = runStep('OAuth Provider and Account Linking', 'test-oauth.js', testEnv);
    if (!oauthPassed) throw new Error('OAuth verification stage failed.');

    // -------------------------------------------------------------------------
    // Stage 2: REST API Integration
    // -------------------------------------------------------------------------

    const apiPassed = runStep(
      'REST API End-to-End Integration Suite',
      'test-api.js',
      testEnv
    );

    if (!apiPassed) {
      throw new Error('REST API integration stage failed.');
    }

    const productivityPassed = runStep(
      'Productivity Suite API Integration',
      'test-productivity-api.js',
      testEnv
    );

    if (!productivityPassed) {
      throw new Error('Productivity suite API integration failed.');
    }

    // -------------------------------------------------------------------------
    // Stop Integration Server
    // -------------------------------------------------------------------------

    await stopServer(spawnedServer);
    spawnedServer = null;

    // -------------------------------------------------------------------------
    // Stage 3: Ownership and Data Isolation
    // -------------------------------------------------------------------------

    const isolationPassed = runStep(
      'Live User Ownership & Data Isolation Suite',
      'test-live-data.js',
      testEnv
    );

    if (!isolationPassed) {
      throw new Error('User data isolation stage failed.');
    }

    // -------------------------------------------------------------------------
    // Stage 4: Database Backup Verification
    // -------------------------------------------------------------------------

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
      throw new Error('Database backup verification failed.');
    }

    console.log(
      '\nAll six verification stages passed successfully.\n'
    );

  } catch (error) {
    failed = true;

    console.error('\nTEST RUNNER FATAL ERROR:');
    console.error(error.stack || error.message);

  } finally {
    // -------------------------------------------------------------------------
    // Stop Remaining Server
    // -------------------------------------------------------------------------

    if (spawnedServer) {
      try {
        await stopServer(spawnedServer);
      } catch (error) {
        console.error('Server shutdown warning:', error.message);
        failed = true;
      }

      spawnedServer = null;
    }

    // -------------------------------------------------------------------------
    // Clean Temporary Database Files
    // -------------------------------------------------------------------------

    console.log('\nCleaning temporary test database...');

    for (const file of [
      testDbPath,
      `${testDbPath}-wal`,
      `${testDbPath}-shm`,
    ]) {
      try {
        fs.rmSync(file, { force: true });
      } catch (error) {
        console.error(
          `Database cleanup warning: ${file}`,
          error.message
        );

        failed = true;
      }
    }

    // -------------------------------------------------------------------------
    // Clean Temporary Backup Directory
    // -------------------------------------------------------------------------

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

  // ---------------------------------------------------------------------------
  // Final Verification Summary
  // ---------------------------------------------------------------------------

  if (failed) {
    console.error('\nWORKVERSE PLATFORM VERIFICATION FAILED.');
    process.exit(1);
  }

  const durationSec = ((Date.now() - startTime) / 1000).toFixed(2);

  console.log('\n======================================================================');
  console.log('WORKVERSE PLATFORM VERIFICATION SUMMARY');
  console.log('---------------------------------------------------------------------');
  console.log('Stage 1: Database Relational Schema       PASSED');
  console.log('Stage 2: OAuth Provider and Account Linking PASSED');
  console.log('Stage 3: REST API Integration Suite       PASSED');
  console.log('Stage 4: Productivity Suite API           PASSED');
  console.log('Stage 5: User Data Isolation Suite        PASSED');
  console.log('Stage 6: Database Backup Verification    PASSED');
  console.log('---------------------------------------------------------------------');
  console.log(`Total Test Duration: ${durationSec}s`);
  console.log('======================================================================\n');

  process.exit(0);
}

main().catch((error) => {
  console.error('\nUnexpected test runner error:', error);
  process.exit(1);
});
