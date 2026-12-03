#!/usr/bin/env node

/**
 * ==============================================================================
 * WORKVERSE PLATFORM — CONCURRENT DEVELOPMENT ORCHESTRATOR
 * ==============================================================================
 * Concurrently spawns the Express backend (port 5000) and Vite frontend (port 5173).
 */

const { spawn } = require('node:child_process');
const path = require('node:path');

console.log('\n======================================================================');
console.log('🚀 WORKVERSE UNIFIED LOCAL DEVELOPMENT ORCHESTRATOR');
console.log('   • Backend API Server:     http://localhost:5000');
console.log('   • Frontend Client App:    http://localhost:5173');
console.log('======================================================================\n');

const rootDir = path.resolve(__dirname, '..');
const frontendDir = path.join(rootDir, 'frontend');

function prefixStream(stream, prefix, color) {
  stream.on('data', (data) => {
    const lines = data.toString().split('\n');
    for (const line of lines) {
      if (line.trim().length > 0) {
        process.stdout.write(`${color}[${prefix}]\x1b[0m ${line}\n`);
      }
    }
  });
}

// 1. Spawn Backend
const backendProc = spawn(process.execPath, [path.join(rootDir, 'backend', 'server.js')], {
  cwd: path.join(rootDir, 'backend'),
  env: process.env,
});

prefixStream(backendProc.stdout, 'BACKEND', '\x1b[32m');
prefixStream(backendProc.stderr, 'BACKEND:ERR', '\x1b[31m');

// 2. Spawn Frontend
const frontendProc = spawn(process.execPath, [path.join(frontendDir, 'node_modules', 'vite', 'bin', 'vite.js')], {
  cwd: frontendDir,
  env: process.env,
});

prefixStream(frontendProc.stdout, 'FRONTEND', '\x1b[36m');
prefixStream(frontendProc.stderr, 'FRONTEND:ERR', '\x1b[33m');

let stopping = false;

function cleanup(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  console.log('\n\x1b[33mStopping Workverse development services...\x1b[0m');
  for (const child of [backendProc, frontendProc]) {
    if (child.exitCode === null && !child.killed) child.kill('SIGTERM');
  }
}

for (const [name, child] of [['Backend', backendProc], ['Frontend', frontendProc]]) {
  child.on('error', (error) => {
    console.error(`${name} failed to start:`, error);
    cleanup(1);
  });
  child.on('exit', (code, signal) => {
    if (!stopping) {
      console.error(`${name} stopped unexpectedly (${signal || code}).`);
      cleanup(code || 1);
    }
  });
}

process.on('SIGINT', () => cleanup());
process.on('SIGTERM', () => cleanup());
