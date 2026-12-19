import type { ExpoConfig } from "expo/config";
import { APP_VERSION, BRAND, DEFAULT_API_URL } from "./src/config/brand.ts";

/**
 * The API base URL is baked in at build time. The release APK points at the
 * live site over HTTPS with cleartext traffic off; only a local test build
 * aimed at the emulator host (http://10.0.2.2:3140) allows plain HTTP, and
 * only to that one host (network security config).
 */
const API_URL = process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL;
const cleartextHost = API_URL.startsWith("http://") ? new URL(API_URL).hostname : null;
const { colors } = BRAND;

const config: ExpoConfig = {
  name: BRAND.name,
  slug: BRAND.slug,
  version: APP_VERSION.name,
  orientation: "portrait",
  icon: "./assets/icons/icon.png",
  scheme: BRAND.scheme,
  userInterfaceStyle: "automatic",
  backgroundColor: colors.lightBg,
  android: {
    package: BRAND.androidPackage,
    versionCode: APP_VERSION.code,
    adaptiveIcon: {
      foregroundImage: "./assets/icons/adaptive-foreground.png",
      backgroundImage: "./assets/icons/adaptive-background.png",
      monochromeImage: "./assets/icons/adaptive-monochrome.png",
      backgroundColor: colors.lime,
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
        backgroundColor: colors.lightBg,
        image: "./assets/icons/splash.png",
        imageWidth: 88,
        dark: { backgroundColor: colors.darkBg, image: "./assets/icons/splash.png" },
      },
    ],
    "expo-sqlite",
    "expo-secure-store",
    ["expo-audio", { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false }],
    [
      "expo-notifications",
      { icon: "./assets/icons/notification.png", color: colors.olive, defaultChannel: "rest-timer", sounds: ["./assets/sounds/rest_over.wav"] },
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
          // Bangla letters (the web app pairs Manrope with Anek Bangla the same way)
          "./node_modules/@expo-google-fonts/anek-bangla/500Medium/AnekBangla_500Medium.ttf",
          "./node_modules/@expo-google-fonts/anek-bangla/600SemiBold/AnekBangla_600SemiBold.ttf",
          "./node_modules/@expo-google-fonts/anek-bangla/700Bold/AnekBangla_700Bold.ttf",
          "./node_modules/@expo-google-fonts/anek-bangla/800ExtraBold/AnekBangla_800ExtraBold.ttf",
        ],
      },
    ],
    [
      "expo-build-properties",
      {
        android: {
          usesCleartextTraffic: false,
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
        },
      },
    ],
    ["./plugins/with-android-build.js", { cleartextHost }],
  ],
  experiments: { typedRoutes: false, reactCompiler: false },
  extra: { apiUrl: API_URL },
};

export default config;
