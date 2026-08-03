# Cross-Platform Testing: Android + iOS (Appium + WebdriverIO)

One logical test suite (`tests/login.spec.js`) executes unmodified against
both an Android emulator and an iOS simulator.

## How this maps to the 5 implementation steps

| Step | Where |
|---|---|
| 1. Two capability sets | `config/capabilities.js` (androidCapabilities / iosCapabilities) |
| 2. Locator abstraction | `pageobjects/locators.js` → `getElement(driver, path)` |
| 3. Same scenario, both platforms | `tests/login.spec.js` — zero platform branching |
| 4. Parallel execution | `scripts/run-parallel.js` (two Appium ports: 4723 Android, 4724 iOS) |
| 5. Single combined report | `wdio.shared.conf.js` writes both runs into one `reports/allure-results` dir; `scripts/merge-reports.js` generates the combined HTML report and a JSON summary (`reports/report-summary.json`) |
| Executable entry point | `run.sh` — a `chmod +x` Linux/macOS bash launcher wrapping all of the above (`install`, `android`, `ios`, `all`, `report`, `open`, `clean`, `doctor`) |

## Fixes applied

- **Describe-title race condition**: the test spec originally read a
  `global.platform` variable set inside a WDIO `before` hook to build its
  `describe()` title. Hook execution order relative to Mocha's spec-file
  loading isn't something to depend on, so this could silently show
  `platform=unknown` in reports. Fixed by setting `process.env.TEST_PLATFORM`
  synchronously at the top of `wdio.android.conf.js` / `wdio.ios.conf.js`,
  which is guaranteed to run before any spec file is loaded.
- **Stale sample data**: report-generation scripts were validated against
  hand-written sample Allure results during development; `run.sh clean`
  (or `rm reports/allure-results/*-result.json`) should always be run
  before a real device run so old data can't mix in.
- **`allure open` blocks forever**: it's a foreground static-file server
  that only exits on Ctrl+C — never call `./run.sh open` / `npm run
  report:open` from a script, CI job, or anything else expecting it to
  return.
- **Appium port conflict in parallel runs**: `wdio.shared.conf.js` previously
  started the Appium service without an explicit port, causing both Android
  and iOS configs to collide on port 4723. Fixed by moving the Appium service
  configuration into each platform config (`wdio.android.conf.js` /
  `wdio.ios.conf.js`) with `args: { address: 'localhost', port: 4723/4724 }`.
- **ts-node incompatibility with Node.js 20**: `ts-node` v9.x (a transitive
  dependency of `appium`) is incompatible with Node.js 20's ESM loader API.
  Upgraded to `ts-node` v10.x and added `autoCompileOpts: { autoCompile: false }`
  to `wdio.shared.conf.js` to prevent WebdriverIO from auto-loading TypeScript
  compilers.
- **Operator precedence bug in `run-parallel.js`**: `androidResult.code || iosResult.code ? 1 : 0`
  was parsed as `androidResult.code || (iosResult.code ? 1 : 0)` due to `||`
  having higher precedence than `? :`. Fixed by adding parentheses:
  `(androidResult.code || iosResult.code) ? 1 : 0`.
- **Inconsistent `npx` prefix in `merge-reports.js`**: changed `npx allure generate`
  to `allure generate` to match the `package.json` scripts.

## Prerequisites

- Node.js 20+ (ts-node v10 requires Node.js 18+; Node.js 20 is recommended)
- Appium 2.x with drivers: `appium driver install uiautomator2` and
  `appium driver install xcuitest`
- Android: Android Studio + an AVD emulator running (`ANDROID_DEVICE_NAME`
  must match a running/bootable emulator, e.g. via `emulator -avd <name>`)
- iOS: Xcode + a simulator (macOS only — XCUITest cannot run on Linux/Windows)
- Your app builds in `apps/` (place `app-android.apk` and `app-ios.app` here, or set
  `ANDROID_APP_PATH` / `IOS_APP_PATH` env vars).

## Install

```bash
npm install
# or:
./run.sh install
```

## Run

There are two equivalent ways to drive this: raw npm scripts, or the
`run.sh` executable wrapper (recommended — has extra guard rails and an
environment check).

### Via run.sh (recommended)

```bash
./run.sh doctor    # check node/npm/appium/adb/xcrun are present
./run.sh install   # npm install
./run.sh clean     # wipe any stale report data before a real run
./run.sh android   # Android only, then auto-generates HTML + JSON reports
./run.sh ios       # iOS only (macOS host required), then auto-generates HTML + JSON reports
./run.sh all       # both, in parallel, then auto-generates combined HTML + JSON report
./run.sh scan <url-or-ip>   # scan a URL or IP for vulnerabilities and CVEs
./run.sh report    # (re)generate + summarize the combined report on demand
./run.sh open      # opens the report — BLOCKS in the foreground (Ctrl+C to stop);
                     # don't call this from CI/scripts
```

### Reports

After each scan (test run or vulnerability scan), detailed reports are automatically generated:

| Report | Path | Format | Details |
|--------|------|--------|---------|
| HTML Allure report | `reports/allure-report/index.html` | HTML | Full test execution report with timelines |
| JSON test summary | `reports/report-summary.json` | JSON | Per-platform pass/fail, test details, timestamps |
| HTML scan report | `reports/scan-report.html` | HTML | Vulnerability scan with all findings, severity, CVEs |
| JSON scan results | `reports/scan-results.json` | JSON | Machine-readable scan data for CI consumption |

