// SPDX-License-Identifier: AGPL-3.0-or-later
// Sona Fairy Tale Kingdom: every sound effect and tune is made here, by a small
// synthesizer, at 48,000 samples a second in stereo. The Linux app saves them
// as 24-bit WAV files; the phone and Windows app plays them with Web Audio.
// Copyright (C) 2026 Carol and Josh (jhdrummer3). All tunes are original.
"use strict";
// The whole kit is one function, so the apps can also run it in the background
// (a Web Worker on phones and Windows, a helper process on Linux).
function SonaSoundKit() {
var SOUND_RATE = 48000;

function sbuf(sec) { const n = Math.max(1, Math.ceil(sec * SOUND_RATE)); return { l: new Float32Array(n), r: new Float32Array(n) }; }
function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
var WAVES = {
  square: x => x < 0.5 ? 0.55 : -0.55,
  pulse: x => x < 0.25 ? 0.55 : -0.55,
  tri: x => 4 * Math.abs(x - 0.5) - 1,
  saw: x => 2 * x - 1,
  organ: x => 0.6 * Math.sin(6.2832 * x) + 0.3 * Math.sin(12.566 * x) + 0.15 * Math.sin(25.13 * x),
  sine: x => Math.sin(6.2832 * x)
};
// One note. env: "pluck" fades away, "pad" swells, else short attack and release.
function tone(b, t0, dur, f0, f1, kind, vol, pan, env, vib) {
  const R = SOUND_RATE, s0 = Math.floor(t0 * R), n = Math.min(Math.floor(dur * R), b.l.length - s0);
  if (n <= 0) return;
  const w = WAVES[kind] || WAVES.sine, L = b.l, Rr = b.r;
  const gl = vol * Math.min(1, 1 - (pan || 0)), gr = vol * Math.min(1, 1 + (pan || 0));
  const full = Math.floor(dur * R);
  const att = env === "pad" ? Math.min(0.25, dur / 3) * R : 0.004 * R, rel = Math.min(0.06, dur / 4) * R;
  const decay = env === "pluck" ? Math.exp(-5 / full) : 1, df = (f1 - f0) / full / R;
  let ph = 0, e2 = 1, f = f0 / R, vm = 1;
  for (let i = 0; i < n; i++) {
    if (vib && (i & 31) === 0) vm = 1 + vib * Math.sin(2 * Math.PI * 5.5 * i / R);
    ph += f * vm; if (ph >= 1) ph -= 1;
    f += df;
    let e = e2; e2 *= decay;
    if (i < att) e *= i / att;
    if (i > full - rel) e *= (full - i) / rel;
    const v = w(ph) * e, k = s0 + i;
    L[k] += v * gl; Rr[k] += v * gr;
  }
}
function noise(b, t0, dur, vol, pan, bright, decay) {
  const R = SOUND_RATE, s0 = Math.floor(t0 * R), n = Math.floor(dur * R);
  let last = 0, seed = 12345 + s0;
  const gl = vol * Math.min(1, 1 - (pan || 0)), gr = vol * Math.min(1, 1 + (pan || 0));
  for (let i = 0; i < n; i++) {
    const k = s0 + i; if (k >= b.l.length) break;
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const w = seed / 0x3fffffff - 1;
    const v = bright ? w - last * 0.9 : last * 0.9 + w * 0.1 * 3;
    last = w;
    const e = Math.exp(-(decay || 8) * i / R) * (i < 48 ? i / 48 : 1) * (i > n - 200 ? (n - i) / 200 : 1);
    b.l[k] += v * e * gl; b.r[k] += v * e * gr;
  }
}
function kick(b, t, v) { tone(b, t, 0.18, 120, 40, "sine", v || 0.7, 0, "pluck"); }
function snare(b, t, v, p) { noise(b, t, 0.14, v || 0.25, p || 0, true, 22); tone(b, t, 0.08, 220, 180, "tri", (v || 0.25) * 0.6, 0, "pluck"); }
function hat(b, t, v, p) { noise(b, t, 0.04, v || 0.12, p === undefined ? 0.3 : p, true, 80); }
function arp(b, t0, notes, step, kind, vol, pan, len) { notes.forEach((m, i) => tone(b, t0 + i * step, len || step * 1.6, mtof(m), mtof(m), kind, vol, pan, "pluck")); }

// ---- Sound effects ---------------------------------------------------------------
var SOUND_GUIDE = {
  click: "a soft tick when you move or press a button", right: "a happy chime for a right answer", wrong: "a gentle boing for a wrong answer",
  streak: "a rising sparkle for three right in a row", fanfare: "trumpets when you finish", star: "a twinkle for each star", sticker: "a pop for a new sticker",
  match: "a sparkle when two cards match", miss: "a low wobble when cards don't match", page: "a page turning", hello: "a doorbell chime when you sign in"
};
var SOUNDS = {
  click: b => tone(b, 0, 0.04, 1400, 1200, "sine", 0.25, 0, "pluck"),
  bump: b => tone(b, 0, 0.12, 160, 110, "square", 0.25, 0, "pluck"),
  right: b => { arp(b, 0, [72, 76, 79, 84], 0.07, "tri", 0.35, 0.2); tone(b, 0.28, 0.35, mtof(88), mtof(88), "sine", 0.18, -0.2, "pluck"); },
  wrong: b => { tone(b, 0, 0.3, 330, 180, "tri", 0.35, 0, "pluck", 0.03); tone(b, 0.05, 0.3, 335, 185, "tri", 0.2, 0.3, "pluck", 0.03); },
  streak: b => { for (let i = 0; i < 8; i++) tone(b, i * 0.05, 0.15, mtof(72 + i * 2), mtof(72 + i * 2), "sine", 0.25, -0.7 + i * 0.2, "pluck"); },
  fanfare: b => { const m = [[67, 0, 0.15], [67, 0.15, 0.1], [72, 0.25, 0.25], [76, 0.5, 0.2], [79, 0.7, 0.5], [76, 1.2, 0.15], [79, 1.35, 0.7]];
    for (const x of m) { tone(b, x[1], x[2], mtof(x[0]), mtof(x[0]), "saw", 0.16, -0.3, "", 0.006); tone(b, x[1], x[2], mtof(x[0] - 12), mtof(x[0] - 12), "square", 0.1, 0.3); }
    kick(b, 0); kick(b, 0.5); snare(b, 0.7); kick(b, 1.35); noise(b, 1.35, 0.9, 0.12, 0, true, 3); },
  star: b => { for (let i = 0; i < 5; i++) tone(b, i * 0.04, 0.3, mtof(96 - i * 3), mtof(96 - i * 3), "sine", 0.15, i % 2 ? 0.5 : -0.5, "pluck"); },
  sticker: b => { tone(b, 0, 0.08, 300, 900, "sine", 0.4, 0, "pluck"); arp(b, 0.08, [84, 88, 91], 0.05, "tri", 0.2, 0.3); },
  match: b => { arp(b, 0, [79, 84, 88, 91, 96], 0.045, "sine", 0.25, 0); noise(b, 0, 0.4, 0.05, 0, true, 6); },
  miss: b => tone(b, 0, 0.35, 220, 160, "tri", 0.3, 0, "pluck", 0.05),
  flip: b => { noise(b, 0, 0.07, 0.15, 0, true, 40); tone(b, 0.02, 0.06, 600, 900, "sine", 0.12, 0, "pluck"); },
  page: b => { noise(b, 0, 0.25, 0.12, -0.6, false, 10); noise(b, 0.1, 0.2, 0.08, 0.6, true, 18); },
  hello: b => { tone(b, 0, 0.6, mtof(76), mtof(76), "sine", 0.3, -0.3, "pluck"); tone(b, 0.3, 0.9, mtof(72), mtof(72), "sine", 0.3, 0.3, "pluck"); },
  levelup: b => { for (let i = 0; i < 12; i++) tone(b, i * 0.06, 0.12, mtof(60 + i * 2), mtof(60 + i * 2), "square", 0.12, -0.8 + i * 0.15, "pluck"); tone(b, 0.72, 0.6, mtof(84), mtof(84), "saw", 0.12, 0, "", 0.01); },
  applause: b => { for (let i = 0; i < 70; i++) { const t = (i * 0.0277) % 1.6 + (i % 7) * 0.005; noise(b, t, 0.05, 0.12, ((i * 37) % 20) / 10 - 1, true, 60); } },
  drum: b => { kick(b, 0, 0.8); noise(b, 0, 0.1, 0.1, 0, false, 30); },
  // Teacher calls.
  woof: b => { tone(b, 0, 0.12, 500, 300, "saw", 0.3, -0.2, "pluck", 0.02); tone(b, 0.18, 0.14, 520, 280, "saw", 0.3, -0.2, "pluck", 0.02); },
  squeak: b => { tone(b, 0, 0.12, 1800, 2400, "sine", 0.2, 0.2); tone(b, 0.14, 0.1, 2400, 1900, "sine", 0.2, 0.2); },
  tweet: b => { for (let i = 0; i < 3; i++) tone(b, i * 0.13, 0.1, 3000, 4200, "sine", 0.2, 0.4, "pluck", 0.02); },
  boing: b => tone(b, 0, 0.45, 180, 520, "sine", 0.35, 0, "pluck", 0.08),
  cork: b => { noise(b, 0, 0.05, 0.35, 0, true, 50); tone(b, 0.01, 0.15, 900, 500, "sine", 0.25, 0, "pluck"); },
  whirl: b => { for (let i = 0; i < 6; i++) noise(b, i * 0.12, 0.2, 0.18, Math.sin(i * 1.6), false, 6); tone(b, 0, 0.8, 200, 900, "tri", 0.1, 0, "pad", 0.05); },
  honk: b => { tone(b, 0, 0.25, 330, 300, "saw", 0.22, 0, "", 0.02); tone(b, 0.3, 0.3, 330, 290, "saw", 0.22, 0, "", 0.02); },
  sparkle: b => { for (let i = 0; i < 7; i++) tone(b, i * 0.06, 0.4, mtof(88 + (i * 5) % 12), mtof(88 + (i * 5) % 12), "sine", 0.12, i % 2 ? 0.6 : -0.6, "pluck"); },
  tick: b => { for (let i = 0; i < 4; i++) { tone(b, i * 0.25, 0.03, 2000, 1800, "square", 0.15, i % 2 ? 0.4 : -0.4, "pluck"); } },
  rustle: b => { noise(b, 0, 0.5, 0.15, -0.4, false, 4); noise(b, 0.15, 0.4, 0.1, 0.4, true, 8); },
  clink: b => { for (let i = 0; i < 2; i++) { tone(b, i * 0.18, 0.5, 2300 + i * 400, 2280 + i * 400, "sine", 0.18, i ? 0.3 : -0.3, "pluck"); tone(b, i * 0.18, 0.4, 3650 + i * 500, 3600 + i * 500, "sine", 0.08, 0, "pluck"); } },
  hoot: b => { tone(b, 0, 0.3, 420, 380, "sine", 0.3, -0.2, "", 0.01); tone(b, 0.38, 0.5, 400, 340, "sine", 0.3, -0.2, "", 0.012); noise(b, 0, 0.8, 0.02, 0, false, 3); },
  splash: b => { noise(b, 0, 0.7, 0.35, 0, false, 5); noise(b, 0.05, 0.5, 0.15, -0.5, true, 9); noise(b, 0.1, 0.5, 0.15, 0.5, true, 9); tone(b, 0, 0.25, 500, 150, "sine", 0.2, 0, "pluck"); },
  pop: b => { noise(b, 0, 0.06, 0.5, 0, true, 60); tone(b, 0, 0.08, 900, 300, "sine", 0.3, 0, "pluck"); },
  drum_snare: b => snare(b, 0, 0.5, 0),
  drum_hat: b => { noise(b, 0, 0.08, 0.3, 0.3, true, 60); },
  drum_clap: b => { for (let i = 0; i < 3; i++) noise(b, i * 0.012, 0.12, 0.3, 0, true, 30); },
  drum_cymbal: b => { noise(b, 0, 1.2, 0.25, 0, true, 2.5); tone(b, 0, 1, 5200, 5100, "square", 0.02, 0.3, "pluck"); },
  drum_cowbell: b => { tone(b, 0, 0.35, 540, 540, "square", 0.15, 0, "pluck"); tone(b, 0, 0.35, 800, 800, "square", 0.12, 0, "pluck"); },
  // ---- Fairy Tale Kingdom sounds
  wand: b => { for (let i = 0; i < 10; i++) tone(b, i * 0.05, 0.4, mtof(84 + (i * 7) % 15), mtof(86 + (i * 7) % 15), "sine", 0.13, -0.8 + i * 0.17, "pluck"); noise(b, 0, 0.6, 0.04, 0, true, 5); },
  tap: b => { tone(b, 0, 0.12, mtof(88), mtof(88), "sine", 0.3, 0, "pluck"); tone(b, 0, 0.08, mtof(100), mtof(100), "sine", 0.08, 0, "pluck"); },
  step: b => { noise(b, 0, 0.08, 0.2, 0, false, 30); tone(b, 0, 0.06, 300, 220, "tri", 0.15, 0, "pluck"); },
  beep: b => tone(b, 0, 0.14, mtof(76), mtof(76), "sine", 0.35, 0, "pluck"),
  beep1: b => tone(b, 0, 0.14, mtof(79), mtof(79), "sine", 0.35, 0, "pluck"),
  beep2: b => tone(b, 0, 0.14, mtof(83), mtof(83), "sine", 0.35, 0, "pluck"),
  beep3: b => tone(b, 0, 0.14, mtof(88), mtof(88), "sine", 0.35, 0, "pluck"),
  thud: b => { tone(b, 0, 0.22, 110, 70, "sine", 0.6, 0, "pluck"); noise(b, 0, 0.08, 0.15, 0, false, 30); },
  catch: b => { noise(b, 0, 0.1, 0.18, 0, false, 25); arp(b, 0.03, [84, 88, 91], 0.05, "tri", 0.22, 0); },
  crack: b => { noise(b, 0, 0.04, 0.5, 0, true, 80); noise(b, 0.05, 0.12, 0.15, 0.2, false, 25); tone(b, 0.06, 0.15, 300, 120, "sine", 0.15, 0, "pluck"); },
  clunk: b => { tone(b, 0, 0.3, 160, 90, "square", 0.25, 0, "pluck"); noise(b, 0, 0.1, 0.25, 0, false, 30); },
  pebble: b => { noise(b, 0, 0.05, 0.2, 0, true, 60); tone(b, 0, 0.1, 400, 250, "tri", 0.12, 0, "pluck"); },
  gem: b => { for (let i = 0; i < 4; i++) tone(b, i * 0.07, 0.5, mtof(91 + i * 4), mtof(91 + i * 4), "sine", 0.2, i % 2 ? 0.4 : -0.4, "pluck"); },
  trophy: b => { arp(b, 0, [72, 76, 79, 84, 88, 91], 0.08, "saw", 0.12, 0); tone(b, 0.48, 0.8, mtof(96), mtof(96), "sine", 0.2, 0, "pluck"); noise(b, 0.48, 0.8, 0.06, 0, true, 4); },
  bell0: b => { tone(b, 0, 0.7, mtof(91), mtof(91), "sine", 0.35, 0, "pluck"); tone(b, 0, 0.5, mtof(91) * 2.76, mtof(91) * 2.76, "sine", 0.08, 0, "pluck"); },
  bell1: b => { tone(b, 0, 0.6, mtof(79), mtof(80), "tri", 0.3, 0, "pad", 0.02); noise(b, 0, 0.5, 0.05, 0, false, 4); },
  bell2: b => { kick(b, 0, 0.8); tone(b, 0, 0.4, 90, 70, "sine", 0.4, 0, "pluck"); },
  bell3: b => { for (let i = 0; i < 2; i++) tone(b, i * 0.16, 0.14, 180, 120, "saw", 0.3, 0, "pluck", 0.08); }
};
// One tone per card in the Matching Game.
for (let i = 0; i < 8; i++) SOUNDS["card" + i] = (j => b => { noise(b, 0, 0.05, 0.1, 0, true, 40); tone(b, 0.03, 0.25, mtof(72 + [0, 2, 4, 7, 9, 12, 14, 16][j]), mtof(72 + [0, 2, 4, 7, 9, 12, 14, 16][j]), "sine", 0.3, 0, "pluck"); })(i);
var SOUND_LEN = { wand: 1.0, trophy: 1.4, gem: 0.8, bell0: 0.8, bell1: 0.7, bell2: 0.5, thud: 0.3, clunk: 0.4, drum_cymbal: 1.3, splash: 0.8, pop: 0.3, hoot: 0.95, fanfare: 2.3, applause: 1.8, whirl: 0.9, levelup: 1.4, hello: 1.3, tick: 1.0, rustle: 0.6, streak: 0.6, star: 0.5, wrong: 0.4, right: 0.7, boing: 0.5, honk: 0.65, knock: 0.5, sparkle: 0.9, page: 0.35, match: 0.5 };
var SOUND_NAMES = Object.keys(SOUNDS);
function makeSound(name) {
  const b = sbuf(SOUND_LEN[name] || 0.6);
  if (SOUNDS[name]) SOUNDS[name](b);
  return finish(b);
}
function finish(b) { for (const ch of [b.l, b.r]) for (let i = 0; i < ch.length; i++) ch[i] = Math.tanh(ch[i] * 1.1) * 0.92; return b; }

// ---- Instruments for Music Class: one note, or a chord, on six instruments. ----
// Low notes lean left and high notes lean right, so you can hear where they are.
var INSTRUMENT_IDS = ["piano", "xylophone", "flute", "guitar", "organ", "robot"];
function voice(b, inst, midi, vol) {
  const f = mtof(midi), pan = Math.max(-0.7, Math.min(0.7, (midi - 62) / 22));
  if (inst === "piano") { tone(b, 0, 1.1, f, f, "tri", vol * 0.5, pan, "pluck"); tone(b, 0, 0.9, f * 2, f * 2, "sine", vol * 0.18, pan, "pluck"); tone(b, 0, 0.05, f * 4, f * 4, "sine", vol * 0.08, pan, "pluck"); }
  else if (inst === "xylophone") { tone(b, 0, 0.55, f * 2, f * 2, "sine", vol * 0.55, pan, "pluck"); tone(b, 0, 0.2, f * 8, f * 8, "sine", vol * 0.12, pan, "pluck"); }
  else if (inst === "flute") { tone(b, 0, 0.85, f * 2, f * 2, "sine", vol * 0.42, pan, "pad", 0.012); noise(b, 0, 0.1, vol * 0.03, pan, true, 20); }
  else if (inst === "organ") tone(b, 0, 0.8, f, f, "organ", vol * 0.4, pan, "");
  else if (inst === "robot") { tone(b, 0, 0.5, f * 1.03, f, "pulse", vol * 0.28, pan, "pluck"); tone(b, 0, 0.5, f / 2, f / 2, "square", vol * 0.12, pan, "pluck"); }
  else {  // guitar: a plucked string (Karplus-Strong)
    const R = SOUND_RATE, N = Math.max(2, Math.round(R / f)), ring = new Float32Array(N), n = Math.min(b.l.length, Math.floor(1.1 * R));
    let seed = midi * 7919 + 1; for (let i = 0; i < N; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; ring[i] = seed / 0x3fffffff - 1; }
    const gl = vol * 0.45 * (1 - pan), gr = vol * 0.45 * (1 + pan);
    for (let i = 0; i < n; i++) { const k = i % N, v = ring[k]; ring[k] = 0.4985 * (v + ring[(k + 1) % N]); b.l[i] += v * gl; b.r[i] += v * gr; }
  }
}
function makeNote(inst, midi) { const b = sbuf(1.15); voice(b, inst, midi, 1); return finish(b); }
function makeChord(inst, midis) { const b = sbuf(1.15); for (const m of midis) voice(b, inst, m, 0.55); return finish(b); }

// ---- Tunes -----------------------------------------------------------------------
// Each tune is made from its chords and a seed: a catchy two-bar idea that comes
// back, a new middle, then the idea again ending at home. 8 bars, looped.
var CHORDS = { C: [0, 4, 7], Dm: [2, 5, 9], Em: [4, 7, 11], F: [5, 9, 12], G: [7, 11, 14], Am: [9, 12, 16], E: [4, 8, 11], D: [2, 6, 9], Bb: [10, 14, 17], A: [9, 13, 16], Fm: [5, 8, 12] };
var MUSIC = {
  title: { bpm: 100, key: 5, chords: "C Am F G C Em F C", lead: "tri", seed: 911, drums: "k---s-h-k-h-s---", pad: "sine", walk: true },
  game: { bpm: 120, key: 2, chords: "C F G C Am F G C", lead: "pulse", seed: 923, drums: "k-h-s-hkk-h-s-h-", pad: "tri", bounce: true },
  quiz: { bpm: 104, key: 7, chords: "C Dm G C F G Em Am", lead: "organ", seed: 937, drums: "k-h-s-h-k-h-s-h-", pad: "sine" },
  dream: { bpm: 80, key: -3, chords: "Am F C G Am F E Am", lead: "sine", seed: 941, drums: "k---s---k---s---", pad: "sine", minor: true, soft: true },
  action: { bpm: 138, key: 0, chords: "C G Am F C G F C", lead: "square", seed: 953, drums: "k-hsk-hsk-hsk-hs", pad: "tri", bounce: true },
  celebrate: { bpm: 140, key: 7, chords: "C F G C F G C C", lead: "saw", seed: 967, drums: "k-hsk-hsk-hsk-hs", pad: "organ", bounce: true }
};
var MUSIC_NAMES = Object.keys(MUSIC);
function songRng(seed) { let a = seed * 9301 + 49297; return () => { a = (a * 9301 + 49297) % 233280; return a / 233280; }; }
function makeMusic(name) {
  const S = MUSIC[name]; if (!S) return sbuf(0.1);
  const rng = songRng(S.seed), beat = 60 / S.bpm, e8 = beat / 2;
  const chords = S.chords.split(" "), bars = chords.length;
  const b = sbuf(bars * 4 * beat + 0.05);
  const base = 72 + S.key + (S.high ? 7 : 0);
  // Rhythms in eighth notes; each sums to 8.
  const RH = [[2, 1, 1, 2, 2], [1, 1, 2, 1, 1, 2], [3, 1, 2, 2], [2, 2, 1, 1, 2], [1, 1, 1, 1, 2, 2], [2, 1, 1, 4]];
  const scale = S.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const snap = (m, ch) => { const tones = CHORDS[ch].map(x => x % 12); let best = m, d = 99; for (let k = -6; k <= 6; k++) if (tones.indexOf(((m + k - S.key) % 12 + 12) % 12) >= 0 && Math.abs(k) < d) { d = Math.abs(k); best = m + k; } return best; };
  function motif(len) {
    const out = []; let deg = Math.floor(rng() * 5);
    for (let bar = 0; bar < len; bar++) { const r = RH[Math.floor(rng() * RH.length)]; for (const d of r) { deg += Math.floor(rng() * 5) - 2; deg = Math.max(-2, Math.min(9, deg)); out.push([deg, d, bar]); } }
    return out;
  }
  const A = motif(2), B = motif(2);
  const plan = [[A, 0, 0], [A, 2, 2], [B, 4, 0], [A, 6, -1]];
  for (const [mot, startBar, shift] of plan) {
    let t8 = 0;
    mot.forEach(([deg, d, bar], i) => {
      const barIx = startBar + bar, ch = chords[barIx];
      let dd = deg + shift; const oct = Math.floor(dd / 7); dd = ((dd % 7) + 7) % 7;
      let m = base + scale[dd] + 12 * oct;
      const onBeat = t8 % 2 === 0;
      if (onBeat) m = snap(m, ch);
      if (startBar === 6 && i === mot.length - 1) m = base + (S.minor ? -3 : 0);
      const t = startBar * 4 * beat + t8 * e8;
      tone(b, t, d * e8 * 0.92, mtof(m), mtof(m), S.lead, S.soft ? 0.14 : 0.17, 0.25, S.soft ? "pluck" : "", 0.004);
      if (S.high) tone(b, t, d * e8 * 0.9, mtof(m + 12), mtof(m + 12), "sine", 0.04, -0.3, "pluck");
      t8 += d;
    });
  }
  chords.forEach((ch, bar) => {
    const t = bar * 4 * beat, root = 36 + S.key + CHORDS[ch][0];
    const notes = CHORDS[ch].map(x => 60 + S.key + x);
    if (S.soft) { notes.forEach((m, i) => tone(b, t, 4 * beat, mtof(m), mtof(m), S.pad, 0.05, -0.4 + i * 0.4, "pad")); arp(b, t, notes.concat([notes[1] + 12, notes[0] + 12]), beat / 2, "sine", 0.06, -0.5); }
    else if (S.bounce) { for (let k = 0; k < 4; k++) notes.forEach((m, i) => tone(b, t + k * beat + e8, e8 * 0.8, mtof(m), mtof(m), S.pad, 0.045, -0.5 + i * 0.25, "pluck")); }
    else notes.forEach((m, i) => tone(b, t, 4 * beat * 0.97, mtof(m), mtof(m), S.pad, 0.04, -0.5 + i * 0.3, "pad"));
    for (let k = 0; k < 4; k++) {
      const m = S.walk ? root + [0, 4, 7, 9][k] - (S.minor && k === 1 ? 1 : 0) : root + (k % 2 ? 12 : 0);
      tone(b, t + k * beat, beat * 0.85, mtof(m), mtof(m), "tri", 0.22, 0, "pluck");
    }
    if (S.drums) for (let s = 0; s < 16; s++) {
      const c = S.drums[s % S.drums.length], ts = t + s * beat / 4;
      if (c === "k") kick(b, ts, 0.5); else if (c === "s") snare(b, ts, 0.18, 0.1); else if (c === "h") hat(b, ts, 0.06, s % 4 ? 0.35 : -0.35);
    }
  });
  return finish(b);
}

// 24-bit PCM WAV, 48,000 Hz, two channels.
function wavBytes(b) {
  const n = b.l.length, data = n * 6, out = new Uint8Array(44 + data), v = new DataView(out.buffer);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i); };
  str(0, "RIFF"); v.setUint32(4, 36 + data, true); str(8, "WAVE"); str(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, SOUND_RATE, true); v.setUint32(28, SOUND_RATE * 6, true); v.setUint16(32, 6, true); v.setUint16(34, 24, true);
  str(36, "data"); v.setUint32(40, data, true);
  let o = 44;
  for (let i = 0; i < n; i++) for (const ch of [b.l, b.r]) {
    let s = Math.round(Math.max(-1, Math.min(1, ch[i])) * 8388607); if (s < 0) s += 16777216;
    out[o++] = s & 255; out[o++] = (s >> 8) & 255; out[o++] = (s >> 16) & 255;
  }
  return out;
}

return { INSTRUMENT_IDS: INSTRUMENT_IDS, makeNote: makeNote, makeChord: makeChord, SOUND_RATE: SOUND_RATE, SOUND_GUIDE: SOUND_GUIDE, SOUND_NAMES: SOUND_NAMES, MUSIC_NAMES: MUSIC_NAMES, makeSound: makeSound, makeMusic: makeMusic, wavBytes: wavBytes };
}
var SK = SonaSoundKit();
