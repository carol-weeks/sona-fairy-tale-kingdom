// SPDX-License-Identifier: AGPL-3.0-or-later
// A robot plays every level (1 to 150) of all seven games, perfectly, and
// checks levels, stars, saving, daily goals and achievements.
// Run: node tests/test_kingdom.js
const fs = require("fs"), path = require("path");
const W = path.join(__dirname, "..", "www");
const K = (0, eval)(["tales.js", "kingdom.js"].map(f => fs.readFileSync(path.join(W, f), "utf8")).join("\n;\n") +
  "\n;({ GAMES, LEVELS, CHARACTERS, STORIES, QUESTION_POOL, WORDS, QUIZ, ACHIEVEMENTS, BELLS, startRound, roundStart, roundPress, roundKey, roundTick, newSave, fixSave, dailyGoals, goalsFor, totalStars, totalLevels, makeRng, fairyName, surpriseName, TITLES, CHAR, storyTitle })");
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL " + m); } };
function checkEvents(evs, where) { for (const e of evs) { ok(e && (e.say || e.sound), "bad event " + JSON.stringify(e) + " " + where); if (e.say) ok(!/undefined|NaN|\[object/.test(e.say), "bad text: " + e.say + " " + where); } }

// Data checks.
const ids = new Set(); for (const c of K.CHARACTERS) { ok(!ids.has(c.id), "duplicate id " + c.id); ids.add(c.id); ok(K.STORIES[c.story], "story " + c.story); ok(c.villain || c.traits.length, "traits " + c.id); }
const items = {}; for (const c of K.CHARACTERS) if (c.item) { ok(!items[c.item], "item twice: " + c.item); items[c.item] = 1; }
const names = {}; for (const c of K.CHARACTERS) { ok(!names[c.name.toLowerCase()], "name twice: " + c.name); names[c.name.toLowerCase()] = 1; }
for (const s of Object.keys(K.STORIES)) ok(K.CHARACTERS.some(c => c.story === s), "story without characters: " + s);
for (const q of K.QUESTION_POOL) ok(q.q && q.a, "question " + JSON.stringify(q));
for (const q of K.QUIZ) ok(q.answers.length === 4, "quiz answers " + q.q);
ok(K.fairyName(0, 2, 4) === "Princess Clover Moonbrook", "fairy name " + K.fairyName(0, 2, 4));

// Play every level.
function solve(R, rng) {
  let guard = 0, evs = K.roundStart(R); checkEvents(evs, R.title);
  while (!R.over && guard++ < 20000) {
    let e = [];
    if (R.game === "match") {
      // Remember every card, like a player with a perfect memory.
      const unknown = R.cards.filter(c => !c.done && !c.known);
      const pairKnown = R.cards.filter(c => !c.done && c.known);
      const byPair = {}; let found = null;
      for (const c of pairKnown) { if (byPair[c.pair] && byPair[c.pair] !== c) found = [byPair[c.pair], c]; byPair[c.pair] = c; }
      if (found && !R.first) { e = K.roundPress(R, String(found[0].n)).concat(K.roundPress(R, String(found[1].n))); }
      else {
        const c = R.first ? (R.cards.find(x => !x.done && x !== R.first && x.known && x.pair === R.first.pair) || unknown.find(x => x !== R.first)) : unknown[0];
        e = K.roundPress(R, String(c.n)); c.known = true;
      }
    } else if (R.game === "whoami") e = K.roundPress(R, String(Math.floor(rng() * 4)));
    else if (R.game === "trivia" || R.game === "count") { const q = R.qs[R.qi]; e = K.roundPress(R, String(q.choices.indexOf(q.a))); }
    else if (R.game === "spell") { const want = R.target[R.have.length]; e = K.roundKey(R, want); }
    else if (R.game === "eggs") { e = K.roundTick(R, 0.05); const it = R.falling.slice().sort((a, b) => b.t - a.t).find(x => !x.pebble); const peb = R.falling.find(x => x.pebble && x.lane === R.basket);
      if (it && it.lane !== R.basket) e = e.concat(K.roundPress(R, String(it.lane))); else if (!it && peb) e = e.concat(K.roundPress(R, String((peb.lane + 1) % 3))); }
    else if (R.game === "melody") { e = K.roundTick(R, 0.05); if (R.phase === "play" && !R.over) e = e.concat(K.roundPress(R, String(R.seq[R.pos]))); }
    checkEvents(e, R.title);
    if (R.game === "match") K.roundTick(R, 3);
  }
  return R;
}
const save = K.newSave(); save.title = 2;
const rng = K.makeRng(42);
for (const g of K.GAMES) {
  for (let L = 1; L <= K.LEVELS; L++) {
    ok(save.games[g.id].unlocked === L, g.id + " unlocked " + save.games[g.id].unlocked + " before level " + L);
    const R = solve(K.startRound(g.id, L, { save: save, difficulty: L % 3 === 0 ? "Hard" : "Normal", rng: K.makeRng(L * 13 + g.id.length) }), rng);
    ok(R.over && R.passed, g.id + " level " + L + " not passed: " + R.summary);
    if (g.id !== "eggs") ok(R.stars === 3, g.id + " level " + L + " stars " + R.stars + ": " + R.summary);
    else ok(R.stars >= 2, "eggs level " + L + " stars " + R.stars + ": " + R.summary);
    ok(R.buttons.every(b => b.label && !/undefined/.test(b.label)), "buttons " + g.id + " " + L);
  }
}
ok(K.totalLevels(save) === 1050, "all levels: " + K.totalLevels(save));
ok(save.achievements.indexOf("all") >= 0, "Happily Ever After achievement");
ok(save.met.length >= 60, "characters met: " + save.met.length);
const d = save.daily; ok(d.goals.length === 3 && d.goals.every(x => x.done), "daily goals done: " + JSON.stringify(d.goals));
ok(save.gems >= 50, "gems " + save.gems);

// Levels differ: trivia level 1 and 2 have different questions; whoami results vary.
const q1 = K.startRound("trivia", 1, { save: null, rng: K.makeRng(1) }).qs.map(q => q.q).join("|"), q2 = K.startRound("trivia", 2, { save: null, rng: K.makeRng(1) }).qs.map(q => q.q).join("|");
ok(q1 !== q2, "trivia levels differ");
const trivia150 = K.startRound("trivia", 150, { save: null, rng: K.makeRng(1) }); ok(trivia150.qs.every(q => q.choices.length === 4 && new Set(q.choices).size === 4), "four different choices");
// A wrong trivia round fails and does not unlock.
const s2 = K.newSave(), R2 = K.startRound("trivia", 1, { save: s2, rng: K.makeRng(5) });
while (!R2.over) { const q = R2.qs[R2.qi]; K.roundPress(R2, String((q.choices.indexOf(q.a) + 1) % q.choices.length)); }
ok(!R2.passed && s2.games.trivia.unlocked === 1, "failed trivia stays locked");
// Melody: three wrong presses fail.
const R3 = K.startRound("melody", 5, { save: K.newSave(), rng: K.makeRng(3) });
for (let i = 0; i < 400 && !R3.over; i++) { K.roundTick(R3, 0.05); if (R3.phase === "play") K.roundPress(R3, String((R3.seq[R3.pos] + 1) % 4)); }
ok(R3.over && !R3.passed, "melody fails after three tries");
// Daily goals: a new day gives new goals and the streak counts.
const s3 = K.newSave(); K.dailyGoals(s3, "2026-12-24"); ok(s3.daily.goals.length === 3, "goals made");
ok(JSON.stringify(K.goalsFor("2026-12-24")) !== JSON.stringify(K.goalsFor("2026-12-25")), "goals change each day");
// Old saves are repaired.
const fixed = K.fixSave({ games: { trivia: { unlocked: 999 } } }); ok(fixed.games.trivia.unlocked === 150 && fixed.games.match.unlocked === 1, "fixSave");
console.log(fails ? fails + " problems" : "OK: 1050 levels played in 7 games, " + K.CHARACTERS.length + " characters, " + Object.keys(K.STORIES).length + " stories, " + K.QUESTION_POOL.length + " trivia questions, " + K.ACHIEVEMENTS.length + " achievements, " + save.met.length + " characters met");
process.exit(fails ? 1 : 0);
