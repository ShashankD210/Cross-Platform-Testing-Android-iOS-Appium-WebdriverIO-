const { expect } = require('chai');
const LoginPage = require('../pageobjects/LoginPage');
const HomePage = require('../pageobjects/HomePage');

/**
 * Step 3: Same test scenario, run against Android emulator AND
 * iOS simulator. This file contains ZERO platform-specific code —
 * `browser` is whichever session wdio started (Android or iOS),
 * and all element resolution goes through the locator abstraction.
 *
 * `process.env.TEST_PLATFORM` (set synchronously at the top of
 * wdio.android.conf.js / wdio.ios.conf.js, before spec files are ever
 * loaded) is used only for descriptive logging/reporting, never for
 * branching logic.
 */
const platformLabel = process.env.TEST_PLATFORM || 'unknown';

describe(`Login flow [platform=${platformLabel}]`, function () {
  let loginPage;
  let homePage;

  before(async function () {
    loginPage = new LoginPage(browser);
    homePage = new HomePage(browser);
  });

  it('logs in successfully with valid credentials', async function () {
    await loginPage.login('testuser@example.com', 'ValidPass123!');

    const welcomeVisible = await homePage.isWelcomeBannerDisplayed();
    expect(welcomeVisible).to.equal(true);
  });

  it('shows an error message with invalid credentials', async function () {
    await loginPage.login('testuser@example.com', 'wrong-password');

    const errorText = await loginPage.getErrorMessage();
    expect(errorText.toLowerCase()).to.include('invalid');
  });

  it('allows searching from the home screen after login', async function () {
    await loginPage.login('testuser@example.com', 'ValidPass123!');
    await homePage.search('wireless headphones');

    // Assertion kept platform-agnostic via the same abstraction layer
    const searchField = await require('../pageobjects/locators').getElement(
      browser,
      'homeScreen.searchInput'
    );
    const value = await searchField.getValue();
    expect(value).to.equal('wireless headphones');
  });
});
