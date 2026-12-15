const {
  withVarlockMetroConfig,
} = require("@varlock/expo-integration/metro-config");
const { getDefaultConfig } = require("expo/metro-config");
const {
  wrapWithReanimatedMetroConfig,
} = require("react-native-reanimated/metro-config");
const { withUniwindConfig } = require("uniwind/metro");

/** @type {import('expo/metro-config').MetroConfig} */
// biome-ignore lint/correctness/noGlobalDirnameFilename: metro.config.js must be CommonJS
const config = getDefaultConfig(__dirname);

const EXTRA_THEMES = [
  "paper-light",
  "paper-dark",
  "midnight-light",
  "midnight-dark",
  "latte-light",
  "latte-dark",
  "mist-light",
  "mist-dark",
  "dusk-light",
  "dusk-dark",
  "catppuccin-light",
  "catppuccin-dark",
  "dracula-light",
  "dracula-dark",
  "vesper-light",
  "vesper-dark",
  "t3-chat-light",
  "t3-chat-dark",
  "tokyo-night-light",
  "tokyo-night-dark",
  "nord-light",
  "nord-dark",
  "poimandres-light",
  "poimandres-dark",
  "vitesse-light",
  "vitesse-dark",
  "night-owl-light",
  "night-owl-dark",
  "rose-pine-light",
  "rose-pine-dark",
  "gruvbox-light",
  "gruvbox-dark",
];

const uniwindConfig = withUniwindConfig(wrapWithReanimatedMetroConfig(config), {
  cssEntryFile: "./global.css",
  dtsFile: "./uniwind-types.d.ts",
  extraThemes: EXTRA_THEMES,
});

module.exports = withVarlockMetroConfig(uniwindConfig);
