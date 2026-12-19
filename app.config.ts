import type { ExpoConfig } from "expo/config";

/**
 * The API base URL is baked in at build time. The release APK points at the
 * live site over HTTPS with cleartext traffic off; only a local test build
 * aimed at the emulator host (http://10.0.2.2:3140) allows plain HTTP.
 */
const API_URL = process.env.EXPO_PUBLIC_API_URL || "https://rimon.webchai.site";
const cleartext = API_URL.startsWith("http://");

const config: ExpoConfig = {
  name: "Rimon Fit",
  slug: "rimon-fit",
  version: "0.1.0",
  orientation: "portrait",
  icon: "./assets/icons/icon.png",
  scheme: "rimonfit",
  userInterfaceStyle: "automatic",
  backgroundColor: "#f4f4ef",
  android: {
    package: "site.webchai.rimonfit",
    versionCode: 1,
    adaptiveIcon: {
      foregroundImage: "./assets/icons/adaptive-foreground.png",
      backgroundImage: "./assets/icons/adaptive-background.png",
      monochromeImage: "./assets/icons/adaptive-monochrome.png",
      backgroundColor: "#c5ec4a",
    },
    predictiveBackGestureEnabled: false,
    allowBackup: false,
    permissions: ["android.permission.POST_NOTIFICATIONS", "android.permission.VIBRATE", "android.permission.WAKE_LOCK"],
    // nothing the app does needs these (no recording, no push, no biometrics, no install referrer)
    blockedPermissions: [
      "android.permission.RECORD_AUDIO",
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
      "android.permission.SYSTEM_ALERT_WINDOW",
      "android.permission.USE_BIOMETRIC",
      "android.permission.USE_FINGERPRINT",
      "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
      "com.google.android.c2dm.permission.RECEIVE",
      "com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE",
    ],
  },
  plugins: [
    "expo-router",
    [
      "expo-splash-screen",
      {
        backgroundColor: "#f4f4ef",
        image: "./assets/icons/splash.png",
        imageWidth: 88,
        dark: { backgroundColor: "#0e0f0c", image: "./assets/icons/splash.png" },
      },
    ],
    "expo-sqlite",
    "expo-secure-store",
    ["expo-audio", { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false }],
    [
      "expo-notifications",
      { icon: "./assets/icons/adaptive-monochrome.png", color: "#4b6a06", defaultChannel: "rest-timer", sounds: ["./assets/sounds/rest_over.wav"] },
    ],
    ["expo-image-picker", { photosPermission: "Pick a progress photo to upload.", cameraPermission: "Take a progress photo.", microphonePermission: false }],
    "@react-native-community/datetimepicker",
    [
      "expo-font",
      {
        fonts: [
          "./node_modules/@expo-google-fonts/manrope/400Regular/Manrope_400Regular.ttf",
          "./node_modules/@expo-google-fonts/manrope/500Medium/Manrope_500Medium.ttf",
          "./node_modules/@expo-google-fonts/manrope/600SemiBold/Manrope_600SemiBold.ttf",
          "./node_modules/@expo-google-fonts/manrope/700Bold/Manrope_700Bold.ttf",
          "./node_modules/@expo-google-fonts/manrope/800ExtraBold/Manrope_800ExtraBold.ttf",
        ],
      },
    ],
    [
      "expo-build-properties",
      {
        android: {
          usesCleartextTraffic: cleartext,
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
        },
      },
    ],
    "./plugins/with-android-build.js",
  ],
  experiments: { typedRoutes: false, reactCompiler: false },
  extra: { apiUrl: API_URL },
};

export default config;
