// SPDX-License-Identifier: AGPL-3.0-or-later
// Sona Fairy Tale Kingdom for phones (Android), Windows and web browsers (iPhone too).
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
// The games, sounds and pictures are the same files the Linux app uses.
"use strict";
const NAME = "Sona Fairy Tale Kingdom";
const $ = id => document.getElementById(id);
const native = window.AppNative || null;
const KEY = "sonafairytale";
function load() { try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && v.users) return v; } catch (e) { /* none yet */ } return { last: null, users: {} }; }
const P = load();
function persist() { if (!user) return; try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) { say("Could not save. The storage for this app may be full.", true); } }
const DEFAULTS = { speech: true, rate: 1, sounds: true, effectsVolume: 90, music: true, musicVolume: 30, difficulty: "Normal", sayLanes: true, pictures: true, big: false, contrast: false };
function fillSettings(s) { s = s || {}; for (const k in DEFAULTS) if (!(k in s)) s[k] = DEFAULTS[k]; for (const k of Object.keys(s)) if (!(k in DEFAULTS)) delete s[k]; if (!DIFFICULTY[s.difficulty]) s.difficulty = "Normal"; return s; }
let user = null, signedIn = false, S = fillSettings({}), guestSave = newSave();
const prof = () => user ? P.users[user] : null;
function save() { const p = prof(); if (!p) return guestSave; p.save = fixSave(p.save); return p.save; }
async function hashPin(pin, salt) {
  const text = salt + ":" + pin;
  if (window.crypto && crypto.subtle) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join(""); }
  let h = 2166136261; for (const c of text) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return "f" + h.toString(16);
}
const newSalt = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

// ---- Speech: the device's voice speaks every instruction (unless turned off).
let lastText = "", alt = false;
function say(text, urgent) {
  if (!text) return;
  lastText = text; alt = !alt;
  $("status").textContent = text + (alt ? "" : " ");
  if (!S.speech) return;
  if (native && native.speakAs) native.speakAs(text, S.rate, 1, "", !!urgent);
  else if (native && native.speak) native.speak(text, S.rate, !!urgent);
  else if (window.speechSynthesis) { if (urgent) speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = S.rate; u.lang = "en-US"; speechSynthesis.speak(u); }
}
function hush() { if (native && native.stop) native.stop(); else if (window.speechSynthesis) speechSynthesis.cancel(); }

