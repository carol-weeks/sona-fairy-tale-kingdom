// SPDX-License-Identifier: AGPL-3.0-or-later
// Sona Fairy Tale Kingdom: pictures for sighted players. Everything shown here
// is also spoken and written, so the game never needs the pictures.
// pen has rect, circle, ring, line, poly and text. Copyright (C) 2026 Carol and Josh (jhdrummer3).
"use strict";
function drawRound(R, pen, w, h, contrast) {
  var C = contrast ? { sky: [0, 0, 0], hill: [0.1, 0.1, 0.1], wall: [1, 1, 0], roof: [1, 1, 1], text: [1, 1, 1], card: [0, 0, 0], cardLine: [1, 1, 0], up: [1, 1, 1], upText: [0, 0, 0], done: [0, 0.6, 0], gold: [1, 1, 0], peb: [0.7, 0.7, 0.7], basket: [1, 1, 1] }
    : { sky: [0.78, 0.86, 1], hill: [0.55, 0.8, 0.5], wall: [0.93, 0.88, 0.98], roof: [0.62, 0.36, 0.78], text: [0.2, 0.1, 0.3], card: [0.5, 0.3, 0.75], cardLine: [0.95, 0.8, 0.3], up: [1, 0.98, 0.9], upText: [0.25, 0.1, 0.35], done: [0.55, 0.85, 0.55], gold: [1, 0.8, 0.15], peb: [0.5, 0.5, 0.5], basket: [0.6, 0.4, 0.2] };
  pen.rect(0, 0, w, h, C.sky);
  for (var i = 0; i < 9; i++) pen.circle((i * 97 + 30) % w, 12 + (i * 37) % Math.max(20, h / 4), 2, contrast ? [1, 1, 1] : [1, 1, 0.85]);
  pen.circle(w * 0.25, h * 1.25, h * 0.55, C.hill); pen.circle(w * 0.8, h * 1.3, h * 0.6, C.hill);
  var g = R.game;
  if (g === "match") return drawCards(R, pen, w, h, C);
  if (g === "eggs") return drawEggs(R, pen, w, h, C);
  if (g === "melody") return drawBells(R, pen, w, h, C);
  // The castle, with a scroll that shows how far along you are.
  var cx = w * 0.72, base = h * 0.92, cw = Math.min(w * 0.4, h * 0.9);
  pen.rect(cx - cw / 2, base - cw * 0.45, cw, cw * 0.45, C.wall);
  for (var t = 0; t < 3; t++) { var tx = cx - cw / 2 + t * cw / 2 - cw * 0.08; pen.rect(tx, base - cw * 0.75, cw * 0.16, cw * 0.75, C.wall); pen.poly([[tx - cw * 0.03, base - cw * 0.75], [tx + cw * 0.19, base - cw * 0.75], [tx + cw * 0.08, base - cw * 0.98]], C.roof); }
  pen.rect(cx - cw * 0.08, base - cw * 0.2, cw * 0.16, cw * 0.2, C.roof);
  var total = g === "spell" ? 3 : g === "whoami" ? (R.qs ? R.qs.length : 4) : 5, at = g === "spell" ? R.wi : R.qi || 0;
  if (R.over) at = total;
  for (var k = 0; k < total; k++) { var sx = 24 + k * 34, sy = 30; drawStar(pen, sx, sy, 12, k < at ? C.gold : contrast ? [0.3, 0.3, 0.3] : [1, 1, 1]); }
  if (g === "spell" && R.words) {
    var word = R.words[R.wi].w, have = R.have || "", out = "", n = 0;
    for (var j = 0; j < word.length; j++) { if (word[j] === " ") { out += "  "; continue; } out += (n < have.length ? word[j].toUpperCase() : "_") + " "; n++; }
    pen.text(out, 20, h * 0.6, Math.min(44, w / Math.max(8, out.length) * 1.6), C.text);
  } else if (R.over && R.character) pen.text(R.character.name.replace(/^the /, "The "), 20, h * 0.6, Math.min(34, w / 18), C.text);
  else pen.text(R.over ? (R.passed ? "Level complete!" : "Try again!") : "Level " + R.level, 20, h * 0.6, Math.min(40, w / 14), C.text);
}
function drawStar(pen, x, y, r, c) {
  var pts = [];
  for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); }
  pen.poly(pts, c);
}
function drawCards(R, pen, w, h, C) {
  var cols = R.cols, rows = Math.ceil(R.cards.length / cols), pad = 8, cw = (w - pad * (cols + 1)) / cols, ch = (h - pad * (rows + 1)) / rows;
  R.cards.forEach(function (c, i) {
    var x = pad + (i % cols) * (cw + pad), y = pad + Math.floor(i / cols) * (ch + pad);
    pen.rect(x - 2, y - 2, cw + 4, ch + 4, C.cardLine);
    pen.rect(x, y, cw, ch, c.done ? C.done : c.up ? C.up : C.card);
    if (c.up || c.done) {
      var words = c.face.split(" "), lines = [""], size = Math.max(9, Math.min(18, ch / 4, cw / 9));
      words.forEach(function (wd) { var l = lines[lines.length - 1]; if ((l + " " + wd).length * size * 0.55 > cw - 8 && l) lines.push(wd); else lines[lines.length - 1] = l ? l + " " + wd : wd; });
      lines.slice(0, 4).forEach(function (l, k) { pen.text(l, x + cw / 2, y + ch / 2 + (k - (Math.min(4, lines.length) - 1) / 2) * size * 1.15 + size / 3, size, C.upText, "center"); });
    } else { drawStar(pen, x + cw / 2, y + ch / 2 - 6, Math.min(cw, ch) / 5, C.cardLine); pen.text(String(c.n), x + cw / 2, y + ch - 8, Math.max(10, Math.min(16, ch / 5)), C.cardLine, "center"); }
  });
}
function drawEggs(R, pen, w, h, C) {
  var lane = function (i) { return w * (0.2 + i * 0.3); };
  pen.rect(w * 0.05, h * 0.12, w * 0.9, 10, C.basket);
  pen.circle(w * 0.5, h * 0.08, 18, [1, 1, 1]); pen.circle(w * 0.5 + 16, h * 0.04, 8, [1, 1, 1]); pen.poly([[w * 0.5 + 22, h * 0.04], [w * 0.5 + 32, h * 0.05], [w * 0.5 + 22, h * 0.06]], [1, 0.6, 0.1]);
  for (var i = 0; i < 3; i++) pen.line(lane(i), h * 0.16, lane(i), h * 0.86, [1, 1, 1], 1);
  (R.falling || []).forEach(function (it) { var y = h * 0.16 + (h * 0.68) * Math.min(1, it.t / R.fall); if (it.pebble) pen.circle(lane(it.lane), y, 10, C.peb); else { pen.circle(lane(it.lane), y, 12, C.gold); pen.circle(lane(it.lane) - 4, y - 4, 3, [1, 1, 1]); } });
  var bx = lane(R.basket);
  pen.poly([[bx - 40, h * 0.86], [bx + 40, h * 0.86], [bx + 30, h * 0.97], [bx - 30, h * 0.97]], C.basket);
  pen.text(R.caught + " / " + R.golden, 14, 30, 22, C.text);
}
function drawBells(R, pen, w, h, C) {
  var cols = contrastless([[1, 0.6, 0.85], [0.4, 0.8, 0.9], [0.85, 0.55, 0.3], [0.4, 0.75, 0.35]], C);
  for (var i = 0; i < 4; i++) {
    var x = w * (0.125 + i * 0.25), y = h * 0.55, r = Math.min(w / 10, h / 3), lit = R.lit === i;
    if (lit) pen.circle(x, y, r * 1.25, C.gold);
    pen.circle(x, y, r, lit ? [1, 1, 1] : cols[i]);
    pen.text(String(i + 1), x, y + r * 0.25, r * 0.7, C.text, "center");
  }
  pen.text(R.phase === "play" ? "Your turn!" : R.over ? (R.passed ? "Well played!" : "Try again!") : "Listen...", 14, 30, 24, C.text);
}
function contrastless(cols, C) { return C.sky[0] === 0 ? [[1, 1, 0], [0, 1, 1], [1, 0.5, 0], [0, 1, 0]] : cols; }