The JSON summaries include per-platform pass/fail tallies, individual test details, timestamps, severity breakdowns, and links to HTML reports. Use `npm run report:json` to regenerate the JSON summary without regenerating the HTML report.

### Vulnerability Scanning

The scanner checks URLs and IP addresses for:

- **Open ports** via `nmap` — top 1000 ports with service detection
- **Web vulnerabilities** via `nikto` — web server vulnerability scanner
- **URL exposures** via `curl` — checks for `.env`, `.git/config`, `phpinfo.php`, admin panels, API endpoints, and 20+ common exposures
- **Security headers** — checks for 11 security headers (CSP, HSTS, X-Frame-Options, etc.)
- **Known CVEs** — queries the CIRCL CVE database for the target hostname
- **Mobile app analysis** — when scanning an APK/IPA file, suggests mobile vulnerability scanners and runs app-specific checks

Suggested Mobile Application Vulnerability Scanners (auto-detected during APK/IPA scan):

| Scanner | Description | Install |
|---------|-------------|---------|
| **MobSF** | All-in-one mobile app security scanner — malware analysis, vulnerability scanning, privacy analysis | `pip3 install mobsf` |
| **Androguard** | Android app analysis toolkit — decompiling, static analysis | `pip3 install androguard` |
| **QARK** | Android security review toolkit | `pip3 install qark` |
| **jadx** | Android APK decompiler for manual review | Download from GitHub |
| **apktool** | Android APK decoder for smali/resource analysis | `apt install apktool` |
| **nuclei** | Fast template-based vulnerability scanner | `go install nuclei` |
| **OWASP ZAP** | Web app security scanner (also tests mobile backends) | Download from zaproxy.org |

Usage:
```bash
./run.sh scan https://example.com
./run.sh scan 192.168.1.1
./run.sh scan /path/to/app.apk
npm run scan -- https://example.com
```

Scan reports are saved to `reports/scan-report.html` and `reports/scan-results.json`.

Run `./run.sh` or `./run.sh help` for the full command list. If it's not
executable after cloning/unzipping, run `chmod +x run.sh` once.

### Via npm directly

```bash
npm run test:android   # Android only, then auto-generates HTML + JSON reports
npm run test:ios       # iOS only, then auto-generates HTML + JSON reports
npm run test:all       # both, in parallel, then auto-generates combined HTML + JSON report
npm run scan -- <url-or-ip>   # scan a URL or IP for vulnerabilities and CVEs
npm run report:merge   # generate/re-generate combined HTML + JSON reports from existing results
npm run report:json    # generate/re-generate only the JSON summary
npm run report:open    # opens the HTML report — BLOCKS in the foreground
```

## Design notes

- **Why one spec file works on both platforms:** the spec never touches a
  selector string directly. It calls page object methods (`LoginPage.login()`,
  `HomePage.search()`), which call `getElement(driver, 'loginScreen.usernameField')`,
  which resolves the platform from `driver.capabilities.platformName` and
  looks up the matching selector in `locatorMap`. Add a new screen/element
  once in `locators.js` with both an `android` and `ios` selector, and every
  test that references it works cross-platform automatically.

- **Why parallel execution is safe:** `wdio.android.conf.js` and
  `wdio.ios.conf.js` each spin up an independent Appium server instance on
  a distinct port (4723 / 4724), so there's no port collision or shared
  session state when `scripts/run-parallel.js` launches both `wdio run`
  processes concurrently via `Promise.all`. For distributing across
  multiple physical/cloud machines instead of one host, point both configs'
  `hostname`/`port` at a Selenium Grid or an Appium Grid hub instead of
  `localhost` — the rest of the config is unchanged.

- **Why the report is single/combined:** both configs' Allure reporter
  writes into the same `reports/allure-results` folder (not separate
  per-platform folders), so `allure generate` naturally aggregates results
  from both runs into one HTML report. `merge-reports.js` also prints a
  quick pass/fail tally split by platform straight from the raw result
  JSON, for a fast CI console check before opening the full report.

- **Why `autoCompileOpts: { autoCompile: false }`:** WebdriverIO v8 auto-detects
  TypeScript and loads `ts-node` as an ESM loader. This is unnecessary for
  this project (which uses plain JavaScript with CommonJS) and causes
  compatibility issues with Node.js 20. Disabling auto-compilation prevents
  this.

## Extending

- Add new screens: extend `locatorMap` in `pageobjects/locators.js`, then
  add a page object in `pageobjects/`.
- Add new scenarios: add a `.spec.js` file under `tests/` — it's picked up
  automatically by both platform configs since `specs` in
  `wdio.shared.conf.js` is a shared glob.
- CI: run `npm run test:all` as a single job (needs a macOS runner for the
  iOS leg), or split Android/iOS into two parallel CI jobs and merge their
  `allure-results` artifacts before running `report:merge`. The JSON summary
  (`reports/report-summary.json`) can be consumed programmatically in CI
  pipelines for pass/fail decisions without opening the HTML report.
- **Security scanning**: use `./run.sh scan <url-or-ip>` to scan URLs and IP
  addresses for open ports, web vulnerabilities, missing security headers,
  and known CVEs. Scan reports are saved as `reports/scan-report.html` and
  `reports/scan-results.json`.