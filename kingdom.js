// SPDX-License-Identifier: AGPL-3.0-or-later
// Sona Fairy Tale Kingdom: the seven games (150 levels each), saving,
// daily goals and achievements. The Linux, phone, Windows and web apps all use
// this same file. Copyright (C) 2026 Carol and Josh (jhdrummer3).
//
// A game round is a small machine: startRound() makes it, roundStart() gives
// the first things to say, roundPress(R, buttonId), roundKey(R, key) and
// roundTick(R, seconds) move it on. Each returns a list of events:
// { say, sound, pan, urgent }. When R.over is true the round is finished and
// already recorded in the save (R.result tells what happened).
"use strict";
var VERSION = "1.0.0";
var LEVELS = 150;
var GAMES = [
  { id: "match", name: "Matching Game", about: "Turn over cards and find the pairs: twins, characters and their things, and characters and their stories.", music: "game" },
  { id: "whoami", name: "Who Am I?", about: "Answer fun questions to find out which fairy tale character you are, and your fairy tale name.", music: "dream" },
  { id: "trivia", name: "Fairy Tale Trivia", about: "Five questions a level about the characters and stories.", music: "quiz" },
  { id: "spell", name: "Magic Spelling", about: "Hear a fairy tale word and spell it, letter by letter.", music: "dream" },
  { id: "count", name: "Three Bears Counting", about: "Counting, adding, taking away and times tables with fairy tale things.", music: "quiz" },
  { id: "eggs", name: "Golden Egg Catch", about: "Listen for golden eggs falling to the left, the middle or the right, and catch them in your basket. Let the pebbles fall.", music: "action" },
  { id: "melody", name: "Magic Bell Melody", about: "Listen to the magic bells, then play them back in the same order.", music: "game" }
];
var GAME = {}; GAMES.forEach(function (g) { GAME[g.id] = g; });
var DIFFICULTY = { Easy: { speed: 0.75 }, Normal: { speed: 1 }, Hard: { speed: 1.3 } };