// ---- Sound: effects made when first needed; tunes made in the background (a Web Worker).
let ac = null; const buffers = {}; let musicSrc = null, musicGain = null, song = null; const pending = {};
function audio() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: SK.SOUND_RATE }); } catch (e) { try { ac = new AudioContext(); } catch (e2) { ac = null; } } }
  if (ac && ac.state === "suspended") ac.resume();
  return ac;
}
function toBuffer(b) { const a = audio(); if (!a) return null; const buf = a.createBuffer(2, b.l.length, SK.SOUND_RATE); buf.copyToChannel(b.l, 0); buf.copyToChannel(b.r, 1); return buf; }
let worker = null;
try {
  const src = "var SKIT=(" + SonaSoundKit.toString() + ")();onmessage=function(e){var b=SKIT.makeMusic(e.data);postMessage({name:e.data,l:b.l,r:b.r},[b.l.buffer,b.r.buffer]);};";
  worker = new Worker(URL.createObjectURL(new Blob([src], { type: "text/javascript" })));
  worker.onmessage = e => { buffers["m:" + e.data.name] = toBuffer(e.data); delete pending[e.data.name]; if (song === e.data.name) { song = null; music(e.data.name); } };
} catch (e) { worker = null; }
function play(name, pan, vol) {
  if (!S.sounds) return; const a = audio(); if (!a) return;
  if (!buffers[name]) buffers[name] = toBuffer(SK.makeSound(name));
  if (!buffers[name]) return;
  const src = a.createBufferSource(); src.buffer = buffers[name];
  const g = a.createGain(); g.gain.value = (vol === undefined ? 1 : vol) * S.effectsVolume / 100;
  let node = src.connect(g);
  if (pan && a.createStereoPanner) { const p = a.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); node = node.connect(p); }
  node.connect(a.destination); src.start();
}
function stopMusic() { if (musicSrc) { try { musicSrc.stop(); } catch (e) { /* already stopped */ } musicSrc = null; } }
function music(name) {
  if (song === name && musicSrc) return;
  stopMusic(); song = name;
  if (!name || !S.music) return;
  const a = audio(); if (!a) return;
  const b = buffers["m:" + name];
  if (!b) { if (worker) { if (!pending[name]) { pending[name] = 1; worker.postMessage(name); } } else setTimeout(() => { if (song === name) { buffers["m:" + name] = toBuffer(SK.makeMusic(name)); song = null; music(name); } }, 400); return; }
  musicSrc = a.createBufferSource(); musicSrc.buffer = b; musicSrc.loop = true;
  musicGain = a.createGain(); musicGain.gain.value = S.musicVolume / 100;
  musicSrc.connect(musicGain).connect(a.destination); musicSrc.start();
}
function refreshMusic() { const s = song; stopMusic(); song = null; music(s); }
function canvasPen(c) {
  const col = a => "rgb(" + a.map(v => Math.round(v * 255)).join(",") + ")";
  return {
    rect(x, y, w, h, a) { c.fillStyle = col(a); c.fillRect(x, y, w, h); },
    circle(x, y, r, a) { c.fillStyle = col(a); c.beginPath(); c.arc(x, y, Math.max(0.5, r), 0, 2 * Math.PI); c.fill(); },
    ring(x, y, r, a, w) { c.strokeStyle = col(a); c.lineWidth = w || 2; c.beginPath(); c.arc(x, y, Math.max(0.5, r), 0, 2 * Math.PI); c.stroke(); },
    line(x1, y1, x2, y2, a, w) { c.strokeStyle = col(a); c.lineWidth = w || 2; c.lineCap = "round"; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); },
    poly(pts, a) { c.fillStyle = col(a); c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) c.lineTo(p[0], p[1]); c.closePath(); c.fill(); },
    text(s, x, y, size, a, align) { c.fillStyle = col(a); c.font = "bold " + Math.max(8, size) + "px sans-serif"; c.textAlign = align === "center" ? "center" : "left"; c.fillText(s, x, y); }
  };
}
function applyLooks() { document.body.classList.toggle("contrast", !!S.contrast); document.body.classList.toggle("big", !!S.big); document.body.classList.toggle("nopic", !S.pictures); }

// ---- Building pages -----------------------------------------------------------------------
let backFn = null, pageId = "";
function el(tag, props, kids) {
  const e = document.createElement(tag);
  for (const k in props || {}) { if (k === "text") e.textContent = props[k]; else if (k === "cls") e.className = props[k]; else e.setAttribute(k, props[k]); }
  for (const kid of kids || []) if (kid) e.appendChild(kid);
  return e;
}
function btn(label, fn, desc, aria) {
  const b = el("button", { type: "button", text: label });
  if (aria || desc) b.setAttribute("aria-label", (aria || label) + (desc ? ". " + desc : ""));
  b.addEventListener("click", () => { audio(); play("click", 0, 0.5); fn(); });
  return b;
}
const p_ = (text, cls) => el("p", { text: text, cls: cls || "" });
function page(id, title, kids, focus, back) {
  if (id !== "play") stopRound();
  pageId = id; backFn = back || null;
  const m = $("main"); m.innerHTML = "";
  const h = el("h1", { text: title, tabindex: "-1" }); m.appendChild(h);
  for (const k of kids) if (k) m.appendChild(k);
  document.title = title + " - " + NAME; (focus || h).focus(); window.scrollTo(0, 0);
}
function select(id, label, options, value, onChange) {
  const s = el("select", { id: id });
  options.forEach((o, i) => { const opt = el("option", { value: String(i), text: o }); if (i === value) opt.selected = true; s.appendChild(opt); });
  s.addEventListener("change", () => onChange(parseInt(s.value, 10)));
  return [el("label", { for: id, text: label }), s];
}

