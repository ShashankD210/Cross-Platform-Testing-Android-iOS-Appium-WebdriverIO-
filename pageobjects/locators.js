/**
 * Step 2: Abstract platform-specific locators behind a single interface.
 *
 * Every screen's element IDs differ between the Android and iOS builds
 * (resource-id vs accessibility id/predicate strings). This map is the
 * ONLY place that knowledge lives. Tests and page objects never branch
 * on `driver.isAndroid` / `driver.isIOS` themselves — they just call
 * getElement('loginScreen.usernameField').
 */
const locatorMap = {
  loginScreen: {
    usernameField: {
      android: '~username_input', // ~ = accessibility id strategy
      ios: '~username_input'
    },
    passwordField: {
      android: '~password_input',
      ios: '~password_input'
    },
    loginButton: {
      android: 'id=com.example.app:id/btn_login',
      ios: '-ios predicate string:name == "loginButton"'
    },
    errorMessage: {
      android: 'id=com.example.app:id/tv_error',
      ios: '~error_message_label'
    }
  },
  homeScreen: {
    welcomeBanner: {
      android: 'id=com.example.app:id/tv_welcome',
      ios: '~welcome_banner'
    },
    profileTab: {
      android: '~tab_profile',
      ios: '~tab_profile'
    },
    searchInput: {
      android: 'id=com.example.app:id/et_search',
      ios: '~search_field'
    }
  },
  profileScreen: {
    editButton: {
      android: '~btn_edit_profile',
      ios: '~btn_edit_profile'
    },
    logoutButton: {
      android: 'id=com.example.app:id/btn_logout',
      ios: '~logout_button'
    }
  }
};

/**
 * getElement(driver, path)
 * @param {WebdriverIO.Browser} driver - active session (Android or iOS)
 * @param {string} path - dot path into locatorMap, e.g. 'loginScreen.usernameField'
 * @returns {WebdriverIO.Element} resolved element for the CURRENT platform
 */
async function getElement(driver, path) {
  const platform = driver.capabilities.platformName?.toLowerCase().includes('android')
    ? 'android'
    : 'ios';

  const parts = path.split('.');
  let node = locatorMap;
  for (const part of parts) {
    node = node[part];
    if (!node) {
      throw new Error(`No locator defined for path "${path}"`);
    }
  }

  const selector = node[platform];
  if (!selector) {
    throw new Error(`No locator defined for platform "${platform}" at path "${path}"`);
  }

  return driver.$(selector);
}

module.exports = { getElement, locatorMap };
