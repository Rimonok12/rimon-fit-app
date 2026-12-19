/**
 * Local build settings applied on every `expo prebuild`, so the android/
 * folder never needs to be committed:
 * - arm64-v8a only (modern phones; smaller APK, faster builds)
 * - a 3 GB Gradle heap (this Mac has 16 GB)
 * - release builds signed with the standard Android debug keystore in
 *   ~/.android (sideloading only; the Play upload key comes later)
 * - exact alarms so the rest timer notification arrives on time
 */
const { withAppBuildGradle, withGradleProperties, withAndroidManifest, AndroidConfig } = require("expo/config-plugins");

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

const withDebugKeystore = (config) =>
  withAppBuildGradle(config, (c) => {
    // Use the machine's default debug keystore (~/.android/debug.keystore,
    // created by Gradle) instead of a copy inside the project.
    c.modResults.contents = c.modResults.contents.replace(
      /debug\s*\{\s*storeFile file\('debug\.keystore'\)\s*storePassword 'android'\s*keyAlias 'androiddebugkey'\s*keyPassword 'android'\s*\}/,
      "debug {\n            storeFile file(System.getProperty('user.home') + '/.android/debug.keystore')\n            storePassword 'android'\n            keyAlias 'androiddebugkey'\n            keyPassword 'android'\n        }",
    );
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
    void AndroidConfig;
    return c;
  });

module.exports = (config) => withExactAlarms(withDebugKeystore(withProps(config)));