// ---- Sign in ------------------------------------------------------------------------------------
function signInPage(first) {
  user = null; signedIn = false; music("title");
  const names = Object.keys(P.users).sort((a, b) => (b === P.last) - (a === P.last) || a.localeCompare(b));
  const people = names.map(n => btn(n, () => signIn(n), (P.users[n].salt ? "Has a password. " : "") + totalStars(fixSave(P.users[n].save)) + " stars", "Play as " + n));
  const fresh = btn("New player: get your fairy tale name", () => newPlayerPage(), "Make a player to save your progress");
  page("signin", "Welcome to the Fairy Tale Kingdom", [p_(names.length ? "Choose your fairy tale name to sign in. Your levels, stars, goals and achievements are saved for you." : "Make a new player to get your fairy tale name and save your progress, or play as a guest."),
    ...people, fresh, btn("Play as a guest", () => useProfile(null), "Nothing is saved"), btn("Help", () => helpPage(() => signInPage()))], people[0] || fresh);
  say((first ? "Welcome to " + NAME + "! " : "") + (names.length ? "Who is visiting the kingdom today? Choose your fairy tale name, make a new player, or play as a guest." : "Make a new player to get your very own fairy tale name, or play as a guest."), true);
}
function signIn(n) {
  const u = P.users[n]; if (!u.salt) { useProfile(n); return; }
  const inp = el("input", { type: "password", id: "pw", autocomplete: "current-password" });
  const go = async () => { if (await hashPin(inp.value, u.salt) === u.hash) useProfile(n); else { play("wrong"); say("That password is not right. Try again.", true); inp.value = ""; inp.focus(); } };
  inp.addEventListener("keydown", e => { if (e.key === "Enter") go(); });
  page("password", "Password for " + n, [el("label", { for: "pw", text: "Password" }), inp, btn("Sign in", go), btn("Back", () => signInPage())], inp, () => signInPage());
  say("Type the password for " + n + ", then press Sign in.", true);
}
// The fairy tale name maker: a title, your birth month and your favorite color.
function namePicker(onName) {
  const st = { title: 0, month: new Date().getMonth(), color: 4, surprise: null };
  const out = el("p", { cls: "big", id: "fname", "aria-live": "polite" });
  const name = () => st.surprise || fairyName(st.title, st.month, st.color);
  const show = spoken => { out.textContent = "Your fairy tale name: " + name(); onName(name()); if (spoken) say(name(), true); };
  const [l1, s1] = select("f_title", "Choose a title", TITLES, st.title, v => { st.title = v; if (st.surprise) st.surprise = TITLES[v] + st.surprise.slice(st.surprise.indexOf(" ")); show(true); });
  const [l2, s2] = select("f_month", "Your birth month", MONTHS, st.month, v => { st.month = v; st.surprise = null; show(true); });
  const [l3, s3] = select("f_color", "Your favorite color", COLORS, st.color, v => { st.color = v; st.surprise = null; show(true); });
  const surprise = btn("Surprise me with another name", () => { st.surprise = surpriseName(st.title, Math.random); play("wand"); show(true); });
  show(false);
  return { kids: [l1, s1, l2, s2, l3, s3, out, surprise], first: s1, name: name };
}
function nameTaken(n, except) { return Object.keys(P.users).some(k => k !== except && k.toLowerCase() === n.toLowerCase()); }
function newPlayerPage(keepGuest) {
  const pk = namePicker(() => {}), pw = el("input", { type: "password", id: "p1" }), pw2 = el("input", { type: "password", id: "p2" });
  const make = btn("Make my player", async () => {
    const n = pk.name(); let err = "";
    if (nameTaken(n)) err = "There is already a player called " + n + ". Choose another title, month or color, or press Surprise me.";
    else if (pw.value !== pw2.value) err = "The two passwords are not the same.";
    if (err) { play("wrong"); say(err, true); return; }
    const salt = pw.value ? newSalt() : "";
    const sv = keepGuest && !user ? guestSave : newSave(); sv.title = parseInt(document.getElementById("f_title").value, 10);
    P.users[n] = { salt: salt, hash: salt ? await hashPin(pw.value, salt) : "", settings: fillSettings({}), save: sv };
    user = n; persist(); play("wand"); useProfile(n, true);
  });
  page("newplayer", "Get your fairy tale name", [p_("Every visitor to the kingdom has a fairy tale name. Choose a title, your birth month and your favorite color."), ...pk.kids,
    el("label", { for: "p1", text: "Password (you can leave it empty)" }), pw, el("label", { for: "p2", text: "Type the password again" }), pw2, make, btn("Back", () => signInPage())], pk.first, () => signInPage());
  say("Let's find your fairy tale name! Choose a title, your birth month and your favorite color. Your name right now is " + pk.name() + ". A password is only needed if you want one. Then press Make my player.", true);
}
function renameTo(n) {
  if (!user || n === user) return true;
  if (nameTaken(n, user)) { play("wrong"); say("There is already a player called " + n + ".", true); return false; }
  P.users[n] = P.users[user]; delete P.users[user]; P.last = n; user = n; persist(); return true;
}
function changeNamePage() {
  const pk = namePicker(() => {});
  const ok = btn("Use this name", () => { const sv = save(); sv.title = parseInt(document.getElementById("f_title").value, 10); if (renameTo(pk.name())) { play("wand"); accountPage("Your fairy tale name is now " + user + "."); } });
  page("rename", "Change my fairy tale name", [p_("You are " + user + "."), ...pk.kids, ok, btn("Back", accountPage)], pk.first, accountPage);
  say("Change your fairy tale name. Choose a title, birth month and color, or press Surprise me. Then press Use this name.", true);
}
function useProfile(n, fresh) {
  user = n; signedIn = true;
  if (n) { const u = P.users[n]; u.settings = fillSettings(u.settings); u.save = fixSave(u.save); S = u.settings; P.last = n; persist(); }
  else { S = fillSettings({}); guestSave = newSave(); }
  applyLooks(); refreshMusic(); play("hello");
  homePage(n ? (fresh ? "Welcome to the kingdom, " + n + "!" : "Welcome back, " + n + "!") : "Hello, guest! Your progress won't be saved.");
}

