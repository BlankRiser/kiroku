const { AndroidConfig, withAndroidManifest } = require("expo/config-plugins");

const { getMainApplicationOrThrow } = AndroidConfig.Manifest;

function withCleartextTraffic(config) {
  return withAndroidManifest(config, (modConfig) => {
    const mainApplication = getMainApplicationOrThrow(modConfig.modResults);
    mainApplication.$["android:usesCleartextTraffic"] = "true";
    return modConfig;
  });
}

module.exports = withCleartextTraffic;
