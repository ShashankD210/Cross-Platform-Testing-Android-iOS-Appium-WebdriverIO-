const { config: sharedConfig } = require('./wdio.shared.conf.js');
const { androidCapabilities } = require('./capabilities.js');

// Set BEFORE the spec files are ever loaded (config modules are required
// synchronously at process start, well ahead of Mocha collecting specs),
// unlike a wdio `before` hook whose timing relative to spec-file loading
// is not guaranteed. This is what tests/login.spec.js reads for its
// describe() title.
process.env.TEST_PLATFORM = 'android';

exports.config = {
  ...sharedConfig,
  port: 4723,
  path: '/',
  services: [
    [
      'appium',
      {
        args: { address: 'localhost', port: 4723 },
        logPath: '../reports/appium-logs/'
      }
    ]
  ],
  capabilities: [
    {
      ...androidCapabilities,
      platform: 'android',
      maxInstances: 1
    }
  ]
};
