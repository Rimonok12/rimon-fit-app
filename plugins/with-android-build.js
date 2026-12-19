/**
 * Local build settings applied on every `expo prebuild`, so the android/
 * folder never needs to be committed:
 * - arm64-v8a only (modern phones; smaller APK, faster builds)
 * - a 3 GB Gradle heap (this Mac has 16 GB)
 * - release signing: the RepUp upload key (~/.repup-keys/repup-upload.jks,
 *   passwords read from the macOS Keychain) when it exists, otherwise the
 *   standard Android debug keystore in ~/.android. Gradle prints which one.
 * - exact alarms so the rest timer notification arrives on time
 * - plain HTTP only for the API host of a local test build (10.0.2.2), via a
 *   network security config; release builds for the live site allow HTTPS only
 */
const fs = require("node:fs");
const path = require("node:path");
const { withAppBuildGradle, withGradleProperties, withAndroidManifest, withDangerousMod } = require("expo/config-plugins");

function setProp(props, key, value) {
  const existing = props.find((p) => p.type === "property" && p.key === key);
  if (existing) existing.value = value;
  else props.push({ type: "property", key, value });
}

const withProps = (config) =>
  withGradleProperties(config, (c) => {
    setProp(c.modResults, "reactNativeArchitectures", "arm64-v8a");
    setProp(c.modResults, "org.gradle.jvmargs", "-Xmx3g -XX:MaxMetaspaceSize=768m -Dfile.encoding=UTF-8");
    return c;
  });

/*
 * Groovy added to android/app/build.gradle. The keystore file and the two
 * Keychain items are made once by scripts/make-release-key.sh; passwords are
 * read at build time with `security find-generic-password -w` and never
 * written to any file.
 */
const RELEASE_SIGNING = `
// RepUp release signing: the upload key when present, else the debug keystore.
def repupKeystore = new File(System.getProperty("user.home"), ".repup-keys/repup-upload.jks")
def repupKeychain = { String service ->
    try {
        def proc = ["security", "find-generic-password", "-a", "repup", "-s", service, "-w"].execute()
        def out = proc.text.trim()
        proc.waitFor()
        return (proc.exitValue() == 0 && out) ? out : null
    } catch (Exception ignored) {
        return null
    }
}
def repupStorePassword = repupKeystore.exists() ? repupKeychain("repup-upload-store-password") : null
def repupKeyPassword = repupKeystore.exists() ? repupKeychain("repup-upload-key-password") : null
def repupUseUploadKey = repupKeystore.exists() && repupStorePassword && repupKeyPassword
`;

const withSigning = (config) =>
  withAppBuildGradle(config, (c) => {
    let src = c.modResults.contents;
    // Gradle's standard debug signing config (~/.android/debug.keystore) instead of a keystore inside the project
    src = src.replace(
      /debug\s*\{\s*storeFile file\('debug\.keystore'\)\s*storePassword 'android'\s*keyAlias 'androiddebugkey'\s*keyPassword 'android'\s*\}/,
      `debug {
            // standard Android debug keystore in ~/.android
        }
        if (repupUseUploadKey) {
            release {
                storeFile repupKeystore
                storePassword repupStorePassword
                keyAlias "repup-upload"
                keyPassword repupKeyPassword
            }
        }`,
    );
    if (!src.includes("repupUseUploadKey = ")) src = src.replace(/\nandroid\s*\{/, `\n${RELEASE_SIGNING}\nandroid {`);
    // release builds: the upload key when it exists, else the debug keystore
    src = src.replace(
      /(release\s*\{\s*\/\/ Caution![^\n]*\n[^\n]*\n\s*)signingConfig signingConfigs\.debug/,
      `$1signingConfig repupUseUploadKey ? signingConfigs.release : signingConfigs.debug`,
    );
    if (!src.includes("RepUp signing:")) {
      src += `
gradle.taskGraph.whenReady { graph ->
    if (graph.allTasks.any { it.name.toLowerCase().contains("release") }) {
        println(repupUseUploadKey
            ? "RepUp signing: release upload key " + repupKeystore + " (passwords from the macOS Keychain)"
            : "RepUp signing: Android debug keystore (~/.android/debug.keystore); no upload key found")
    }
}
`;
    }
    c.modResults.contents = src;
    return c;
  });

const withExactAlarms = (config) =>
  withAndroidManifest(config, (c) => {
    const manifest = c.modResults.manifest;
    manifest["uses-permission"] = (manifest["uses-permission"] ?? []).filter(
      (p) => !["android.permission.SCHEDULE_EXACT_ALARM", "android.permission.USE_EXACT_ALARM"].includes(p.$["android:name"]),
    );
    manifest["uses-permission"].push(
      { $: { "android:name": "android.permission.SCHEDULE_EXACT_ALARM", "android:maxSdkVersion": "32" } },
      { $: { "android:name": "android.permission.USE_EXACT_ALARM" } },
    );
    return c;
  });

/** Plain HTTP for exactly one host (the local test API), nothing else. */
const withCleartextHost = (config, host) => {
  if (!host) return config;
  config = withDangerousMod(config, [
    "android",
    async (c) => {
      const dir = path.join(c.modRequest.platformProjectRoot, "app/src/main/res/xml");
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(
        path.join(dir, "network_security_config.xml"),
        `<?xml version="1.0" encoding="utf-8"?>
<!-- Local test build only: plain HTTP to the development API host, HTTPS everywhere else. -->
<network-security-config>
    <base-config cleartextTrafficPermitted="false" />
    <domain-config cleartextTrafficPermitted="true">
        <domain includeSubdomains="false">${host}</domain>
    </domain-config>
</network-security-config>
`,
      );
      return c;
    },
  ]);
  return withAndroidManifest(config, (c) => {
    const app = c.modResults.manifest.application?.[0];
    if (app) {
      app.$["android:networkSecurityConfig"] = "@xml/network_security_config";
      app.$["android:usesCleartextTraffic"] = "false";
    }
    return c;
  });
};

module.exports = (config, props = {}) => withCleartextHost(withExactAlarms(withSigning(withProps(config))), props.cleartextHost);
