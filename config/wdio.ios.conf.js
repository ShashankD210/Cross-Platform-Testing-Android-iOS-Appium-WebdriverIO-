const { config: sharedConfig } = require('./wdio.shared.conf.js');
const { iosCapabilities } = require('./capabilities.js');

// See wdio.android.conf.js for why this is set here rather than in a
// wdio `before` hook.
process.env.TEST_PLATFORM = 'ios';

exports.config = {
  ...sharedConfig,
  port: 4724,
  path: '/',
  services: [
    [
      'appium',
      {
        args: { address: 'localhost', port: 4724 },
        logPath: '../reports/appium-logs/'
      }
    ]
  ],
  capabilities: [
    {
      ...iosCapabilities,
      platform: 'ios',
      maxInstances: 1
    }
  ]
};
