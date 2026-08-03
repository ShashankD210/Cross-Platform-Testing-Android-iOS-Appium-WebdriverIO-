/**
 * Step 1: Define two capability sets (Android + iOS)
 *
 * Centralizing capabilities here means both wdio configs (and the parallel
 * runner) pull from a single source of truth. Env vars let CI override
 * device/app details without touching code.
 */

const androidCapabilities = {
  platformName: 'Android',
  'appium:automationName': 'UiAutomator2',
  'appium:deviceName': process.env.ANDROID_DEVICE_NAME || 'Pixel_7_API_34',
  'appium:platformVersion': process.env.ANDROID_PLATFORM_VERSION || '14.0',
  'appium:app': process.env.ANDROID_APP_PATH || './apps/app-android.apk',
  'appium:appPackage': process.env.ANDROID_APP_PACKAGE || 'com.example.app',
  'appium:appActivity': process.env.ANDROID_APP_ACTIVITY || '.MainActivity',
  'appium:autoGrantPermissions': true,
  'appium:newCommandTimeout': 240,
  // Tags every session with a platform marker so the merged report
  // can group results correctly (Step 5).
  'appium:platform': 'android'
};

const iosCapabilities = {
  platformName: 'iOS',
  'appium:automationName': 'XCUITest',
  'appium:deviceName': process.env.IOS_DEVICE_NAME || 'iPhone 15',
  'appium:platformVersion': process.env.IOS_PLATFORM_VERSION || '17.5',
  'appium:app': process.env.IOS_APP_PATH || './apps/app-ios.app',
  'appium:bundleId': process.env.IOS_BUNDLE_ID || 'com.example.app',
  'appium:autoAcceptAlerts': true,
  'appium:newCommandTimeout': 240,
  'appium:platform': 'ios'
};

module.exports = { androidCapabilities, iosCapabilities };