// ---- Home ---------------------------------------------------------------------------------------
function homePage(greet) {
  music("title");
  const sv = save(); dailyGoals(sv); persist();
  const games = GAMES.map(g => btn(gameButtonText(sv, g), () => levelsPage(g.id), g.about));
  page("home", (user ? user + "'s " : "") + "Fairy Tale Kingdom", [p_(homeText(sv), "big"), ...games,
    btn("Daily goals", goalsPage), btn("Achievements", achievementsPage), btn("Meet the characters", charactersPage), btn("My kingdom: progress", statsPage),
    btn("Sign in and save progress", () => accountPage()), btn("Settings", settingsPage), btn("Help", () => helpPage(() => homePage())), btn(user ? "Sign out" : "Sign in", () => signInPage())], games[0], () => signInPage());
  say((greet ? greet + " " : "") + homeText(sv) + " Choose a game. There are seven games with 150 levels each.", true);
}
function levelsPage(gid, note) {
  music(GAME[gid].music);
  const sv = save(), g = sv.games[gid], go = btn("Play level " + g.unlocked, () => startGame(gid, g.unlocked), GAME[gid].about);
  const groups = []; for (let f = 1; f <= LEVELS; f += 10) groups.push(btn(groupText(sv, gid, f), () => groupPage(gid, f)));
  page("levels", GAME[gid].name, [p_(GAME[gid].about), p_(levelsDone(sv, gid) + " of 150 levels done, " + gameStars(sv, gid) + " stars.", "big"), go, ...groups, btn("Back", () => homePage())], go, () => homePage());
  say((note ? note + " " : "") + GAME[gid].name + ". " + GAME[gid].about + " Next is level " + g.unlocked + ". Press Play, or choose a level.", true);
}
function groupPage(gid, first) {
  const sv = save(), kids = [];
  for (let L = first; L <= Math.min(LEVELS, first + 9); L++) kids.push(btn(levelText(sv, gid, L), () => { if (L > sv.games[gid].unlocked) { play("bump"); say("Level " + L + " is locked. Finish level " + sv.games[gid].unlocked + " first.", true); } else startGame(gid, L); }));
  page("group", GAME[gid].name + ": levels " + first + " to " + Math.min(LEVELS, first + 9), kids.concat([btn("Back", () => levelsPage(gid))]), kids[0], () => levelsPage(gid));
  say("Levels " + first + " to " + Math.min(LEVELS, first + 9) + ". Choose a level.", true);
}

