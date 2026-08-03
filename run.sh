#!/usr/bin/env bash
#
# cross-platform-tests executable launcher
#
# A self-contained entry point so this suite can be run as:
#   ./run.sh install
#   ./run.sh android
#   ./run.sh ios
#   ./run.sh all
#   ./run.sh report
#   ./run.sh clean
#
# without needing to remember the underlying npm script names.

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &>/dev/null && pwd)"
cd "$SCRIPT_DIR"

BOLD='\033[1m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
RED='\033[0;31m'
RESET='\033[0m'

log()   { echo -e "${GREEN}==>${RESET} ${BOLD}$*${RESET}"; }
warn()  { echo -e "${YELLOW}warning:${RESET} $*"; }
error() { echo -e "${RED}error:${RESET} $*" >&2; }

usage() {
  cat <<EOF
Usage: ./run.sh <command>

Commands:
  install     Install npm dependencies (npm install)
  android     Run the suite against the Android emulator only,
               then auto-generate HTML + JSON reports
  ios         Run the suite against the iOS simulator only,
               then auto-generate HTML + JSON reports
  all         Run Android and iOS in parallel, then generate
               a single combined HTML + JSON report
  scan <url|ip>  Scan a URL or IP address for vulnerabilities
               and CVEs, then generate HTML + JSON reports
  report      (Re)generate and summarize the combined report from
               whatever is currently in reports/allure-results
  open        Open the last generated combined HTML report
  clean       Remove reports/allure-results, reports/allure-report,
               reports/appium-logs, reports/report-summary.json,
               and reports/scan-* (fresh slate before a real run)
  doctor      Check that required tooling (node, npm, appium) is
               present and print versions
  help        Show this message

Examples:
  ./run.sh install
  ./run.sh clean && ./run.sh all
  ./run.sh android
EOF
}

require_node_modules() {
  if [ ! -d "$SCRIPT_DIR/node_modules" ]; then
    error "node_modules not found. Run './run.sh install' first."
    exit 1
  fi
}

cmd_install() {
  log "Installing npm dependencies"
  npm install
  log "Install complete"
}

cmd_doctor() {
  log "Checking environment"
  local ok=1

  if command -v node >/dev/null 2>&1; then
    echo "  node:   $(node --version)"
  else
    error "  node: not found"
    ok=0
  fi

  if command -v npm >/dev/null 2>&1; then
    echo "  npm:    $(npm --version)"
  else
    error "  npm: not found"
    ok=0
  fi

  if [ -d "$SCRIPT_DIR/node_modules/.bin" ] && [ -x "$SCRIPT_DIR/node_modules/.bin/appium" ]; then
    echo "  appium: $("$SCRIPT_DIR/node_modules/.bin/appium" --version 2>/dev/null || echo 'installed (version check failed)')"
  else
    warn "  appium: not installed locally yet (run './run.sh install')"
  fi

  if command -v adb >/dev/null 2>&1; then
    echo "  adb:    $(adb --version | head -1)"
  else
    warn "  adb: not found on PATH — required for the Android emulator leg"
  fi

  if command -v xcrun >/dev/null 2>&1; then
    echo "  xcrun:  found (iOS simulator tooling present — macOS only)"
  else
    warn "  xcrun: not found — expected on Linux; iOS leg requires a macOS host"
  fi

  if [ "$ok" -eq 1 ]; then
    log "Core tooling OK"
  else
    error "Missing core tooling — install Node.js/npm before continuing"
    exit 1
  fi
}

cmd_android() {
  require_node_modules
  log "Running suite on Android"
  npm run test:android
  log "Generating reports"
  npm run report:merge
}

cmd_ios() {
  require_node_modules
  if [[ "$(uname -s)" != "Darwin" ]]; then
    warn "iOS/XCUITest requires a macOS host with Xcode + Simulator. Detected: $(uname -s)."
    warn "Continuing anyway — this will fail unless run on macOS."
  fi
  log "Running suite on iOS"
  npm run test:ios
  log "Generating reports"
  npm run report:merge
}

cmd_all() {
  require_node_modules
  log "Running suite on Android + iOS in parallel"
  npm run test:all
  log "Generating combined report"
  npm run report:merge
}

cmd_report() {
  require_node_modules
  log "Generating combined report from reports/allure-results"
  npm run report:merge
}

cmd_open() {
  require_node_modules
  if [ ! -d "$SCRIPT_DIR/reports/allure-report" ] || [ -z "$(ls -A "$SCRIPT_DIR/reports/allure-report" 2>/dev/null)" ]; then
    error "No report found. Run './run.sh report' (or 'all') first."
    exit 1
  fi
  log "Opening combined report"
  warn "This starts a local server in the foreground and blocks until you press Ctrl+C."
  warn "Do not run this command from a script, CI job, or anything expecting it to return."
  npm run report:open
}

cmd_clean() {
  log "Cleaning report artifacts"
  rm -rf "$SCRIPT_DIR/reports/allure-results" "$SCRIPT_DIR/reports/allure-report" "$SCRIPT_DIR/reports/appium-logs" "$SCRIPT_DIR/reports/report-summary.json" "$SCRIPT_DIR/reports/scan-results.json" "$SCRIPT_DIR/reports/scan-report.html"
  mkdir -p "$SCRIPT_DIR/reports/allure-results" "$SCRIPT_DIR/reports/allure-report" "$SCRIPT_DIR/reports/appium-logs"
  log "Clean complete"
}

cmd_scan() {
  local scan_target="${2:-}"
  if [ -z "$scan_target" ]; then
    error "Please provide a URL or IP address to scan."
    echo ""
    echo "Usage: ./run.sh scan <url-or-ip>"
    echo "Examples:"
    echo "  ./run.sh scan https://example.com"
    echo "  ./run.sh scan 192.168.1.1"
    exit 1
  fi
  require_node_modules
  log "Scanning target: $scan_target"
  node scripts/scan.js "$scan_target"
  log "Scan complete. Reports generated in reports/"
}

main() {
  local cmd="${1:-help}"
  case "$cmd" in
    install) cmd_install ;;
    android) cmd_android ;;
    ios)     cmd_ios ;;
    all)     cmd_all ;;
    scan)    cmd_scan "$@" ;;
    report)  cmd_report ;;
    open)    cmd_open ;;
    clean)   cmd_clean ;;
    doctor)  cmd_doctor ;;
    help|-h|--help) usage ;;
    *)
      error "Unknown command: $cmd"
      echo ""
      usage
      exit 1
      ;;
  esac
}

main "$@"
