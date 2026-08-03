#!/usr/bin/env node
/**
 * Step 4: Run Android and iOS concurrently.
 *
 * This spawns two independent `wdio run` processes (one per platform
 * config, one per Appium port — see wdio.android.conf.js / wdio.ios.conf.js)
 * and waits for both to finish. This is the multi-session parallelism
 * equivalent of pointing both configs at a Selenium Grid / Appium Grid hub
 * if you're distributing across multiple machines instead of one host.
 */
const { spawn } = require('child_process');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');

function runSuite(name, configPath) {
  return new Promise((resolve) => {
    console.log(`\n[${name}] starting...`);
    const proc = spawn(
      'npx',
      ['wdio', 'run', configPath],
      { cwd: rootDir, stdio: 'inherit', shell: true }
    );

    proc.on('close', (code) => {
      console.log(`[${name}] finished with exit code ${code}`);
      resolve({ name, code });
    });
  });
}

(async () => {
  const start = Date.now();

  const [androidResult, iosResult] = await Promise.all([
    runSuite('Android', './config/wdio.android.conf.js'),
    runSuite('iOS', './config/wdio.ios.conf.js')
  ]);

  const durationSec = ((Date.now() - start) / 1000).toFixed(1);

  console.log('\n===== Cross-Platform Run Summary =====');
  console.log(`Android exit code: ${androidResult.code}`);
  console.log(`iOS exit code:     ${iosResult.code}`);
  console.log(`Total wall time:   ${durationSec}s (ran in parallel)`);
  console.log('=======================================\n');

  // Step 5: generate the single combined report from the shared
  // allure-results directory both runs wrote into.
  require('./merge-reports.js');

  const overallExitCode = (androidResult.code || iosResult.code) ? 1 : 0;
  process.exit(overallExitCode);
})();
