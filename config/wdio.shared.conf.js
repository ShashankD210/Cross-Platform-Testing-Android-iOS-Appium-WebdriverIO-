/**
 * Shared config: everything that is NOT platform-specific lives here.
 * wdio.android.conf.js and wdio.ios.conf.js both spread this object and
 * only override capabilities + port. This is what makes it "one logical
 * test suite" rather than two forked suites.
 */
exports.config = {
  runner: 'local',

  // Both platform configs point at the SAME spec files.
  specs: ['../tests/**/*.spec.js'],

  maxInstances: 1, // per-platform session concurrency; parallelism across
                    // platforms is handled by scripts/run-parallel.js (Step 4)

  logLevel: 'info',
  bail: 0,
  waitforTimeout: 15000,
  connectionRetryTimeout: 120000,
  connectionRetryCount: 3,

  services: [],

  framework: 'mocha',
  mochaOpts: {
    ui: 'bdd',
    timeout: 120000
  },
  autoCompileOpts: {
    autoCompile: false
  },

  reporters: [
    'spec',
    [
      'allure',
      {
        // A shared results directory means Android + iOS results merge
        // into ONE combined report (Step 5) instead of two separate ones.
        outputDir: '../reports/allure-results',
        disableWebdriverIOLog: true,
        useCucumberStepReporter: false,
        addConsoleLogs: true
      }
    ]
  ],

  // Note: the *describe title* platform tag is set via process.env.TEST_PLATFORM
  // at the top of wdio.android.conf.js / wdio.ios.conf.js (load-time, before
  // spec files are collected). This hook is kept for any future per-session
  // setup (e.g. logging the resolved capabilities) but nothing depends on it
  // for correctness.
  before: function (capabilities, specs) {
    global.platform = capabilities.platform || capabilities['appium:platform'];
    console.log(`Session started for platform: ${global.platform}`);
  }
};
