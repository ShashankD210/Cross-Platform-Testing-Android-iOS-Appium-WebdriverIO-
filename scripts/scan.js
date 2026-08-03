#!/usr/bin/env node
/**
 * URL & IP vulnerability and CVE scanner with mobile app security suggestions.
 *
 * Scans a given URL or IP address for open ports, known vulnerabilities,
 * and CVEs using nmap, nikto, and curl-based checks.
 * Also suggests mobile application vulnerability scanners.
 *
 * Usage:
 *   node scripts/scan.js <url-or-ip>
 *   node scripts/scan.js https://example.com
 *   node scripts/scan.js 192.168.1.1
 *   node scripts/scan.js /path/to/app.apk
 *
 * Generates:
 *   - reports/scan-results.json   (machine-readable JSON summary)
 *   - reports/scan-report.html    (HTML report with findings)
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const url = require('url');

const target = process.argv[2];
if (!target) {
  console.error('Usage: node scripts/scan.js <url-or-ip-or-apk>');
  console.error('Examples:');
  console.error('  node scripts/scan.js https://example.com');
  console.error('  node scripts/scan.js 192.168.1.1');
  console.error('  node scripts/scan.js /path/to/app.apk');
  process.exit(1);
}

const resultsDir = path.resolve(__dirname, '../reports');
const scanJsonPath = path.join(resultsDir, 'scan-results.json');
const scanHtmlPath = path.join(resultsDir, 'scan-report.html');

fs.mkdirSync(resultsDir, { recursive: true });

const isApk = target.endsWith('.apk') || target.endsWith('.ipa');
const parsedUrl = isApk ? null : url.parse(target.startsWith('http') ? target : `http://${target}`);
const hostname = isApk ? 'N/A (APK/IPA file)' : (parsedUrl.hostname || target);
const protocol = isApk ? 'file' : (parsedUrl.protocol || 'http:');
const port = isApk ? 0 : (parsedUrl.port || (protocol === 'https:' ? 443 : 80));
const isIp = isApk ? false : /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname);

const findings = {
  target,
  hostname,
  protocol,
  port,
  isIp,
  isApk,
  timestamp: new Date().toISOString(),
  nmap: null,
  nikto: null,
  curlChecks: [],
  cves: [],
  mobileScannerSuggestions: [],
  summary: { totalFindings: 0, critical: 0, high: 0, medium: 0, low: 0 },
};

function runCommand(cmd, timeout = 120000) {
  try {
    return execSync(cmd, { encoding: 'utf8', timeout, stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (e) {
    return e.stdout || e.stderr || '';
  }
}

function checkToolAvailable(name) {
  try {
    execSync(`which ${name}`, { encoding: 'utf8' });
    return true;
  } catch (e) {
    return false;
  }
}

function getMobileScannerSuggestions() {
  const scanners = [
    {
      name: 'MobSF (Mobile Security Framework)',
      description: 'Automated all-in-one mobile app (Android/iOS) security scanner — malware analysis, vulnerability scanning, privacy analysis',
      install: 'pip3 install mobsf',
      usage: 'mobsfscan <apk|ipa> or start web UI with `mobsf`',
      available: checkToolAvailable('mobsfscan'),
    },
    {
      name: 'Androguard',
      description: 'Python-based Android app analysis toolkit — decompiling, static analysis, vulnerability scanning',
      install: 'pip3 install androguard',
      usage: 'androguard analyze <apk>',
      available: checkToolAvailable('androguard'),
    },
    {
      name: 'QARK (Quick Android Review Kit)',
      description: 'Android security review toolkit — finds security vulnerabilities in Android apps',
      install: 'pip3 install qark',
      usage: 'qark --apk <path-to-apk>',
      available: checkToolAvailable('qark'),
    },
    {
      name: 'jadx',
      description: 'Android APK decompiler — converts APK to readable Java source for manual security review',
      install: 'Download from https://github.com/skylot/jadx/releases',
      usage: 'jadx-gui <apk> or jadx -d output-dir <apk>',
      available: checkToolAvailable('jadx'),
    },
    {
      name: 'apktool',
      description: 'Android APK toolkit — decodes APK to smali and resources for manual analysis',
      install: 'apt install apktool || brew install apktool',
      usage: 'apktool d <apk>',
      available: checkToolAvailable('apktool'),
    },
    {
      name: 'ios-deploy + Clutch/bfdecrypt',
      description: 'iOS app deployment and decryption tools for iOS security analysis',
      install: 'brew install ios-deploy',
      usage: 'ios-deploy --bundle <ipa>',
      available: checkToolAvailable('ios-deploy'),
    },
    {
      name: 'OWASP ZAP',
      description: 'Web application security scanner — can also test mobile app backends and APIs',
      install: 'apt install zap || download from https://www.zaproxy.org/',
      usage: 'zap-cli quick-scan --self-contained --start-options -config api.disablekey=true <url>',
      available: checkToolAvailable('zap-cli'),
    },
    {
      name: 'nuclei',
      description: 'Fast and customizable vulnerability scanner based on templates — supports mobile API endpoints',
      install: 'go install -u github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest',
      usage: 'nuclei -u <target-url> -t mobile-api-templates/',
      available: checkToolAvailable('nuclei'),
    },
  ];

  return scanners;
}

function parseNmapOutput(output) {
  const ports = [];
  const lines = output.split('\n');
  for (const line of lines) {
    const match = line.match(/^(\d+\/\w+)\s+open\s+(\S+)\s*(.*)/);
    if (match) {
      ports.push({
        port: match[1],
        service: match[2],
        info: (match[3] || '').trim(),
      });
    }
  }
  return ports;
}

function parseNiktoOutput(output) {
  const findings = [];
  const lines = output.split('\n');
  for (const line of lines) {
    const match = line.match(/^\+\s*\[(\d+)\]\s+(.*)/);
    if (match) {
      findings.push({ id: match[1], description: match[2].trim() });
    }
  }
  return findings;
}

function checkCurl(urlStr, checkName) {
  const result = { check: checkName, url: urlStr, passed: false, details: '', statusCode: null };
  try {
    const output = runCommand(`curl -s -o /dev/null -w "%{http_code} %{size_download} %{time_total}" --max-time 10 "${urlStr}"`, 15000);
    const parts = output.trim().split(' ');
    const statusCode = parseInt(parts[0], 10);
    result.passed = statusCode >= 200 && statusCode < 400;
    result.details = `HTTP ${statusCode}, ${parts[1] || 0} bytes, ${parts[2] || 0}s`;
    result.statusCode = statusCode;
  } catch (e) {
    result.details = `Error: ${e.message}`;
  }
  return result;
}

function checkSecurityHeaders(urlStr) {
  const headers = [
    'X-Content-Type-Options',
    'X-Frame-Options',
    'Content-Security-Policy',
    'Strict-Transport-Security',
    'X-XSS-Protection',
    'Referrer-Policy',
    'Permissions-Policy',
    'Cross-Origin-Opener-Policy',
    'Cross-Origin-Embedder-Policy',
    'Cross-Origin-Resource-Policy',
    'Origin-Agent-Cluster',
  ];
  const result = { check: 'security-headers', url: urlStr, headers: {}, missing: [], present: [] };
  try {
    const output = runCommand(`curl -sI --max-time 10 "${urlStr}"`, 15000);
    const headerLines = output.split('\n');
    for (const line of headerLines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0) {
        const key = line.substring(0, colonIdx).trim();
        const value = line.substring(colonIdx + 1).trim();
        result.headers[key.toLowerCase()] = value;
      }
    }
    for (const h of headers) {
      if (result.headers[h.toLowerCase()]) {
        result.present.push(h);
      } else {
        result.missing.push(h);
      }
    }
  } catch (e) {
    result.details = `Error: ${e.message}`;
  }
  return result;
}

function queryCVE(hostname, port) {
  const cves = [];
  try {
    const output = runCommand(
      `curl -s "https://cve.circl.lu/api/search/${hostname}" --max-time 15 2>/dev/null || echo "[]"`,
      20000
    );
    if (output.trim() && output.trim() !== '[]') {
      try {
        const parsed = JSON.parse(output);
        if (Array.isArray(parsed)) {
          for (const item of parsed.slice(0, 10)) {
            cves.push({
              id: item.id || 'Unknown',
              cvss: item.cvss || 'N/A',
              summary: item.summary || 'No description available',
              published: item.published || 'Unknown',
              modified: item.modified || 'Unknown',
            });
          }
        }
      } catch (e) {
        // JSON parse failed, skip
      }
    }
  } catch (e) {
    // CVE query failed, skip
  }
  return cves;
}

function checkCommonVulnerabilities(hostname, port) {
  const checks = [];
  const baseUrl = `${protocol}://${hostname}${port !== (protocol === 'https:' ? 443 : 80) ? `:${port}` : ''}`;

  checks.push(checkCurl(baseUrl, 'base-url'));
  checks.push(checkCurl(`${baseUrl}/robots.txt`, 'robots-txt'));
  checks.push(checkCurl(`${baseUrl}/sitemap.xml`, 'sitemap-xml'));
  checks.push(checkCurl(`${baseUrl}/.env`, 'dot-env-exposure'));
  checks.push(checkCurl(`${baseUrl}/admin`, 'admin-panel'));
  checks.push(checkCurl(`${baseUrl}/.git/config`, 'git-config-exposure'));
  checks.push(checkCurl(`${baseUrl}/api`, 'api-endpoint'));
  checks.push(checkCurl(`${baseUrl}/debug`, 'debug-endpoint'));
  checks.push(checkCurl(`${baseUrl}/phpinfo.php`, 'phpinfo-exposure'));
  checks.push(checkCurl(`${baseUrl}/wp-login.php`, 'wp-login-exposure'));
  checks.push(checkCurl(`${baseUrl}/server-status`, 'server-status-exposure'));
  checks.push(checkCurl(`${baseUrl}/.well-known/security.txt`, 'security-txt'));
  checks.push(checkCurl(`${baseUrl}/actuator/health`, 'spring-actuator'));
  checks.push(checkCurl(`${baseUrl}/graphql`, 'graphql-endpoint'));
  checks.push(checkCurl(`${baseUrl}/swagger-ui.html`, 'swagger-ui'));
  checks.push(checkCurl(`${baseUrl}/api/v1/users`, 'api-user-endpoint'));
  checks.push(checkCurl(`${baseUrl}/backup`, 'backup-endpoint'));
  checks.push(checkCurl(`${baseUrl}/config`, 'config-exposure'));
  checks.push(checkCurl(`${baseUrl}/test`, 'test-endpoint'));
  checks.push(checkSecurityHeaders(baseUrl));

  return checks;
}

function checkMobileAppSecurity(apkPath) {
  const results = [];
  const apkName = path.basename(apkPath);

  results.push({
    check: 'apk-exists',
    passed: fs.existsSync(apkPath),
    details: fs.existsSync(apkPath) ? `APK file found: ${apkName}` : `APK file not found: ${apkPath}`,
  });

  if (fs.existsSync(apkPath)) {
    const fileSize = fs.statSync(apkPath).size;
    results.push({
      check: 'apk-size',
      passed: fileSize < 100 * 1024 * 1024,
      details: `File size: ${(fileSize / 1024 / 1024).toFixed(2)} MB`,
    });

    if (checkToolAvailable('androguard')) {
      try {
        const androguardOutput = runCommand(`androguard permissions "${apkPath}" 2>&1 | head -20`, 30000);
        results.push({
          check: 'androguard-permissions',
          passed: true,
          details: `Permissions extracted: ${androguardOutput.split('\n').filter(l => l.trim()).length} lines`,
          raw: androguardOutput.substring(0, 500),
        });
      } catch (e) {
        results.push({
          check: 'androguard-permissions',
          passed: false,
          details: `androguard analysis failed: ${e.message}`,
        });
      }
    } else {
      results.push({
        check: 'androguard-permissions',
        passed: false,
        details: 'androguard not available — install with: pip3 install androguard',
      });
    }

    if (checkToolAvailable('apktool')) {
      try {
        const apktoolOutput = runCommand(`apktool d -f -o /tmp/scan-apktool "${apkPath}" 2>&1 | tail -5`, 60000);
        results.push({
          check: 'apktool-decompile',
          passed: true,
          details: 'APK decompiled successfully — check /tmp/scan-apktool for smali and resources',
        });
      } catch (e) {
        results.push({
          check: 'apktool-decompile',
          passed: false,
          details: `apktool decompilation failed: ${e.message}`,
        });
      }
    } else {
      results.push({
        check: 'apktool-decompile',
        passed: false,
        details: 'apktool not available — install with: apt install apktool',
      });
    }
  }

  return results;
}

console.log(`\n========== Vulnerability Scan: ${target} ==========\n`);

if (isApk) {
  console.log('[0/6] Mobile App Security Analysis');
  findings.mobileScannerSuggestions = getMobileScannerSuggestions();
  findings.mobileAppChecks = checkMobileAppSecurity(target);

  console.log('  Suggested Mobile Application Vulnerability Scanners:');
  for (const scanner of findings.mobileScannerSuggestions) {
    const status = scanner.available ? ' [INSTALLED]' : '';
    console.log(`    ${scanner.name}${status}`);
    console.log(`      ${scanner.description}`);
    console.log(`      Install: ${scanner.install}`);
    console.log(`      Usage:   ${scanner.usage}`);
    console.log('');
  }

  console.log('  Mobile App Security Checks:');
  for (const check of findings.mobileAppChecks) {
    const icon = check.passed ? '✅' : '❌';
    console.log(`    ${icon} ${check.check}: ${check.details}`);
  }
  console.log('');
} else {
  console.log(`[1/5] Running nmap port scan...`);
  findings.nmap = { raw: '', ports: [] };
  const nmapOutput = runCommand(`nmap -sV -T4 --top-ports 1000 --open ${hostname}`, 120000);
  findings.nmap.raw = nmapOutput;
  findings.nmap.ports = parseNmapOutput(nmapOutput);
  console.log(`  Found ${findings.nmap.ports.length} open port(s)`);
  for (const p of findings.nmap.ports) {
    console.log(`    ${p.port} - ${p.service} ${p.info}`);
  }

  console.log(`\n[2/5] Running nikto web scan...`);
  findings.nikto = { raw: '', findings: [] };
  const niktoOutput = runCommand(`nikto -h ${target} -Format txt -nointeractive 2>&1`, 120000);
  findings.nikto.raw = niktoOutput;
  findings.nikto.findings = parseNiktoOutput(niktoOutput);
  console.log(`  Found ${findings.nikto.findings.length} nikto finding(s)`);

  console.log(`\n[3/5] Running curl-based vulnerability checks...`);
  findings.curlChecks = checkCommonVulnerabilities(hostname, port);
  findings.curlFailures = findings.curlChecks.filter((c) => !c.passed && c.statusCode && c.statusCode >= 400);
  console.log(`  ${findings.curlFailures.length} potential exposure(s) found`);
  for (const c of findings.curlChecks) {
    if (c.statusCode && c.statusCode >= 400) {
      console.log(`    [!] ${c.check}: ${c.details}`);
    }
  }

  console.log(`\n[4/5] Checking security headers...`);
  findings.headerCheck = findings.curlChecks.find((c) => c.check === 'security-headers');
  if (findings.headerCheck) {
    console.log(`  Present (${findings.headerCheck.present.length}): ${findings.headerCheck.present.join(', ') || 'none'}`);
    console.log(`  Missing (${findings.headerCheck.missing.length}): ${findings.headerCheck.missing.join(', ') || 'none'}`);
  }

  console.log(`\n[5/5] Querying CVE database...`);
  findings.cves = queryCVE(hostname, port);
  console.log(`  Found ${findings.cves.length} CVE(s)`);
  for (const cve of findings.cves) {
    console.log(`    ${cve.id} (CVSS: ${cve.cvss}) - ${cve.summary.substring(0, 80)}...`);
  }
}

const curlFailures = findings.curlChecks.filter((c) => !c.passed && c.statusCode && c.statusCode >= 400);
const headerCheck = findings.curlChecks.find((c) => c.check === 'security-headers');

findings.summary.totalFindings =
  (findings.nikto ? findings.nikto.findings.length : 0) +
  (findings.curlFailures ? findings.curlFailures.length : 0) +
  (findings.headerCheck ? findings.headerCheck.missing.length : 0) +
  findings.cves.length +
  (findings.mobileAppChecks ? findings.mobileAppChecks.filter((c) => !c.passed).length : 0);

const severityMap = { critical: 0, high: 0, medium: 0, low: 0 };
for (const cve of findings.cves) {
  const cvss = parseFloat(cve.cvss);
  if (cvss >= 9.0) severityMap.critical++;
  else if (cvss >= 7.0) severityMap.high++;
  else if (cvss >= 4.0) severityMap.medium++;
  else severityMap.low++;
}
findings.summary = { ...findings.summary, ...severityMap };

console.log(`\n========== Scan Summary ==========`);
console.log(`Target:        ${target}`);
if (!isApk) {
  console.log(`Open Ports:    ${findings.nmap.ports.length}`);
  console.log(`Nikto Findings: ${findings.nikto.findings.length}`);
}
console.log(`URL Exposures: ${findings.curlFailures ? findings.curlFailures.length : 0}`);
console.log(`Missing Headers: ${findings.headerCheck ? findings.headerCheck.missing.length : 0}`);
console.log(`CVEs Found:    ${findings.cves.length}`);
if (isApk) {
  console.log(`Mobile App Checks Failed: ${findings.mobileAppChecks ? findings.mobileAppChecks.filter((c) => !c.passed).length : 0}`);
}
console.log(`Total Findings: ${findings.summary.totalFindings}`);
console.log(`  Critical:    ${severityMap.critical}`);
console.log(`  High:        ${severityMap.high}`);
console.log(`  Medium:      ${severityMap.medium}`);
console.log(`  Low:         ${severityMap.low}`);
console.log(`==================================\n`);

fs.writeFileSync(scanJsonPath, JSON.stringify(findings, null, 2));
console.log(`JSON report written to: ${scanJsonPath}`);

const htmlReport = generateHtmlReport(findings);
fs.writeFileSync(scanHtmlPath, htmlReport);
console.log(`HTML report written to: ${scanHtmlPath}`);

function generateHtmlReport(data) {
  const portRows = (data.nmap && data.nmap.ports || []).map((p) =>
    `<tr><td>${esc(p.port)}</td><td>${esc(p.service)}</td><td>${esc(p.info)}</td></tr>`
  ).join('');

  const niktoRows = (data.nikto && data.nikto.findings || []).map((f) =>
    `<tr><td>${esc(f.id)}</td><td>${esc(f.description)}</td></tr>`
  ).join('');

  const curlRows = (data.curlChecks || []).map((c) =>
    `<tr class="${c.passed ? 'pass' : 'fail'}"><td>${esc(c.check)}</td><td>${esc(c.details)}</td><td>${c.statusCode || ''}</td><td>${c.passed ? '&#x2705;' : '&#x274C;'}</td></tr>`
  ).join('');

  const cveRows = (data.cves || []).map((c) =>
    `<tr class="${parseFloat(c.cvss) >= 7 ? 'critical' : parseFloat(c.cvss) >= 4 ? 'medium' : 'low'}"><td>${esc(c.id)}</td><td>${esc(c.cvss)}</td><td>${esc(c.summary)}</td><td>${esc(c.published)}</td></tr>`
  ).join('');

  const missingHeaders = data.curlChecks.find((c) => c.check === 'security-headers');
  const headerRows = (missingHeaders ? missingHeaders.missing : []).map((h) =>
    `<tr class="fail"><td>${esc(h)}</td><td>Missing</td></tr>`
  ).join('');

  const presentHeaders = missingHeaders ? missingHeaders.present : [];
  const headerPresentRows = presentHeaders.map((h) =>
    `<tr class="pass"><td>${esc(h)}</td><td>Present</td></tr>`
  ).join('');

  const mobileScannerRows = (data.mobileScannerSuggestions || []).map((s) =>
    `<tr class="${s.available ? 'pass' : 'fail'}"><td>${esc(s.name)}</td><td>${esc(s.description)}</td><td>${s.available ? 'Installed' : 'Not installed'}</td><td>${esc(s.install)}</td></tr>`
  ).join('');

  const mobileCheckRows = (data.mobileAppChecks || []).map((c) =>
    `<tr class="${c.passed ? 'pass' : 'fail'}"><td>${esc(c.check)}</td><td>${esc(c.details)}</td><td>${c.passed ? '&#x2705;' : '&#x274C;'}</td></tr>`
  ).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Vulnerability Scan Report - ${esc(data.target)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 1200px; margin: 0 auto; padding: 20px; background: #f5f5f5; color: #333; }
  h1 { color: #d32f2f; border-bottom: 3px solid #d32f2f; padding-bottom: 10px; }
  h2 { color: #1976d2; margin-top: 30px; border-bottom: 2px solid #e0e0e0; padding-bottom: 5px; }
  h3 { color: #388e3c; margin-top: 20px; }
  .summary { display: flex; gap: 15px; flex-wrap: wrap; margin: 20px 0; }
  .summary-card { background: white; border-radius: 8px; padding: 15px 25px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); text-align: center; min-width: 120px; }
  .summary-card .number { font-size: 2em; font-weight: bold; }
  .summary-card.critical .number { color: #d32f2f; }
  .summary-card.high .number { color: #f57c00; }
  .summary-card.medium .number { color: #fbc02d; }
  .summary-card.low .number { color: #388e3c; }
  .summary-card.total .number { color: #1976d2; }
  table { width: 100%; border-collapse: collapse; background: white; box-shadow: 0 2px 4px rgba(0,0,0,0.1); margin: 10px 0; }
  th, td { padding: 10px 15px; text-align: left; border-bottom: 1px solid #e0e0e0; }
  th { background: #1976d2; color: white; }
  tr.pass { background: #e8f5e9; }
  tr.fail { background: #ffebee; }
  tr.critical { background: #ffcdd2; }
  tr.medium { background: #fff9c4; }
  tr.low { background: #e8f5e9; }
  .meta { color: #666; font-size: 0.9em; margin: 5px 0; }
  .timestamp { color: #999; font-size: 0.8em; margin-top: 20px; }
  pre { background: #263238; color: #eeffff; padding: 15px; border-radius: 4px; overflow-x: auto; font-size: 0.85em; }
  .scanner-card { background: white; border-radius: 8px; padding: 15px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); margin: 10px 0; }
  .scanner-card h3 { margin-top: 0; }
  .scanner-card.installed { border-left: 4px solid #388e3c; }
  .scanner-card.not-installed { border-left: 4px solid #d32f2f; }
  .scanner-card code { background: #f5f5f5; padding: 2px 6px; border-radius: 3px; font-size: 0.9em; }
  .details { background: white; border-radius: 8px; padding: 15px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); margin: 10px 0; }
  .details table { margin: 0; }
</style>
</head>
<body>
<h1>&#x1f6e1; Vulnerability Scan Report</h1>
<p class="meta"><strong>Target:</strong> ${esc(data.target)}</p>
<p class="meta"><strong>Hostname:</strong> ${esc(data.hostname)} | <strong>Protocol:</strong> ${esc(data.protocol)} | <strong>Port:</strong> ${esc(String(data.port))}</p>
<p class="meta"><strong>IP Address:</strong> ${esc(data.isIp ? 'Yes' : 'No')} | <strong>Mobile App:</strong> ${esc(data.isApk ? 'Yes' : 'No')} | <strong>Timestamp:</strong> ${esc(data.timestamp)}</p>

<div class="summary">
  <div class="summary-card total"><div class="number">${data.summary.totalFindings}</div>Total</div>
  <div class="summary-card critical"><div class="number">${data.summary.critical}</div>Critical</div>
  <div class="summary-card high"><div class="number">${data.summary.high}</div>High</div>
  <div class="summary-card medium"><div class="number">${data.summary.medium}</div>Medium</div>
  <div class="summary-card low"><div class="number">${data.summary.low}</div>Low</div>
</div>

<h2>&#x1f50d; Nmap Port Scan</h2>
<p class="meta">Open ports detected on ${esc(data.hostname)}</p>
<table>
<tr><th>Port</th><th>Service</th><th>Info</th></tr>
${portRows || '<tr><td colspan="3">No open ports found</td></tr>'}
</table>

<h2>&#x1f6e1; Nikto Web Vulnerabilities</h2>
<p class="meta">Nikto scan results for ${esc(data.target)}</p>
<table>
<tr><th>ID</th><th>Description</th></tr>
${niktoRows || '<tr><td colspan="2">No nikto findings</td></tr>'}
</table>

<h2>&#x1f50c; URL Exposure Checks</h2>
<table>
<tr><th>Check</th><th>Details</th><th>Status Code</th><th>Status</th></tr>
${curlRows}
</table>

<h2>&#x1f6e0; Security Headers</h2>
<table>
<tr><th>Header</th><th>Status</th></tr>
${headerPresentRows}
${headerRows}
</table>

<h2>&#x1f4c4; Known CVEs</h2>
<table>
<tr><th>CVE ID</th><th>CVSS</th><th>Summary</th><th>Published</th></tr>
${cveRows || '<tr><td colspan="4">No CVEs found</td></tr>'}
</table>

${data.isApk ? `
<h2>&#x1f4f1; Mobile App Security Scanners</h2>
<p class="meta">Suggested mobile application vulnerability scanners for this APK/IPA file</p>
${(data.mobileScannerSuggestions || []).map(s => `
<div class="scanner-card ${s.available ? 'installed' : 'not-installed'}">
  <h3>${esc(s.name)} ${s.available ? '&#x2705;' : '&#x274C;'}</h3>
  <p>${esc(s.description)}</p>
  <p><strong>Install:</strong> <code>${esc(s.install)}</code></p>
  <p><strong>Usage:</strong> <code>${esc(s.usage)}</code></p>
</div>
`).join('')}

<h3>Mobile App Security Checks</h3>
<table>
<tr><th>Check</th><th>Details</th><th>Status</th></tr>
${mobileCheckRows || '<tr><td colspan="3">No mobile app checks performed</td></tr>'}
</table>
` : ''}

<h2>&#x1f4ca; Raw nmap Output</h2>
<pre>${esc(data.nmap ? data.nmap.raw : 'No nmap data')}</pre>

<p class="timestamp">Report generated on ${esc(data.timestamp)}</p>
</body>
</html>`;
}

function esc(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}