// ---- Playing a level -----------------------------------------------------------------------------
let R = null, timer = 0, lastT = 0, btnBox = null, promptEl = null, picture = null, shownVer = -1, ending = false;
function stopRound() { R = null; if (timer) { clearInterval(timer); timer = 0; } }
function startGame(gid, level) {
  stopRound();
  const r = startRound(gid, level, { save: save(), difficulty: S.difficulty, sayLanes: S.sayLanes, rng: makeRng((Date.now() ^ (Math.random() * 1e9)) >>> 0) });
  picture = el("canvas", { id: "picture", "aria-hidden": "true" });
  promptEl = el("p", { cls: "big prompt" });
  btnBox = el("div", { cls: "acts", role: "group", "aria-label": "Game buttons" });
  const row = el("div", { cls: "row" }, [btn("Repeat", () => act("repeat"), r.letters ? "F5" : "Key R or F5"), r.hint ? btn("Hint", () => act("hint"), "F6") : null, btn("Back to the levels", () => leaveRound(), "Escape")]);
  page("play", r.title, [picture, promptEl, btnBox, row], null, () => leaveRound());
  R = r; shownVer = -1; ending = false;
  music(null); setTimeout(() => { if (R === r) music(GAME[gid].music); }, 600);
  draw(); run(roundStart(r));
  const first = btnBox.querySelector("button"); if (first) first.focus();
  lastT = performance.now();
  timer = setInterval(() => { if (!R) return; const now = performance.now(), dt = Math.min(0.2, (now - lastT) / 1000); lastT = now; run(roundTick(R, dt)); draw(); }, 50);
}
function act(a) { if (!R) return; run(roundKey(R, a)); draw(); }
function press(id) { if (!R) return; audio(); run(roundPress(R, id)); draw(); }
function run(evs) { for (const e of evs) { if (e.sound) play(e.sound, e.pan); if (e.say) say(e.say, e.urgent); } }
function draw() {
  const r = R; if (!r) return;
  promptEl.textContent = r.prompt;
  if (r.ver !== shownVer) {
    shownVer = r.ver;
    const old = [...btnBox.querySelectorAll("button")], had = old.indexOf(document.activeElement);
    btnBox.style.gridTemplateColumns = "repeat(" + r.cols + ", 1fr)";
    if (old.length === r.buttons.length) r.buttons.forEach((b, i) => { old[i].textContent = b.label; old[i].dataset.id = b.id; });
    else {
      btnBox.innerHTML = "";
      r.buttons.forEach(b => { const e = el("button", { type: "button", text: b.label }); e.dataset.id = b.id; e.addEventListener("click", () => press(e.dataset.id)); btnBox.appendChild(e); });
      if (had >= 0 || document.activeElement === document.body) { const f = btnBox.querySelector("button"); if (f) f.focus(); }
    }
  }
  if (S.pictures && picture) {
    const w = picture.clientWidth || 600, h = Math.round(Math.min(380, Math.max(200, w * 0.5))), d = window.devicePixelRatio || 1;
    if (picture.width !== Math.round(w * d) || picture.height !== Math.round(h * d)) { picture.width = Math.round(w * d); picture.height = Math.round(h * d); picture.style.height = h + "px"; }
    const c = picture.getContext("2d"); c.setTransform(d, 0, 0, d, 0, 0); drawRound(r, canvasPen(c), w, h, S.contrast);
  }
  if (r.over && !ending) { ending = true; persist(); setTimeout(() => { if (R === r) resultPage(r); }, r.game === "whoami" ? 900 : 1800); }
}
function leaveRound() { const r = R; stopRound(); if (r && !r.over) say("Level stopped.", true); levelsPage(r ? r.game : "match"); }
function resultPage(r) {
  music("celebrate"); if (r.result && r.result.newAchievements.length) play("trophy"); else if (r.result && r.result.goalsDone.length) play("gem");
  const text = resultText(r), kids = [p_(text, "big")];
  let first = null;
  if (r.passed && r.level < LEVELS) { first = btn("Next level: " + (r.level + 1), () => startGame(r.game, r.level + 1)); kids.push(first); }
  const again = btn(r.passed ? "Play level " + r.level + " again" : "Try level " + r.level + " again", () => startGame(r.game, r.level)); kids.push(again);
  if (r.fairyName && user && r.fairyName !== user) kids.push(btn("Make " + r.fairyName + " my fairy tale name", () => { if (renameTo(r.fairyName)) { play("wand"); homePage("Your fairy tale name is now " + user + "!"); } }));
  kids.push(btn("Choose a level", () => levelsPage(r.game)), btn("Home", () => homePage()));
  page("result", r.passed ? "Level " + r.level + " complete!" : "Level " + r.level + ": try again", kids, first || again, () => levelsPage(r.game));
  say(text + (user ? " Saved." : ""), true);
}