// ---- Little helpers -------------------------------------------------------------------
function makeRng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hashText(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
function levelRng(game, level) { return makeRng(hashText(game) + level * 7919); }
function shuffle(a, rng) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function pick(a, rng) { return a[Math.floor(rng() * a.length)]; }
function plural(n, one, many) { return n + " " + (n === 1 ? one : (many || one + "s")); }
function todayString(d) { d = d || new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function dayBefore(s) { var p = s.split("-").map(Number), d = new Date(p[0], p[1] - 1, p[2] - 1); return todayString(d); }
var NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

// ---- Trivia questions made from the characters ------------------------------------------
var QUESTION_POOL = (function () {
  var out = [];
  TRIVIA.forEach(function (t) { out.push({ tier: t.tier, q: t.q, a: t.a, wrong: t.wrong }); });
  var titles = Object.keys(STORIES);
  CHARACTERS.forEach(function (c) {
    var tier = c.fame;
    var title = storyTitle(c.story);
    if (c.name.toLowerCase().indexOf(title.toLowerCase().replace(/^the /, "")) < 0)
      out.push({ tier: tier, q: "Which fairy tale is " + c.name + " from?", a: title, kind: "story", not: c.story });
    out.push({ tier: Math.min(3, tier + (c.villain ? 0 : 0)), q: "Who " + c.does + "?", a: cap(c.name), kind: "who", not: c.id });
    if (c.item) out.push({ tier: Math.min(3, tier + 1), q: "Which character has " + c.item + "?", a: cap(c.name), kind: "who", not: c.id });
  });
  titles.forEach(function (id) {
    var s = STORIES[id];
    out.push({ tier: 3, q: "Who first wrote down or told the story " + s[0] + "?", a: cap(s[2]), kind: "author", not: s[2], also: s[3] || [] });
  });
  return out;
})();
var AUTHORS = (function () { var seen = {}; Object.keys(STORIES).forEach(function (id) { seen[STORIES[id][2]] = 1; }); return Object.keys(seen); })();
function wrongAnswers(q, rng, n) {
  if (q.wrong) return shuffle(q.wrong, rng).slice(0, n);
  var pool;
  if (q.kind === "story") pool = Object.keys(STORIES).filter(function (id) { return id !== q.not; }).map(storyTitle);
  else if (q.kind === "who") { var me = CHAR[q.not]; pool = CHARACTERS.filter(function (c) { return c.story !== me.story && Math.abs(c.fame - me.fame) <= 1; }).map(function (c) { return cap(c.name); }); }
  else pool = AUTHORS.filter(function (a) { return a !== q.not && q.also.indexOf(a) < 0; }).map(cap);
  return shuffle(pool, rng).slice(0, n);
}

// ---- Making a round -------------------------------------------------------------------
// ctx: { save, difficulty, rng (for things that change every play), sayLanes }
function startRound(gameId, level, ctx) {
  var R = { game: gameId, level: level, ctx: ctx, rng: ctx.rng || makeRng(Date.now() >>> 0), lr: levelRng(gameId, level), buttons: [], cols: 2, ver: 0, over: false, prompt: "", intro: "", counts: {}, mistakes: 0, t: 0, digits: true, hint: false };
  R.title = GAME[gameId].name + ", level " + level;
  MAKERS[gameId](R);
  return R;
}
function roundStart(R) { return [{ say: R.title + ". " + R.intro, urgent: true }].concat(R.startEvents || []); }
function roundPress(R, id) { if (R.over) return []; return R.press(id) || []; }
function roundKey(R, key) {
  if (R.over) return [];
  if (key === "repeat") return [{ say: R.repeat ? R.repeat() : R.prompt, urgent: true }];
  if (key === "hint") return R.hintFn ? R.hintFn() : [{ say: "There is no hint in this game. Press R to hear the question again.", urgent: true }];
  if (R.key) { var ev = R.key(key); if (ev) return ev; }
  if (R.digits && /^[1-9]$/.test(key)) { var b = R.buttons[parseInt(key, 10) - 1]; if (b) return roundPress(R, b.id); }
  return [];
}
function roundTick(R, dt) { if (R.over || !R.tick) return []; R.t += dt; return R.tick(dt) || []; }
function setButtons(R, list) { R.buttons = list; R.ver++; }
function finishRound(R, passed, stars, summary) {
  R.over = true; R.passed = passed; R.stars = passed ? stars : 0; R.summary = summary;
  R.result = recordResult(R.ctx.save, R);
  var ev = [{ sound: passed ? (stars === 3 ? "fanfare" : "levelup") : "miss" }];
  return ev;
}
function starText(n) { return n === 3 ? "three stars, perfect!" : n === 2 ? "two stars." : n === 1 ? "one star." : "no stars yet."; }

var MAKERS = {};

// ---- 1. Matching Game ---------------------------------------------------------------
MAKERS.match = function (R) {
  var L = R.level, pairs = Math.min(12, 2 + Math.floor((L - 1) / 13));
  var mode = L <= 12 ? "twin" : ["twin", "item", "story"][L % 3];
  var pool = CHARACTERS.filter(function (c) { return (mode !== "item" || c.item) && (mode !== "story" || c.name.toLowerCase().indexOf(storyTitle(c.story).toLowerCase().replace(/^the /, "")) < 0) && c.fame <= (L < 40 ? 1 : L < 90 ? 2 : 3); });
  var chosen = [], usedStory = {};
  shuffle(pool, R.rng).forEach(function (c) { if (chosen.length < pairs && !(mode === "story" && usedStory[c.story])) { chosen.push(c); usedStory[c.story] = 1; } });
  var cards = [];
  chosen.forEach(function (c, i) {
    cards.push({ face: cap(c.name), pair: i, sound: i % 8 });
    cards.push({ face: mode === "twin" ? cap(c.name) : mode === "item" ? cap(c.item) : "The story " + storyTitle(c.story), pair: i, sound: i % 8 });
  });
  R.cards = shuffle(cards, R.rng).map(function (c, i) { c.n = i + 1; c.up = false; c.done = false; return c; });
  R.chosen = chosen; R.mode = mode; R.found = 0; R.pairs = pairs; R.first = null; R.down = null; R.cols = pairs <= 3 ? 2 : pairs <= 6 ? 3 : 4; R.digits = R.cards.length <= 9;
  var how = mode === "twin" ? "Every card has a twin with the same character." : mode === "item" ? "Match each character with the thing they have." : "Match each character with the story they come from.";
  R.intro = R.cards.length + " cards, " + pairs + " pairs. " + how + " Choose a card to turn it over. Remember where each one is!";
  R.prompt = how;
  function label(c) { return "Card " + c.n + (c.done ? ": " + c.face + ", matched" : c.up ? ": " + c.face : ""); }
  function refresh() { setButtons(R, R.cards.map(function (c) { return { id: String(c.n), label: label(c) }; })); }
  function turnDown() { if (R.down) { R.down.forEach(function (c) { c.up = false; }); R.down = null; R.downAt = 0; } }
  refresh();
  R.repeat = function () { return R.prompt + " " + R.found + " of " + R.pairs + " pairs found." + (R.first ? " Card " + R.first.n + " is turned over: " + R.first.face + "." : ""); };
  R.press = function (id) {
    turnDown();
    var c = R.cards[parseInt(id, 10) - 1];
    if (!c) return [];
    var pan = ((c.n - 1) % R.cols) / Math.max(1, R.cols - 1) * 1.4 - 0.7;
    if (c.done) { return [{ say: "Card " + c.n + " is already matched: " + c.face + ".", urgent: true }]; }
    if (c.up) { return [{ say: "Card " + c.n + " is already turned over: " + c.face + ". Choose another card.", urgent: true }]; }
    c.up = true;
    if (!R.first) { R.first = c; refresh(); return [{ sound: "card" + c.sound, pan: pan }, { say: "Card " + c.n + ": " + c.face + ".", urgent: true }]; }
    var a = R.first; R.first = null;
    if (a.pair === c.pair) {
      a.done = c.done = true; R.found++; R.counts.matches = (R.counts.matches || 0) + 1;
      if (R.ctx.save) meet(R.ctx.save, R.chosen[c.pair].id);
      refresh();
      var ch = R.chosen[c.pair], msg = "Card " + c.n + ": " + c.face + ". A match! " + (R.mode === "twin" ? cap(ch.name) + " " + ch.does + "." : R.mode === "item" ? cap(ch.name) + " has " + ch.item + "." : cap(ch.name) + " is from " + storyTitle(ch.story) + ".");
      if (R.found === R.pairs) {
        var stars = R.mistakes <= R.pairs ? 3 : R.mistakes <= R.pairs * 2 ? 2 : 1;
        return [{ sound: "match", pan: pan }, { say: msg, urgent: true }].concat(finishRound(R, true, stars, "You found all " + R.pairs + " pairs with " + plural(R.mistakes, "miss", "misses") + ". " + starText(stars)));
      }
      return [{ sound: "match", pan: pan }, { say: msg + " " + (R.pairs - R.found) + " to go.", urgent: true }];
    }
    R.mistakes++; R.down = [a, c]; R.downAt = R.t + 2.5; refresh();
    return [{ sound: "card" + c.sound, pan: pan }, { sound: "miss", pan: pan }, { say: "Card " + c.n + ": " + c.face + ". Not a match with card " + a.n + ", " + a.face + ".", urgent: true }];
  };
  R.tick = function () { if (R.down && R.t >= R.downAt) { turnDown(); refresh(); } return []; };
};

// ---- 2. Who Am I? ---------------------------------------------------------------------
MAKERS.whoami = function (R) {
  var n = R.level <= 30 ? 3 : R.level <= 90 ? 4 : 5;
  R.qs = shuffle(QUIZ, R.lr).slice(0, n); R.qi = 0; R.tally = {}; R.order = []; R.cols = 1;
  R.intro = "Answer " + n + " questions to find out which fairy tale character you are most like, and your fairy tale name. There are no wrong answers!";
  function ask() { var q = R.qs[R.qi]; R.prompt = "Question " + (R.qi + 1) + " of " + R.qs.length + ": " + q.q; setButtons(R, q.answers.map(function (a, i) { return { id: String(i), label: a[0] }; })); }
  function read() { var q = R.qs[R.qi]; return R.prompt + " " + q.answers.map(function (a, i) { return (i + 1) + ", " + a[0] + "."; }).join(" "); }
  ask();
  R.startEvents = [{ say: read() }];
  R.repeat = read;
  R.press = function (id) {
    var a = R.qs[R.qi].answers[parseInt(id, 10)]; if (!a) return [];
    R.tally[a[1]] = (R.tally[a[1]] || 0) + 1; R.order.push(a[1]);
    R.qi++;
    if (R.qi < R.qs.length) { ask(); return [{ sound: "sparkle" }, { say: read(), urgent: true }]; }
    var traits = Object.keys(R.tally).sort(function (x, y) { return R.tally[y] - R.tally[x] || R.order.indexOf(x) - R.order.indexOf(y); });
    var t1 = traits[0], t2 = traits[1] || traits[0];
    var heroes = CHARACTERS.filter(function (c) { return !c.villain && c.traits.indexOf(t1) >= 0; });
    var score = function (c) { return c.traits.reduce(function (s, t) { return s + (R.tally[t] || 0); }, 0); };
    var best = Math.max.apply(null, heroes.map(score));
    var top = heroes.filter(function (c) { return score(c) === best; }), met = R.ctx.save ? R.ctx.save.met : [];
    var fresh = top.filter(function (c) { return met.indexOf(c.id) < 0; });
    var me = pick(fresh.length ? fresh : top, R.lr);
    var title = R.ctx.save && R.ctx.save.title !== undefined ? TITLES[R.ctx.save.title] : "Friend";
    var name = title + " " + pick(TRAIT_FIRST[t1], R.lr) + " " + pick(TRAIT_LAST[t2], R.lr);
    R.character = me; R.fairyName = name;
    if (R.ctx.save) meet(R.ctx.save, me.id);
    R.counts.whoami = 1;
    setButtons(R, []);
    var words = me.traits.map(function (t) { return TRAIT_WORDS[t]; }).join(" and ");
    R.prompt = "You are most like " + me.name + " from " + storyTitle(me.story) + "!";
    var text = "You are most like " + me.name + ", from " + storyTitle(me.story) + "! You are " + TRAIT_WORDS[t1] + (t2 !== t1 ? " and " + TRAIT_WORDS[t2] : "") + ". " + cap(me.name) + " is " + words + ", and " + me.does + ". Your fairy tale name for this level is " + name + ".";
    return [{ sound: "wand" }].concat(finishRound(R, true, 3, text));
  };
};

// ---- 3. Fairy Tale Trivia ---------------------------------------------------------------
MAKERS.trivia = function (R) {
  var L = R.level, tier = L <= 50 ? 1 : L <= 100 ? 2 : 3, nChoices = L <= 20 ? 3 : 4;
  var now = shuffle(QUESTION_POOL.filter(function (q) { return q.tier === tier; }), R.lr), older = shuffle(QUESTION_POOL.filter(function (q) { return q.tier < tier; }), R.lr);
  // Each level starts at a different place in the list, so levels differ.
  var start = ((L - 1) * 3) % Math.max(1, now.length), qs = [];
  for (var i = 0; i < (tier === 1 ? 5 : 3); i++) qs.push(now[(start + i) % now.length]);
  for (i = 0; qs.length < 5; i++) qs.push(older[((L - 1) * 2 + i) % older.length]);
  R.qs = shuffle(qs, R.lr).map(function (q) { var ch = shuffle([q.a].concat(wrongAnswers(q, R.lr, nChoices - 1)), R.lr); return { q: q.q, a: q.a, choices: ch }; });
  R.qi = 0; R.right = 0; R.cols = 1; R.streak = 0;
  R.intro = "5 questions. Get 3 right to pass the level. Use the number keys or choose an answer.";
  function ask() { var q = R.qs[R.qi]; R.prompt = "Question " + (R.qi + 1) + " of 5: " + q.q; setButtons(R, q.choices.map(function (c, i) { return { id: String(i), label: cap(c) }; })); }
  function read() { var q = R.qs[R.qi]; return R.prompt + " " + q.choices.map(function (c, i) { return (i + 1) + ", " + c + "."; }).join(" "); }
  ask(); R.startEvents = [{ say: read() }]; R.repeat = read;
  R.press = function (id) {
    var q = R.qs[R.qi], c = q.choices[parseInt(id, 10)]; if (c === undefined) return [];
    var ev = [];
    if (c === q.a) { R.right++; R.streak++; R.counts.trivia = (R.counts.trivia || 0) + 1; ev.push({ sound: R.streak === 3 ? "streak" : "right" }); var msg = pick(["Right!", "Correct!", "Well done!", "Yes!", "Brilliant!"], R.rng); }
    else { R.streak = 0; R.mistakes++; ev.push({ sound: "wrong" }); msg = "Not quite. The answer is " + q.a + "."; }
    R.qi++;
    if (R.qi < 5) { ask(); ev.push({ say: msg + " " + read(), urgent: true }); return ev; }
    var passed = R.right >= 3, stars = R.right === 5 ? 3 : R.right === 4 ? 2 : 1;
    if (R.right === 5) R.counts.perfectTrivia = 1;
    ev.push({ say: msg, urgent: true });
    return ev.concat(finishRound(R, passed, stars, "You got " + R.right + " of 5 right. " + (passed ? starText(stars) : "You need 3 right to pass. Try again!")));
  };
};

// ---- 4. Magic Spelling ------------------------------------------------------------------
MAKERS.spell = function (R) {
  var L = R.level, len = function (w) { return w.w.replace(/ /g, "").length; };
  var band = L <= 30 ? [3, 4] : L <= 60 ? [5, 5] : L <= 90 ? [6, 7] : L <= 120 ? [8, 9] : [10, 99];
  var pool = WORDS.filter(function (w) { return len(w) >= band[0] && len(w) <= band[1]; });
  var order = shuffle(pool, levelRng("spell-band", band[0])), start = ((L - 1) * 3) % order.length;
  R.words = [0, 1, 2].map(function (i) { return order[(start + i) % order.length]; });
  R.wi = 0; R.cols = 4; R.digits = false; R.hint = true;
  R.intro = "Spell 3 words. Listen to each word, then choose its letters in order. Press H for a hint, or R to hear the word again.";
  function spellOut(s) { return s.toUpperCase().split("").map(function (ch) { return ch === " " ? "space" : ch; }).join(", "); }
  function begin() {
    var w = R.words[R.wi]; R.target = w.w.replace(/ /g, ""); R.have = ""; R.wordMistakes = 0;
    R.tiles = shuffle(R.target.split(""), R.rng).map(function (ch, i) { return { ch: ch, used: false, i: i }; });
    refresh();
  }
  function shown() { var w = R.words[R.wi].w, out = "", k = 0; for (var i = 0; i < w.length; i++) { if (w[i] === " ") { out += " "; continue; } out += k < R.have.length ? w[i].toUpperCase() : "_"; k++; } return out; }
  function refresh() {
    var w = R.words[R.wi];
    R.prompt = "Word " + (R.wi + 1) + " of 3: " + shown() + ". Clue: " + w.clue;
    setButtons(R, R.tiles.map(function (t) { return { id: String(t.i), label: t.used ? t.ch.toUpperCase() + " (used)" : t.ch.toUpperCase() }; }));
  }
  function read() {
    var w = R.words[R.wi];
    return "Spell " + w.w + ". " + w.clue + (R.have ? " So far you have " + spellOut(R.have) + "." : "") + " Letters: " + R.tiles.filter(function (t) { return !t.used; }).map(function (t) { return t.ch.toUpperCase(); }).join(", ") + ".";
  }
  begin(); R.startEvents = [{ say: read() }]; R.repeat = read;
  function nextLetter() { return R.target[R.have.length]; }
  R.letters = true;
  R.key = function (k) {
    if (!/^[a-z]$/.test(k)) return null;
    var t = R.tiles.filter(function (x) { return !x.used && x.ch === k; })[0] || R.tiles.filter(function (x) { return x.ch === k; })[0];
    if (!t) return [{ sound: "wrong" }, { say: "There is no " + k.toUpperCase() + " in this word.", urgent: true }];
    return R.press(String(t.i));
  };
  R.hintFn = function () { R.mistakes++; R.wordMistakes++; return [{ sound: "sparkle" }, { say: "Hint: the next letter is " + nextLetter().toUpperCase() + ".", urgent: true }]; };
  R.press = function (id) {
    var t = R.tiles[parseInt(id, 10)]; if (!t) return [];
    if (t.used) return [{ say: "You already used that " + t.ch.toUpperCase() + ".", urgent: true }];
    if (t.ch !== nextLetter()) {
      R.mistakes++; R.wordMistakes++;
      return [{ sound: "wrong" }, { say: "Not " + t.ch.toUpperCase() + ". " + (R.wordMistakes >= 2 ? "Here is a hint: the next letter is " + nextLetter().toUpperCase() + "." : "Listen again: " + R.words[R.wi].w + "." + (R.have ? " You have " + spellOut(R.have) + "." : "")), urgent: true }];
    }
    t.used = true; R.have += t.ch;
    if (R.have.length < R.target.length) { refresh(); return [{ sound: "tap" }, { say: t.ch.toUpperCase(), urgent: true }]; }
    var w = R.words[R.wi]; R.counts.words = (R.counts.words || 0) + 1; R.wi++;
    var done = spellOut(w.w) + ". You spelled " + w.w + "!";
    if (R.wi < 3) { begin(); return [{ sound: "right" }, { say: done + " Next word. " + read(), urgent: true }]; }
    var stars = R.mistakes <= 1 ? 3 : R.mistakes <= 4 ? 2 : 1;
    R.wi = 2; refresh();
    return [{ sound: "right" }, { say: done, urgent: true }].concat(finishRound(R, true, stars, "You spelled all 3 words with " + plural(R.mistakes, "mistake") + " and hints. " + starText(stars)));
  };
};

// ---- 5. Three Bears Counting -------------------------------------------------------------
var COUNT_THINGS = [["golden egg", "golden eggs"], ["magic bean", "magic beans"], ["red apple", "red apples"], ["glass slipper", "glass slippers"], ["bowl of porridge", "bowls of porridge"], ["pumpkin", "pumpkins"],
  ["rose", "roses"], ["gold coin", "gold coins"], ["gingerbread cookie", "gingerbread cookies"], ["pea", "peas"], ["feather", "feathers"], ["acorn", "acorns"], ["white pebble", "white pebbles"], ["star", "stars"], ["cupcake", "cupcakes"], ["crown", "crowns"]];
var COUNT_WHO = ["Goldilocks", "Jack", "Cinderella", "Hansel", "Gretel", "Baby Bear", "Puss in Boots", "Little Red Riding Hood", "Snow White", "Thumbelina", "Aladdin", "the Little Red Hen", "Henny Penny", "Pinocchio", "Dorothy", "Alice"];
var GROUPS = [["the Three Bears", 3], ["the Seven Dwarfs", 7], ["the Three Little Pigs", 3], ["the Twelve Dancing Princesses", 12], ["the Three Billy Goats Gruff", 3], ["the four Town Musicians", 4], ["the Eleven Swan Brothers", 11], ["the two Stepsisters", 2]];
function countQuestion(L, rng) {
  var th = pick(COUNT_THINGS, rng), who = pick(COUNT_WHO, rng), r = function (a, b) { return a + Math.floor(rng() * (b - a + 1)); }, a, b, ans, q;
  var name = function (n) { return n === 1 ? th[0] : th[1]; };
  if (L <= 20) { a = r(1, Math.min(10, 3 + Math.floor(L / 3))); var list = []; for (var i = 0; i < a; i++) list.push(th[0]); q = "Count the " + th[1] + ": " + list.join(", ") + ". How many?"; ans = a; }
  else if (L <= 50) { a = r(1, L <= 35 ? 5 : 9); b = r(1, L <= 35 ? 5 : 9); q = who + " has " + plural(a, th[0], th[1]) + " and finds " + b + " more. How many " + th[1] + " now?"; ans = a + b; }
  else if (L <= 75) { a = r(5, 20); b = r(1, a - 1); q = who + " has " + plural(a, th[0], th[1]) + ". " + cap(NUMBER_WORDS[b] || String(b)) + (b === 1 ? " rolls" : " roll") + " away. How many are left?"; ans = a - b; }
  else if (L <= 100) { if (rng() < 0.5) { a = r(10, 40); b = r(5, 30); q = who + " has " + a + " " + th[1] + " and gets " + b + " more. How many in all?"; ans = a + b; } else { a = r(20, 50); b = r(5, a - 5); q = who + " has " + a + " " + th[1] + " and gives away " + b + ". How many are left?"; ans = a - b; } }
  else if (L <= 125) { var g = pick(GROUPS, rng); b = r(2, L <= 112 ? 5 : 9); q = cap(g[0]) + " each have " + plural(b, th[0], th[1]) + ". How many " + th[1] + " is that in all?"; ans = g[1] * b; }
  else { if (rng() < 0.5) { var g2 = pick(GROUPS.filter(function (x) { return x[1] > 2; }), rng); b = r(2, 10); a = g2[1] * b; q = cap(g2[0]) + " share " + a + " " + th[1] + " equally. How many does each one get?"; ans = b; } else { a = r(3, 12); b = r(3, 12); q = "There are " + a + " baskets with " + b + " " + th[1] + " in each. How many " + th[1] + " in all?"; ans = a * b; } }
  return { q: q, a: ans, unit: name };
}
MAKERS.count = function (R) {
  var L = R.level, n = L <= 15 ? 3 : 4;
  R.qs = []; for (var i = 0; i < 5; i++) {
    var c = countQuestion(L, R.lr), set = [c.a], tries = 0;
    while (set.length < n && tries++ < 50) { var d = c.a + Math.floor(R.lr() * 9) - 4; if (d >= 0 && set.indexOf(d) < 0) set.push(d); }
    c.choices = set.sort(function (x, y) { return x - y; }); R.qs.push(c);
  }
  R.qi = 0; R.right = 0; R.cols = n;
  R.intro = "5 counting questions. Get 3 right to pass. Use the number buttons, or the keys 1 to " + n + " to choose the first, second and so on.";
  function ask() { var q = R.qs[R.qi]; R.prompt = "Question " + (R.qi + 1) + " of 5: " + q.q; setButtons(R, q.choices.map(function (c, i) { return { id: String(i), label: String(c) }; })); }
  function read() { var q = R.qs[R.qi]; return R.prompt + " Is it " + q.choices.slice(0, -1).join(", ") + " or " + q.choices[q.choices.length - 1] + "?"; }
  ask(); R.startEvents = [{ say: read() }]; R.repeat = read;
  R.press = function (id) {
    var q = R.qs[R.qi], c = q.choices[parseInt(id, 10)]; if (c === undefined) return [];
    var ev = [], msg;
    if (c === q.a) { R.right++; R.counts.count = (R.counts.count || 0) + 1; ev.push({ sound: "right" }); msg = pick(["Right! ", "Yes! ", "Well counted! "], R.rng) + q.a + "."; }
    else { R.mistakes++; ev.push({ sound: "wrong" }); msg = "Not quite. The answer is " + q.a + "."; }
    R.qi++;
    if (R.qi < 5) { ask(); ev.push({ say: msg + " " + read(), urgent: true }); return ev; }
    var passed = R.right >= 3, stars = R.right === 5 ? 3 : R.right === 4 ? 2 : 1;
    ev.push({ say: msg, urgent: true });
    return ev.concat(finishRound(R, passed, stars, "You got " + R.right + " of 5 right. " + (passed ? starText(stars) : "You need 3 right to pass. Try again!")));
  };
};

// ---- 6. Golden Egg Catch -------------------------------------------------------------------
var LANES = ["left", "middle", "right"];
MAKERS.eggs = function (R) {
  var L = R.level, sp = (DIFFICULTY[R.ctx.difficulty] || DIFFICULTY.Normal).speed;
  R.total = 6 + Math.floor(L / 8);
  R.fall = Math.max(1.1, (3.4 - L * 0.014) / sp); R.gap = Math.max(0.5, (1.6 - L * 0.006) / sp);
  R.items = []; for (var i = 0; i < R.total; i++) R.items.push({ lane: Math.floor(R.rng() * 3), pebble: L >= 40 && i > 1 && R.rng() < Math.min(0.3, 0.1 + L / 1000) });
  R.golden = R.items.filter(function (x) { return !x.pebble; }).length;
  R.basket = 1; R.next = 0; R.falling = []; R.caught = 0; R.pebblesCaught = 0; R.dropped = 0; R.wait = 2.5; R.cols = 3; R.digits = true;
  R.intro = "The golden goose is up in the tree. Listen: each egg beeps on the left, in the middle or on the right as it falls. Move your basket under it with the Left and Right arrows, or the buttons. " + (L >= 40 ? "Some are pebbles, with a low thud. Move away from those! " : "") + plural(R.golden, "golden egg") + " this time. Get ready!";
  function refresh() { R.prompt = "Your basket is in the " + LANES[R.basket] + ". Caught " + R.caught + " of " + R.golden + " eggs."; setButtons(R, LANES.map(function (l, i) { return { id: String(i), label: (i === R.basket ? "Basket: " : "Move ") + l }; })); }
  refresh();
  function move(to) { if (to < 0 || to > 2) return [{ sound: "bump", pan: to < 0 ? -0.9 : 0.9 }]; R.basket = to; refresh(); return [{ sound: "step", pan: (to - 1) * 0.8 }].concat(R.ctx.sayLanes === false ? [] : [{ say: LANES[to], urgent: true }]); }
  R.press = function (id) { return move(parseInt(id, 10)); };
  R.key = function (k) { if (k === "left") return move(R.basket - 1); if (k === "right") return move(R.basket + 1); return null; };
  R.repeat = function () { return R.prompt; };
  R.tick = function (dt) {
    var ev = [];
    if (R.wait > 0) { R.wait -= dt; if (R.wait <= 0) ev.push({ sound: "honk" }); return ev; }
    R.next -= dt;
    if (R.next <= 0 && R.items.length) {
      var it = R.items.shift(); it.t = 0; it.beeps = 0; R.falling.push(it); R.next = R.gap + R.fall * 0.55;
      ev.push({ sound: it.pebble ? "thud" : "beep", pan: (it.lane - 1) * 0.9 });
      if (R.ctx.sayLanes !== false) ev.push({ say: (it.pebble ? "Pebble, " : "") + LANES[it.lane], urgent: false });
    }
    R.falling.forEach(function (it) {
      it.t += dt;
      var beepEvery = R.fall / 4;
      if (it.t >= (it.beeps + 1) * beepEvery && it.beeps < 3) { it.beeps++; ev.push({ sound: it.pebble ? "thud" : "beep" + it.beeps, pan: (it.lane - 1) * 0.9 }); }
    });
    var landed = R.falling.filter(function (it) { return it.t >= R.fall; });
    R.falling = R.falling.filter(function (it) { return it.t < R.fall; });
    landed.forEach(function (it) {
      var pan = (it.lane - 1) * 0.9;
      if (it.pebble) { if (it.lane === R.basket) { R.pebblesCaught++; ev.push({ sound: "clunk", pan: pan }, { say: "Oops, a pebble!", urgent: true }); } else ev.push({ sound: "pebble", pan: pan }); }
      else if (it.lane === R.basket) { R.caught++; R.counts.eggs = (R.counts.eggs || 0) + 1; ev.push({ sound: "catch", pan: pan }); }
      else { R.dropped++; ev.push({ sound: "crack", pan: pan }); }
      refresh();
    });
    if (!R.items.length && !R.falling.length) {
      var score = Math.max(0, R.caught - R.pebblesCaught) / R.golden, stars = score >= 0.9 ? 3 : score >= 0.75 ? 2 : 1, passed = score >= 0.6;
      ev = ev.concat(finishRound(R, passed, stars, "You caught " + R.caught + " of " + R.golden + " golden eggs" + (R.pebblesCaught ? " and " + plural(R.pebblesCaught, "pebble") : "") + ". " + (passed ? starText(stars) : "Catch more than half to pass. Try again!")));
    }
    return ev;
  };
};

// ---- 7. Magic Bell Melody --------------------------------------------------------------------
var BELLS = [{ name: "Fairy bell", sound: "bell0", pan: -0.75 }, { name: "Mermaid shell", sound: "bell1", pan: -0.25 }, { name: "Giant drum", sound: "bell2", pan: 0.25 }, { name: "Frog croak", sound: "bell3", pan: 0.75 }];
MAKERS.melody = function (R) {
  var L = R.level, sp = (DIFFICULTY[R.ctx.difficulty] || DIFFICULTY.Normal).speed;
  R.len = Math.min(20, 2 + Math.floor((L - 1) / 8)); R.step = Math.max(0.38, (0.95 - L * 0.003) / sp);
  R.seq = []; for (var i = 0; i < R.len; i++) R.seq.push(Math.floor(R.rng() * 4));
  R.cols = 4; R.pos = 0; R.phase = "wait"; R.waitUntil = 3.2; R.lit = -1;
  R.intro = "Four magic sounds: 1, Fairy bell, on the left. 2, Mermaid shell. 3, Giant drum. 4, Frog croak, on the right. Listen to a tune of " + R.len + " sounds, then play it back with the keys 1 to 4 or the buttons. You have 3 tries.";
  setButtons(R, BELLS.map(function (b, i) { return { id: String(i), label: (i + 1) + ". " + b.name }; }));
  R.prompt = "Listen to the tune of " + R.len + " sounds, then play it back.";
  function listen() { R.phase = "listen"; R.pi = 0; R.nextAt = R.t + 0.8; R.prompt = "Listen..."; }
  R.repeat = function () { if (R.phase === "play") { listen(); return "Listen again."; } return R.prompt; };
  R.press = function (id) {
    var k = parseInt(id, 10), b = BELLS[k]; if (!b) return [];
    if (R.phase !== "play") return [{ sound: b.sound, pan: b.pan }];
    R.lit = k; R.litUntil = R.t + 0.3;
    if (k === R.seq[R.pos]) {
      R.pos++;
      if (R.pos < R.len) return [{ sound: b.sound, pan: b.pan }];
      var stars = R.mistakes === 0 ? 3 : R.mistakes === 1 ? 2 : 1; R.counts.melody = 1;
      return [{ sound: b.sound, pan: b.pan }].concat(finishRound(R, true, stars, "You played all " + R.len + " sounds! " + starText(stars)));
    }
    R.mistakes++;
    if (R.mistakes >= 3) return [{ sound: "wrong" }].concat(finishRound(R, false, 0, "Oh no, that was the third try. The tune was: " + R.seq.map(function (x) { return BELLS[x].name; }).join(", ") + ". Try again!"));
    R.pos = 0; R.phase = "wait"; R.waitUntil = R.t + 1.6;
    return [{ sound: "wrong" }, { say: "Oops, that was the " + BELLS[k].name + ". Listen again. " + (3 - R.mistakes) + " tries left.", urgent: true }];
  };
  R.tick = function () {
    var ev = [];
    if (R.lit >= 0 && R.t > R.litUntil) R.lit = -1;
    if (R.phase === "wait") { if (R.t >= R.waitUntil) listen(); return ev; }
    if (R.phase === "listen" && R.t >= R.nextAt) {
      if (R.pi < R.len) { var b = BELLS[R.seq[R.pi]]; R.lit = R.seq[R.pi]; R.litUntil = R.t + R.step * 0.7; ev.push({ sound: b.sound, pan: b.pan }); R.pi++; R.nextAt = R.t + R.step; }
      else { R.phase = "play"; R.pos = 0; R.prompt = "Your turn! Play the " + R.len + " sounds."; ev.push({ say: "Your turn!", urgent: true }); }
    }
    return ev;
  };
};

// ---- Saving progress ----------------------------------------------------------------------
function newSave() {
  var g = {}; GAMES.forEach(function (x) { g[x.id] = { unlocked: 1, stars: {}, played: 0 }; });
  return { v: 1, title: undefined, games: g, met: [], achievements: [], gems: 0, stats: { levels: 0, rounds: 0, trivia: 0, eggs: 0, matches: 0, words: 0, count: 0, perfectTrivia: 0, melody: 0, whoami: 0, goalsDone: 0, daysAll: 0 }, daily: null, streak: 0, bestStreak: 0, lastAllDay: "" };
}
function fixSave(s) {
  var base = newSave();
  if (!s || typeof s !== "object") return base;
  for (var k in base) if (!(k in s)) s[k] = base[k];
  GAMES.forEach(function (x) { var g = s.games[x.id]; if (!g) s.games[x.id] = base.games[x.id]; else { g.unlocked = Math.max(1, Math.min(LEVELS, g.unlocked | 0)); g.stars = g.stars || {}; g.played = g.played | 0; } });
  for (k in base.stats) if (!(k in s.stats)) s.stats[k] = 0;
  return s;
}
function meet(save, id) { if (save.met.indexOf(id) < 0) save.met.push(id); }
function gameStars(save, id) { var st = save.games[id].stars, n = 0; for (var k in st) n += st[k]; return n; }
function totalStars(save) { return GAMES.reduce(function (s, g) { return s + gameStars(save, g.id); }, 0); }
function levelsDone(save, id) { return Object.keys(save.games[id].stars).length; }
function totalLevels(save) { return GAMES.reduce(function (s, g) { return s + levelsDone(save, g.id); }, 0); }

// ---- Daily goals ---------------------------------------------------------------------------
// Each day has three goals: one for the whole kingdom, one for a game, and one more.
var GOAL_KINDS = {
  levels: function (n) { return { text: "Finish " + n + " levels in any game", stat: "levels", target: n }; },
  stars: function (n) { return { text: "Earn " + n + " stars", stat: "stars", target: n }; },
  games: function (n) { return { text: "Play " + n + " different games", stat: "games", target: n }; },
  game: function (n, g) { return { text: "Finish " + plural(n, "level") + " of " + GAME[g].name, stat: "game_" + g, target: n }; },
  trivia: function (n) { return { text: "Answer " + n + " trivia questions right", stat: "trivia", target: n }; },
  eggs: function (n) { return { text: "Catch " + n + " golden eggs", stat: "eggs", target: n }; },
  matches: function (n) { return { text: "Find " + n + " matching pairs", stat: "matches", target: n }; },
  words: function (n) { return { text: "Spell " + n + " words", stat: "words", target: n }; },
  count: function (n) { return { text: "Answer " + n + " counting questions right", stat: "count", target: n }; },
  whoami: function (n) { return { text: "Find out who you are " + (n === 1 ? "once" : n + " times") + " in Who Am I", stat: "whoami", target: n }; }
};
function goalsFor(date) {
  var rng = makeRng(hashText("goals" + date)), a = pick([["levels", 3], ["levels", 5], ["stars", 6], ["stars", 10], ["games", 3]], rng);
  var g = pick(GAMES, rng).id, b = ["game", 2, g];
  var others = [["trivia", 8], ["eggs", 20], ["matches", 8], ["words", 6], ["count", 8], ["whoami", 1]].filter(function (x) { return x[0] !== g; });
  var c = pick(others, rng);
  return [a, b, c].map(function (x) { var d = GOAL_KINDS[x[0]](x[1], x[2]); d.have = 0; d.done = false; return d; });
}
function dailyGoals(save, date) {
  date = date || todayString();
  if (!save.daily || save.daily.date !== date) save.daily = { date: date, goals: goalsFor(date), games: {}, allDone: false };
  return save.daily;
}
function goalsText(save) {
  var d = dailyGoals(save);
  return d.goals.map(function (g, i) { return (i + 1) + ". " + g.text + ": " + (g.done ? "done!" : Math.min(g.have, g.target) + " of " + g.target + "."); }).join(" ");
}

// ---- Achievements --------------------------------------------------------------------------
var ACHIEVEMENTS = (function () {
  var a = [
    ["first", "Once Upon a Time", "Finish your first level", function (s) { return s.stats.levels >= 1; }],
    ["lv10", "Little Adventurer", "Finish 10 levels", function (s) { return s.stats.levels >= 10; }],
    ["lv50", "Brave Explorer", "Finish 50 levels", function (s) { return s.stats.levels >= 50; }],
    ["lv100", "Kingdom Hero", "Finish 100 levels", function (s) { return s.stats.levels >= 100; }],
    ["lv500", "Legend of the Realm", "Finish 500 levels", function (s) { return s.stats.levels >= 500; }],
    ["all", "Happily Ever After", "Finish all 1050 levels", function (s) { return totalLevels(s) >= LEVELS * GAMES.length; }],
    ["st25", "Starry Eyed", "Collect 25 stars", function (s) { return totalStars(s) >= 25; }],
    ["st100", "Star Catcher", "Collect 100 stars", function (s) { return totalStars(s) >= 100; }],
    ["st500", "Wish Upon a Star", "Collect 500 stars", function (s) { return totalStars(s) >= 500; }],
    ["st1000", "Shining Bright", "Collect 1000 stars", function (s) { return totalStars(s) >= 1000; }],
    ["tryall", "Visitor of Every Land", "Play all seven games", function (s) { return GAMES.every(function (g) { return s.games[g.id].played > 0; }); }],
    ["goal1", "Goal Getter", "Finish all three daily goals in one day", function (s) { return s.stats.daysAll >= 1; }],
    ["streak3", "Three Days of Magic", "Finish the daily goals 3 days in a row", function (s) { return s.bestStreak >= 3; }],
    ["streak7", "A Week of Wonders", "Finish the daily goals 7 days in a row", function (s) { return s.bestStreak >= 7; }],
    ["streak30", "Royal Routine", "Finish the daily goals 30 days in a row", function (s) { return s.bestStreak >= 30; }],
    ["met10", "Making Friends", "Meet 10 characters", function (s) { return s.met.length >= 10; }],
    ["met50", "Friend of the Forest", "Meet 50 characters", function (s) { return s.met.length >= 50; }],
    ["met100", "Everyone Knows Your Name", "Meet 100 characters", function (s) { return s.met.length >= 100; }],
    ["perfect", "Clever Clogs", "Get all 5 right in a trivia level", function (s) { return s.stats.perfectTrivia >= 1; }],
    ["eggs100", "Golden Basket", "Catch 100 golden eggs", function (s) { return s.stats.eggs >= 100; }],
    ["eggs1000", "Goose's Best Friend", "Catch 1000 golden eggs", function (s) { return s.stats.eggs >= 1000; }],
    ["words50", "Word Wizard", "Spell 50 words", function (s) { return s.stats.words >= 50; }],
    ["pairs100", "Pair Finder", "Find 100 matching pairs", function (s) { return s.stats.matches >= 100; }],
    ["gems100", "Treasure Chest", "Collect 100 magic gems", function (s) { return s.gems >= 100; }]
  ];
  GAMES.forEach(function (g) {
    a.push([g.id + "25", g.name + " Apprentice", "Reach level 25 in " + g.name, function (s) { return s.games[g.id].unlocked >= 25; }]);
    a.push([g.id + "75", g.name + " Champion", "Reach level 75 in " + g.name, function (s) { return s.games[g.id].unlocked >= 75; }]);
    a.push([g.id + "150", g.name + " Legend", "Finish all 150 levels of " + g.name, function (s) { return levelsDone(s, g.id) >= LEVELS; }]);
  });
  return a.map(function (x) { return { id: x[0], name: x[1], about: x[2], check: x[3] }; });
})();

// Called when a round ends. Returns { messages: [..], newAchievements: [..], goalsDone: [..], unlocked }
function recordResult(save, R) {
  var out = { messages: [], newAchievements: [], goalsDone: [], unlocked: false };
  if (!save) return out;
  var g = save.games[R.game], prev = g.stars[R.level] || 0;
  g.played++; save.stats.rounds++;
  if (R.passed) {
    g.stars[R.level] = Math.max(prev, R.stars);
    save.stats.levels++;
    if (R.level === g.unlocked && R.level < LEVELS) { g.unlocked++; out.unlocked = true; }
  }
  for (var k in R.counts) save.stats[k] = (save.stats[k] || 0) + R.counts[k];
  // Daily goals.
  var d = dailyGoals(save);
  d.games[R.game] = 1;
  d.goals.forEach(function (goal) {
    if (goal.done) return;
    var add = 0;
    if (goal.stat === "levels") add = R.passed ? 1 : 0;
    else if (goal.stat === "stars") add = R.stars || 0;
    else if (goal.stat === "games") { goal.have = Object.keys(d.games).length; add = 0; }
    else if (goal.stat === "game_" + R.game) add = R.passed ? 1 : 0;
    else if (goal.stat.indexOf("game_") !== 0) add = R.counts[goal.stat] || 0;
    goal.have += add;
    if (goal.have >= goal.target) { goal.done = true; save.gems += 10; save.stats.goalsDone++; out.goalsDone.push(goal.text); out.messages.push("Daily goal done: " + goal.text + "! You get 10 magic gems."); }
  });
  if (!d.allDone && d.goals.every(function (x) { return x.done; })) {
    d.allDone = true; save.gems += 20; save.stats.daysAll++;
    save.streak = save.lastAllDay === dayBefore(d.date) ? save.streak + 1 : 1; save.lastAllDay = d.date; save.bestStreak = Math.max(save.bestStreak, save.streak);
    out.messages.push("All three daily goals are done! 20 bonus gems. Your streak is " + plural(save.streak, "day") + ".");
  }
  ACHIEVEMENTS.forEach(function (a) {
    if (save.achievements.indexOf(a.id) < 0 && a.check(save)) { save.achievements.push(a.id); out.newAchievements.push(a); out.messages.push("New achievement: " + a.name + ". " + a.about + "!"); }
  });
  return out;
}

// ---- Words for the screens (shared by every app) -------------------------------------------
function gameButtonText(save, g) { var s = save.games[g.id]; return g.name + ": level " + s.unlocked + " of " + LEVELS + ", " + gameStars(save, g.id) + " stars"; }
function levelText(save, gid, L) { var s = save.games[gid], st = s.stars[L]; return "Level " + L + (st !== undefined ? ", " + plural(st, "star") : L <= s.unlocked ? ", ready to play" : ", locked"); }
function groupText(save, gid, first) {
  var s = save.games[gid], last = Math.min(LEVELS, first + 9), stars = 0, done = 0;
  for (var L = first; L <= last; L++) if (s.stars[L] !== undefined) { stars += s.stars[L]; done++; }
  return "Levels " + first + " to " + last + (first > s.unlocked ? ", locked" : ", " + done + " done, " + stars + " of " + (last - first + 1) * 3 + " stars");
}
function homeText(save) {
  var d = dailyGoals(save), done = d.goals.filter(function (g) { return g.done; }).length;
  return totalStars(save) + " stars, " + save.gems + " magic gems, " + save.achievements.length + " of " + ACHIEVEMENTS.length + " achievements. Daily goals: " + done + " of 3 done" + (save.streak ? ", streak " + plural(save.streak, "day") : "") + ".";
}
function statsLines(save) {
  var lines = [totalLevels(save) + " of " + LEVELS * GAMES.length + " levels finished, " + totalStars(save) + " of " + LEVELS * GAMES.length * 3 + " stars.", save.gems + " magic gems. " + save.stats.goalsDone + " daily goals done. Best streak: " + plural(save.bestStreak, "day") + ".",
    "You have met " + save.met.length + " of " + CHARACTERS.length + " characters.", save.stats.trivia + " trivia answers right, " + save.stats.matches + " pairs found, " + save.stats.words + " words spelled, " + save.stats.count + " counting answers right, " + save.stats.eggs + " golden eggs caught."];
  GAMES.forEach(function (g) { lines.push(g.name + ": " + levelsDone(save, g.id) + " levels done, next level " + save.games[g.id].unlocked + ", " + gameStars(save, g.id) + " stars."); });
  return lines;
}
function storyText(id) {
  var s = STORIES[id], cs = CHARACTERS.filter(function (c) { return c.story === id; });
  return s[0] + ". From " + s[1] + ". Characters: " + cs.map(function (c) { return cap(c.name) + ", who " + c.does + (c.item ? ", with " + c.item : ""); }).join(". ") + ".";
}
function resultText(R) {
  var out = R.summary;
  if (R.passed && R.result && R.result.unlocked) out += " Level " + (R.level + 1) + " is open!";
  if (R.passed && R.level === LEVELS) out += " You finished all 150 levels of " + GAME[R.game].name + "!";
  if (R.result && R.result.messages.length) out += " " + R.result.messages.join(" ");
  return out;
}

var HELP_TEXT = "Sona Fairy Tale Kingdom, version " + VERSION + ".\n\n" +
  "Welcome to the Fairy Tale Kingdom! Play seven games with the characters from the classic fairy tales. Each game has 150 levels. Finish a level to open the next one, and earn up to three stars on each.\n\n" +
  "THE GAMES\n" + GAMES.map(function (g) { return g.name + ": " + g.about; }).join("\n") + "\n\n" +
  "YOUR FAIRY TALE NAME\nEvery player has a fairy tale name. When you make a new player, choose a title, your birth month and your favorite color, and the kingdom gives you your name. You can also press Surprise me. In Who Am I, you can make the name you find your new name.\n\n" +
  "SIGN IN AND SAVE\nYour levels, stars, gems, goals and achievements save by themselves after every level. A password is only needed if you want one. Guests can play too, but nothing is saved.\n\n" +
  "DAILY GOALS\nEvery day there are three new goals. Each one gives you 10 magic gems, and doing all three gives 20 more and keeps your streak going.\n\n" +
  "KEYS\nTab and the arrow keys move between buttons. Enter or Space chooses. In a game: 1 to 9 choose an answer, R repeats, H gives a hint in Magic Spelling, and Escape goes back. In Golden Egg Catch, Left and Right move your basket. F1 help, F2 voice on or off, F3 sound effects, F4 music.\n\n" +
  "SOUNDS\nEvery sound is made by the game, in stereo: things on the left sound on the left. Use headphones for Golden Egg Catch and Magic Bell Melody if you can.\n\n" +
  "The stories in this game are classic fairy tales and folk tales that belong to everyone. Copyright (C) 2026 Carol and Josh (jhdrummer3). Free software under the GNU Affero General Public License, version 3 or later.";
