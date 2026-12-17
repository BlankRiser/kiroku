const fs = require("node:fs/promises");
const { createRequire } = require("node:module");
const path = require("node:path");
const {
  AndroidConfig,
  withDangerousMod,
  withFinalizedMod,
} = require("expo/config-plugins");

const {
  getMainActivityOrThrow,
  getMainApplicationOrThrow,
  readAndroidManifestAsync,
  writeAndroidManifestAsync,
} = AndroidConfig.Manifest;

const DPI_SIZES = [
  { folderName: "mipmap-mdpi", size: 48 },
  { folderName: "mipmap-hdpi", size: 72 },
  { folderName: "mipmap-xhdpi", size: 96 },
  { folderName: "mipmap-xxhdpi", size: 144 },
  { folderName: "mipmap-xxxhdpi", size: 192 },
];

const SHARE_ACTIONS = new Set([
  "android.intent.action.SEND",
  "android.intent.action.SEND_MULTIPLE",
]);

function toSnakeCase(name) {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[\s-]+/g, "_")
    .toLowerCase();
}

function isShareIntentFilter(intentFilter) {
  return Boolean(
    intentFilter.action?.some((action) =>
      SHARE_ACTIONS.has(action.$?.["android:name"])
    )
  );
}

function getAlternateIcons(config) {
  const plugin = config.plugins?.find(
    (entry) => Array.isArray(entry) && entry[0] === "expo-alternate-app-icons"
  );
  return Array.isArray(plugin?.[1]) ? plugin[1] : [];
}

function updateActivityAlias(alias, shareFilters) {
  const aliasName = alias.$?.["android:name"] ?? "";
  if (aliasName === ".MainActivityDefault") {
    alias.$["android:icon"] ??= "@mipmap/ic_launcher";
    alias.$["android:roundIcon"] ??= "@mipmap/ic_launcher_round";
  } else if (alias.$?.["android:icon"]) {
    alias.$["android:roundIcon"] ??= alias.$["android:icon"];
  }

  if (shareFilters.length === 0) {
    return;
  }

  const aliasFilters = alias["intent-filter"] ?? [];
  if (!aliasFilters.some(isShareIntentFilter)) {
    alias["intent-filter"] = [
      ...aliasFilters,
      ...structuredClone(shareFilters),
    ];
  }
}

function withShareIntentOnAliases(config) {
  return withFinalizedMod(config, [
    "android",
    async (modConfig) => {
      const manifestPath = path.join(
        modConfig.modRequest.platformProjectRoot,
        "app/src/main/AndroidManifest.xml"
      );
      const manifest = await readAndroidManifestAsync(manifestPath);
      const mainApplication = getMainApplicationOrThrow(manifest);
      const mainActivity = getMainActivityOrThrow(manifest);

      const existingFilters = mainActivity["intent-filter"] ?? [];
      const shareFilters = existingFilters.filter(isShareIntentFilter);

      if (shareFilters.length > 0) {
        mainActivity["intent-filter"] = existingFilters.filter(
          (filter) => !isShareIntentFilter(filter)
        );
      }

      for (const alias of mainApplication["activity-alias"] ?? []) {
        updateActivityAlias(alias, shareFilters);
      }

      await writeAndroidManifestAsync(manifestPath, manifest);
      return modConfig;
    },
  ]);
}

function withSolidLegacyMipmaps(config) {
  const alternateIcons = getAlternateIcons(config);

  return withDangerousMod(config, [
    "android",
    async (modConfig) => {
      const { projectRoot } = modConfig.modRequest;
      const appRequire = createRequire(
        require.resolve("expo-alternate-app-icons/package.json", {
          paths: [projectRoot],
        })
      );
      const { generateImageAsync } = appRequire("@expo/image-utils");
      const resRoot = path.join(projectRoot, "android/app/src/main/res");

      await Promise.all(
        alternateIcons
          .filter((iconConfig) => Boolean(iconConfig.ios))
          .map(async (iconConfig) => {
            const snakeName = toSnakeCase(iconConfig.name);
            const fileName = `ic_launcher_${snakeName}.png`;

            await Promise.all(
              DPI_SIZES.map(async ({ folderName, size }) => {
                const { source } = await generateImageAsync(
                  { projectRoot, cacheType: `solid-legacy-${snakeName}` },
                  {
                    src: iconConfig.ios,
                    width: size,
                    height: size,
                    resizeMode: "cover",
                  }
                );
                const targetDir = path.join(resRoot, folderName);
                await fs.mkdir(targetDir, { recursive: true });
                await fs.writeFile(path.join(targetDir, fileName), source);
              })
            );
          })
      );

      return modConfig;
    },
  ]);
}

function withThemedAndroidIcons(config) {
  return withSolidLegacyMipmaps(withShareIntentOnAliases(config));
}

module.exports = withThemedAndroidIcons;
