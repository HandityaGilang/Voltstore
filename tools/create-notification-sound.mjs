import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Shared announcement and attendance chime: a rounded three-note marimba motif.
const sampleRate = 44100;
const duration = 2;
const samples = new Float64Array(Math.ceil(sampleRate * duration));
for (const [start, frequency, gain] of [[0.02, 783.991, 0.9], [0.24, 659.255, 0.8], [0.53, 1046.502, 1]]) {
  for (let i = Math.ceil(start * sampleRate); i < samples.length; i++) {
    const t = i / sampleRate - start;
    const attack = 1 - Math.exp(-t / 0.004);
    const envelope = attack * Math.exp(-t / 0.42);
    const phase = 2 * Math.PI * frequency * t;
    const tone = Math.sin(phase + 0.65 * Math.exp(-t / 0.065) * Math.sin(2 * phase))
      + 0.22 * Math.exp(-t / 0.1) * Math.sin(phase * 4)
      + 0.16 * Math.sin(phase / 2);
    const fade = Math.min(1, (duration - i / sampleRate) / 0.18);
    samples[i] += gain * envelope * tone * fade;
  }
}
const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
const wav = Buffer.alloc(44 + samples.length * 2);
wav.write('RIFF', 0);
wav.writeUInt32LE(wav.length - 8, 4);
wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(sampleRate, 24);
wav.writeUInt32LE(sampleRate * 2, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write('data', 36);
wav.writeUInt32LE(samples.length * 2, 40);
for (let i = 0; i < samples.length; i++) {
  wav.writeInt16LE(Math.round(samples[i] / peak * 0.92 * 32767), 44 + i * 2);
}
const directory = new URL('../public/assets/sounds/', import.meta.url);
mkdirSync(directory, { recursive: true });
const output = new URL('volt-notification.wav', directory);
writeFileSync(output, wav);
// Versioned preview avoids reusing a previously cached audio preview.
writeFileSync(new URL('volt-notification-marimba.wav', directory), wav);
console.log(fileURLToPath(output));
