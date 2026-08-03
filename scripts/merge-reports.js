#!/usr/bin/env node
/**
 * Step 5: Generate combined HTML and JSON reports after each scan.
 *
 * Because wdio.shared.conf.js configures both Android and iOS runs to
 * write into the SAME `reports/allure-results` directory, Allure
 * naturally aggregates both platforms' results when generating the
 * report — no manual JSON stitching needed. This script runs
 * the `allure generate` step, prints a quick pass/fail summary
 * broken out by platform, and also writes a JSON summary file
 * for programmatic consumption.
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const resultsDir = path.resolve(__dirname, '../reports/allure-results');
const reportDir = path.resolve(__dirname, '../reports/allure-report');
const jsonReportPath = path.resolve(__dirname, '../reports/report-summary.json');

if (!fs.existsSync(resultsDir)) {
  console.log('No allure-results found yet — run tests first.');
  process.exit(0);
}

// Quick per-platform tally straight from the raw result JSON files,
// useful in CI logs even before opening the HTML report.
const files = fs.readdirSync(resultsDir).filter((f) => f.endsWith('-result.json'));
const tally = { android: { pass: 0, fail: 0 }, ios: { pass: 0, fail: 0 } };
const testDetails = [];

for (const file of files) {
  try {
    const data = JSON.parse(fs.readFileSync(path.join(resultsDir, file), 'utf8'));
    const labels = data.labels || [];
    const hostLabel = labels.find((l) => l.name === 'host');
    const fullName = (data.fullName || '').toLowerCase();
    const platform = fullName.includes('android')
      ? 'android'
      : fullName.includes('ios')
      ? 'ios'
      : hostLabel && hostLabel.value.toLowerCase().includes('android')
      ? 'android'
      : 'ios';

    const status = data.status === 'passed' ? 'pass' : 'fail';
    if (tally[platform]) tally[platform][status]++;

    testDetails.push({
      name: data.name || '',
      fullName: data.fullName || '',
      platform,
      status: data.status || 'unknown',
      duration: data.time || 0,
      file,
    });
  } catch (e) {
    // skip malformed/attachment files
  }
}

const totalPass = tally.android.pass + tally.ios.pass;
const totalFail = tally.android.fail + tally.ios.fail;
const overallStatus = totalFail > 0 ? 'failed' : 'passed';

console.log('\n----- Combined Report Tally (pre-generate) -----');
console.log(`Android: ${tally.android.pass} passed, ${tally.android.fail} failed`);
console.log(`iOS:     ${tally.ios.pass} passed, ${tally.ios.fail} failed`);
console.log(`Total:   ${totalPass} passed, ${totalFail} failed`);
console.log('-------------------------------------------------\n');

// Generate Allure HTML report.
try {
  execSync(`allure generate ${resultsDir} --clean -o ${reportDir}`, {
    stdio: 'inherit',
  });
  console.log(`\nCombined HTML report generated at: ${reportDir}`);
  console.log('Run "npm run report:open" to view it.\n');
} catch (err) {
  console.error('Allure report generation failed:', err.message);
}

// Write JSON summary report.
const jsonReport = {
  timestamp: new Date().toISOString(),
  overallStatus,
  total: { pass: totalPass, fail: totalFail },
  platforms: {
    android: tally.android,
    ios: tally.ios,
  },
  tests: testDetails,
  htmlReport: `${reportDir}/index.html`,
  allureResultsDir: resultsDir,
};

fs.writeFileSync(jsonReportPath, JSON.stringify(jsonReport, null, 2));
console.log(`JSON summary report written to: ${jsonReportPath}`);
