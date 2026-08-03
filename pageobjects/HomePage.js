const { getElement } = require('./locators');

class HomePage {
  constructor(driver) {
    this.driver = driver;
  }

  async isWelcomeBannerDisplayed() {
    const banner = await getElement(this.driver, 'homeScreen.welcomeBanner');
    return banner.isDisplayed();
  }

  async search(term) {
    const searchInput = await getElement(this.driver, 'homeScreen.searchInput');
    await searchInput.waitForDisplayed({ timeout: 10000 });
    await searchInput.setValue(term);
  }

  async goToProfile() {
    const profileTab = await getElement(this.driver, 'homeScreen.profileTab');
    await profileTab.click();
  }
}

module.exports = HomePage;
