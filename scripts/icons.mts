// Renders the Android icon set and the splash mark from the RepUp mark in
// src/config/brand.ts (the same drawing as the web app icon). Run: npm run icons
import { Buffer } from "node:buffer";
import { mkdirSync } from "node:fs";
import sharp from "sharp";
import { BRAND, LOGO_PARTS, LOGO_TRANSFORM, SQUIRCLE_PATH } from "../src/config/brand.ts";

const { lime: LIME, ink: INK, olive: OLIVE } = BRAND.colors;
// a soft light from the top of the tile (white, fading out)
const LIGHT = `<defs><linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>`;

type Part = (typeof LOGO_PARTS)["primary"][number] | (typeof LOGO_PARTS)["secondary"][number];
const part = (p: Part, fill: string) => (p.kind === "rect" ? `<rect x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}" rx="${p.rx}" fill="${fill}"/>` : `<path d="${p.d}" fill="${fill}"/>`);
const glyph = (primary: string, secondary: string) =>
  `<g transform="${LOGO_TRANSFORM}">${LOGO_PARTS.primary.map((p) => part(p, primary)).join("")}${LOGO_PARTS.secondary.map((p) => part(p, secondary)).join("")}</g>`;
const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${body}</svg>`;
const scaled = (scale: number, inner: string) => {
  const off = (100 - 100 * scale) / 2;
  return `<g transform="translate(${off} ${off}) scale(${scale})">${inner}</g>`;
};

// Squircle tile with the mark (legacy launchers and the splash), as on the web
const app = svg(`${LIGHT}<path fill="${LIME}" d="${SQUIRCLE_PATH}"/><path fill="url(#l)" d="${SQUIRCLE_PATH}"/>${scaled(0.86, glyph(INK, OLIVE))}`);
// Adaptive icon: a 108 dp canvas of which the launcher shows the middle 72 dp
// (inside a 66 dp safe circle). 0.58 puts the mark at the web tile's size.
const foreground = svg(scaled(0.58, glyph(INK, OLIVE)));
const background = svg(`${LIGHT}<rect width="100" height="100" fill="${LIME}"/><rect width="100" height="100" fill="url(#l)"/>`);
// themed (monochrome) icon and the notification icon: one colour, alpha only
const monochrome = svg(scaled(0.58, glyph("#000", "#000")));
const notification = svg(scaled(0.9, glyph("#fff", "#fff")));

mkdirSync("assets/icons", { recursive: true });
const png = (s: string, size: number, out: string) => sharp(Buffer.from(s), { density: 1200 }).resize(size, size).png({ compressionLevel: 9 }).toFile(out);
await png(app, 1024, "assets/icons/icon.png");
await png(foreground, 1024, "assets/icons/adaptive-foreground.png");
await png(background, 1024, "assets/icons/adaptive-background.png");
await png(monochrome, 1024, "assets/icons/adaptive-monochrome.png");
await png(notification, 256, "assets/icons/notification.png");
await png(app, 512, "assets/icons/splash.png");
console.log("icons written");
