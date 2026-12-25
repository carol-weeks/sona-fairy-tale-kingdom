// SPDX-License-Identifier: AGPL-3.0-or-later
// Tests the phone, Windows and web app on a hidden display: electron tests/web_smoke.js
// (FTK_URL: test the page from a web address). Speech is a list; sound is muted.
const { app, BrowserWindow } = require("electron");
const fs = require("fs"), os = require("os"), path = require("path");
app.commandLine.appendSwitch("mute-audio");
app.setPath("userData", fs.mkdtempSync(path.join(os.tmpdir(), "ftk-")));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 420, height: 860, show: false });
  const errors = [];
  win.webContents.on("console-message", (e, level, message) => { const m = e.message || message, l = e.level !== undefined ? e.level : level; if (l === "error" || l === 3 || l === "warning" || l === 2) errors.push(m); });
  let out;
  try {
    if (process.env.FTK_URL) await win.loadURL(process.env.FTK_URL); else await win.loadFile(path.join(__dirname, "..", "www", "index.html"));
    out = await win.webContents.executeJavaScript(`(async () => {
      const tick = ms => new Promise(r => setTimeout(r, ms));
      const btns = () => [...document.querySelectorAll("#main button")];
      const go = t => { const b = btns().find(b => b.textContent === t) || btns().find(b => b.textContent.startsWith(t)); if (!b) throw new Error("no button " + t + " on " + document.title); b.click(); };
      const ok = (c, m) => { if (!c) throw new Error(m); };
      const said = []; window.speechSynthesis.speak = u => said.push(u.text); window.speechSynthesis.cancel = () => {};
      const key = k => document.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
      const saved = () => JSON.parse(localStorage.getItem("sonafairytale"));
      const setSel = (id, v) => { const s = document.getElementById(id); s.value = String(v); s.dispatchEvent(new Event("change")); };
      // A new player gets a fairy tale name from a title, month and color.
      go("New player"); setSel("f_title", 3); setSel("f_month", 9); setSel("f_color", 4);
      ok(document.getElementById("fname").textContent.includes("Knight Ember Moonbrook"), "name maker: " + document.getElementById("fname").textContent);
      const pws = document.querySelectorAll("#main input[type=password]"); pws[0].value = pws[1].value = "pw1"; go("Make my player"); await tick(300);
      ok(document.title.startsWith("Knight Ember Moonbrook's Fairy Tale Kingdom"), "signed in: " + document.title);
      ok(said.some(t => t.includes("Choose a game")), "home spoken");
      go("Sign out"); go("Knight Ember Moonbrook"); document.querySelector("#main input").value = "nope"; go("Sign in"); await tick(200); ok(document.title.startsWith("Password"), "wrong password refused");
      document.querySelector("#main input").value = "pw1"; go("Sign in"); await tick(200); ok(document.title.includes("Fairy Tale Kingdom"), "signed in again");
      // Trivia level 1, answered with the number keys.
      go("Fairy Tale Trivia"); go("Play level 1"); ok(R && R.game === "trivia", "trivia started");
      while (R && !R.over) { const q = R.qs[R.qi]; key(String(q.choices.indexOf(q.a) + 1)); }
      await tick(2100); ok(document.title.startsWith("Level 1 complete"), "result page: " + document.title);
      let sv = saved().users["Knight Ember Moonbrook"].save; ok(sv.games.trivia.unlocked === 2 && sv.games.trivia.stars[1] === 3, "trivia saved");
      ok(sv.achievements.indexOf("first") >= 0, "first achievement");
      go("Next level"); ok(R.level === 2, "next level"); key("Escape"); ok(document.title.startsWith("Fairy Tale Trivia"), "escape to levels");
      go("Levels 1 to 10"); go("Level 5"); ok(document.title.startsWith("Fairy Tale Trivia: levels"), "locked level stays"); go("Back"); go("Back");
      // Magic Spelling with typed letters.
      go("Magic Spelling"); go("Play level 1");
      while (R && !R.over) key(R.target[R.have.length]);
      await tick(2100); ok(document.title.startsWith("Level 1 complete"), "spelling done");
      go("Home");
      // Matching Game with the on-screen cards.
      go("Matching Game"); go("Play level 1");
      for (let i = 0; i < 40 && R && !R.over; i++) {
        const cards = R.cards, known = {}; let pair = null;
        cards.forEach(c => { if (!c.done) { if (known[c.pair]) pair = [known[c.pair], c]; known[c.pair] = c; } });
        const b = [...document.querySelectorAll(".acts button")];
        b[pair[0].n - 1].click(); b[pair[1].n - 1].click();
      }
      ok(R.over && R.passed, "matching done"); await tick(2100); go("Home");
      // Golden Egg Catch: move the basket with the arrow keys.
      go("Golden Egg Catch"); go("Play level 1"); const r = R;
      for (let i = 0; i < 900 && R === r && !r.over; i++) { await tick(50); const it = r.falling.find(x => !x.pebble); if (it && it.lane < r.basket) key("ArrowLeft"); else if (it && it.lane > r.basket) key("ArrowRight"); }
      ok(r.over && r.caught >= 5, "eggs caught: " + r.caught);
      await tick(2100); go("Home");
      // Who Am I, then take the new name.
      go("Who Am I"); go("Play level 1");
      while (R && !R.over) document.querySelector(".acts button").click();
      await tick(1100); ok(document.body.textContent.includes("You are most like"), "who am I result");
      const nm = R ? null : btns().find(b => b.textContent.startsWith("Make "));
      ok(nm, "rename button"); const newName = nm.textContent.replace(/^Make /, "").replace(/ my fairy tale name$/, ""); nm.click();
      ok(saved().users[newName] && !saved().users["Knight Ember Moonbrook"], "renamed to " + newName);
      go("Daily goals"); ok(document.body.textContent.includes("Magic gems"), "goals page"); go("Back");
      go("Achievements"); ok(document.body.textContent.includes("Once Upon a Time"), "achievements page"); go("Back");
      go("Meet the characters"); go("Cinderella"); ok(document.body.textContent.includes("glass slipper"), "story page"); go("Back"); go("Back");
      go("My kingdom"); ok(document.body.textContent.includes("levels finished"), "stats"); go("Back");
      go("Settings"); setSel("s_difficulty", 0); go("Back"); ok(saved().users[newName].settings.difficulty === "Easy", "setting saved");
      go("Magic Bell Melody"); go("Play level 1"); const m = R;
      for (let i = 0; i < 300 && !m.over; i++) { await tick(50); if (m.phase === "play") key(String(m.seq[m.pos] + 1)); }
      ok(m.over && m.passed, "melody played"); await tick(2100); go("Home");
      go("Three Bears Counting"); go("Play level 1"); while (R && !R.over) { const q = R.qs[R.qi]; [...document.querySelectorAll(".acts button")][q.choices.indexOf(q.a)].click(); }
      await tick(2100); ok(document.title.startsWith("Level 1 complete"), "counting done"); go("Home");
      go("Sign in and save progress"); ok(document.body.textContent.includes("signed in as " + newName), "account"); go("Save now"); go("Back");
      go("Help"); ok(document.body.textContent.includes("DAILY GOALS"), "help"); go("Back");
      sv = saved().users[newName].save; ok(sv.games.match.unlocked === 2 && sv.games.eggs.unlocked === 2 && sv.games.melody.unlocked === 2 && sv.games.count.unlocked === 2, "all saved");
      return "OK: name maker, password, 7 games played with keys and buttons, rename, goals, achievements, " + said.length + " messages spoken";
    })()`);
  } catch (e) { out = "FAIL " + e.message; }
  console.log(out);
  if (errors.length) console.log("Console problems:\n" + errors.join("\n"));
  app.exit(out.startsWith("OK") && !errors.length ? 0 : 1);
});