// ---- Goals, achievements, characters, progress, account -------------------------------------------
function goalsPage() {
  const sv = save(), d = dailyGoals(sv);
  const lines = d.goals.map((g, i) => p_((i + 1) + ". " + g.text + ": " + (g.done ? "done!" : Math.min(g.have, g.target) + " of " + g.target)));
  const back = btn("Back", () => homePage());
  page("goals", "Daily goals", [p_("New goals every day. Each one gives 10 magic gems; all three give 20 more.", "big"), ...lines, p_("Magic gems: " + sv.gems + ". Streak: " + plural(sv.streak, "day") + ". Best streak: " + plural(sv.bestStreak, "day") + "."), back], back, () => homePage());
  say("Daily goals. " + goalsText(sv) + " You have " + sv.gems + " magic gems.", true);
}
function achievementsPage() {
  const sv = save(), got = ACHIEVEMENTS.filter(a => sv.achievements.indexOf(a.id) >= 0), not = ACHIEVEMENTS.filter(a => sv.achievements.indexOf(a.id) < 0);
  const kids = got.map(a => btn(a.name + ", earned", () => say(a.name + ": " + a.about + ". Earned!", true), a.about)).concat(not.map(a => btn(a.name + ", not yet", () => say(a.name + ": " + a.about + ".", true), a.about)));
  page("achievements", "Achievements", [p_(got.length + " of " + ACHIEVEMENTS.length + " earned.", "big"), ...kids, btn("Back", () => homePage())], kids[0], () => homePage());
  say("Achievements. You have " + got.length + " of " + ACHIEVEMENTS.length + ". Choose one to hear how to earn it.", true);
}
function charactersPage() {
  music("dream");
  const sv = save(), kids = Object.keys(STORIES).map(id => btn(STORIES[id][0], () => storyPage(id), CHARACTERS.filter(c => c.story === id).length + " characters"));
  page("characters", "Meet the characters", [p_(CHARACTERS.length + " characters from " + kids.length + " fairy tales. You have met " + sv.met.length + " in the games."), ...kids, btn("Back", () => homePage())], kids[0], () => homePage());
  say("Meet the characters. Choose a story to hear about its characters.", true);
}
function storyPage(id) {
  const sv = save(), cs = CHARACTERS.filter(c => c.story === id), back = btn("Back", charactersPage);
  page("story", STORIES[id][0], [p_("From " + STORIES[id][1] + ".", "big")].concat(cs.map(c => p_(cap(c.name) + (sv.met.indexOf(c.id) >= 0 ? " (met)" : "") + ": " + cap(c.does) + "." + (c.item ? " Has " + c.item + "." : ""), "pagetext")), [back]), back, charactersPage);
  say(storyText(id), true);
}
function statsPage() {
  const lines = statsLines(save()), back = btn("Back", () => homePage());
  page("stats", "My kingdom", lines.map(l => p_(l)).concat([back]), back, () => homePage());
  say(lines.join(" "), true);
}
function accountPage(note) {
  const kids = []; let text;
  if (user) {
    text = "You are signed in as " + user + ". Your progress saves by itself after every level.";
    kids.push(p_(text), btn("Save now", () => { persist(); play("gem"); say("Saved! Your kingdom is safe.", true); }), btn("Change my fairy tale name", changeNamePage), btn("Change my password", passwordPage), btn("Switch player", () => signInPage()), btn("Make a new player", () => newPlayerPage()));
  } else {
    text = "You are playing as a guest, so nothing is saved yet. Make a player to get your fairy tale name and keep your progress.";
    kids.push(p_(text), btn("Make a player and keep my progress", () => newPlayerPage(true)), btn("Sign in", () => signInPage()));
  }
  kids.push(btn("Back", () => homePage()));
  page("account", "Sign in and save progress", kids, kids[1], () => homePage());
  say((note ? note + " " : "") + "Sign in and save progress. " + text, true);
}
function passwordPage() {
  const u = P.users[user], old = el("input", { type: "password", id: "op" }), p1 = el("input", { type: "password", id: "np1" }), p2 = el("input", { type: "password", id: "np2" });
  const go = async () => {
    if (u.salt && await hashPin(old.value, u.salt) !== u.hash) { play("wrong"); say("The old password is not right.", true); return; }
    if (p1.value !== p2.value) { play("wrong"); say("The two new passwords are not the same.", true); return; }
    u.salt = p1.value ? newSalt() : ""; u.hash = u.salt ? await hashPin(p1.value, u.salt) : "";
    persist(); accountPage(u.salt ? "Your new password is saved." : "Your password is removed.");
  };
  page("password2", "Change my password", (u.salt ? [el("label", { for: "op", text: "Old password" }), old] : []).concat([el("label", { for: "np1", text: "New password (empty for none)" }), p1, el("label", { for: "np2", text: "Type the new password again" }), p2, btn("Change password", go), btn("Back", () => accountPage())]), u.salt ? old : p1, () => accountPage());
  say("Change your password. " + (u.salt ? "Type your old password first." : "Type a new password, twice."), true);
}
function settingsPage() {
  const keep = () => { persist(); applyLooks(); };
  const check = (label, key, after) => { const id = "s_" + key, c = el("input", { type: "checkbox", id: id }); c.checked = !!S[key]; c.addEventListener("change", () => { S[key] = c.checked; keep(); if (after) after(); play("click"); }); return el("label", { for: id }, [c, document.createTextNode(" " + label)]); };
  const range = (label, key, lo, hi, step, after) => { const id = "s_" + key, r = el("input", { type: "range", id: id, min: String(lo), max: String(hi), step: String(step) }); r.value = S[key]; r.addEventListener("change", () => { S[key] = parseFloat(r.value); keep(); if (after) after(); }); return el("label", { for: id }, [document.createTextNode(label + " "), r]); };
  const names = Object.keys(DIFFICULTY);
  const [dl, ds] = select("s_difficulty", "Speed of Golden Egg Catch and Magic Bell Melody", names.map(n => n + (n === "Easy" ? ", slower, great for young kids" : n === "Hard" ? ", faster" : "")), names.indexOf(S.difficulty), v => { S.difficulty = names[v]; keep(); say("Speed: " + S.difficulty + ".", true); });
  page("settings", "Settings", [dl, ds, check("Say where each egg falls (left, middle, right)", "sayLanes"),
    check("Voice", "speech"), range("Voice speed", "rate", 0.5, 2, 0.1),
    check("Sound effects", "sounds"), range("Effects volume", "effectsVolume", 0, 100, 5), check("Music", "music", refreshMusic), range("Music volume", "musicVolume", 0, 100, 5, () => { if (musicGain) musicGain.gain.value = S.musicVolume / 100; }),
    check("Show pictures", "pictures"), check("Large text", "big"), check("High contrast", "contrast"),
    p_(user ? "Settings are saved for " + user + "." : "You are a guest: settings are not saved."), btn("Back", () => homePage())], ds, () => homePage());
  say("Settings. Game speed, voice, sounds, music, pictures and text size.", true);
}
function helpPage(back) {
  const b = btn("Back", back);
  page("help", "Help", HELP_TEXT.split("\n\n").map(t => el("p", { cls: "pagetext", text: t })).concat([b]), null, back);
  say("Help. " + HELP_TEXT.split("\n\n").slice(1, 2).join(" "), true);
}

