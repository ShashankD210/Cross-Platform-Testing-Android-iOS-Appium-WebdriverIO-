const { getElement } = require('./locators');

/**
 * Page objects call getElement() instead of driver.$() directly.
 * This is the second layer of abstraction: tests call page object
 * methods; page objects call getElement(); getElement() resolves
 * the platform. Neither the test nor the page object method body
 * changes between Android and iOS.
 */
class LoginPage {
  constructor(driver) {
    this.driver = driver;
  }

  async login(username, password) {
    const usernameField = await getElement(this.driver, 'loginScreen.usernameField');
    const passwordField = await getElement(this.driver, 'loginScreen.passwordField');
    const loginButton = await getElement(this.driver, 'loginScreen.loginButton');

    await usernameField.waitForDisplayed({ timeout: 10000 });
    await usernameField.setValue(username);
    await passwordField.setValue(password);
    await loginButton.click();
  }

  async getErrorMessage() {
    const errorEl = await getElement(this.driver, 'loginScreen.errorMessage');
    await errorEl.waitForDisplayed({ timeout: 5000 });
    return errorEl.getText();
  }
}

module.exports = LoginPage;
