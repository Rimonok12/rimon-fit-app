// Writes the short two-note chime played when a rest ends. Run: node scripts/chime.mjs
import { Buffer } from "node:buffer";
import { writeFileSync } from "node:fs";

const RATE = 22050;
const notes = [
  { hz: 880, start: 0, len: 0.16 },
  { hz: 1318.5, start: 0.18, len: 0.32 },
];
const total = Math.ceil(RATE * 0.55);
const pcm = new Int16Array(total);
for (const n of notes) {
  const from = Math.floor(n.start * RATE);
  const count = Math.floor(n.len * RATE);
  for (let i = 0; i < count && from + i < total; i++) {
    const t = i / RATE;
    const attack = Math.min(1, t / 0.008);
    const decay = Math.exp(-t * 7);
    const v = Math.sin(2 * Math.PI * n.hz * t) * 0.8 + Math.sin(4 * Math.PI * n.hz * t) * 0.12;
    pcm[from + i] += Math.round(v * attack * decay * 0.55 * 32767);
  }
}
const data = Buffer.from(pcm.buffer);
const head = Buffer.alloc(44);
head.write("RIFF", 0);
head.writeUInt32LE(36 + data.length, 4);
head.write("WAVE", 8);
head.write("fmt ", 12);
head.writeUInt32LE(16, 16);
head.writeUInt16LE(1, 20);
head.writeUInt16LE(1, 22);
head.writeUInt32LE(RATE, 24);
head.writeUInt32LE(RATE * 2, 28);
head.writeUInt16LE(2, 32);
head.writeUInt16LE(16, 34);
head.write("data", 36);
head.writeUInt32LE(data.length, 40);
writeFileSync("assets/sounds/rest_over.wav", Buffer.concat([head, data]));
console.log("chime written");