// ---- Keys (Windows, or a keyboard on a phone or tablet) ---------------------------------------------------
document.addEventListener("keydown", e => {
  wakeUp();
  if (e.key === "Escape") { hush(); if (backFn) { e.preventDefault(); backFn(); } return; }
  if (e.key === "F1") { e.preventDefault(); if (pageId !== "help") helpPage(signedIn ? () => homePage() : () => signInPage()); return; }
  if (e.key === "F2") { e.preventDefault(); S.speech = !S.speech; persist(); if (!S.speech) hush(); $("status").textContent = S.speech ? "Voice on." : "Voice off."; if (S.speech) say("Voice on.", true); return; }
  if (e.key === "F3") { e.preventDefault(); S.sounds = !S.sounds; persist(); say(S.sounds ? "Sound effects on." : "Sound effects off.", true); return; }
  if (e.key === "F4") { e.preventDefault(); S.music = !S.music; persist(); refreshMusic(); say(S.music ? "Music on." : "Music off.", true); return; }
  if (pageId !== "play" || !R || /INPUT|SELECT/.test(document.activeElement && document.activeElement.tagName)) return;
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  let a = null;
  if (e.key === "F5") a = "repeat"; else if (e.key === "F6") a = "hint";
  else if (e.key === "ArrowLeft" && R.game === "eggs") a = "left"; else if (e.key === "ArrowRight" && R.game === "eggs") a = "right";
  else if (/^[1-9]$/.test(e.key)) a = e.key;
  else if (/^[a-zA-Z]$/.test(e.key)) { const k = e.key.toLowerCase(); a = R.letters ? k : k === "r" ? "repeat" : k === "h" ? "hint" : null; }
  if (a) { e.preventDefault(); if (!e.repeat) act(a); }
});
// Phone browsers only speak after the first touch or key, so the first one repeats the welcome.
let firstTouch = true;
function wakeUp() { audio(); if (firstTouch) { firstTouch = false; if (!native && pageId === "signin" && lastText) say(lastText, true); } }
document.addEventListener("pointerdown", wakeUp, { once: true });
// Android: the Back button, and leaving the app.
window.appBack = () => { if (backFn) { hush(); backFn(); return true; } return false; };
window.appPause = () => { persist(); stopMusic(); song = null; if (R && !R.over) leaveRound(); };

applyLooks();
signInPage(true);
