/**
 * Every brand string, colour, id and version of the Android app in one place
 * (the same values as rimon-fit/src/config/brand.ts and logo.ts). app.config.ts,
 * the icon script and the screens all read from here, so a rename is one edit.
 * Internal names users never see (the device database file, secure-store keys)
 * keep the old prefix on purpose.
 */
export const BRAND = {
  name: "RepUp",
  /** how the name is written in Bangla text */
  nameBn: "রেপআপ",
  /** canonical site; the API lives under /api/v1 */
  url: "https://repup.webchai.site",
  host: "repup.webchai.site",
  /** Android application id (a new id from 0.3.0: RepUp installs next to the old "Rimon Fit" app) */
  androidPackage: "site.webchai.repup",
  /** deep-link scheme */
  scheme: "repup",
  slug: "repup",
  tagline: {
    bn: "প্রতিটা সেটে একটু একটু করে এগিয়ে যান",
    en: "Get a little stronger every session",
  },
  colors: {
    /** volt lime: the one accent */
    lime: "#c5ec4a",
    /** near-black ink used on lime */
    ink: "#12150b",
    /** deep olive for accent text on light backgrounds */
    olive: "#4b6a06",
    lightBg: "#f4f4ef",
    darkBg: "#0e0f0c",
  },
} as const;

/** The installed build. versionCode decides updates (GET /api/v1/app/version). */
export const APP_VERSION = { code: 4, name: "0.4.0" } as const;

/** Default API base when EXPO_PUBLIC_API_URL is not set at build time. */
export const DEFAULT_API_URL = BRAND.url;

/**
 * The RepUp mark: a dumbbell end whose bar turns into an arrow pointing up and
 * to the right. Drawn on a 100 x 100 grid; ink parts plus an olive outer plate.
 */
export const LOGO_TRANSFORM = "translate(0.5 -0.5) rotate(-45 50 50)";

export const LOGO_PARTS = {
  primary: [
    { kind: "rect", x: 24, y: 44, width: 44, height: 12, rx: 4 },
    { kind: "path", d: "M58 30.5 C58 27.6 61.4 26.2 63.5 28.1 L84.4 46.9 C86.3 48.6 86.3 51.4 84.4 53.1 L63.5 71.9 C61.4 73.8 58 72.4 58 69.5 Z" },
    { kind: "rect", x: 26, y: 28, width: 13, height: 44, rx: 6 },
  ],
  secondary: [{ kind: "rect", x: 13.5, y: 35, width: 10, height: 30, rx: 5 }],
} as const;

/** Apple-style squircle (continuous corners) on a 100 x 100 grid. */
export const SQUIRCLE_PATH =
  "M100.00 50.00 L99.97 65.36 L99.89 70.26 L99.75 73.81 L99.56 76.68 L99.31 79.12 L99.01 81.26 L98.64 83.17 L98.22 84.89 L97.74 86.46 L97.20 87.89 L96.60 89.21 L95.94 90.43 L95.20 91.54 L94.40 92.58 L93.53 93.53 L92.58 94.40 L91.54 95.20 L90.43 95.94 L89.21 96.60 L87.89 97.20 L86.46 97.74 L84.89 98.22 L83.17 98.64 L81.26 99.01 L79.12 99.31 L76.68 99.56 L73.81 99.75 L70.26 99.89 L65.36 99.97 L50.00 100.00 L34.64 99.97 L29.74 99.89 L26.19 99.75 L23.32 99.56 L20.88 99.31 L18.74 99.01 L16.83 98.64 L15.11 98.22 L13.54 97.74 L12.11 97.20 L10.79 96.60 L9.57 95.94 L8.46 95.20 L7.42 94.40 L6.47 93.53 L5.60 92.58 L4.80 91.54 L4.06 90.43 L3.40 89.21 L2.80 87.89 L2.26 86.46 L1.78 84.89 L1.36 83.17 L0.99 81.26 L0.69 79.12 L0.44 76.68 L0.25 73.81 L0.11 70.26 L0.03 65.36 L0.00 50.00 L0.03 34.64 L0.11 29.74 L0.25 26.19 L0.44 23.32 L0.69 20.88 L0.99 18.74 L1.36 16.83 L1.78 15.11 L2.26 13.54 L2.80 12.11 L3.40 10.79 L4.06 9.57 L4.80 8.46 L5.60 7.42 L6.47 6.47 L7.42 5.60 L8.46 4.80 L9.57 4.06 L10.79 3.40 L12.11 2.80 L13.54 2.26 L15.11 1.78 L16.83 1.36 L18.74 0.99 L20.88 0.69 L23.32 0.44 L26.19 0.25 L29.74 0.11 L34.64 0.03 L50.00 0.00 L65.36 0.03 L70.26 0.11 L73.81 0.25 L76.68 0.44 L79.12 0.69 L81.26 0.99 L83.17 1.36 L84.89 1.78 L86.46 2.26 L87.89 2.80 L89.21 3.40 L90.43 4.06 L91.54 4.80 L92.58 5.60 L93.53 6.47 L94.40 7.42 L95.20 8.46 L95.94 9.57 L96.60 10.79 L97.20 12.11 L97.74 13.54 L98.22 15.11 L98.64 16.83 L99.01 18.74 L99.31 20.88 L99.56 23.32 L99.75 26.19 L99.89 29.74 L99.97 34.64Z";
